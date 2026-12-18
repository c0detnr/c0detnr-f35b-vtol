extends Node3D
# The outside world: landscape streaming, sea, sky, traffic, clouds, snowfall and wing vapour.

const Rig = preload("environment.gd")
const Clouds = preload("clouds.gd")
const Traffic = preload("traffic.gd")
const Vapour = preload("vapour.gd")
const Fx = preload("res://src/fx/fx.gd")
const LAND: int = 0
const BUILT: int = 1
const uploadBytes: int = 240000
const flakeBox: float = 44.0

class Patch:
	var tag: String
	var kind: String
	var level: int
	var x: float
	var z: float
	var meshes: Array[RID] = []
	var parts: Array[RID] = []
	var kinds: PackedInt32Array = []
	var depths: Array[RID] = []
	var groves: Dictionary = {}

	func free_all() -> void:
		for rid: RID in parts + depths + meshes:
			RenderingServer.free_rid(rid)
		for key: Vector2i in groves:
			groves[key].free_all()
		parts.clear()
		depths.clear()
		meshes.clear()
		groves.clear()

class Grove:
	var mesh: RID
	var view: RID
	var trees: PackedFloat32Array
	var near: bool = false

	func free_all() -> void:
		RenderingServer.free_rid(view)
		RenderingServer.free_rid(mesh)

var environment: Rig = Rig.new()
var clouds: Clouds = Clouds.new()
var traffic: Traffic = Traffic.new()
var vapour: Vapour = Vapour.new()
var patches: Dictionary[String, Patch] = {}
var wanted: Dictionary[String, Dictionary] = {}
var _scenery: AstraScenery = AstraScenery.new()
var _jobs: Dictionary[String, Dictionary] = {}
var _done: Array[Dictionary] = []
var _lock: Mutex = Mutex.new()
var _fades: Dictionary[String, Dictionary] = {}
var _lastKey: String = ""
var _materials: Array[ShaderMaterial] = []
var _fading: ShaderMaterial = ShaderMaterial.new()
var _depth: ShaderMaterial = ShaderMaterial.new()
var _treeMaterial: ShaderMaterial = ShaderMaterial.new()
var _treeNear: ArrayMesh
var _treeFar: ArrayMesh
var _treeEye: Vector3 = Vector3(INF, 0, 0)
var _snow: MeshInstance3D = MeshInstance3D.new()
var _snowMaterial: ShaderMaterial = ShaderMaterial.new()
var _warm: Array[RID] = []
var _warmFrames: int = 0
var _snowAmount: float = 0.0
var _markers: Dictionary = {}
var _papi: MultiMeshInstance3D
var _papiWhite := -1

func setup() -> void:
	if &"world" in Game:
		Game.set(&"world", self)
	_scenery.seed = Geo.SEED
	clouds.scenery = _scenery
	traffic.scenery = _scenery
	var noise: Texture2D = preload("res://assets/textures/noise.png")
	var sea: Texture2D = preload("res://assets/textures/sea.png")
	for shader: Shader in [preload("land.gdshader"), preload("built.gdshader"), preload("river.gdshader"), preload("lava.gdshader"), preload("ocean.gdshader")]:
		var material: ShaderMaterial = ShaderMaterial.new()
		material.shader = shader
		_materials.append(material)
	_fading.shader = preload("built_fading.gdshader")
	_depth.shader = preload("built_depth.gdshader")
	_depth.render_priority = -1
	for material: ShaderMaterial in _materials + [_fading]:
		material.set_shader_parameter(&"noise_map", noise)
		material.set_shader_parameter(&"sea_map", sea)
	_materials[LAND].set_shader_parameter(&"ground_map", preload("res://assets/textures/ground.png"))
	_treeMaterial.shader = preload("tree.gdshader")
	_treeNear = _treeMesh([0, .16, .161, .40, .401, .64, .641, .82, 1], 7)
	_treeFar = _treeMesh([0, .30, .62, 1], 5)
	for node: Node3D in [environment, clouds, traffic, vapour]:
		add_child(node)
	_ocean()
	_snowfall()
	# Only one runway end can be in the approach sector at a time.
	var lamps := Fx.quads(0)
	lamps.use_colors = true
	lamps.instance_count = 4
	for i: int in 4:
		lamps.set_instance_transform(i, Transform3D(Basis.IDENTITY, Vector3(-9 * i, 0, 0)))
	_papi = Fx.cloud(self, lamps, Fx.material("res://src/fx/glare.gdshader",
		{&"size": 4.0, &"least": 8.0, &"day": 1.0, &"signal_lamp": true}, 10), 32)
	Frame.shifted.connect(_shifted)

