extends SceneTree
# cc -O3 -march=native -fopenmp tools/cabin_bake/ao.c -lm -o <tmp>/ao && godot --headless --path . --script res://tools/cabin_bake/bake.gd -- --ao=<tmp>/ao
# Merges the exported cockpit into a few meshes, gives it detail UVs, baked ambient occlusion and edge wear and writes
#   assets/models/cabin.scn, assets/textures/cabin_ao.png, assets/textures/cabin_detail.png
# Run it again after every export of the cockpit. Vertex data: COLOR sRGB colour, UV detail metres or texture UV,
# UV2 occlusion map, CUSTOM0.x = part index, material id (7 bits each), roughness, metalness (5 bits each). GLOW is added to the id of the
# surface that lights up when its control is on, hovered or pressed.
# cabin.scn has the metadata `parts` (names by part index) and `lamps` (names by lamp number, material id LAMP + number).
# cabin_ao.png: luminance is the root of the openness, alpha is 1 on a convex edge and 0 from 6 mm away.

const Exported := preload("res://assets/models/exported.gd")
enum {PAINT, PLASTIC, LEATHER, FABRIC, METAL, POINTER = 10, LAMP = 20, GLOW = 64}
const flat: PackedStringArray = ["screens", "ink", "watch", "gaugeGlass", "plexi", "canopyWater", "hudPane", "hudImage"]
const binOf: Dictionary = {"Print": "ink", "faceInk": "screens", "annunciators": "screens", "sideReadout": "screens"}
const tile: int = 512
# sRGB colour: roughness, metalness, material
const palette: Dictionary = {
	# VX35: shell, face, pad, rim, key, dark, light, ochre, oxide, cyan, fabric, strap, edge, steel, aluminium
	0x303942: [.6, .2, PAINT], 0x222b32: [.62, .16, PAINT], 0x181e24: [.8, 0, PLASTIC], 0x48525a: [.5, .34, PAINT], 0x3c454c: [.56, 0, PLASTIC],
	0x0d1216: [.84, 0, PLASTIC], 0xd1d2bf: [.5, 0, PLASTIC], 0xc18334: [.54, .05, PAINT], 0x973e2e: [.52, .05, PAINT], 0x295765: [.54, 0, PLASTIC],
	0x45493f: [.93, 0, FABRIC], 0x646551: [.88, 0, FABRIC],
	0x626f77: [.42, .6, METAL], 0x838d92: [.36, .72, METAL], 0xadb5ad: [.33, .76, METAL],
	# The pilot and the gauge posts
	0x0e1215: [.74, 0, PLASTIC], 0x797f82: [.36, .72, METAL],
	0x242b32: [.94, 0, FABRIC], 0x39434b: [.93, 0, FABRIC], 0x59626a: [.85, 0, FABRIC], 0x171e22: [.86, 0, FABRIC],
	0x191d20: [.58, 0, LEATHER], 0x373c3c: [.62, 0, LEATHER],
}

var manifest: Dictionary
var nodes: Dictionary
var names: PackedStringArray = ["cabin"]
var index: Dictionary = {}
var lamps: PackedStringArray = []
var controls: Dictionary = {}
var bins: Dictionary = {}
var unknown: Dictionary = {}
var rest: Array[Transform3D] = []
# Every place the pilot's eye can reach, close-ups included. Fixed faces that point away from all of it are only
# kept as occluders for the bake.
const eyes: AABB = AABB(Vector3(-.7, -.7, -.6), Vector3(1.4, 1.05, .9))
var away: PackedVector3Array = []

