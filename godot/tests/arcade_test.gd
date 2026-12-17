extends SceneTree

# REF/tests/harness.cjs, 1600×900, LCG 0xc0de. Orb, score, chain, time, x, y, radius.
const GOLDEN: Array[Array] = [
	[1, 100, 1, 2.685, 687.827183618952, 519.829828601013, 39],
	[2, 225, 2, 4.745, 1093.372734577276, 360.459004359574, 39],
	[0, 325, 1, 8.180, 291.316296050672, 284.565097829429, 39],
	[1, 450, 2, 9.990, 697.999647727788, 314.673113317890, 36],
	[0, 600, 3, 11.175, 287.971027502349, 260.830264044950, 36],
	[2, 700, 1, 14.235, 1227.906505540795, 541.620893938996, 36],
	[2, 825, 2, 16.170, 1063.431658956934, 397.586654114551, 33],
	[0, 975, 3, 17.980, 287.675208270553, 483.596047499697, 33],
	[1, 1075, 1, 21.165, 735.101792060490, 482.370284410329, 33],
	[0, 1175, 1, 24.225, 344.058603701153, 378.689569195194, 30],
	[1, 1275, 1, 27.660, 704.387931208164, 384.525648282074, 30],
	[2, 1400, 2, 29.470, 1100.041378202570, 363.414862188996, 30],
]

var failures: int = 0
var pulse: Node
var optics: Node
var sim: Node

func _initialize() -> void:
	run.call_deferred()

func check(condition: bool, message: String) -> void:
	if not condition:
		failures += 1
		push_error(message)

func arcade() -> void:
	pulse.screenSize = Vector2(1600, 900)
	pulse.start()
	pulse.round.best = 1500
	pulse.advance(3.0)
	check(pulse.round.time == 0.0, "The timer runs only after selection")
	var seed: int = 0xc0de
	var dead: int = 0
	for hit: int in range(GOLDEN.size()):
		seed = (1664525 * seed + 1013904223) & 0xffffffff
		var i: int = (seed >> 16) % 3
		while dead & (1 << i):
			i = (i + 1) % 3
		var action: String = "orb%d" % i
		if hit == 0:
			pulse.input("next")
			check(pulse.round.selected == 0, "TAB selects the first orb")
		pulse.advance(.56 + (seed % 28) * .125)
		pulse.input(action)
		pulse.input("fire")
		var a: Dictionary = pulse.status
		var entry: Array = GOLDEN[hit]
		check(a.hits == hit + 1 and i == entry[0] and a.score == entry[1] and a.chain == entry[2],
			"JS score, selected orb and chain on hit %d" % hit)
		if a.burst != null:
			check(absf(a.time - entry[3]) < 1e-9 and absf(a.burst.x - entry[4]) < 1e-9
				and absf(a.burst.y - entry[5]) < 1e-9 and a.burst.r == entry[6],
				"JS time, position and hit radius on hit %d" % hit)
		else:
			check(false, "Missing burst on hit %d" % hit)
		pulse.input(action)
		check(a.selected == -1, "A dead orb cannot be selected")
		dead |= 1 << i
		if dead == 7:
			dead = 0
		if hit == 0:
			pulse.input("orb0")
			pulse.input("fire")
			check(a.hits == 1, "Burst cooldown must prevent an immediate follow-up")
	check(not pulse.round.done, "The final burst must play before the result")
	pulse.advance(.56)
	check(pulse.round.done and pulse.round.burst == null and absf(pulse.round.time - 30.03) < 1e-9,
		"All clear after the last burst")
	pulse.input("fire")
	check(pulse.round.time == 0.0 and not pulse.round.started, "Fire restarts completed rounds")
	pulse.input("orb0")
	pulse.advance(50.0)
	check(pulse.round.done and pulse.round.time == 45.0 and pulse.round.score == 0, "45 second timeout")
	pulse.stop()
	check(not pulse.active and pulse.status == null, "Stop clears the round")