func _exit_tree() -> void:
	_endPreview()
	for id: String in _jobs:
		if _jobs[id].task != -1:
			WorkerThreadPool.wait_for_task_completion(_jobs[id].task)
		if _jobs[id].patch:
			_jobs[id].patch.free_all()
	_jobs.clear()
	for id: String in _fades:
		_fades[id].old.free_all()
	for id: String in patches:
		patches[id].free_all()
	_fades.clear()
	patches.clear()

func _preview(base: RID, material: ShaderMaterial = null) -> void:
	var view: RID = RenderingServer.instance_create2(base, _scenario())
	RenderingServer.instance_set_extra_visibility_margin(view, 16384)
	if material:
		RenderingServer.instance_geometry_set_material_override(view, material.get_rid())
	_warm.append(view)

func _endPreview() -> void:
	for view: RID in _warm:
		RenderingServer.free_rid(view)
	_warm.clear()

func ready() -> bool:
	# After a jump the landscape of the old place must not count.
	_stream()
	for id: String in wanted:
		if not patches.has(id) or patches[id].tag != wanted[id].tag:
			return false
	return _warm.is_empty()

func _ocean() -> void:
	var points: PackedVector3Array = []
	var index: PackedInt32Array = []
	var rings: Array[float] = [0, 400, 4000, 40000, 900000]
	for r: float in rings:
		for k: int in 32:
			points.append(Vector3(cos(TAU * k / 32) * r, 0, sin(TAU * k / 32) * r))
	for r: int in rings.size() - 1:
		for k: int in 32:
			var a: int = r * 32 + k
			var b: int = r * 32 + (k + 1) % 32
			index.append_array([a, b, b + 32, a, b + 32, a + 32])
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = points
	arrays[Mesh.ARRAY_INDEX] = index
	var mesh: ArrayMesh = ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	var view: MeshInstance3D = MeshInstance3D.new()
	view.mesh = mesh
	view.material_override = _materials[4]
	view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	view.ignore_occlusion_culling = true
	# Opaque objects draw from near to far. The sea belongs behind everything else.
	view.sorting_offset = -1e6
	view.custom_aabb = AABB(Vector3(-1e6, -1e6, -1e6), Vector3(2e6, 2e6, 2e6))
	add_child(view)

func _treeMesh(heights: Array, sides: int) -> ArrayMesh:
	var points: PackedVector3Array = []
	var uv: PackedVector2Array = []
	var index: PackedInt32Array = []
	for j: int in heights.size():
		# Pairs of rings at nearly one height make the skirts of a pine.
		var skirt: bool = j > 0 and j < heights.size() - 1 and heights.size() > 5 and j % 2 == 1
		for k: int in sides:
			var a: float = TAU * (k + .5 * (j % 2)) / sides
			points.append(Vector3(cos(a), heights[j], sin(a)))
			uv.append(Vector2(1 if skirt else 0, heights[j]))
	for j: int in heights.size() - 1:
		for k: int in sides:
			var a: int = j * sides + k
			var b: int = j * sides + (k + 1) % sides
			index.append_array([a, b, a + sides, b, b + sides, a + sides])
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = points
	arrays[Mesh.ARRAY_TEX_UV] = uv
	arrays[Mesh.ARRAY_INDEX] = index
	var mesh: ArrayMesh = ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	mesh.surface_set_material(0, _treeMaterial)
	return mesh