func _initialize() -> void:
	manifest = Exported.manifest()
	nodes = manifest.models.cockpit.nodes
	var reg: Dictionary = manifest.registries
	for o: Dictionary in reg.controls:
		names.append(o.node)
		controls[o.node] = o
	for o: Dictionary in reg.gauges: names.append(o.needle)
	for o: String in reg.pedals: names.append(o)
	names.append_array(["bow", "HUD", "hudMount", "crew_chest"])
	for o: Dictionary in reg.limbs:
		for k: String in ["upper", "sleeve", "hand", "thigh", "shin", "boot"]: names.append(o[k])
		for f: Dictionary in o.fingers: names.append_array([f.f, f.tip])
	for i: int in names.size(): index[names[i]] = i
	if names.size() > 114:
		push_error("The shaders hold 114 parts, the cabin has %d" % names.size())
		quit(1)
		return
	rest.resize(names.size())
	rest.fill(Transform3D.IDENTITY)
	var scene: Node3D = Exported.model("cockpit")
	collect(scene, 0, Transform3D.IDENTITY, Transform3D.IDENTITY, scene)
	print(away.size() / 3, " faces the pilot never sees, ", names.size(), " parts, lamps: ", ", ".join(lamps), ", colours without a row in the palette: ", unknown.keys())
	var out: Node3D = Node3D.new()
	out.name = "cabin"
	out.set_meta(&"parts", names)
	out.set_meta(&"lamps", lamps)
	var limit: PackedStringArray = OS.get_cmdline_user_args()
	var tool: String = ""
	for a: String in limit:
		if a.begins_with("--ao="): tool = a.substr(5)
	var body: Dictionary = weld(bins.body)
	var crew: Dictionary = weld(bins.crew)
	# The first round finds the faces that are buried in other parts, the second one leaves them out of the map.
	for last: bool in [false, true]: bakeLight(body, crew, tool, last)
	add(out, "body", body)
	add(out, "crew", crew)
	for k: String in flat:
		add(out, k, weld(bins[k]))
	var pack: PackedScene = PackedScene.new()
	pack.pack(out)
	ResourceSaver.save(pack, "res://assets/models/cabin.scn", ResourceSaver.FLAG_COMPRESS)
	out.free()
	scene.free()
	buildDetail()
	quit()

func collect(node: Node, part: int, inPart: Transform3D, inCabin: Transform3D, top: Node) -> void:
	if node is Node3D and node != top:
		inCabin = inCabin * node.transform
		if index.has(String(node.name)):
			part = index[String(node.name)]
			inPart = Transform3D.IDENTITY
			rest[part] = inCabin
		else:
			inPart = inPart * node.transform
	if node is MeshInstance3D and node.mesh != null and not String(node.name).begins_with("optics") and node.name != "screenPlane":
		for i: int in node.mesh.get_surface_count():
			take(node, i, part, inPart, inCabin)
	for child: Node in node.get_children():
		collect(child, part, inPart, inCabin, top)

# The lamps of a panel are one surface in the model: each belongs to the nearest switch.
func lampOf(node: MeshInstance3D, at: Vector3) -> int:
	var key: String = node.name
	if key == "LeftRamp": key = "gear"
	elif key == "InstrumentPod": key = "logo"
	elif controls.has(key): key = controls[key].k
	else:
		var best: float = INF
		for k: String in controls:
			var p: Array = nodes[k].position
			var d: float = at.distance_squared_to(Vector3(p[0], p[1], p[2]))
			if controls[k].kind == "Switch" and d < best:
				best = d
				key = controls[k].k
	if not key in lamps: lamps.append(key)
	return LAMP + lamps.find(key)

func take(node: MeshInstance3D, surface: int, part: int, at: Transform3D, inCabin: Transform3D) -> void:
	var key: String = node.mesh.surface_get_material(surface).resource_name
	var a: Array = node.mesh.surface_get_arrays(surface)
	var mat: Dictionary = manifest.materials[key]
	var bin: String = binOf.get(key, key)
	if not bin in flat:
		bin = "crew" if String(node.name).begins_with("crew_") else "body"
	var solid: bool = bin in ["body", "crew"]
	if not bins.has(bin): bins[bin] = {"p": PackedVector3Array(), "n": PackedVector3Array(), "c": PackedColorArray(), "u": PackedVector2Array(), "m": PackedInt32Array()}
	var b: Dictionary = bins[bin]
	var P: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var N: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
	var normalBasis: Basis = at.basis.inverse().transposed()
	var colours: Variant = a[Mesh.ARRAY_COLOR]
	var plain: Color = Color.html(mat.get("color", "#ffffff"))
	var limb: bool = bin == "crew" and not String(node.name).begins_with("crew_chest") and not "hand" in String(node.name) and not "boot" in String(node.name) and not "finger" in String(node.name) and not "tip" in String(node.name)
	var length: float = nodes[String(node.name)].scale[1] if limb else 1.0
	var glows: bool = controls.has(String(node.name)) and (key == "Graphite" or key == "Alloy" and node.mesh.surface_find_by_name("Graphite") < 0)
	var I: PackedInt32Array = a[Mesh.ARRAY_INDEX]
	for t: int in range(0, I.size(), 3):
		var p: Array[Vector3] = [at * P[I[t]], at * P[I[t + 1]], at * P[I[t + 2]]]
		var flat: Vector3 = (p[1] - p[0]).cross(p[2] - p[0])
		if flat.length_squared() < 1e-18: continue
		if solid and part == 0 and flat.dot(eyes.get_support(-flat) - p[0]) > 0:
			away.append_array(p)
			continue
		var axis: int = flat.abs().max_axis_index()
		var turn: float = 0
		var lamp: int = lampOf(node, inCabin * ((P[I[t]] + P[I[t + 1]] + P[I[t + 2]]) / 3)) if key in ["Lights", "gearLamp"] else 0
		for k: int in 3:
			var i: int = I[t + k]
			var c: Color = plain
			var id: int = PAINT
			var rough: float = mat.get("roughness", 1.0)
			var metal: float = mat.get("metalness", 0.0)
			if colours is PackedColorArray and colours.size(): c = colours[i]
			if lamp: id = lamp
			elif key == "needleInk": id = POINTER
			elif key == "faceInk": id = 0
			elif key == "annunciators": id = 1
			elif key == "sideReadout": id = 2
			elif solid:
				var row: Variant = palette.get((int(roundf(c.r * 255)) << 16) | (int(roundf(c.g * 255)) << 8) | int(roundf(c.b * 255)))
				if row != null:
					rough = row[0]
					metal = row[1]
					id = row[2]
				else:
					unknown[c.to_html(false) + " " + key] = true
					if key == "titanium": id = METAL
				if glows: id += GLOW
			b.p.append(p[k])
			b.n.append((normalBasis * N[i]).normalized())
			b.c.append(c)
			b.m.append(part | id << 8 | int(roundf(rough * 255)) << 16 | int(roundf(metal * 255)) << 24)
			if not solid:
				b.u.append(a[Mesh.ARRAY_TEX_UV][i] if a[Mesh.ARRAY_TEX_UV] != null else Vector2.ZERO)
			elif limb:
				var angle: float = atan2(p[k].x, p[k].z)
				if k == 0: turn = angle
				elif angle - turn > PI: angle -= TAU
				elif angle - turn < -PI: angle += TAU
				b.u.append(Vector2(angle * .07, p[k].y * length))
			else: b.u.append(Vector2(p[k].z, p[k].y) if axis == 0 else Vector2(p[k].x, p[k].z) if axis == 1 else Vector2(p[k].x, p[k].y))