func bindScene() -> void:
	var aircraft: Node3D = Node3D.new()
	var rig: Node3D = Node3D.new()
	var lens: Node3D = Node3D.new()
	rig.name = "eoRig"
	rig.position = Vector3(0, -.759, -6.82)
	lens.name = "eoLens"
	aircraft.add_child(rig)
	rig.add_child(lens)
	root.add_child(aircraft)

	var camera: Camera3D = Camera3D.new()
	root.add_child(camera)
	camera.make_current()
	var plane: MeshInstance3D = MeshInstance3D.new()
	plane.mesh = QuadMesh.new()
	plane.position = Vector3(0, 0, -3)
	aircraft.add_child(plane)
	var panes: Array[MeshInstance3D] = [null, null, plane]
	optics.bindScene(aircraft, camera, panes)

	var world: MeshInstance3D = MeshInstance3D.new()
	var mesh: BoxMesh = BoxMesh.new()
	mesh.size = Vector3(200, 1, 200)
	var material: StandardMaterial3D = StandardMaterial3D.new()
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.albedo_color = Color("#80996c")
	world.material_override = material
	world.mesh = mesh
	world.position = Vector3(0, -12, -10)
	root.add_child(world)

func controls() -> void:
	var s: FlightState = sim.s
	optics.command("arcade")
	check(not pulse.active, "Arcade requires avionics")
	s.live = true
	s.avionics = true
	s.display = true
	s.boot = 3.0
	s.time = 10.0
	s.quality = 1
	optics.command("toggle")
	check(s.pages[2] == 11 and not optics.calibrated() and optics.started == 10.0, "Toggle opens EO and starts calibration")
	optics.update(.1)
	check(absf(optics.cameraRotation.get_euler().x - deg_to_rad(-25.0)) < 1e-6, "EO home pitch")
	optics.capture()
	check(optics.captureFrame == 0, "Calibration suppresses feed capture")
	s.time = 13.0
	optics.update(0.0)
	check(optics.calibrated(), "Calibration completes in three seconds")
	optics.capture()
	check(optics.captureFrame == 1 and optics.captureSize == 512, "Visible panel captures at MED")
	if optics.cameraEO == null:
		return
	check(not optics.target.own_world_3d and optics.target.find_world_3d() == root.world_3d,
		"EO viewport shares the main 3D world")
	check(not (optics.cameraEO.cull_mask & (1 << 19)), "EO feed excludes the player mesh")
	check(optics.filmViewport.size == Vector2i(480, 312), "Panel feed uses the exact live area")
	check(optics.panes[2].material_override.albedo_texture == optics.filmViewport.get_texture(),
		"Exported panel quad samples the GPU film texture directly")
	s.time += .049
	optics.capture()
	check(optics.captureFrame == 1, "MED stays below 20 Hz")
	s.time += .001
	optics.capture()
	check(optics.captureFrame == 2, "MED captures at 20 Hz")
	optics.mainCamera.rotation.y = PI
	s.time += 1.0
	optics.capture()
	check(optics.captureFrame == 2 and optics.lastFrame == -INF, "Offscreen panels stop capturing")
	optics.mainCamera.rotation.y = 0.0
	optics.command("full")
	check(optics.full, "Full screen opens")
	optics.capture()
	check(optics.captureFrame == 3 and optics.filmViewport.size == Vector2i(1600, 900), "Full screen captures at screen aspect")
	for label: String in ["NVG", "WHITE HOT", "BLACK HOT", "DAY"]:
		optics.command("mode")
		check(optics.labels()[0] == label, "Mode rotation: " + label)
	optics.command("stab")
	s.heading = .7
	s.orientation = Quaternion.from_euler(Vector3(.2, .34, .1))
	optics.update(.1)
	check(not optics.stable and optics.cameraRotation.is_equal_approx(s.orientation *
		Quaternion(Vector3.RIGHT, deg_to_rad(-25.0))), "MAN follows airframe orientation")
	check(optics.lens.quaternion.is_equal_approx(s.orientation.inverse() * optics.cameraRotation),
		"Exported lens follows the relative EO quaternion")
	for i: int in range(20):
		optics.command("in")
		optics.command("b+")
		optics.command("c-")
	check(optics.wantZoom == 8 and optics.gain == 1.6 and optics.contrast == .5, "Upper zoom and gain, lower contrast limits")
	optics.pan(18000.0, 18000.0)
	check(optics.wantYaw == 140 and optics.wantPitch == -88, "Pan and tilt clamp at the gimbal stops")
	optics.update(.1)
	check(absf(optics.yaw - 140 * (1 - exp(-1.0))) < 1e-9, "Gimbal ease follows the JS response")
	optics.command("home")
	check(optics.wantYaw == 0 and optics.wantPitch == -25 and optics.wantZoom == 1, "Home resets the gimbal and zoom")
	optics.command("arcade")
	check(pulse.active and optics.full, "Arcade enters the expanded view")
	pulse.input("exit")
	check(not pulse.active and optics.full, "Arcade preserves the expanded view")
	optics.command("full")
	optics.command("arcade")
	pulse.input("exit")
	check(not optics.full, "Arcade restores the pane view")
	optics.command("toggle")
	check(s.pages[2] == 2 and is_nan(optics.started), "Toggle restores the previous page")
	optics.reset()
	check(optics.mode == 0 and optics.stable and optics.gain == 1.0 and optics.contrast == 1.0, "Reset restores EO settings")

