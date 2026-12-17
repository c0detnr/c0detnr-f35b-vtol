extends Node3D
# The cabin. Origin: the pilot's normal eye point. All solid parts are one mesh, and a uniform array holds the transform
# of each part in pilot space (see cabin.gdshaderinc and tools/cabin_bake).

const Exported = preload("res://assets/models/exported.gd")
const PanelCanvas = preload("res://src/cockpit/panel.gd")
const GaugesCanvas = preload("res://src/cockpit/gauges_canvas.gd")
const Hud = preload("res://src/cockpit/hud.gd")
const Mfd = preload("res://src/cockpit/mfd.gd")
const Crew = preload("res://src/cockpit/crew.gd")
const Deck = preload("res://src/cockpit/deck.gd")
const Lighting = preload("res://src/cockpit/lighting.gd")
const cabinLayer: int = 1 << 18
const shaders: String = "res://src/cockpit/%s.gdshader"

static var known: bool = false
var names: PackedStringArray
var index: Dictionary[String, int] = {}
var anchors: PackedInt32Array = []
var rels: Array[Transform3D] = []
var poses: Array[Transform3D] = []
var rows: PackedVector4Array = []
var moved: bool = true

# Click targets in the order of the original: {k, label, size, part, rel}, then the panels that only take a closer look.
var clickable: Array[Dictionary] = []
var inspectionAreas: Array[Dictionary] = []
var screenPlane: Node3D
var meshes: Dictionary[String, MeshInstance3D] = {}
var cabinMaterial: ShaderMaterial
var inkMaterial: ShaderMaterial
var depthMaterial: ShaderMaterial
var screensMaterial: ShaderMaterial
var watchMaterial: ShaderMaterial
var plexi: ShaderMaterial
var rain: ShaderMaterial
var gaugeGlass: ShaderMaterial
var panel: PanelCanvas
var gauges: GaugesCanvas
var hud: Hud
var mfd: Mfd
var crewRig: Crew
var deck: Deck
var lighting: Lighting
var eye: Vector3
var view: Transform3D
var drip: Vector2
var updateUsec: int = 0
var s: FlightState:
	get: return Sim.s

func _init() -> void:
	if not known:
		known = true
		RenderingServer.global_shader_parameter_add(&"cabin_view", RenderingServer.GLOBAL_VAR_TYPE_MAT4, Projection.IDENTITY)
		RenderingServer.global_shader_parameter_add(&"cabin_frame", RenderingServer.GLOBAL_VAR_TYPE_MAT4, Projection.IDENTITY)
		for key: StringName in [&"cabin_sun", &"cabin_sky", &"cabin_horizon", &"cabin_ground"]:
			RenderingServer.global_shader_parameter_add(key, RenderingServer.GLOBAL_VAR_TYPE_VEC3, Vector3.ZERO)

func setup() -> void:
	if not names.is_empty():
		return
	var model: Dictionary = Exported.manifest().models.cockpit.nodes
	var registry: Dictionary = Exported.manifest().registries
	var baked: Node3D = (load("res://assets/models/cabin.scn") as PackedScene).instantiate()
	names = baked.get_meta(&"parts")
	for i: int in names.size():
		index[names[i]] = i
	rows.resize(342)
	poses.resize(names.size())
	for key: String in names:
		var at: Array = anchor(model, key)
		anchors.append(at[0])
		rels.append(at[1])
		poses[index[key]] = poses[at[0]] * at[1] if index[key] else Transform3D.IDENTITY
	for i: int in names.size():
		place(i, local(model[names[i]]))
	panel = adopt(&"panel", PanelCanvas)
	hud = adopt(&"hud", Hud)
	mfd = adopt(&"mfd", Mfd)
	crewRig = adopt(&"crew", Crew)
	gauges = GaugesCanvas.new()
	add_child(gauges)
	buildMaterials(baked)
	buildPicks(model, registry)
	crewRig.build(self, registry.limbs)
	deck = Deck.new(self, registry, baked.get_meta(&"lamps"))
	lighting = Lighting.new(self)
	hud.build(self)
	mfd.build(self)
	baked.free()
	Game.cockpit = self
	for node: Node in get_tree().root.find_children("*", "Light3D", true, false):
		shade(node)
	get_tree().node_added.connect(shade)
	upload()

func adopt(role: StringName, script: GDScript) -> Node:
	var node: Variant = Game.get(role)
	if is_instance_valid(node):
		return node
	node = script.new()
	add_child(node)
	Game.set(role, node)
	return node