func weld(b: Dictionary) -> Dictionary:
	var seen: Dictionary = {}
	var o: Dictionary = {"p": PackedVector3Array(), "n": PackedVector3Array(), "c": PackedColorArray(), "u": PackedVector2Array(), "m": PackedInt32Array(), "i": PackedInt32Array()}
	for i: int in b.p.size():
		var key: Array = [b.p[i].snappedf(1e-6), b.n[i].snappedf(1e-3), b.c[i].to_rgba32(), b.m[i], b.u[i].snappedf(1e-5)]
		if not seen.has(key):
			seen[key] = o.p.size()
			for k: String in ["p", "n", "c", "u", "m"]: o[k].append(b[k][i])
		o.i.append(seen[key])
	return o

func meshOf(o: Dictionary) -> ArrayMesh:
	var a: Array = []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = o.p
	a[Mesh.ARRAY_NORMAL] = o.n
	a[Mesh.ARRAY_COLOR] = o.c
	a[Mesh.ARRAY_TEX_UV] = o.u
	if o.has("w"): a[Mesh.ARRAY_TEX_UV2] = o.w
	# One whole number below 2^24 in a float: Compatibility only passes the first byte of a four byte attribute on.
	var packed: PackedFloat32Array = []
	for m: int in o.m: packed.append(m & 127 | (m >> 8 & 127) << 7 | (m >> 19 & 31) << 14 | (m >> 27 & 31) << 19)
	a[Mesh.ARRAY_CUSTOM0] = packed
	a[Mesh.ARRAY_INDEX] = o.i
	var mesh: ArrayMesh = ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, Mesh.ARRAY_CUSTOM_R_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	return mesh

func add(out: Node3D, key: String, o: Dictionary) -> void:
	var node: MeshInstance3D = MeshInstance3D.new()
	node.name = key
	node.mesh = meshOf(o)
	# The vertices are in part space, so the bounds of the arrays mean nothing.
	node.mesh.custom_aabb = AABB(Vector3(-1.4, -1.5, -1.8), Vector3(2.8, 2.6, 3.2))
	out.add_child(node)
	node.owner = out
	print(key, "  ", o.p.size(), " vertices  ", o.i.size() / 3, " triangles")