class Preview extends Node2D:
	var paint: Callable

	func _draw() -> void:
		paint.call(Canvas2D.new(self))

func drawPreview(canvas: Canvas2D, eo: bool) -> void:
	var ink: RefCounted = pulse.makeInk(canvas)
	if eo:
		optics.renderFull(ink)
		optics.overlay(ink)
		check(ink.hits.size() == 11 and ink.hits[0].k == "eo:mode", "Full screen shows all ten tools and pan area")
	else:
		ink.box2(0, 0, 1600, 900, "#000000")
		optics.overlay(ink)

func screenshot(arg: String) -> void:
	var eo: bool = arg.begins_with("--eo-shot=")
	if eo:
		pulse.stop()
		sim.s.orientation = Quaternion.IDENTITY
		sim.s.heading = 0.0
		optics.command("toggle")
		sim.s.time += 3.01
		optics.command("full")
		optics.command("mode")
		optics.update(0.0)
		optics.capture()
	else:
		pulse.start()
		pulse.round.best = 225
		pulse.input("orb0")
		pulse.advance(1.35)
		pulse.input("fire")
		pulse.advance(.13)
		pulse.input("orb1")
	var viewport: SubViewport = SubViewport.new()
	viewport.size = Vector2i(1600, 900)
	viewport.disable_3d = true
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	var surface: Preview = Preview.new()
	surface.paint = drawPreview.bind(eo)
	viewport.add_child(surface)
	root.add_child(viewport)
	for i: int in range(3):
		await process_frame
		await RenderingServer.frame_post_draw
	var image: Image = viewport.get_texture().get_image()
	if eo:
		var center: Color = image.get_pixel(800, 450)
		check(center.g > center.r + .1 and center.g > center.b + .1, "NVG shader tints the shared world green")
	else:
		check(image.get_pixel(800, 225).b < .18, "Pulse preview was drawn")
	check(image.save_png(arg.get_slice("=", 1)) == OK, "Save visual comparison frame")
	viewport.queue_free()

func run() -> void:
	await process_frame
	pulse = root.get_node("Pulse")
	optics = root.get_node("Optics")
	sim = root.get_node("Sim")
	sim.s.vol = false
	arcade()
	bindScene()
	controls()
	for arg: String in OS.get_cmdline_user_args():
		if arg.begins_with("--pulse-shot=") or arg.begins_with("--eo-shot="):
			await screenshot(arg)
	print("arcade_test: %d failure(s)" % failures)
	quit(1 if failures else 0)
