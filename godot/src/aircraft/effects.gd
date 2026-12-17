extends Node3D
# Everything the aircraft does to the air and the ground: afterburner, haze, rain, wing vapour, downwash, touchdown. Add it
# after the airframe. The tip trails and the Mach cone are in src/world/vapour.gd.

const Fx = preload("res://src/fx/fx.gd")
const DROPS: int = 1550
const WASH: Array[int] = [64, 148, 240]
const TOUCHES: int = 3
const MARKS: int = 36

var airframe: Node3D
var jet: Node3D
var flameMaterial: ShaderMaterial
var flare: MeshInstance3D
var flareMaterial: StandardMaterial3D
var spill: MeshInstance3D
var spillMaterial: StandardMaterial3D
var jetLight: OmniLight3D
var plume: MeshInstance3D
var hotMat: ShaderMaterial
var rain: MultiMeshInstance3D
var rainMaterial: ShaderMaterial
var travel: Vector3
var wings: Array[MeshInstance3D] = []
var wingVeil: ShaderMaterial
var wash: MultiMeshInstance3D
var washMaterial: ShaderMaterial
var touches: Array[Dictionary] = []
var nextTouch: int = 0
var landings: int = 0
var crashed: bool = false
var marks: MultiMeshInstance3D
var markMesh: MultiMesh
var markX: float = 0.0
var markZ: float = 0.0
var nextMark: int = 0
var laying: float = 0.0
var layFrom: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO, Vector3.ZERO]

func setup() -> void:
	if airframe != null:
		return
	airframe = Game.airframe as Node3D
	top_level = true
	transform = Transform3D.IDENTITY
	buildJet()
	buildRain()
	buildVapour()
	buildGround()
	landings = Sim.s.landings
	Game.set(&"effects", self)

func sprite(file: String, tone: Color, w: float, h: float, parent: Node) -> MeshInstance3D:
	var m: StandardMaterial3D = StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.disable_fog = true
	m.albedo_texture = load(file)
	m.albedo_color = tone
	return Fx.flat(parent, m, w, h)

func buildJet() -> void:
	var nozzle: Node3D = airframe.nozzle
	jet = nozzle.get_node("jet") as Node3D
	# One marched volume instead of the original's three tubes.
	for i: int in 3:
		(jet.get_node("jetLayer%d" % i) as Node3D).visible = false
	var hull: CylinderMesh = CylinderMesh.new()
	hull.bottom_radius = .62
	hull.top_radius = .34
	hull.height = 9.2
	hull.radial_segments = 12
	hull.rings = 1
	flameMaterial = Fx.material("res://src/aircraft/jet.gdshader", {}, 8)
	var flame: MeshInstance3D = MeshInstance3D.new()
	flame.mesh = hull
	flame.material_override = flameMaterial
	flame.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	flame.scale = Vector3.ONE / jet.scale.x
	flame.rotation.x = PI / 2
	flame.position.z = (1.02 + 4.6 - jet.position.z) / jet.scale.x
	jet.add_child(flame)
	flare = jet.get_node("jetFlare") as MeshInstance3D
	flareMaterial = flare.mesh.surface_get_material(0).duplicate()
	flareMaterial.render_priority = 10
	flareMaterial.cull_mode = BaseMaterial3D.CULL_DISABLED
	flare.material_override = flareMaterial
	spill = sprite("res://assets/textures/jet_flare.png", Color.html("896cff"), 4, 8, self)
	spillMaterial = spill.material_override
	spill.visible = false
	jetLight = Fx.lamp(nozzle, Color(.62, .68, 1), 11, 1.3)
	jetLight.position = Vector3(0, 0, 2.6)
	hotMat = Fx.material("res://src/aircraft/haze.gdshader", {}, 7)
	plume = Fx.flat(nozzle, hotMat, 1, 1)
	plume.custom_aabb = AABB(Vector3(-2.5, -2.5, -2), Vector3(5, 5, 12))
	plume.visible = false

func buildRain() -> void:
	rainMaterial = Fx.material("res://src/aircraft/rain.gdshader", {}, 12)
	rain = Fx.cloud(self, Fx.quads(DROPS), rainMaterial, 30000)

