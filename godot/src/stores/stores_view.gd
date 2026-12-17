extends Node3D
# Bay, launchers and every store in flight. src/stores/stores.gd decides what happens, this draws it.

const Exported = preload("res://assets/models/exported.gd")
const Fx = preload("res://src/fx/fx.gd")
const Blast = preload("res://src/fx/blast.gd")
const CAPACITY: int = 28
const INSTANCES: int = 240
const lampColour: Color = Color(.546, .776, 1)
const lights: Array[int] = [0, 5, 5, 5, 0, 4, 5, 48]

var root: Node3D
var carriage: Node3D
var shutter: Node3D
var doors: Array[Node3D] = []
var batches: Array[MultiMesh] = [null]
var views: Array[MultiMeshInstance3D] = [null]
var counts: PackedInt32Array = PackedInt32Array([0, 0, 0, 0, 0, 0, 0, 0])
var slots: Array[Dictionary] = []
var light: OmniLight3D
var blast: Blast

func setup() -> void:
	if root != null:
		return
	var model: Node3D = Exported.model("stores")
	root = model.get_node("stores") as Node3D
	root.owner = null
	model.remove_child(root)
	var airframe: Node3D = Game.airframe as Node3D
	if airframe == null:
		airframe = self
	airframe.add_child(root)
	carriage = root.get_node("carriage") as Node3D
	shutter = root.get_node("shutter") as Node3D
	doors = [root.get_node("door0") as Node3D, root.get_node("door1") as Node3D]
	for i: int in range(1, 8):
		var batch: MultiMesh = MultiMesh.new()
		batch.transform_format = MultiMesh.TRANSFORM_3D
		batch.mesh = (model.get_node("weapons/weapon%d" % i) as MeshInstance3D).mesh
		batch.instance_count = CAPACITY
		batch.visible_instance_count = 0
		batches.append(batch)
		var view: MultiMeshInstance3D = MultiMeshInstance3D.new()
		view.multimesh = batch
		view.custom_aabb = AABB(Vector3.ONE * -6000, Vector3.ONE * 12000)
		view.visible = false
		add_child(view)
		views.append(view)
	model.free()
	var cloud: MultiMesh = Fx.quads(INSTANCES)
	var puffs: Texture2D = load("res://assets/materials/smoke.png")
	for i: int in Stores.pool.size():
		var m: ShaderMaterial = Fx.material("res://src/stores/trail.gdshader", {&"puffs": puffs}, 5)
		slots.append({"m": m, "view": Fx.cloud(self, cloud, m, 450), "start": -1.0, "hit": INF})
	light = Fx.lamp(self, Color.WHITE, 7)
	blast = Blast.new()
	add_child(blast)
	blast.setup()
	Game.set(&"stores_view", self)

func put(id: int, at: Transform3D) -> void:
	if counts[id] < CAPACITY:
		batches[id].set_instance_transform(counts[id], at)
		counts[id] += 1

func flash(at: Vector3, colour: Color, intensity: float) -> void:
	if intensity > light.light_energy:
		light.position = at
		light.light_color = colour
		light.light_energy = intensity

func update(dt: float) -> void:
	var s: FlightState = Sim.s
	var open: float = Stores.open
	shutter.rotation.x = -1.75 * Lib.smooth(Stores.cover)
	root.visible = s.cam
	carriage.visible = open > 0
	carriage.position.y = -.48 * Lib.smooth(Lib.clamp01((open - .61) / .39))
	for d: Node3D in doors:
		d.rotation.z = signf(d.position.x) * Lib.smooth(open) * 1.61
	counts.fill(0)
	light.light_energy = 0
	var body: Transform3D = Transform3D(Basis(s.orientation), Frame.at(s.x, s.y + 2.17 - s.compression, s.z))
	for mount: Dictionary in Stores.mounts:
		if mount.visible and (root.get_parent() as Node3D).visible:
			put(mount.id, body * Transform3D(Basis.from_scale(Vector3.ONE * mount.scale), mount.offset))
	for i: int in slots.size():
		clip(slots[i], Stores.pool[i])
	if open > 0 and s.cam:
		flash(body * Vector3(0, -1.59, -2.38), lampColour, .54 * open)
	for i: int in range(1, 8):
		views[i].visible = counts[i] > 0
		batches[i].visible_instance_count = counts[i]
	light.visible = light.light_energy > .01
	# The simulation stops at a crash, the fire does not.
	blast.update(dt if dt > 0 or Sim.s.crash == null else minf(get_process_delta_time(), .05))