# Landscape streaming

func _work(job: Dictionary) -> void:
	job.out = _scenery.build(job)
	_lock.lock()
	_done.append(job)
	_lock.unlock()

func _pump() -> void:
	# Two at a time, so a slow landscape never holds back the city ahead.
	for id: String in wanted:
		if _jobs.size() >= 2:
			return
		var job: Dictionary = wanted[id]
		if _jobs.has(id) or patches.has(id) and patches[id].tag == job.tag:
			continue
		_jobs[id] = job
		job.sent = Time.get_ticks_msec()
		job.next = 0
		job.patch = null
		job.task = WorkerThreadPool.add_task(_work.bind(job), false, "Landscape " + id)

func _scenario() -> RID:
	return get_world_3d().scenario

# Uploads finished chunks a few parts at a time. A patch appears only once it is complete.
func _collect(everything: bool) -> void:
	_lock.lock()
	var waiting: bool = not _done.is_empty()
	var job: Dictionary = _done[0] if waiting else {}
	_lock.unlock()
	if not waiting:
		return
	var id: String = job.id
	if job.task != -1:
		WorkerThreadPool.wait_for_task_completion(job.task)
		job.task = -1
	var stale: bool = not wanted.has(id) or wanted[id].tag != job.tag
	var patch: Patch = job.patch
	if not stale:
		if not patch:
			patch = Patch.new()
			patch.tag = job.tag
			patch.kind = job.kind
			patch.level = job.level
			patch.x = job.x
			patch.z = job.z
			job.patch = patch
		var budget: int = 1 << 40 if everything else uploadBytes
		var parts: Array = job.out.parts
		while budget > 0 and job.next < parts.size():
			budget -= _upload(patch, parts[job.next])
			job.next += 1
		if job.next < parts.size():
			return
		if not _plant(patch, patches.get(id), job.out.trees, 1 << 30 if everything else 6):
			return
	_lock.lock()
	_done.pop_front()
	_lock.unlock()
	_jobs.erase(id)
	if stale:
		if patch:
			patch.free_all()
	else:
		Perf.loaded(Time.get_ticks_msec() - job.sent)
		_show(id, patch)
	job.out = {}
	_pump()

func _upload(patch: Patch, part: Dictionary) -> int:
	var surface: Dictionary = part.surface
	var kind: int = part.kind
	var mesh: RID = RenderingServer.mesh_create()
	RenderingServer.mesh_add_surface(mesh, surface)
	RenderingServer.mesh_surface_set_material(mesh, 0, _materials[kind].get_rid())
	var view: RID = RenderingServer.instance_create2(mesh, _scenario())
	RenderingServer.instance_set_visible(view, false)
	RenderingServer.instance_set_transform(view, Transform3D(Basis.IDENTITY, Frame.at(patch.x, 0, patch.z)))
	var casts: bool = kind == BUILT or kind == LAND and part.ring < 2
	RenderingServer.instance_geometry_set_cast_shadows_setting(view,
		RenderingServer.SHADOW_CASTING_SETTING_ON if casts else RenderingServer.SHADOW_CASTING_SETTING_OFF)
	if kind == BUILT and _warm.is_empty() and not patches.has("terrain"):
		# These shaders appear later in flight. Their pipelines compile now, behind the loading screen.
		for material: ShaderMaterial in [_fading, _depth, _materials[2], _materials[3]]:
			_preview(mesh, material)
	patch.meshes.append(mesh)
	patch.parts.append(view)
	if kind == BUILT and patch.kind == "city" and patch.level == 2:
		var depth: RID = RenderingServer.instance_create2(mesh, _scenario())
		RenderingServer.instance_set_visible(depth, false)
		RenderingServer.instance_set_transform(depth, Transform3D(Basis.IDENTITY, Frame.at(patch.x, 0, patch.z)))
		RenderingServer.instance_geometry_set_material_override(depth, _depth.get_rid())
		RenderingServer.instance_geometry_set_cast_shadows_setting(depth, RenderingServer.SHADOW_CASTING_SETTING_OFF)
		patch.depths.append(depth)
	patch.kinds.append(kind)
	return surface.vertex_data.size() + surface.attribute_data.size() + surface.index_data.size()