func buildVapour() -> void:
	var foam: Texture2D = load("res://assets/materials/foam.png")
	wingVeil = Fx.material("res://src/aircraft/veil.gdshader", {&"foam": foam}, 3)
	for side: int in [-1, 1]:
		var sheet: ArrayMesh = ArrayMesh.new()
		var corners: Array = [[1.15, -2.2, 0, 0], [4.9, 1.2, 1, 0], [1.15, 4.6, 0, 1], [4.9, 4.2, 1, 1]]
		var st: SurfaceTool = SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		for level: float in [.16, .34, .56]:
			for k: int in [0, 1, 2, 2, 1, 3]:
				var c: Array = corners[k]
				st.set_uv(Vector2(c[2], c[3]))
				st.set_normal(Vector3.UP)
				st.add_vertex(Vector3(side * c[0], level + (1 - c[2]) * .22 - .1 * c[3], c[1]))
		st.commit(sheet)
		var o: MeshInstance3D = MeshInstance3D.new()
		o.mesh = sheet
		o.material_override = wingVeil
		o.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		o.visible = false
		airframe.add_child(o)
		wings.append(o)

func buildGround() -> void:
	var puffs: Texture2D = load("res://assets/materials/smoke.png")
	washMaterial = Fx.material("res://src/fx/wash.gdshader", {&"puffs": puffs}, 4)
	wash = Fx.cloud(self, Fx.quads(WASH[2]), washMaterial, 20)
	var cloud: MultiMesh = Fx.quads(112)
	for i: int in TOUCHES:
		var m: ShaderMaterial = Fx.material("res://src/fx/touch.gdshader", {&"puffs": puffs}, 4)
		touches.append({"m": m, "view": Fx.cloud(self, cloud, m, 90), "age": INF, "x": 0.0, "y": 0.0, "z": 0.0})
	markMesh = Fx.quads(0)
	markMesh.use_colors = true
	markMesh.instance_count = MARKS
	markMesh.visible_instance_count = 0
	marks = Fx.cloud(self, markMesh, Fx.material("res://src/fx/skid.gdshader", {&"detail": load("res://assets/materials/detail.png")}, -2), 3000)

func update(dt: float) -> void:
	var s: FlightState = Sim.s
	var camera: Camera3D = get_viewport().get_camera_3d()
	afterburner(s, dt)
	rainfall(s, dt)
	exhaust(s, camera)
	vapour(s)
	downwash(s)
	touchdown(s, dt)

func afterburner(s: FlightState, dt: float) -> void:
	var power: float = Lib.smooth(Lib.clamp01((s.power - .86) / .14)) * Lib.smooth(Lib.clamp01((s.thrust - .70) / .26))
	var burn: float = lerpf(airframe.burn, power, 1 - exp(-dt * 8)) if Cfg.value("afterburnerEffects") and s.engine else 0.0
	airframe.burn = burn
	jet.visible = s.cam and burn > .005
	spill.visible = false
	var hot: float = s.rpm * (.12 + .86 * s.thrust)
	jetLight.visible = s.cam and s.quality > 0 and s.engine and Weather.dark * hot + burn > .03
	if jetLight.visible:
		jetLight.light_color = Color(1, .55, .3).lerp(Color(.62, .68, 1), burn)
		jetLight.light_energy = (hot * .5 + burn * 5) * (.94 + .06 * cos(s.time * 42))
		jetLight.position.z = 1.5 + burn * .5
	if not jet.visible:
		return
	flameMaterial.set_shader_parameter(&"amount", burn)
	var opacity: float = burn * (.93 + .07 * cos(s.time * 42))
	flareMaterial.albedo_color.a = opacity * .1
	airframe.heat(maxf(hot, burn), Color(.2789, .6239, 1))
	if s.quality > 0 and Weather.dark > .03 and s.y - s.floor < 7:
		var pool: Vector3 = airframe.pose * ((airframe.nozzle as Node3D).transform * Vector3(0, 0, 3.5 * jet.scale.x))
		if Sim.surface(pool.x + Frame.ox, pool.z + Frame.oz) >= 0:
			spill.visible = true
			spill.position = Vector3(pool.x, Sim.deck + .065, pool.z)
			spill.rotation = Vector3(-PI / 2, -s.heading, 0)
			spillMaterial.albedo_color.a = .34 * Weather.dark * opacity * Lib.clamp01(1 - (s.y - Sim.deck) / 7)