# The cabin has its own sun, whose shadow map covers only the cabin. Every other lamp stays outside.
func shade(node: Node) -> void:
	if node is Light3D and (lighting == null or node != lighting.sun):
		(node as Light3D).light_cull_mask &= ~cabinLayer
		(node as Light3D).shadow_caster_mask &= ~cabinLayer

static func local(row: Dictionary) -> Transform3D:
	var order: EulerOrder = EULER_ORDER_YXZ if row.order == "YXZ" else EULER_ORDER_XYZ
	var basis: Basis = Basis.from_euler(Vector3(row.rotation[0], row.rotation[1], row.rotation[2]), order)
	return Transform3D(basis * Basis.from_scale(Vector3(row.scale[0], row.scale[1], row.scale[2])), Vector3(row.position[0], row.position[1], row.position[2]))

# The nearest moving ancestor of a node and the fixed transform of the node's parent in it.
func anchor(model: Dictionary, key: String) -> Array:
	var rel: Transform3D = Transform3D.IDENTITY
	var path: PackedStringArray = (model[key].path as String).split("/")
	for i: int in range(path.size() - 2, -1, -1):
		if index.has(path[i]):
			return [index[path[i]], rel]
		rel = local(model[path[i]]) * rel
	return [0, rel]

func place(i: int, at: Transform3D) -> void:
	var t: Transform3D = rels[i] * at if anchors[i] == 0 else poses[anchors[i]] * rels[i] * at
	setPose(i, t)

func setPose(i: int, t: Transform3D) -> void:
	poses[i] = t
	var b: Basis = t.basis
	var o: Vector3 = t.origin
	i *= 3
	rows[i] = Vector4(b.x.x, b.y.x, b.z.x, o.x)
	rows[i + 1] = Vector4(b.x.y, b.y.y, b.z.y, o.y)
	rows[i + 2] = Vector4(b.x.z, b.y.z, b.z.z, o.z)
	moved = true

static func material(key: String, values: Dictionary = {}, priority: int = 0) -> ShaderMaterial:
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = load(shaders % key)
	m.render_priority = priority
	for name: StringName in values:
		m.set_shader_parameter(name, values[name])
	return m

func show3d(key: String, mesh: Mesh, m: Material) -> MeshInstance3D:
	var node: MeshInstance3D = MeshInstance3D.new()
	node.name = key
	node.mesh = mesh
	node.material_override = m
	node.layers = cabinLayer
	node.custom_aabb = AABB(Vector3(-1.4, -1.5, -1.8), Vector3(2.8, 2.6, 3.2))
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if key in ["body", "crew"] else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(node)
	meshes[key] = node
	return node

func buildMaterials(baked: Node3D) -> void:
	var detail: TextureLayered = load("res://assets/textures/cabin_detail.png")
	var screen: Transform3D = Game.screenTransform()
	screenPlane = Node3D.new()
	screenPlane.name = "screenPlane"
	screenPlane.transform = screen
	add_child(screenPlane)
	for i: int in 3:
		# Optics only asks whether these are in view. The picture itself is part of the display shader.
		var pane: MeshInstance3D = MeshInstance3D.new()
		pane.mesh = QuadMesh.new()
		pane.mesh.size = Vector2(480.0 / 1536 * .773, 312.0 / 568 * .284)
		pane.name = "opticsPane%d" % i
		pane.position = Vector3((i - 1) * .773 / 3, .01, .00035)
		pane.layers = 0
		pane.visible = false
		screenPlane.add_child(pane)
	cabinMaterial = material("cabin", {&"occlusion": load("res://assets/textures/cabin_ao.png"), &"detail": detail, &"screen": Projection(screen)})
	depthMaterial = material("depth", {}, -100)
	depthMaterial.next_pass = cabinMaterial
	inkMaterial = material("ink", {&"atlas": load("res://assets/textures/labels.png")}, -1)
	screensMaterial = material("screens", {&"faces": load("res://assets/textures/gauge_faces.png"),
		&"alerts": gauges.annunciators.get_texture(), &"readout": gauges.readout.get_texture()})
	watchMaterial = material("screens", {&"wrist": true})
	var dirt: Dictionary = {&"detail": detail, &"screen": Projection(screen)}
	plexi = material("glass", dirt.merged({&"wear": 1.0, &"front": panel.front.get_texture(), &"deep": panel.deep.get_texture()}), 1)
	# A film over black shows more when it is blended in linear light.
	var film: float = .055 if RenderingServer.get_current_rendering_method() == "gl_compatibility" else .012
	gaugeGlass = material("glass", {&"tint": Vector4(.49, .77, .86, film)}, 3)
	rain = material("rain", {}, 2)
	var mesh: Callable = func(key: String) -> Mesh: return (baked.get_node(key) as MeshInstance3D).mesh
	for row: Array in [["body", depthMaterial], ["crew", depthMaterial], ["ink", inkMaterial], ["screens", screensMaterial],
			["watch", watchMaterial], ["gaugeGlass", gaugeGlass], ["plexi", plexi], ["canopyWater", rain]]:
		show3d(row[0], mesh.call(row[0]), row[1])
	for key: String in ["hudPane", "hudImage"]:
		hud.meshes[key] = mesh.call(key)