# Trees stand in fixed tiles of the world, so tiles that stay in range move over from the old patch.
func _plant(patch: Patch, old: Patch, trees: Dictionary, limit: int) -> bool:
	for key: Vector2i in trees:
		if patch.groves.has(key):
			continue
		var buffer: PackedFloat32Array = trees[key]
		if old and old.groves.has(key) and old.groves[key].trees.size() == buffer.size():
			continue
		if limit <= 0:
			return false
		limit -= 1
		var grove: Grove = Grove.new()
		grove.trees = buffer
		grove.mesh = _forest(buffer, _treeFar)
		grove.view = RenderingServer.instance_create2(grove.mesh, _scenario())
		RenderingServer.instance_set_visible(grove.view, false)
		RenderingServer.instance_set_transform(grove.view, Transform3D(Basis.IDENTITY, Frame.at(key.x * 1024, 0, key.y * 1024)))
		RenderingServer.instance_geometry_set_cast_shadows_setting(grove.view, RenderingServer.SHADOW_CASTING_SETTING_OFF)
		patch.groves[key] = grove
		if not _warm.is_empty():
			_preview(grove.mesh)
	if old:
		for key: Vector2i in trees:
			if not patch.groves.has(key):
				patch.groves[key] = old.groves[key]
				old.groves.erase(key)
	return true

func _forest(buffer: PackedFloat32Array, tree: ArrayMesh) -> RID:
	var forest: RID = RenderingServer.multimesh_create()
	RenderingServer.multimesh_allocate_data(forest, buffer.size() / 16, RenderingServer.MULTIMESH_TRANSFORM_3D, true)
	RenderingServer.multimesh_set_mesh(forest, tree.get_rid())
	RenderingServer.multimesh_set_buffer(forest, buffer)
	return forest

func _visible(patch: Patch, on: bool) -> void:
	for view: RID in patch.parts:
		RenderingServer.instance_set_visible(view, on)
	for key: Vector2i in patch.groves:
		RenderingServer.instance_set_visible(patch.groves[key].view, on)

func _show(id: String, patch: Patch) -> void:
	_finishFade(id)
	var old: Patch = patches.get(id)
	patches[id] = patch
	_visible(patch, true)
	_treeEye.x = INF
	if not old:
		return
	if patch.kind == "city":
		for key: Vector2i in old.groves:
			old.groves[key].free_all()
		old.groves.clear()
		_fades[id] = {"old": old, "next": patch, "start": Time.get_ticks_msec()}
		_setFade(old, 1)
		_setFade(patch, 0)
	else:
		old.free_all()

func _setFade(patch: Patch, value: float) -> void:
	for k: int in patch.parts.size():
		if patch.kinds[k] == BUILT:
			RenderingServer.instance_geometry_set_material_override(patch.parts[k], RID() if value == 1 else _fading.get_rid())
			RenderingServer.instance_geometry_set_shader_parameter(patch.parts[k], &"fade", value)

func _finishFade(id: String) -> void:
	if _fades.has(id):
		_fades[id].old.free_all()
		_setFade(_fades[id].next, 1)
		_fades.erase(id)

func _drop(id: String) -> void:
	_finishFade(id)
	patches[id].free_all()
	patches.erase(id)

