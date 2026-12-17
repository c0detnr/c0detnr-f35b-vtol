extends Node3D
# The Ford and the four distant ships: level of detail and night lighting of ford.update, distantShips and the deck lights
# of weather.js. Positions and collision stay in src/ship/ford.gd.

const Exported = preload("res://assets/models/exported.gd")
const Airframe = preload("res://src/aircraft/airframe.gd")
const Fx = preload("res://src/fx/fx.gd")
const WISPS: int = 72

var model: Node3D
var ford: Node3D
var jets: Node3D
var fine: Array[Node3D] = []
var distantShips: Array[Dictionary] = []
var signs: Array[StandardMaterial3D] = []
var windows: StandardMaterial3D
var runway: MultiMeshInstance3D
var steam: MultiMeshInstance3D
var wakes: Array[MeshInstance3D] = []

func setup() -> void:
	if model != null:
		return
	model = Exported.model("ship")
	add_child(model)
	ford = model.get_node("ford") as Node3D
	jets = ford.get_node("jets") as Node3D
	fine = [ford.get_node("Fine") as Node3D, ford.get_node("FineLamp") as Node3D]
	for i: int in range(1, Ford.ships.size()):
		distantShips.append({"full": model.get_node("ship%d/ship%d_full" % [i, i]), "simple": model.get_node("ship%d/ship%d_simple" % [i, i]),
			"x": Ford.ships[i][0], "z": Ford.ships[i][1]})
	paint()
	buildLights()
	buildWater()
	Frame.shifted.connect(func(_dx: float, _dz: float) -> void: position = Frame.at(0, 0, 0))
	position = Frame.at(0, 0, 0)
	Game.set(&"ship_view", self)

func paint() -> void:
	var detail: Texture2D = load("res://assets/materials/detail.png")
	var plated: ShaderMaterial = Fx.material("res://src/fx/hull.gdshader", {&"detail": detail})
	var smooth: ShaderMaterial = Fx.material("res://src/fx/hull.gdshader", {&"detail": detail, &"plates": 0.0})
	var surfaces: Dictionary = Airframe.skins()
	surfaces.merge({"fordShapes": plated, "fordSoft": smooth, "mats": plated,
		"fordDeck": Fx.material("res://src/fx/deck.gdshader", {&"detail": detail, &"map": load("res://assets/textures/deck.png")}),
		"distantDeck": Fx.material("res://src/fx/deck.gdshader", {&"detail": detail, &"map": load("res://assets/textures/distant_deck.png")})})
	Airframe.dress(model, surfaces)
	(fine[0] as MeshInstance3D).set_surface_override_material(0, smooth)
	var board: MeshInstance3D = ford.get_node("Signs") as MeshInstance3D
	for key: String in ["ford78", "fordName"]:
		signs.append(board.mesh.surface_get_material(board.mesh.surface_find_by_name(key)))
	windows = (ford.get_node("Glass") as MeshInstance3D).mesh.surface_get_material(0) as StandardMaterial3D
	for o: Node in ford.find_children("*", "MeshInstance3D", true, false): # Only the aircraft casts shadows, as in the original.
		(o as MeshInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

func buildLights() -> void:
	var spots: Array = []
	for row: Array in Exported.manifest().data.fordLights:
		spots.append([row[0], row[1], Color(row[2], row[3], row[4])])
	for i: int in range(1, Ford.ships.size()):
		for side: int in [-1, 1]:
			for z: int in range(-108, 109, 9):
				spots.append([Ford.ships[i][0] + side * 13.5, Ford.ships[i][1] + z,
					Color(.1, 1, .56) if z == 108 else Color(1, .15, .07) if z == -108 else Color(.54, .8, 1)])
	var mm: MultiMesh = Fx.quads(0)
	mm.use_colors = true
	mm.instance_count = spots.size()
	for i: int in spots.size():
		var tone: Color = spots[i][2]
		tone.a = 1.6
		mm.set_instance_transform(i, Transform3D(Basis.IDENTITY, Vector3(spots[i][0], Ford.deck + .16, spots[i][1])))
		mm.set_instance_color(i, tone)
	runway = Fx.cloud(self, mm, Fx.material("res://src/fx/glare.gdshader", {&"size": .7, &"least": 4.5, &"day": 0.0}, 10), 4000)

func buildWater() -> void:
	var sheet: PlaneMesh = PlaneMesh.new()
	sheet.size = Vector2(300, 1400)
	sheet.center_offset = Vector3(0, 0, 490)
	sheet.subdivide_depth = 14
	sheet.subdivide_width = 2
	var foam: Texture2D = load("res://assets/materials/foam.png")
	for i: int in Ford.ships.size():
		var m: ShaderMaterial = Fx.material("res://src/fx/wake.gdshader", {&"foam": foam}, -5)
		if i:
			m.set_shader_parameter(&"bow", -108.0)
			m.set_shader_parameter(&"stern", 108.0)
			m.set_shader_parameter(&"beam", 21.0)
		var o: MeshInstance3D = MeshInstance3D.new()
		o.mesh = sheet
		o.material_override = m
		o.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		o.position = Vector3(Ford.ships[i][0] + (6 if i else 0), .22, Ford.ships[i][1])
		add_child(o)
		wakes.append(o)
	steam = Fx.cloud(self, Fx.quads(WISPS), Fx.material("res://src/fx/steam.gdshader", {&"puffs": load("res://assets/materials/smoke.png"),
		&"tracks": PackedVector4Array([Vector4(15.1, -59, 7.1, -163), Vector4(-5.3, -56, -7.3, -161), Vector4(-20.4, 53, -27, -68), Vector4(-31.7, 54, -31.7, -50)])}, 4), 200)
	steam.position.y = Ford.deck

func update(_dt: float) -> void:
	var s: FlightState = Sim.s
	var camera: Camera3D = get_viewport().get_camera_3d()
	var eye: Vector3 = camera.global_position if camera != null else Frame.at(s.x, s.y, s.z)
	var economy: bool = not Perf.shadows
	var range: float = eye.distance_to(position + Vector3(0, Ford.deck, 0))
	ford.visible = range < 30000
	jets.visible = range < (1400 if economy else 4000)
	for part: Node3D in fine:
		part.visible = range < (420 if economy else 1300)
	for o: Dictionary in distantShips:
		var near: bool = Lib.hypot(s.x - o.x, s.z - o.z) < (730 if economy else 1160)
		(o.full as Node3D).visible = near
		(o.simple as Node3D).visible = not near
	for m: StandardMaterial3D in signs:
		m.emission_energy_multiplier = Weather.dark * .8
	windows.emission_energy_multiplier = Weather.dark * 1.6
	runway.visible = Weather.dark > .04
	steam.visible = s.quality > 0 and range < 600
	steam.multimesh.visible_instance_count = WISPS if s.quality > 1 else WISPS / 2
	for i: int in wakes.size():
		wakes[i].visible = (s.quality > 0 or i == 0) and eye.distance_to(position + wakes[i].position) < 9000