func buildPicks(model: Dictionary, registry: Dictionary) -> void:
	var panels: Dictionary = {}
	for o: Dictionary in registry.controls:
		panels[o.pick] = o.get("area", "Stick" if o.kind == "Grip" else o.node)
	var areas: Dictionary = {}
	for o: Dictionary in registry.inspectionAreas:
		areas[o.node] = {"height": o.height, "depth": o.depth, "width": o.get("width", 0.0)}
		# The rows with a size are the click boxes of panels. Their parent, the panel itself, is the next row.
		if model[o.node].get("size") != null:
			var at: Array = anchor(model, o.node)
			var area: Dictionary = areas[o.node].merged({"transform": at[1], "part": at[0]})
			areas[o.node].panel = area
			var box: Vector3 = Vector3(o.width, o.height, .002)
			inspectionAreas.append({"focusOnly": true, "node": self, "transform": at[1] * local(model[o.node]), "box": AABB(-box / 2, box), "inspection": area})
	for o: Dictionary in registry.clickable:
		if not o.has("k"):
			clickable.append({"k": "", "label": "", "screen": true, "size": Vector3(.773, .284, 0)})
			continue
		var at: Array = anchor(model, o.node)
		var entry: Dictionary = {"k": o.k, "label": o.label, "size": Vector3(o.size[0], o.size[1], o.size[2]), "part": at[0], "rel": at[1] * local(model[o.node])}
		entry.half = entry.size / 2
		# The panel that a closer look at this control shows.
		var panelKey: String = panels.get(o.node, "dash")
		var own: Array = anchor(model, panelKey)
		entry.area = areas[panelKey].merged({"part": own[0], "rel": own[1] * local(model[panelKey])})
		if index.has(panelKey):
			# The throttle and the stick are shown from above: level with their base, the seat and the arm are in the way.
			entry.area.merge({"part": index[panelKey], "rel": Transform3D(Basis(Vector3.RIGHT, -1), Vector3(0, .13, 0))}, true)
		clickable.append(entry)
	clickable.append_array(inspectionAreas)

# Pose of a click target in pilot space.
func poseOf(entry: Dictionary) -> Transform3D:
	if entry.has("screen"):
		return screenPlane.transform
	return entry.rel if entry.part == 0 else poses[entry.part] * entry.rel

# What lies under a ray, given in world space. The display returns its keys, or only {screen, uv, point} between them.
func pick(from: Vector3, dir: Vector3) -> Dictionary:
	var inv: Transform3D = global_transform.affine_inverse()
	var start: Vector3 = inv * from
	var ray: Vector3 = inv.basis * dir
	var best: float = INF
	var found: Dictionary = {}
	for entry: Dictionary in clickable:
		if entry.has("focusOnly"):
			break
		if entry.has("screen"):
			continue
		var t: Transform3D = entry.rel if entry.part == 0 else poses[entry.part] * entry.rel
		# Almost every target is far from the ray: compare with the sphere around it first.
		var to: Vector3 = t.origin - start
		var along: float = to.dot(ray)
		var half: Vector3 = entry.half
		if along < 0 or to.length_squared() - along * along > half.length_squared():
			continue
		var o: Vector3 = -to * t.basis
		var d: Vector3 = ray * t.basis
		var near: float = 0
		var far: float = best
		for i: int in 3:
			if absf(d[i]) < 1e-9:
				if absf(o[i]) > half[i]:
					far = -1
				continue
			var a: float = (-half[i] - o[i]) / d[i]
			var b: float = (half[i] - o[i]) / d[i]
			near = maxf(near, minf(a, b))
			far = minf(far, maxf(a, b))
		if near <= far and near < best:
			best = near
			found = entry
	var screen: Transform3D = screenPlane.transform
	var slope: float = ray.dot(screen.basis.z)
	if slope < -1e-7:
		var depth: float = (screen.origin - start).dot(screen.basis.z) / slope
		var at: Vector3 = (start + ray * depth - screen.origin) * screen.basis
		var uv: Vector2 = Vector2(at.x / .773 + .5, at.y / .284 + .5)
		if depth > 0 and depth < best and uv.x >= 0 and uv.x < 1 and uv.y >= 0 and uv.y <= 1:
			return pickScreen(uv, from + dir * depth, depth)
	if found.is_empty():
		return {}
	var hit: Dictionary = {"k": found.k, "label": found.label, "object": found, "point": from + dir * best, "depth": best}
	if found.has("area"):
		var area: Dictionary = found.area
		hit.inspection = {"height": area.height, "width": area.width, "depth": area.depth,
			"transform": area.rel.translated(poses[area.part].origin)}
	return hit