func _shifted(_dx: float, _dz: float) -> void:
	var all: Array = patches.values()
	for id: String in _fades:
		all.append(_fades[id].old)
	for id: String in _jobs:
		if _jobs[id].patch:
			all.append(_jobs[id].patch)
	for patch: Patch in all:
		var at: Transform3D = Transform3D(Basis.IDENTITY, Frame.at(patch.x, 0, patch.z))
		for view: RID in patch.parts + patch.depths:
			RenderingServer.instance_set_transform(view, at)
		for key: Vector2i in patch.groves:
			RenderingServer.instance_set_transform(patch.groves[key].view, Transform3D(Basis.IDENTITY, Frame.at(key.x * 1024, 0, key.y * 1024)))
	_treeEye.x = INF

func _snap(a: float) -> float:
	return snappedf(a, 1024)

func _stream() -> void:
	var s: FlightState = Sim.s
	for id: String in _fades.keys():
		var t: float = (Time.get_ticks_msec() - _fades[id].start) / 400.0
		if t >= 1:
			_finishFade(id)
		else:
			_setFade(_fades[id].old, t - 1)
			_setFade(_fades[id].next, t)
	# MED and HIGH share geometry. A resolution change must never flush it.
	var quality: int = mini(s.quality, 1)
	var vx: float = s.velocity64.x
	var vz: float = s.velocity64.z
	var x: float = _snap(s.x + clampf(vx * 3, -1536, 1536))
	var z: float = _snap(s.z + clampf(vz * 3, -1536, 1536))
	var height: int = floori(s.y / 1000)
	var forwardX: float = _snap(vx * 8)
	var forwardZ: float = _snap(vz * 8)
	var dense: bool = Perf.denseTraffic
	var key: String = str(x, "/", z, "/", height, "/", quality, "/", forwardX, "/", forwardZ, "/", dense)
	if key == _lastKey:
		return
	_lastKey = key
	var list: Array[Dictionary] = []
	var enqueue: Callable = func(kind: String, a: float, b: float, level: int, priority: float, i: int = 0, j: int = 0, detail: int = quality) -> void:
		list.append({"kind": kind, "x": a, "z": b, "level": level, "priority": priority, "quality": detail, "i": i, "j": j,
			"id": "city/%d/%d" % [i, j] if kind == "city" else kind, "tag": "%d/%d/%d/%d" % [a, b, level, detail]})
	var reach: float = minf(255000, (28000 if quality == 0 else 46000) + (height + 1) * 10000)
	enqueue.call("terrain", x, z, ceili(log((reach + 4000) / (4096 if quality else 3072)) / log(2)), -1)
	if height < 3:
		enqueue.call("trees", x, z, 0, 11000, 0, 0, quality if dense else 0)
	if height < 7:
		enqueue.call("places", x, z, 0, 9000)
	var here: Dictionary = Geo.nearest(x, z)
	for j: int in range(here.j - 2, here.j + 3):
		for i: int in range(here.i - 2, here.i + 3):
			var t: Dictionary = Geo.city(i, j)
			var dist: float = minf(Lib.hypot(t.x - x, t.z - z), Lib.hypot(t.x - x - 12800, t.z - z + 11264))
			if dist > minf(83000, reach) + 5000 + Lib.hypot(forwardX, forwardZ):
				continue
			var ahead: float = minf(Lib.hypot(t.x - x - forwardX, t.z - z - forwardZ),
				Lib.hypot(t.x - x - forwardX - 12800, t.z - z - forwardZ + 11264))
			# Upgrade along the flight path. Delay downgrades near a boundary.
			var id: String = "city/%d/%d" % [i, j]
			var previous: int = patches[id].level if patches.has(id) else -1
			var distance: float = maxf(minf(dist, ahead), height * 1400) - (900 if previous > 0 else 0)
			var near: float = (6800 if quality else 4300) + (-900 if previous == 1 else 0)
			enqueue.call("city", t.x, t.z, 2 if distance < near else (1 if distance < 18500 else 0), minf(dist, ahead), i, j)
	list.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.priority < b.priority)
	wanted.clear()
	for job: Dictionary in list:
		wanted[job.id] = job
	for id: String in patches.keys():
		if not wanted.has(id):
			_drop(id)
	_pump()

