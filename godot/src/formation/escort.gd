extends Node3D
# Turkish F-16 off the left wing, from formationScene in v91/panel.js.

const Exported = preload("res://assets/models/exported.gd")
var escort: Node3D

func setup() -> void:
	if escort != null:
		return
	Game.set(&"escort", self)
	escort = Exported.model("escort")
	escort.visible = false
	add_child(escort)
	var mesh: Mesh = (escort as MeshInstance3D).mesh
	for i: int in mesh.get_surface_count():
		var m: StandardMaterial3D = mesh.surface_get_material(i).duplicate() as StandardMaterial3D
		match m.resource_name:
			"mats":
				m.metallic = .28
				m.roughness = .5
			"glow_bd673e":
				m.albedo_color = (m.albedo_color.srgb_to_linear() * 3).linear_to_srgb()
			"glow_ff4837", "glow_61ff96":
				m.albedo_color = (m.albedo_color.srgb_to_linear() * 2.5).linear_to_srgb()
			_:
				continue
		(escort as MeshInstance3D).set_surface_override_material(i, m)

func update(_dt: float) -> void:
	var s: FlightState = Sim.s
	escort.visible = s.formation and s.crash == null and not s.ground
	if not escort.visible:
		return
	var offset: Vector3 = Vector3(-16 + .62 * cos(s.time * .4), 4 + .73 * sin(s.time * .9), -11 + 2 * sin(s.time * .25))
	escort.transform = Transform3D(Basis(s.orientation * Quaternion(Vector3(0, 0, 1), .066 * cos(s.time * .72))),
		Frame.at(s.x, s.y + 2.17 - s.compression, s.z) + s.orientation * offset)