# Both meshes share one map, unwrapped in the pose of the export.
func bakeLight(body: Dictionary, crew: Dictionary, tool: String, last: bool) -> void:
	var all: Dictionary = {"p": PackedVector3Array(), "n": PackedVector3Array(), "c": PackedColorArray(), "i": PackedInt32Array()}
	var owners: PackedInt32Array = []
	for pair: Array in [[body, 0], [crew, 1]]:
		var o: Dictionary = pair[0]
		var first: int = all.p.size()
		for i: int in o.p.size():
			var part: int = o.m[i] & 255
			var pose: Transform3D = rest[part]
			all.p.append(pose * o.p[i])
			all.n.append((pose.basis.inverse().transposed() * o.n[i]).normalized())
			# The vertex number survives the unwrapping as a colour.
			all.c.append(Color.hex(first + i))
			var limb: String = names[part]
			owners.append(0 if pair[1] == 0 else 1 if limb == "crew_chest" or limb.ends_with("thigh") or limb.ends_with("shin") or limb.ends_with("boot") else 2)
		for i: int in o.i: all.i.append(first + i)
	var a: Array = []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = all.p
	a[Mesh.ARRAY_NORMAL] = all.n
	a[Mesh.ARRAY_COLOR] = all.c
	a[Mesh.ARRAY_INDEX] = all.i
	var mesh: ArrayMesh = ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	var since: int = Time.get_ticks_msec()
	var error: Error = mesh.lightmap_unwrap(Transform3D.IDENTITY, .003)
	var size: Vector2i = mesh.lightmap_size_hint
	print("unwrap ", error_string(error), "  ", size, "  ", Time.get_ticks_msec() - since, " ms")
	var u: Array = mesh.surface_get_arrays(0)
	var folder: String = tool.get_base_dir()
	var file: FileAccess = FileAccess.open(folder + "/ao.in", FileAccess.WRITE)
	var P: PackedVector3Array = u[Mesh.ARRAY_VERTEX]
	var W: PackedVector2Array = u[Mesh.ARRAY_TEX_UV2]
	var C: PackedColorArray = u[Mesh.ARRAY_COLOR]
	var I: PackedInt32Array = u[Mesh.ARRAY_INDEX]
	var from: PackedInt32Array = []
	var group: PackedInt32Array = []
	for c: Color in C:
		from.append(c.to_rgba32())
		group.append(owners[from[-1]])
	# The faces without a place in the map follow the ones that have one.
	var faces: PackedInt32Array = I.duplicate()
	var normals: PackedVector3Array = u[Mesh.ARRAY_NORMAL]
	for i: int in away.size(): faces.append(P.size() + i)
	var blank: PackedVector3Array = []
	blank.resize(away.size())
	P.append_array(away)
	normals.append_array(blank)
	W.resize(P.size())
	group.resize(P.size())
	for v: int in [size.x, size.y, P.size(), faces.size(), I.size()]: file.store_32(v)
	file.store_buffer(P.to_byte_array())
	file.store_buffer(normals.to_byte_array())
	file.store_buffer(W.to_byte_array())
	file.store_buffer(group.to_byte_array())
	file.store_buffer(faces.to_byte_array())
	file.close()
	var log: Array = []
	if OS.execute(tool, [folder + "/ao.in", folder + "/ao.out"], log, true) != 0: push_error("ao failed " + str(log))
	print("".join(log))
	var baked: PackedByteArray = FileAccess.get_file_as_bytes(folder + "/ao.out")
	var split: int = body.p.size()
	var texels: int = size.x * size.y * 2
	if not last:
		var kept: PackedInt32Array = []
		for t: int in I.size():
			var old: int = from[I[t]]
			if old >= split: continue
			if baked[texels + t / 3] or body.m[old] & 255: kept.append(old)
			else: away.append(body.p[old])
		print(body.i.size() / 3 - kept.size() / 3, " buried faces")
		body.i = kept
		return
	Image.create_from_data(size.x, size.y, false, Image.FORMAT_LA8, baked.slice(0, texels)).save_png("res://assets/textures/cabin_ao.png")
	for pair: Array in [[body, 0], [crew, split]]:
		var o: Dictionary = pair[0]
		var n: Dictionary = {"p": PackedVector3Array(), "n": PackedVector3Array(), "c": PackedColorArray(), "u": PackedVector2Array(), "m": PackedInt32Array(), "w": PackedVector2Array(), "i": PackedInt32Array()}
		var moved: Dictionary = {}
		for i: int in I:
			var old: int = from[i]
			if (old >= split) != (pair[1] > 0): continue
			if not moved.has(i):
				moved[i] = n.p.size()
				old -= pair[1]
				for k: String in ["p", "n", "c", "u", "m"]: n[k].append(o[k][old])
				n.w.append(W[i])
			n.i.append(moved[i])
		o.clear()
		o.merge(n)

