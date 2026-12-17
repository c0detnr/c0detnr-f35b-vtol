extends Node3D
# The aircraft. This node is the three.js `aircraft` group: its children are the exported parts under their own names.

const Exported = preload("res://assets/models/exported.gd")
const Fx = preload("res://src/fx/fx.gd")
const CREW: Vector3 = Vector3(0, -.75, -1.324)
const NOZZLE: float = .68
const liftPin: Vector3 = Vector3(.5, -.09, -.85)
const detailRange: Array[float] = [17.0 * 17.0, 30.0 * 30.0, 70.0 * 70.0]

var lid: Node3D
var nozzle: Node3D
var knuckle: Node3D
var hatch: Node3D
var fan: Node3D
var cabinDetail: Node3D
var ailerons: Array[Node3D] = []
var rudders: Array[Node3D] = []
var stabilizers: Array[Node3D] = []
var spoilers: Array[Node3D] = []
var undercarriage: Array[Dictionary] = []
var lifts: Array[Dictionary] = []
var flashes: Array[Node3D] = []
var navLights: Array[Node3D] = []
var landingLamp: Node3D
var externalOnly: Array[Node3D] = []
var visibleFromCabin: Array[Node3D] = []
var cockpit_mount: Node3D
var pose: Transform3D # in the scene, also when game.gd moves the parent instead
var burn: float = 0.0
var glow: ShaderMaterial
var tailFlag: StandardMaterial3D
var shadow: MeshInstance3D
var shadowMaterial: StandardMaterial3D
var shine: MeshInstance3D
var beam: SpotLight3D
var glare: MultiMeshInstance3D
var glareMesh: MultiMesh
var glareMaterial: ShaderMaterial

func setup() -> void:
	if lid != null:
		return
	var model: Node3D = Exported.model("aircraft")
	for part: Node in model.get_children():
		part.owner = null
		model.remove_child(part)
		add_child(part)
	model.free()
	lid = at("Canopy")
	nozzle = at("Nozzle")
	knuckle = at("Socket")
	hatch = at("Hatch")
	fan = at("Fan")
	cabinDetail = at("Hull/CabinDetail")
	landingLamp = at("gear0/Leg0/landingLamp")
	for i: int in 2:
		ailerons.append(at("Flap%d" % i))
		rudders.append(at("Rudder%d" % i))
		stabilizers.append(at("Stab%d" % i))
		spoilers.append(at("Brake%d" % i))
		flashes.append(at("flash%d" % i))
		navLights.append(at("navLight%d" % i))
		var tube: Node3D = at("HatchStrut%d" % i)
		lifts.append({"tube": tube, "rod": tube.get_node("HatchStrut%d_rod" % i), "pin": Vector3(-liftPin.x if i == 0 else liftPin.x, liftPin.y, liftPin.z)})
	for i: int in 3:
		var arm: Node3D = at("gear%d/Leg%d" % [i, i])
		undercarriage.append({"o": at("gear%d" % i), "arm": arm, "wheel": arm.get_node("Tyre%d" % i),
			"r": .374 if i else .31, "doors": [at("Door%dL" % i), at("Door%dR" % i)]})
	var lists: Dictionary = Exported.manifest().registries
	for key: String in lists.externalOnly:
		externalOnly.append(at(key))
	for key: String in lists.visibleFromCabin:
		visibleFromCabin.append(at(key))
	paint()
	buildLights()
	cockpit_mount = Node3D.new()
	cockpit_mount.name = "cockpit_mount"
	cockpit_mount.position = Vector3(0, 1.585, -3.89) + CREW
	add_child(cockpit_mount)
	Game.set(&"airframe", self)
	if Game.aircraft == null:
		Game.aircraft = self

func at(path: String) -> Node3D:
	return get_node(path) as Node3D

# Coated skin, shared with the parked aircraft of the ship.
static func skins() -> Dictionary:
	const shader: String = "res://src/aircraft/skin.gdshader"
	var detail: Texture2D = load("res://assets/materials/detail.png")
	var result: Dictionary = {}
	for row: Array in [["paint", "top"], ["sidePaint", "side"], ["bellyPaint", "belly"]]:
		result[row[0]] = Fx.material(shader, {&"map": load("res://assets/textures/%s.png" % row[1]),
			&"relief": load("res://assets/materials/%s_relief.png" % row[1]), &"detail": detail, &"mapped": true})
	result.plain = Fx.material(shader, {&"tint": Color.html("68737a"), &"detail": detail})
	return result