func clip(slot: Dictionary, e: Dictionary) -> void:
	var view: MultiMeshInstance3D = slot.view
	if not e.active:
		view.visible = false
		slot.start = -1.0
		return
	var s: FlightState = Sim.s
	var d: Dictionary = e.def
	var id: int = d.id
	var t: float = s.time - e.start
	var m: ShaderMaterial = slot.m
	var q: Quaternion = e.q
	if slot.start != e.start:
		slot.start = e.start
		slot.hit = INF
		slot.burst = false
		slot.point = Vector3.ZERO
		var inverse: Quaternion = q.inverse()
		var tone: Color = (d.color as Color).srgb_to_linear()
		slot.tone = d.color
		m.set_shader_parameter(&"id", id)
		m.set_shader_parameter(&"side", float(e.side) if e.side else 1.0)
		m.set_shader_parameter(&"drift", inverse * (e.drift as Vector3))
		m.set_shader_parameter(&"down", inverse * Vector3.DOWN)
		m.set_shader_parameter(&"colour", Vector3(tone.r, tone.g, tone.b))
		m.set_shader_parameter(&"flash", d.flash)
		m.set_shader_parameter(&"hit", 1e9)
	var origin: Vector3 = Frame.at(e.origin[0], e.origin[1], e.origin[2])
	var detail: int = s.quality
	var smokes: int = [0, detail + 2, 48 + 48 * detail, 48 + 40 * detail, 0, 0, 54 + 44 * detail, 60 + 60 * detail][id]
	view.visible = id != 4
	if view.visible:
		view.transform = Transform3D(Basis(q), origin)
		m.set_shader_parameter(&"t", t)
		m.set_shader_parameter(&"alpha", 1.0 if id == 7 else float(e.fade))
		m.set_shader_parameter(&"smokes", float(smokes))
		m.set_shader_parameter(&"total", mini(INSTANCES, smokes + lights[id]))
	if id == 7:
		for i: int in 6:
			var age: float = t - .08 * (i >> 1)
			if age >= 0 and age < .27:
				flash(origin + q * Vector3(1.34 if i % 2 else -1.34, .035, 0) + e.drift * (i >> 1) * .08, slot.tone, d.light * pow(Lib.clamp01(1 - age / d.flash), 2) / PI)
		return
	var point: Vector3 = Frame.at(e.point[0], e.point[1], e.point[2])
	if id != 1 and t < slot.hit:
		# Only the picture ends at the ground. The clip itself runs on like the original.
		var floor: float = Sim.deck if Sim.surface(e.point[0], e.point[2]) >= 0 else Sim.contact(e.point[0], e.point[2], e.point[1]).y
		if e.point[1] < floor and e.visible:
			slot.hit = t
			m.set_shader_parameter(&"hit", t)
			blast.fire(e.point[0], floor + .4, e.point[2], Vector3.ZERO, 3.4 if id == 4 else 2.2, true)
	if e.visible and t < slot.hit:
		put(e.batch, Transform3D(Basis(q * Quaternion(Vector3.RIGHT, e.spin)).scaled(Vector3.ONE * e.fade), point))
	var age: float = t
	var at: Vector3 = origin + e.drift * t
	match id:
		4:
			return
		3, 6:
			age = t - (.073 if id == 3 else .12)
			at = point + q * Vector3(0, 0, 1.43 if id == 3 else 1.76)
		5:
			if t > .36:
				if not slot.burst and t < slot.hit:
					slot.burst = true
					blast.fire(e.point[0], e.point[1], e.point[2], e.drift + q * Vector3(0, 0, -27), 1.25, false, t - .36)
				return
	if age >= 0 and t < slot.hit:
		flash(at, slot.tone, d.light * pow(Lib.clamp01(1 - age / d.flash), 2) / PI)