# Layers: painted metal, moulded plastic, leather, woven fabric, bare metal. RG slope, B roughness offset, A wear.
func buildDetail() -> void:
	var strip: Image = Image.create_empty(tile, tile * 5, false, Image.FORMAT_RGBA8)
	for layer: int in 5:
		var fine: FastNoiseLite = FastNoiseLite.new()
		fine.seed = 7 + layer
		var cell: bool = layer == LEATHER
		fine.noise_type = FastNoiseLite.TYPE_CELLULAR if cell else FastNoiseLite.TYPE_SIMPLEX_SMOOTH
		fine.frequency = [.16, .21, .052, .12, .09][layer]
		fine.fractal_octaves = 1 if cell else 3
		fine.cellular_return_type = FastNoiseLite.RETURN_DISTANCE2_SUB
		var h: PackedByteArray = fine.get_seamless_image(tile, tile).get_data()
		var broad: FastNoiseLite = FastNoiseLite.new()
		broad.seed = 40 + layer
		broad.frequency = .011
		broad.fractal_octaves = 5
		var w: PackedByteArray = broad.get_seamless_image(tile, tile).get_data()
		var height: PackedFloat32Array = []
		height.resize(tile * tile)
		for y: int in tile:
			for x: int in tile:
				var v: float = h[y * tile + x] / 255.0
				if layer == FABRIC:
					# 2/2 twill, 64 threads over the tile.
					var a: float = x / 8.0
					var b: float = y / 8.0
					var over: bool = posmod(floori(a) - floori(b), 4) < 2
					v = v * .3 + (absf(sin(PI * a)) * .9 + .25 if over else absf(sin(PI * b)) * .8)
				elif cell: v = smoothstep(0.0, .5, v)
				height[y * tile + x] = v
		# Scratches: thin random lines, mostly along one direction on bare metal.
		var scratch: PackedFloat32Array = []
		scratch.resize(tile * tile)
		var random: RandomNumberGenerator = RandomNumberGenerator.new()
		random.seed = layer
		for n: int in [70, 26, 0, 0, 240][layer]:
			var at: Vector2 = Vector2(random.randf(), random.randf()) * tile
			var angle: float = random.randf_range(-.12, .12) if layer == METAL else random.randf() * TAU
			var bend: float = random.randf_range(-.004, .004)
			var depth: float = random.randf_range(.15, 1) ** 2
			for step: int in random.randi_range(30, 260):
				scratch[posmod(int(at.y), tile) * tile + posmod(int(at.x), tile)] = maxf(depth, scratch[posmod(int(at.y), tile) * tile + posmod(int(at.x), tile)])
				at += Vector2.from_angle(angle)
				angle += bend
		var data: PackedByteArray = []
		data.resize(tile * tile * 4)
		var gain: float = [.55, .9, 1.5, 1.0, .35][layer]
		for y: int in tile:
			for x: int in tile:
				var i: int = y * tile + x
				var l: int = y * tile + (x + tile - 1) % tile
				var r: int = y * tile + (x + 1) % tile
				var u: int = (y + tile - 1) % tile * tile + x
				var d: int = (y + 1) % tile * tile + x
				var sx: float = (height[r] - height[l]) * gain - (scratch[r] - scratch[l]) * .35
				var sy: float = (height[d] - height[u]) * gain - (scratch[d] - scratch[u]) * .35
				data[i * 4] = int(clampf(.5 + sx * .5, 0, 1) * 255)
				data[i * 4 + 1] = int(clampf(.5 + sy * .5, 0, 1) * 255)
				data[i * 4 + 2] = int(clampf(.5 + (w[i] / 255.0 - .5) * .7 + (height[i] - .5) * .25 - scratch[i] * .3, 0, 1) * 255)
				data[i * 4 + 3] = int(clampf(w[i] / 255.0 * .6 + scratch[i] * .7, 0, 1) * 255)
		var image: Image = Image.create_from_data(tile, tile, false, Image.FORMAT_RGBA8, data)
		strip.blit_rect(image, Rect2i(0, 0, tile, tile), Vector2i(0, tile * layer))
	strip.save_png("res://assets/textures/cabin_detail.png")
	importAs("cabin_detail", "2d_array_texture", "compress/mode=0\nmipmaps/generate=true\nslices/horizontal=1\nslices/vertical=5\n")
	importAs("cabin_ao", "texture", "compress/mode=0\nmipmaps/generate=true\nprocess/fix_alpha_border=false\ndetect_3d/compress_to=0\n")

func importAs(key: String, importer: String, params: String) -> void:
	var path: String = "res://assets/textures/%s.png.import" % key
	if not FileAccess.file_exists(path):
		FileAccess.open(path, FileAccess.WRITE).store_string("[remap]\n\nimporter=\"%s\"\n\n[deps]\n\n[params]\n\n%s" % [importer, params])