func rainfall(s: FlightState, dt: float) -> void:
	rain.visible = Weather.wet > 0
	if not rain.visible:
		return
	var wind: Vector3 = Vector3(1.7, -19, 2.3) - s.velocity
	travel += wind * dt
	travel = Vector3(fposmod(travel.x, 26), fposmod(travel.y, 26), fposmod(travel.z, 26))
	wind *= .019
	wind = wind.normalized() * clampf(wind.length(), .21, 1.4)
	rainMaterial.set_shader_parameter(&"travel", travel)
	rainMaterial.set_shader_parameter(&"wind", wind)
	rainMaterial.set_shader_parameter(&"clear", -1.0 if s.cam else 1.0)
	rain.multimesh.visible_instance_count = mini(DROPS, ceili((470 if not Perf.fullWeather else 990 if s.quality == 1 else DROPS) * Weather.wet))

func exhaust(s: FlightState, camera: Camera3D) -> void:
	plume.visible = s.cam and s.quality == 2 and s.rpm >= .2 and camera != null and camera.global_position.distance_squared_to(airframe.pose.origin) < 1600
	if plume.visible:
		var burn: float = airframe.burn
		plume.position = Vector3(0, 0, 1.25 * airframe.NOZZLE)
		hotMat.set_shader_parameter(&"amount", .78 * Sim.engineSpeed() + .39 * s.thrust + .32 * burn)
		hotMat.set_shader_parameter(&"reach", 2.4 + s.thrust * 2 + burn * 3)

func vapour(s: FlightState) -> void:
	var pressure: float = Lib.smooth(Lib.clamp01((s.v - 72) / 115))
	var sheet: float = 0.0 if s.ground else pressure * Lib.clamp01((absf(s.load - 1) - 2.2 + Weather.wet * 1.1) / 3.6)
	for o: MeshInstance3D in wings:
		o.visible = sheet > .015 and s.quality > 0
	wingVeil.set_shader_parameter(&"strength", sheet * .6)

func downwash(s: FlightState) -> void:
	var height: float = maxf(0, s.y - s.floor)
	var power: float = Lib.clamp01(s.vector * s.thrust * 1.9) * Lib.clamp01(1 - height / 20) * Lib.clamp01(1 - s.v / 35)
	wash.visible = power > .06
	if not wash.visible:
		return
	var tone: Color = Color.html("c6b69b")
	var opacity: float = .48
	var drops: float = .15
	var lift: float = 1.0
	if s.floor <= 0:
		tone = Color.html("dcebf2")
		opacity = .5
		drops = .5
		lift = 1.7
	elif Sim.surface(s.x, s.z) >= 0: # steel deck: condensation and rain, no sand
		tone = Color.html("dfe5e8")
		opacity = .2 + .25 * Weather.wet
		drops = .45 * minf(1, Weather.wet * 2)
		lift = .7
	elif s.floor > Geo.snowline(s.x, s.z):
		tone = Color.html("f4fbff")
		opacity = .9
		drops = .35
		lift = 1.4
	tone = tone.srgb_to_linear()
	tone.a = opacity
	wash.position = Frame.at(s.x, s.floor + .06, s.z)
	wash.multimesh.visible_instance_count = WASH[s.quality]
	washMaterial.set_shader_parameter(&"power", power)
	washMaterial.set_shader_parameter(&"height", height)
	washMaterial.set_shader_parameter(&"colour", tone)
	washMaterial.set_shader_parameter(&"drops", drops)
	washMaterial.set_shader_parameter(&"lift", lift)

