extends Node
# The combiner glass and the image at infinity behind it. hud_canvas.gd draws the readouts and does the maths.

const HudCanvas = preload("res://src/cockpit/hud_canvas.gd")

var cabin: Node3D
var canvas: HudCanvas
var meshes: Dictionary[String, Mesh] = {}
var image: MeshInstance3D
var look: ShaderMaterial
var coat: ShaderMaterial
var frame: int
var glass: Transform3D
var seen: bool = true

func build(owner: Node3D) -> void:
	cabin = owner
	frame = cabin.index.HUD
	canvas = HudCanvas.new()
	add_child(canvas)
	look = cabin.material("hud", {&"ink": canvas.ink.get_texture(), &"numerals": load("res://assets/textures/hud_numerals.png")}, 9)
	coat = cabin.material("glass", {&"sheen": load("res://assets/textures/hud_sheen.png"), &"coated": 1.0}, 7)
	cabin.show3d("hudPane", meshes.hudPane, coat)
	image = cabin.show3d("hudImage", meshes.hudImage, look)

func pose3d() -> void:
	var s: FlightState = Sim.s
	image.visible = s.live and s.boot > 2.52 and s.hud
	canvas.updatePose(cabin.eye, Weather.dark)
	var scale: float = s.hudSize / 100.0
	cabin.setPose(frame, Transform3D(Basis.from_scale(Vector3.ONE * scale), Vector3(0, canvas.rootHeight, -canvas.depth)))
	glass = cabin.poses[frame] * Transform3D(Basis(Vector3.RIGHT, HudCanvas.hudTilt), Vector3.ZERO)
	coat.set_shader_parameter(&"pose", Projection(glass))
	coat.set_shader_parameter(&"slide", canvas.sheenOffset - Vector2(.5, .5))
	seen = image.visible and cabin.inView(glass, HudCanvas.hudPane / 2)
	if not image.visible:
		return
	look.set_shader_parameter(&"pose", Projection(glass))
	look.set_shader_parameter(&"level", canvas.level)
	look.set_shader_parameter(&"centre", canvas.centre)
	look.set_shader_parameter(&"marker", canvas.marker)
	look.set_shader_parameter(&"angle", canvas.angle)
	look.set_shader_parameter(&"power", canvas.power * canvas.box)

func refresh() -> void:
	if Game.lastDisplay < 0:
		canvas._lastDisplay = -1
	canvas.refreshDisplays(seen)

# Screen rectangle of the glass.
func bounds() -> Rect2:
	if cabin == null:
		return Rect2()
	var r: Array[float] = [Game.W, Game.H, 0, 0]
	var t: Transform3D = cabin.view * glass
	var up: float = tan(deg_to_rad(Game.camera.fov if is_instance_valid(Game.camera) else 72.0) / 2)
	for a: float in [-.251, .251]:
		for b: float in [-.1405, .1405]:
			var p: Vector3 = t * Vector3(a, b, 0)
			var x: float = (p.x / (-p.z * up * Game.aspect()) + 1) * .5 * Game.W
			var y: float = (1 - p.y / (-p.z * up)) * .5 * Game.H
			r = [minf(r[0], x), minf(r[1], y), maxf(r[2], x), maxf(r[3], y)]
	return Rect2(r[0], r[1], r[2] - r[0], r[3] - r[1])