static func dress(root: Node, surfaces: Dictionary) -> void:
	for o: Node in root.find_children("*", "MeshInstance3D", true, false):
		var mesh: Mesh = (o as MeshInstance3D).mesh
		for i: int in mesh.get_surface_count():
			var key: String = mesh.surface_get_material(i).resource_name
			if surfaces.has(key):
				(o as MeshInstance3D).set_surface_override_material(i, surfaces[key])

func paint() -> void:
	var surfaces: Dictionary = skins()
	glow = Fx.material("res://src/aircraft/glow.gdshader")
	surfaces.glow = glow
	var detail: Texture2D = load("res://assets/materials/detail.png")
	var far: ShaderMaterial = Fx.material("res://src/aircraft/canopy_far.gdshader", {&"detail": detail, &"absorb": .5}, 1)
	far.next_pass = Fx.material("res://src/aircraft/canopy.gdshader", {&"detail": detail, &"absorb": .8}, 2)
	surfaces.varnish = far
	for key: String in ["headlight", "navRed", "navGreen"]:
		var lamp: StandardMaterial3D = StandardMaterial3D.new()
		lamp.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		lamp.albedo_color = Color.html({"headlight": "fff3ca", "navRed": "ff4237", "navGreen": "3affa6"}[key])
		lamp.albedo_color = (lamp.albedo_color.srgb_to_linear() * 3).linear_to_srgb()
		surfaces[key] = lamp
	dress(self, surfaces)
	var fin: MeshInstance3D = at("Wings") as MeshInstance3D
	tailFlag = fin.mesh.surface_get_material(fin.mesh.surface_find_by_name("tailFlag"))
	setTailFlag(Stores.tailFlag)
	Stores.tailFlagChanged.connect(setTailFlag)

func setTailFlag(id: String) -> void:
	tailFlag.albedo_texture = load("res://assets/textures/flag_%s.png" % id)

func buildLights() -> void:
	shadowMaterial = StandardMaterial3D.new()
	shadowMaterial.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	shadowMaterial.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	shadowMaterial.albedo_texture = load("res://assets/textures/shadow_blob.png")
	shadow = Fx.flat(self, shadowMaterial, 13, 17)
	shadow.top_level = true
	var pool: StandardMaterial3D = shadowMaterial.duplicate()
	pool.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	pool.albedo_color = Color.html("ffedca")
	pool.albedo_texture = load("res://assets/textures/landing_shine.png")
	shine = Fx.flat(self, pool, 5, 12)
	shine.top_level = true
	for o: MeshInstance3D in [shadow, shine]:
		o.rotation_order = EULER_ORDER_XYZ
		o.visible = false
	beam = SpotLight3D.new()
	beam.position = landingLamp.position + Vector3(0, 0, -.1)
	beam.rotation.x = -.2
	beam.light_color = Color.html("ffedca")
	beam.spot_range = 70
	beam.spot_angle = 19
	beam.spot_angle_attenuation = .7
	beam.spot_attenuation = .8
	beam.visible = false
	landingLamp.get_parent().add_child(beam)
	# Halos of the five exterior lamps. They follow the lamps, so the colour carries the state.
	glareMesh = Fx.quads(0)
	glareMesh.use_colors = true
	glareMesh.instance_count = 5
	for i: int in 5:
		glareMesh.set_instance_color(i, [Color(1, .054, .038, .5), Color(.042, 1, .38, .5), Color(1, .9, .7, 1.5), Color(1, .9, .7, 1.5), Color(1, .88, .66, 2.2)][i])
	glareMaterial = Fx.material("res://src/fx/glare.gdshader", {&"size": .55, &"least": 5.0}, 10)
	glare = Fx.cloud(self, glareMesh, glareMaterial, 9)