func wheel(i: int) -> Vector3:
	var g: Dictionary = airframe.undercarriage[i]
	var at: Vector3 = airframe.pose * ((g.o as Node3D).transform * Vector3(0, -1.21 if i == 0 else -1.146, 0))
	return Vector3(at.x, Sim.s.floor, at.z)

func touchdown(s: FlightState, dt: float) -> void:
	if s.landings > landings:
		touch(s, clampf(s.v / 45 + s.touchSpeed / 9, .12, 1), 0)
		if s.v > 6:
			layMarks(s)
	landings = s.landings
	var now: bool = s.crash != null
	if now and not crashed and s.crash is String and (s.crash == "Gear up on landing" or s.crash == "Hard landing"):
		touch(s, 1, 1)
	elif now and not crashed and is_instance_valid(Game.stores_view):
		Game.stores_view.blast.wreck(s.x, maxf(s.floor, 0), s.z)
	if crashed and not now and is_instance_valid(Game.stores_view):
		Game.stores_view.blast.clear()
	if now != crashed: # an impact leaves no aircraft, a bad landing does
		airframe.visible = not now or s.crash == "Gear up on landing" or s.crash == "Hard landing"
	crashed = now
	for slot: Dictionary in touches:
		var view: MultiMeshInstance3D = slot.view
		# The simulation stops at a crash, its sparks do not.
		slot.age += dt if dt > 0 or not now else minf(get_process_delta_time(), .05)
		view.visible = slot.age < 3
		if view.visible:
			view.position = Frame.at(slot.x, slot.y, slot.z)
			(slot.m as ShaderMaterial).set_shader_parameter(&"age", slot.age)
	if markMesh.visible_instance_count > 0:
		marks.position = Frame.at(markX, 0, markZ)
	if laying > 0:
		laying -= dt
		if not s.ground or s.v < 4:
			laying = 0
		for i: int in 3:
			stretch(nextMark - 3 + i, layFrom[i], wheel(i) - marks.position, .36 if i else .24)

func touch(s: FlightState, strength: float, sparks: float) -> void:
	var slot: Dictionary = touches[nextTouch]
	nextTouch = (nextTouch + 1) % TOUCHES
	slot.age = 0.0
	slot.x = s.x
	slot.y = s.floor
	slot.z = s.z
	var origin: Vector3 = Frame.at(s.x, s.floor, s.z)
	var wheels: PackedVector3Array = [wheel(0) - origin, wheel(1) - origin, wheel(2) - origin]
	var m: ShaderMaterial = slot.m
	m.set_shader_parameter(&"wheels", wheels)
	m.set_shader_parameter(&"run", Vector3(s.velocity.x, 0, s.velocity.z))
	m.set_shader_parameter(&"strength", strength)
	m.set_shader_parameter(&"sparks", sparks)
	m.set_shader_parameter(&"seed", fmod(s.time, 60))

func layMarks(s: FlightState) -> void:
	if Lib.hypot(s.x - markX, s.z - markZ) > 2500:
		markX = s.x
		markZ = s.z
		markMesh.visible_instance_count = 0
		nextMark = 0
	marks.position = Frame.at(markX, 0, markZ)
	marks.visible = true
	nextMark = 3 if nextMark >= MARKS else nextMark + 3
	laying = .55
	for i: int in 3:
		layFrom[i] = wheel(i) - marks.position
		stretch(nextMark - 3 + i, layFrom[i], layFrom[i], .3)
	markMesh.visible_instance_count = maxi(markMesh.visible_instance_count, nextMark)

func stretch(k: int, from: Vector3, to: Vector3, width: float) -> void:
	var along: Vector3 = to - from
	var length: float = maxf(.2, along.length())
	var dir: Vector3 = along / length if along.length() > .01 else Vector3(sin(Sim.s.heading), 0, -cos(Sim.s.heading))
	var side: Vector3 = dir.cross(Vector3.UP).normalized()
	markMesh.set_instance_transform(k, Transform3D(Basis(side * width, dir * length, side.cross(dir)), (from + to) * .5 + Vector3(0, .03, 0)))
	markMesh.set_instance_color(k, Color(0, 0, 0, .55 if length > .5 else 0.0))
