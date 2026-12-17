extends Node
# The main display: places the two canvas layers of panel.gd and keeps the depth between them.

var cabin: Node3D
var look: ShaderMaterial
var pane: MeshInstance3D
var filming: Vector3

func build(owner: Node3D) -> void:
	cabin = owner
	look = cabin.material("mfd", {&"pose": Projection(cabin.screenPlane.transform),
		&"front": cabin.panel.front.get_texture(), &"deep": cabin.panel.deep.get_texture()})
	var mesh: QuadMesh = QuadMesh.new()
	mesh.size = cabin.PanelCanvas.mfdSize
	pane = cabin.show3d("display", mesh, look)

# The deep layer is sampled relative to the pilot's normal eye point, so layouts line up there and in close-ups.
func updateDisplays() -> void:
	var inv: Transform3D = cabin.screenPlane.transform.affine_inverse()
	var panel: Node = cabin.panel
	panel.updateDisplays(inv * cabin.eye, inv * (Vector3.ZERO).lerp(Game.focusEye, Game.focusWeight), Weather.dark)
	look.set_shader_parameter(&"lean", PackedVector2Array(panel.lean))
	look.set_shader_parameter(&"spread", panel.spread)
	look.set_shader_parameter(&"eye", panel.eye)
	look.set_shader_parameter(&"day", panel.day)
	look.set_shader_parameter(&"tone", Vector3.ONE * panel.tone)
	look.set_shader_parameter(&"power", panel.screenPower)
	var next: Vector3 = Vector3.ZERO
	if Optics.filmViewport != null:
		for i: int in 3:
			next[i] = float(Optics.paneVisible[i])
		if next != filming and next != Vector3.ZERO:
			look.set_shader_parameter(&"film", Optics.filmViewport.get_texture())
	if next != filming:
		filming = next
		look.set_shader_parameter(&"filming", filming)