func update(dt: float) -> void:
	var s: FlightState = Sim.s
	var p: Vector3 = Frame.at(s.x, s.y + 2.17 - s.compression, s.z)
	pose = Transform3D(Basis(s.orientation), p)
	if get_parent() != Game.aircraft:
		transform = pose
	lid.rotation.x = -s.canopy * .894
	var angle: float = s.vector * PI / 2
	nozzle.rotation.x = angle
	knuckle.rotation.x = angle * .49
	# The doors always clear the wheel before the strut extends, including mid-cycle reversal.
	var opening: float = Lib.smooth(Lib.clamp01(s.gear / .26))
	var extension: float = Lib.smooth(Lib.clamp01((s.gear - .26) / .74))
	for i: int in 3:
		var g: Dictionary = undercarriage[i]
		for k: int in 2:
			(g.doors[k] as Node3D).rotation.z = (1 if k else -1) * opening * 1.42
		var o: Node3D = g.o
		o.position.y = -.65 + s.compression + .28 * (1 - extension)
		(g.arm as Node3D).rotation.x = (1 if i else -1) * (1 - extension) * PI / 2
		var wheel: Node3D = g.wheel
		wheel.rotation.x = fmod(wheel.rotation.x - s.wheelSpeed / g.r * dt, TAU)
		o.visible = s.cam and opening > .001
		if i == 0:
			o.rotation.y = -s.yawInput * .37 * extension
	hatch.rotation.x = s.door * 1.12
	for lift: Dictionary in lifts:
		var tube: Node3D = lift.tube
		var rod: Node3D = lift.rod
		var end: Vector3 = hatch.transform * (lift.pin as Vector3) - tube.position
		var length: float = end.length()
		rod.scale.y = (length - .1) / .52
		rod.position.y = (length + .1) / 2
		tube.quaternion = Quaternion(Vector3.UP, end / length)
	for i: int in 2:
		var side: int = 1 if i else -1
		ailerons[i].rotation.x = .34 * s.flaps * (1 - .85 * s.health.flap if i else 1.0) - side * s.rollInput * .289
		stabilizers[i].rotation.x = -s.pitchInput * .279 + side * s.rollInput * .126
		rudders[i].rotation.y = s.yawInput * .332
		spoilers[i].rotation.x = -s.spoiler * .93
	fan.rotation.y = fmod(fan.rotation.y + s.fan * dt * 44, TAU)
	var pulse: float = fmod(s.time, 1.32)
	var strobe: bool = s.live and s.strobe and (pulse < .061 or pulse > .159 and pulse < .214)
	var steady: bool = s.nav and s.live
	for i: int in 2:
		flashes[i].visible = strobe
		navLights[i].visible = steady
	landingLamp.visible = s.live and s.landing and s.gear > .88
	shine.visible = landingLamp.visible and s.floor > 0 and s.y - s.floor < 5
	if shine.visible:
		shine.position = Frame.at(s.x + 10 * sin(s.heading), s.floor + .053, s.z - 10 * cos(s.heading))
		shine.rotation = Vector3(-PI / 2, 0, -s.heading)
	beam.visible = landingLamp.visible and s.cam and s.quality > 0 and Weather.dark > .05
	beam.light_energy = 7 * Weather.dark
	var height: float = s.y - s.floor
	shadow.visible = s.floor > 0 and height < 30
	if shadow.visible:
		shadow.position = Vector3(p.x, s.floor + .044, p.z)
		shadow.rotation = Vector3(-PI / 2, 0, -s.heading)
		shadowMaterial.albedo_color.a = .49 / (1 + height * .22)
	heat(s.rpm * (.12 + .86 * s.thrust), Color(1, .3185, .0648))
	for child: Node3D in externalOnly:
		child.visible = s.cam
	fan.visible = s.cam and s.door > .001
	if not s.cam:
		for part: Node3D in visibleFromCabin:
			part.visible = true
	var camera: Camera3D = get_viewport().get_camera_3d()
	cabinDetail.visible = s.cam and camera != null and camera.global_position.distance_squared_to(p) < detailRange[s.quality]
	updateGlare(strobe, steady)

func heat(opacity: float, tone: Color) -> void:
	glow.set_shader_parameter(&"heat", opacity)
	glow.set_shader_parameter(&"tone", Vector3(tone.r, tone.g, tone.b))

func updateGlare(strobe: bool, steady: bool) -> void:
	glare.visible = strobe or steady or landingLamp.visible
	if not glare.visible:
		return
	for i: int in 2:
		glareMesh.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE * float(steady)), navLights[i].position))
		glareMesh.set_instance_transform(i + 2, Transform3D(Basis.from_scale(Vector3.ONE * 2.2 * float(strobe)), flashes[i].position))
	var lamp: Transform3D = (undercarriage[0].o as Node3D).transform * (undercarriage[0].arm as Node3D).transform
	glareMesh.set_instance_transform(4, Transform3D(Basis.from_scale(Vector3.ONE * 2.6 * float(landingLamp.visible)), lamp * landingLamp.position))
