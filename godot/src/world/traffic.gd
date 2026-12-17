extends Node3D
# Cars, trains, ships, airliners, balloons, sails, wind turbines and their lights.
# AstraScenery fills one packed instance buffer per family each frame.

var scenery: AstraScenery
var _fleets: Dictionary[String, MultiMesh] = {}

func _ready() -> void:
	var paint: ShaderMaterial = ShaderMaterial.new()
	paint.shader = preload("thing.gdshader")
	var belted: ShaderMaterial = paint.duplicate()
	belted.set_shader_parameter(&"belted", true)
	var glare: ShaderMaterial = ShaderMaterial.new()
	glare.shader = preload("lamp.gdshader")
	var quad: QuadMesh = QuadMesh.new()
	_fleet("cars", _car(), paint, 1400)
	_fleet("boxes", BoxMesh.new(), paint, 1400)
	_fleet("blades", _blade(), paint, 240)
	_fleet("sails", _sail(), paint, 80)
	_fleet("balloons", _balloon(), belted, 60)
	_fleet("lamps", quad, glare, 2400)

func _fleet(key: String, mesh: Mesh, material: Material, count: int) -> void:
	var fleet: MultiMesh = MultiMesh.new()
	fleet.transform_format = MultiMesh.TRANSFORM_3D
	fleet.use_colors = true
	fleet.mesh = mesh
	fleet.instance_count = count
	fleet.visible_instance_count = 0
	var view: MultiMeshInstance3D = MultiMeshInstance3D.new()
	view.multimesh = fleet
	view.material_override = material
	view.custom_aabb = AABB(Vector3(-3e4, -100, -3e4), Vector3(6e4, 4e3, 6e4))
	view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if key == "lamps" else GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	_fleets[key] = fleet
	add_child(view)

# Boxes with chosen corner offsets, in the unit cube of the instance. Colours multiply the paint.
func _solid(tool: SurfaceTool, low: Vector3, high: Vector3, top: Vector2, color: Color, shift: float = 0.0) -> void:
	var p: PackedVector3Array = []
	for k: int in 8:
		var x: float = high.x if k & 1 else low.x
		var z: float = high.z if k & 2 else low.z
		if k & 4:
			x *= top.x
			z = z * top.y + shift
		p.append(Vector3(x, high.y if k & 4 else low.y, z))
	for face: Array in [[0, 1, 5, 4], [3, 2, 6, 7], [2, 0, 4, 6], [1, 3, 7, 5], [4, 5, 7, 6]]:
		var normal: Vector3 = (p[face[2]] - p[face[0]]).cross(p[face[1]] - p[face[0]]).normalized()
		for k: int in [0, 1, 2, 0, 2, 3]:
			tool.set_normal(normal)
			tool.set_color(color)
			tool.add_vertex(p[face[k]])

func _car() -> ArrayMesh:
	var tool: SurfaceTool = SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var body: Color = Color(1, 1, 1, 0)
	_solid(tool, Vector3(-.5, .13, -.5), Vector3(.5, .58, .5), Vector2(.94, .97), body)
	_solid(tool, Vector3(-.45, .58, -.36), Vector3(.45, .94, .20), Vector2(.80, .66), Color(.13, .16, .19, 0), -.02)
	_solid(tool, Vector3(-.37, .94, -.25), Vector3(.37, 1.0, .11), Vector2(.96, .96), body)
	for z: float in [-.31, .31]:
		_solid(tool, Vector3(-.505, 0, z - .07), Vector3(.505, .34, z + .07), Vector2(1, .8), Color(.07, .07, .08, 0), z * .2)
	return tool.commit()

func _blade() -> ArrayMesh:
	var tool: SurfaceTool = SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	_solid(tool, Vector3(-.5, -.5, -.5), Vector3(.5, .5, .5), Vector2(.25, .4), Color(1, 1, 1, 0))
	return tool.commit()

func _sail() -> ArrayMesh:
	var tool: SurfaceTool = SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	_solid(tool, Vector3(-1.1, -.4, -4.6), Vector3(1.1, 1.3, 4.6), Vector2(1.3, 1.1), Color(1, 1, 1, 0))
	_solid(tool, Vector3(-.8, 1.3, -1.2), Vector3(.8, 1.9, 2.2), Vector2(.8, .8), Color(.45, .40, .34, 0))
	_solid(tool, Vector3(-.07, 1.3, -.07), Vector3(.07, 15.2, .07), Vector2(.6, .6), Color(.55, .57, .6, 0))
	for sheet: Array in [[Vector3(.1, 2.6, .25), Vector3(.1, 14.8, .1), Vector3(.75, 2.7, 4.9)], [Vector3(.1, 2.2, -5.0), Vector3(.1, 13.2, -.2), Vector3(.85, 2.6, -.4)]]:
		var normal: Vector3 = (sheet[1] - sheet[0]).cross(sheet[2] - sheet[0]).normalized()
		for p: Vector3 in sheet:
			tool.set_normal(normal)
			tool.set_color(Color(1, 1, 1, 0))
			tool.add_vertex(p)
	return tool.commit()

# An envelope that narrows to its mouth. Alpha stays with the instance, which picks the belt colour.
func _balloon() -> ArrayMesh:
	var profile: Array[Vector2] = [Vector2(.18, -1.18), Vector2(.52, -.82), Vector2(.86, -.36), Vector2(1, .08), Vector2(.93, .48), Vector2(.68, .80), Vector2(.36, .97), Vector2(0, 1.02)]
	var tool: SurfaceTool = SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for k: int in profile.size() - 1:
		for n: int in 24:
			var q: PackedVector3Array = []
			for corner: Vector2i in [Vector2i(0, 0), Vector2i(0, 1), Vector2i(1, 1), Vector2i(1, 0)]:
				var a: float = TAU * (n + corner.y) / 24
				var e: Vector2 = profile[k + corner.x]
				q.append(Vector3(cos(a) * e.x, e.y, sin(a) * e.x))
			for i: int in [0, 1, 2, 0, 2, 3]:
				tool.set_normal(Vector3(q[i].x, q[i].y * .9, q[i].z).normalized())
				tool.set_color(Color.WHITE)
				tool.add_vertex(q[i])
	return tool.commit()

func update(night: bool) -> void:
	var s: FlightState = Sim.s
	var out: Dictionary = scenery.traffic({"x": s.x, "y": s.y, "z": s.z, "time": s.time, "ox": Frame.ox, "oz": Frame.oz,
		"night": night, "full": Perf.denseTraffic})
	for key: String in _fleets:
		var fleet: MultiMesh = _fleets[key]
		if out.has(key):
			fleet.buffer = out[key]
		fleet.visible_instance_count = out.counts[key]