func pickScreen(uv: Vector2, point: Vector3, depth: float) -> Dictionary:
	var hit: Dictionary = {"screen": true, "uv": uv, "point": point, "depth": depth}
	var i: int = mini(2, floori(uv.x * 3))
	var a: float = uv.x * 1536 - i * 512
	var zone: Dictionary = panel.pickPane(i, a, (1 - uv.y) * 568)
	if not zone.is_empty():
		hit.merge({"k": zone.k, "label": zone.label, "touch": true, "panel": i, "ratio": Lib.clamp01((a - zone.x) / zone.w)})
	return hit

func find(k: String) -> Dictionary:
	for entry: Dictionary in clickable:
		if entry.get("k", "") == k:
			return entry
	return {}

# Pilot space to camera. Game.eye is exact, the world transforms are rounded to a fraction of a millimetre.
func updateView() -> void:
	eye = Game.eye
	var head: Transform3D = Transform3D(Basis.from_euler(Vector3(-.259, 0, 0)), eye)
	var camera: Camera3D = get_viewport().get_camera_3d() if is_inside_tree() else null
	if camera != null:
		var seen: Transform3D = global_transform.affine_inverse() * camera.global_transform
		head.basis = seen.basis.orthonormalized()
		if camera != Game.camera or seen.origin.distance_to(eye) > .02:
			eye = seen.origin
			head.origin = eye
	view = head.affine_inverse()
	RenderingServer.global_shader_parameter_set(&"cabin_view", Projection(view))

# Whether a rectangle can be on the screen: not all four corners beyond the same edge.
func inView(at: Transform3D, half: Vector2) -> bool:
	var camera: Camera3D = Game.camera
	if not is_instance_valid(camera):
		return true
	var up: float = tan(deg_to_rad(camera.fov) / 2)
	var side: float = up * Game.aspect()
	var out: Array[int] = [0, 0, 0, 0, 0]
	var t: Transform3D = view * at
	for corner: Vector2 in [half, -half, Vector2(half.x, -half.y), Vector2(-half.x, half.y)]:
		var p: Vector3 = t * Vector3(corner.x, corner.y, 0)
		out[0] += int(p.x > -p.z * side)
		out[1] += int(p.x < p.z * side)
		out[2] += int(p.y > -p.z * up)
		out[3] += int(p.y < p.z * up)
		out[4] += int(p.z > 0)
	return not out.has(4)

func update(dt: float) -> void:
	var since: int = Time.get_ticks_usec()
	updateView()
	setPose(index.bow, rels[index.bow] * Transform3D(Basis(Vector3.RIGHT, -.993 * s.canopy), Vector3(0, -.162, -1.19)))
	hud.pose3d()
	var test: bool = s.live and s.test > s.time
	deck.update(dt, test)
	crewRig.pose()
	lighting.update(dt)
	gauges.buildAnnunciators(test)
	gauges.buildSideDecks()
	mfd.updateDisplays()
	if moved:
		upload()
	hud.refresh()
	keepLayers()
	updateUsec = Time.get_ticks_usec() - since

func upload() -> void:
	moved = false
	cabinMaterial.set_shader_parameter(&"parts", rows)
	inkMaterial.set_shader_parameter(&"parts", rows)
	depthMaterial.set_shader_parameter(&"parts", rows)
	var bow: Projection = Projection(poses[index.bow])
	plexi.set_shader_parameter(&"pose", bow)
	rain.set_shader_parameter(&"pose", bow)

# Optics moves everything under the aircraft to its own layer, and its camera must not see the cabin.
func keepLayers() -> void:
	if meshes.body.layers != cabinLayer:
		for node: MeshInstance3D in meshes.values():
			node.layers = cabinLayer
	if is_instance_valid(Optics.cameraEO):
		Optics.cameraEO.cull_mask &= ~cabinLayer
