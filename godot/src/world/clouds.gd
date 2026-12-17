extends Node3D
# Cumulus, volcano smoke and chimney smoke. AstraScenery places and sorts the puffs.

const LIMIT: int = 480

var inside: float = 0.0
var scenery: AstraScenery
var _mesh: MultiMesh = MultiMesh.new()
var _material: ShaderMaterial = ShaderMaterial.new()

func _ready() -> void:
	_mesh.transform_format = MultiMesh.TRANSFORM_3D
	_mesh.use_colors = true
	_mesh.use_custom_data = true
	var box: BoxMesh = BoxMesh.new()
	_mesh.mesh = box
	_mesh.instance_count = LIMIT
	_mesh.visible_instance_count = 0
	_material.shader = preload("cloud.gdshader")
	_material.set_shader_parameter(&"cloud_map", preload("res://assets/textures/cloud.png"))
	_material.render_priority = -10
	var view: MultiMeshInstance3D = MultiMeshInstance3D.new()
	view.multimesh = _mesh
	view.material_override = _material
	view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	view.custom_aabb = AABB(Vector3(-5e4, -100, -5e4), Vector3(1e5, 9e3, 1e5))
	add_child(view)

func update(eye: Vector3) -> void:
	var s: FlightState = Sim.s
	var out: Dictionary = scenery.clouds({"x": s.x, "y": s.y, "z": s.z, "time": s.time, "wet": Weather.wet,
		"cx": eye.x + Frame.ox, "cy": eye.y, "cz": eye.z + Frame.oz, "ox": Frame.ox, "oz": Frame.oz,
		"radius": 4 if Perf.fullWeather else 3})
	_mesh.buffer = out.buffer
	_mesh.visible_instance_count = out.count
	inside = out.inside
	_material.set_shader_parameter(&"steps", [2, 4, 6][s.quality])