# Nearby tiles show full trees and cast shadows, the others simple cones.
func _thinTrees(eye: Vector3) -> void:
	if eye.distance_squared_to(_treeEye) < 120 * 120:
		return
	_treeEye = eye
	var limit: float = [500.0, 1000.0, 1500.0][Sim.s.quality]
	for id: String in patches:
		var groves: Dictionary = patches[id].groves
		for key: Vector2i in groves:
			var corner: Vector3 = Frame.at(key.x * 1024, 0, key.y * 1024)
			var off: Vector2 = Vector2(maxf(maxf(corner.x - eye.x, eye.x - corner.x - 1024), 0), maxf(maxf(corner.z - eye.z, eye.z - corner.z - 1024), 0))
			var near: bool = Vector3(off.x, maxf(0, eye.y - 900), off.y).length() < limit - 500
			var grove: Grove = groves[key]
			if near != grove.near:
				grove.near = near
				# Changing the mesh of a filled multimesh reads its buffer back from the GPU, which stalls the frame.
				var before: RID = grove.mesh
				grove.mesh = _forest(grove.trees, _treeNear if near else _treeFar)
				RenderingServer.instance_set_base(grove.view, grove.mesh)
				RenderingServer.free_rid(before)
				RenderingServer.instance_geometry_set_cast_shadows_setting(grove.view,
					RenderingServer.SHADOW_CASTING_SETTING_ON if near else RenderingServer.SHADOW_CASTING_SETTING_OFF)

# Snow falls around the camera in cold regions. The flakes wrap inside a fixed box.
func _snowfall() -> void:
	var points: PackedVector3Array = []
	var uv: PackedVector2Array = []
	var index: PackedInt32Array = []
	for k: int in 2600:
		var p: Vector3 = Vector3(Geo.hash(k * 3, 5, 9), Geo.hash(k * 3 + 1, 5, 9), Geo.hash(k * 3 + 2, 5, 9)) * flakeBox
		for corner: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, 1)]:
			points.append(p)
			uv.append(corner)
		index.append_array([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3])
	_particles(_snow, _snowMaterial, preload("snow.gdshader"), points, uv, index)

func _particles(view: MeshInstance3D, material: ShaderMaterial, shader: Shader, points: PackedVector3Array, uv: PackedVector2Array, index: PackedInt32Array) -> void:
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = points
	arrays[Mesh.ARRAY_TEX_UV] = uv
	arrays[Mesh.ARRAY_INDEX] = index
	var mesh: ArrayMesh = ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	material.shader = shader
	view.mesh = mesh
	view.material_override = material
	view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	view.custom_aabb = AABB(Vector3(-60, -60, -60), Vector3(120, 120, 120))
	view.visible = false
	add_child(view)

func _snowing(eye: Vector3) -> void:
	# Only truly cold regions have a snow line near sea level. Mountain tops alone stay clear.
	var s: FlightState = Sim.s
	var cold: float = Geo.smooth(500, 0, Geo.snowline(s.x, s.z)) * Geo.smooth(3400, 2200, s.y)
	_snowAmount += (cold - _snowAmount) * .02
	_snow.visible = _snowAmount > .02 and s.quality > 0
	if _snow.visible:
		_snow.position = eye
		_snowMaterial.set_shader_parameter(&"amount", _snowAmount * .9)
		_snowMaterial.set_shader_parameter(&"drift", Vector3(fposmod(eye.x + Frame.ox - s.time * 2.2, flakeBox),
			fposmod(eye.y + s.time * 3.4, flakeBox), fposmod(eye.z + Frame.oz - s.time * 1.3, flakeBox)))
	environment.reach /= 1 + _snowAmount * .5

func _wash() -> void:
	var s: FlightState = Sim.s
	var at: Vector3 = Frame.at(s.x, s.y, s.z)
	var wash: Vector4 = Vector4(at.x, at.z, 0, s.vector * s.thrust * Lib.clamp01(1 - s.y / 32))
	for k: int in [LAND, 4]:
		_materials[k].set_shader_parameter(&"wash", wash)

func _approachLights(eye: Vector3) -> void:
	_papi.visible = false
	for field: Dictionary in Geo.airfields:
		if not patches.has(field.id):
			continue
		var center := Frame.at(field.x, field.y + 0.8, field.z)
		var offset := eye - center
		var along := absf(offset.z) - (Geo.RUNWAY_LENGTH / 2 - 300)
		if along <= 0 or along > minf(environment.reach, 8000) or absf(offset.x) > along * 0.2 + Geo.RUNWAY_WIDTH / 2:
			continue
		var angle := rad_to_deg(atan2(offset.y, along))
		if angle < 0 or angle > 10:
			continue
		var side := signf(offset.z)
		_papi.position = center + Vector3(-side * (Geo.RUNWAY_WIDTH / 2 + 15), 0, side * (Geo.RUNWAY_LENGTH / 2 - 300))
		_papi.rotation.y = PI if side < 0 else 0.0
		# The two inner lamps show red on the three-degree glide path.
		var white := clampi(floori((angle - 2.5) * 3) + 1, 0, 4)
		if white != _papiWhite:
			_papiWhite = white
			for i: int in 4:
				var red := i < 4 - white
				_papi.multimesh.set_instance_color(i, Color(1, 0.01, 0.0) if red else Color(1, 0.98, 0.91))
		_papi.visible = true
		return

func update(dt: float) -> void:
	var s: FlightState = Sim.s
	var camera: Camera3D = get_viewport().get_camera_3d()
	var eye: Vector3 = camera.global_position if camera else Frame.at(s.x, s.y, s.z)
	var first: bool = not patches.has("terrain")
	_stream()
	_collect(first)
	if not _warm.is_empty() and not first:
		_warmFrames += 1
		if _warmFrames > 3:
			_endPreview()
	var sight: float = minf(255000, (28000 if s.quality == 0 else 46000) + maxf(0, s.y) * 10)
	environment.reach = sight / (1 + Weather.wet * 3.7)
	_approachLights(eye)
	# Entire districts beyond the fog contribute no visible detail in rain.
	for id: String in patches:
		var patch: Patch = patches[id]
		if patch.kind == "city":
			var near: bool = Lib.hypot(patch.x - s.x, patch.z - s.z) < environment.reach + 22000
			_visible(patch, near)
			for view: RID in patch.depths:
				RenderingServer.instance_set_visible(view, near and not _fades.has(id))
	_thinTrees(eye)
	traffic.update(Weather.dark > .22)
	clouds.update(eye)
	environment.haze = clouds.inside * 3.7
	_snowing(eye)
	_wash()
	vapour.update(eye)
	environment.update(dt)

# Landing pads

func pads(t: Dictionary) -> Array:
	var list: Array = []
	for k: int in 3:
		var cell: Vector2i = [Vector2i(0, 6), Vector2i(-4, 2), Vector2i(5, -4)][k]
		var b: Dictionary = Geo.lot(t, cell.x, cell.y)
		list.append({"id": "H%d" % (k + 1), "x": t.x + b.x, "z": t.z + b.z, "y": 12 + b.h})
	if t.coast:
		var p: Dictionary = Geo.harbour(t).pad
		list.append({"id": "H4", "x": t.x + p.x, "z": t.z + p.z, "y": p.y})
	return list

func padsFor(t: Dictionary) -> Array:
	if not _markers.has(t.key):
		_markers[t.key] = pads(t)
	return _markers[t.key]

func padNear(x: float, z: float) -> Variant:
	var nearest: Variant = null
	var limit: float = 610
	for p: Dictionary in padsFor(Geo.nearest(x, z)):
		var distance: float = Lib.hypot(x - p.x, z - p.z)
		if distance < limit:
			nearest = p.merged({"distance": distance})
			limit = distance
	return nearest

func start(mode: String = "road") -> void:
	Flight.start(Sim.s, mode)
