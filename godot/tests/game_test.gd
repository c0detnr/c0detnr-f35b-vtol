extends SceneTree

# Camera poses come from tests/golden/camera.json, dumped from render3d() of v91/game.js at 1600×900.
# The input checks follow REF/tests/keys.test.cjs and game.test.cjs.

var failures: int = 0
var checks: int = 0
var sim: Node
var flight: Node
var game: Node
var main: Node
var s: FlightState:
	get: return sim.s

func _initialize() -> void:
	run.call_deferred()

func check(condition: bool, message: String) -> void:
	checks += 1
	if not condition:
		failures += 1
		printerr("FAIL ", message)

func near(a: float, b: float, message: String, limit: float = 1e-3) -> void:
	check(absf(a - b) <= limit, "%s: %f instead of %f" % [message, a, b])

func run() -> void:
	await process_frame
	sim = root.get_node("Sim")
	flight = root.get_node("Flight")
	game = root.get_node("Game")
	game.camera = Camera3D.new()
	root.add_child(game.camera)
	cameras()
	head()
	game.camera.free()
	main = load("res://src/core/main.tscn").instantiate()
	root.add_child(main)
	while main.loading:
		await process_frame
	main.set_process(false)
	if is_instance_valid(game.menu) and game.menu.open:
		game.menu.close()
	browserKeys()
	shiftKeys()
	holdR()
	keyTable()
	viewKeys()
	mouseFlight()
	focusLoss()
	drags()
	cockpitPicks()
	trailing()
	starts()
	await main.stopAudio()
	main.queue_free()
	await process_frame
	print("game_test: %d checks, %d failures" % [checks, failures])
	quit(1 if failures else 0)

func cameras() -> void:
	var golden: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://tests/golden/camera.json"))
	game.W = 1600
	game.H = 900
	for row: Dictionary in golden.rows:
		sim.action("reset")
		s.motion = true
		s.speedFov = true
		s.lookFollow = false
		for key: String in row.state:
			s.set(key, row.state[key])
		s.orientation = Quaternion.from_euler(Vector3(s.pitch, -s.heading, -s.bank))
		s.time = 14.7
		game.lastView = -1
		game.burn = 0
		game.viewPreset(row.view)
		for i: int in row.steps.size():
			var step: Dictionary = row.steps[i]
			var label: String = "%s view %d step %d " % [row.name, row.view, i]
			for key: String in step.set:
				s.set(key, step.set[key])
			s.time = step.t
			if i == 1:
				if s.cam:
					game.orbit += .3
					game.elev += .1
				else:
					game.lookX += .9
					game.lookY -= .2
			if i == 3:
				game.focusDisplay(1)
			game.render3d(step.dt)
			var look: Array = [game.lookX, game.lookY, game.zoom, game.orbit, game.elev, game.distance]
			for j: int in 6:
				near(look[j], step.look[j], label + ["lookX", "lookY", "zoom", "orbit", "elev", "distance"][j])
			var pose: Transform3D = game.camera.global_transform
			var frame: Node = root.get_node("Frame")
			# The web has no trailing head.
			if not s.cam:
				pose.origin -= s.orientation * game.sway * (1 - game.focusWeight)
			var seen: Array = [pose.origin.x + frame.ox, pose.origin.y, pose.origin.z + frame.oz]
			for axis: Vector3 in [-pose.basis.z, pose.basis.y]:
				seen.append_array([axis.x, axis.y, axis.z])
			seen.append(game.camera.fov)
			for j: int in seen.size():
				near(seen[j], step.camera[j], label + ["x", "y", "z", "fx", "fy", "fz", "ux", "uy", "uz", "fov"][j], .001)

	sim.action("reset")
	s.lookFollow = true
	game.lastView = -1
	game.viewPreset(1)
	game.render3d(.1)
	for row: Array in golden.head:
		game.pointer = Vector2(row[0], row[1]) * Vector2(1600, 900)
		game.followPointer()
		game.easeHead(.016, .2)
		for j: int in 4:
			near([game.lookX, game.lookY, game.actualX, game.actualY][j], row[2 + j], "pointer head %d" % j)

# The head trails a turn by a little, comes back without swinging, and stays put when the motion setting is off.
func trailing() -> void:
	for motion: bool in [true, false]:
		fly("road")
		s.motion = motion
		s.lookFollow = false
		game.viewPreset(1)
		game.render3d(1)
		game.manualLook = true
		game.lookX = .6
		var largest: float = 0
		for i: int in 20:
			game.render3d(.016)
			largest = maxf(largest, game.sway.length())
			check(game.sway.x <= 0, "the head trails to the left of a right turn")
			var target: Vector3 = game.cockpit.poseOf(game.cockpit.find("near")).origin
			var at: Vector2 = game.camera.unproject_position(game.cockpit.to_global(target))
			check(game.pick3D(at.x, at.y).get("k", "") == "near", "the pointer stays true while the head moves")
		check(largest > .004 and largest < .02 if motion else largest == 0, "the head trails by %f m with motion %s" % [largest, motion])
		for i: int in 60:
			game.render3d(.016)
			check(game.sway.x <= 0, "the head does not swing past")
		near(game.sway.length(), 0, "the head is back", .0005)

# A temporary inspection restores the exact camera.
func head() -> void:
	sim.action("reset")
	game.viewPreset(6)
	game.orbit = 1.1
	game.zoom = 50
	game.inspect(true)
	check(game.view == 1 and not s.cam, "Tab looks into the cockpit")
	game.focusDisplay(2)
	check(game.focusedPane == 2 and game.reading != null, "focus inside an inspection")
	game.inspect(false)
	check(game.view == 6 and s.cam and game.reading == null and game.focusedPane == -1, "Tab release returns")
	near(game.orbit, 1.1, "orbit restored")

func down(code: String, shift: bool = false, repeat: bool = false) -> bool:
	return game.onkeydown(code, shift, repeat)

func press(code: String, shift: bool = false) -> bool:
	var blocked: bool = down(code, shift)
	game.onkeyup(code)
	return blocked

func wait(seconds: float) -> void:
	for i: int in roundi(seconds * 20):
		main.frame(.05)

func fly(start: String) -> void:
	if is_instance_valid(game.menu) and game.menu.open:
		game.menu.close()
	flight.startFlight({"start": start})

func browserKeys() -> void:
	fly("road")
	var state: Callable = func() -> String: return str([s.pages, s.down, game.view, s.power, sim.pause, sim.help])
	var before: String = state.call()
	for code: String in ["F5", "F6", "F11", "F12"]:
		check(not press(code), code + " is not ours")
	for modifier: int in 3:
		for code: String in ["KeyR", "KeyS", "KeyW", "KeyT", "KeyG", "KeyF", "KeyP", "KeyC", "KeyI", "Digit1", "Space", "ArrowLeft", "Tab"]:
			check(not game.onkeydown(code, false, false, modifier == 0, modifier == 1, modifier == 2), "modifier %d %s" % [modifier, code])
			game.onkeyup(code)
	wait(1.2)
	check(state.call() == before and s.time > 1, "shortcuts change nothing")
	for id: int in [1, 5]:
		for code: String in ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"]:
			game.viewPreset(id)
			check(down(code) and down(code, false, true) and down(code, true), code + " is taken")
			game.onkeyup(code)
	for pair: Array in [[KEY_W, "KeyW"], [KEY_3, "Digit3"], [KEY_KP_5, "Numpad5"], [KEY_UP, "ArrowUp"], [KEY_F9, "F9"],
			[KEY_BRACKETLEFT, "BracketLeft"], [KEY_SPACE, "Space"], [KEY_PAGEUP, "PageUp"], [KEY_ENTER, "Enter"]]:
		var event: InputEventKey = InputEventKey.new()
		event.physical_keycode = pair[0]
		check(game.physicalCode(event) == pair[1], "key code " + pair[1])
	var shift: InputEventKey = InputEventKey.new()
	shift.physical_keycode = KEY_SHIFT
	check(game.physicalCode(shift) == "ShiftLeft", "left shift")
	shift.location = KEY_LOCATION_RIGHT
	check(game.physicalCode(shift) == "ShiftRight", "right shift")

func shiftKeys() -> void:
	fly("deck")
	press("KeyK")
	wait(11)
	check(s.engine, "quick start")
	press("KeyI", true)
	check(s.pages[2] == 7 and game.reading != null, "Shift+I opens SYS")
	press("KeyI", true)
	check(game.reading == null, "Shift+I closes SYS")
	press("KeyI")
	check(s.pages[2] == 10, "I opens stores")
	press("KeyC", true)
	check(s.pages[0] == 6 and game.view == 1, "Shift+C opens the checklist")
	press("KeyC")
	check(s.cam, "C goes outside")
	press("KeyC")
	s.charge = 5
	press("KeyG", true)
	check(s.health.service > 0, "Shift+G calls the crew")
	fly("road")
	press("KeyG")
	check(s.down and not s.health.service, "G lowers the gear")

func holdR() -> void:
	fly("road")
	down("KeyR")
	wait(.8)
	check(game.resetHeld != null, "progress of the held reset")
	game.onkeyup("KeyR")
	wait(1)
	check(not s.ground and s.time > 1.5, "a short press keeps the flight")
	down("KeyR")
	wait(.6)
	game.onblur()
	sim.pause = false
	wait(.6)
	check(s.time > 2, "losing focus cancels the reset")
	down("KeyR")
	wait(1.1)
	check(s.time < .3 and not s.ground and s.engine, "the same flight begins again")
	for i: int in 30:
		down("KeyR", false, true)
		wait(.05)
	game.onkeyup("KeyR")
	check(s.time > 1.4, "key repeat does not reset again")
	fly("deck")
	press("KeyK")
	wait(11)
	down("KeyR")
	wait(1.1)
	game.onkeyup("KeyR")
	check(s.ground and not s.engine and not s.bat and sim.surface(s.x, s.z) == 0, "back to a cold deck")

func keyTable() -> void:
	var codes: Dictionary = {}
	for row: Dictionary in Keys.keyTable:
		check(row.label and row.description and row.group, "complete row " + row.label)
		for code: String in row.bind:
			check(not codes.has(code) and code not in ["F5", "F6", "F11", "F12"], "one binding for " + code)
			codes[code] = true

func viewKeys() -> void:
	fly("deck")
	press("KeyK")
	wait(11)
	var views: Array[int] = [1, 5, 11, 12, 6, 13, 7, 10]
	for i: int in views.size():
		press("Digit%d" % (i + 1))
		game.render3d(1)
		check(game.view == views[i] and s.cam == (i != 0), "key %d" % (i + 1))
		check(game.camera.global_transform.is_finite(), "finite camera %d" % views[i])
	press("Digit8", true)
	check(game.view == 8, "Shift+8")
	press("Digit3", true)
	check(game.view == 3 and not s.cam, "Shift+3")
	press("Digit1")
	game.render3d(1)
	var wide: float = game.camera.fov
	down("KeyZ")
	game.render3d(1)
	check(game.camera.fov < wide * .6, "Z zooms in")
	game.onkeyup("KeyZ")
	game.render3d(1)
	near(game.camera.fov, wide, "Z zooms back", .05)
	press("Digit7")
	down("Tab")
	check(not s.cam, "Tab from outside")
	game.onkeyup("Tab")
	check(s.cam and game.view == 7, "Tab back outside")
	# Right double click recentres the head.
	press("Digit1")
	game.lookX = .66
	for i: int in 2:
		game.onpointerdown(Vector2(415, 236), MOUSE_BUTTON_RIGHT)
		game.onpointerup()
	check(game.lookX == 0 and game.view == 1, "right double click recentres")
	game.onpointerdown(Vector2(415, 236), MOUSE_BUTTON_RIGHT)
	game.onpointermove(Vector2(425, 236), Vector2(10, 0))
	game.onpointerup()
	near(game.lookX, .036 * game.zoom / 72, "right drag turns the head")
	game.viewPreset(11)
	game.onwheel(Vector2(800, 300), 1000)
	near(game.distance, 88, "fixed camera zoom")

func mouseFlight() -> void:
	fly("road")
	s.mouse = false
	press("KeyM")
	check(s.mouse and game.stickActive(), "M takes the mouse")
	game.pointer = Vector2(700, 400)
	game.onpointermove(Vector2(760, 370), Vector2(60, -30))
	near(s.stickX, minf(1, 60 * s.sensitivity / (game.H * .28)), "stick x")
	check(s.stickY < 0, "stick y")
	game.onpointermove(Vector2(2000, -900), Vector2(5000, -5000))
	check(s.stickX == 1 and s.stickY == -1, "stick limits")
	game.onpointerdown(Vector2(700, 400), MOUSE_BUTTON_LEFT)
	game.onpointerup()
	check(s.stickX == 0 and s.stickY == 0, "click centres the stick")
	down("Tab")
	check(not game.flyingMouse(), "Tab frees the mouse")
	game.onkeyup("Tab")
	check(game.flyingMouse(), "Tab release flies again")
	press("Escape")
	check(sim.pause and not game.stickActive(), "Esc pauses")
	sim.pause = false
	press("KeyM")
	check(not s.mouse, "M gives the mouse back")

func focusLoss() -> void:
	fly("road")
	down("KeyW")
	game.drag = "look"
	game.onblur()
	check(sim.pause and sim.keys.is_empty() and game.drag.is_empty(), "focus loss pauses in the air")
	main.frame(.05)
	if is_instance_valid(game.menu):
		check(game.menu.open and game.menu.mode == "pause", "and brings up the menu")
	fly("deck")
	game.onblur()
	check(not sim.pause, "a cold aircraft keeps its clock")
	fly("road")
	s.crash = "Sea impact"
	var time: float = s.time
	main.frame(.05)
	check(s.time == time, "a crash stops the clock")
	if is_instance_valid(game.menu):
		check(game.menu.open and game.menu.mode == "crash", "crash menu")
		var event: InputEventKey = InputEventKey.new()
		event.physical_keycode = KEY_R
		event.pressed = true
		root.push_input(event)
		wait(1.1)
		check(not game.menu.open and not s.crash and not sim.pause, "hold R restarts after a crash")

# Dragging a control that the cockpit reports under the pointer.
func drags() -> void:
	fly("road")
	game.viewPreset(3)
	s.brightness = 1
	game.drag = "brightness"
	game.dragX = 500
	game.dragY = 500
	game.dragPower = 0
	game.onpointermove(Vector2(410, 500), Vector2(-90, 0))
	near(s.brightness, .5, "horizontal knob drag")
	game.onpointermove(Vector2(410, 455), Vector2(0, -45))
	game.onpointerup()
	near(s.brightness, .75, "vertical knob drag")
	game.drag = "brightness"
	game.dragPower = 0
	game.onpointerup()
	near(s.brightness, .8, "knob click")
	game.drag = "throttle"
	game.dragPower = .5
	game.dragY = 300
	game.onpointermove(Vector2(0, 253), Vector2.ZERO)
	near(s.power, .7, "throttle drag")
	game.onpointerup()
	game.drag = "flap"
	game.dragPower = 0
	game.dragX = 0
	game.dragY = 100
	game.onpointermove(Vector2(0, 160), Vector2.ZERO)
	game.onpointerup()
	check(s.flap == 2, "flap lever drag")

func cockpitPicks() -> void:
	if not is_instance_valid(game.cockpit):
		return
	fly("deck")
	press("KeyK")
	wait(11)
	game.viewPreset(3)
	game.render3d(1)
	var cabin: Node3D = game.cockpit
	for i: int in 3:
		sim.action("page:%d:8" % i)
	game.render3d(1)
	for i: int in 3:
		var plane: Node3D = cabin.get("screenPlane")
		var center: Vector3 = plane.to_global(Vector3((i - 1) * .773 / 3, 0, 0))
		var at: Vector2 = game.camera.unproject_position(center)
		game.onpointerdown(at, MOUSE_BUTTON_MIDDLE)
		game.render3d(1)
		check(game.focusedPane == i and game.reading != null, "MFD %d takes focus" % i)
		check(game.camera.unproject_position(center).distance_to(Vector2(game.W, game.H) / 2) < 1, "MFD %d centered" % i)
		game.closeFocus()
		game.render3d(1)
	for row: Array in [[9, "engine"], [4, "nav"], [8, "ack"]]:
		game.viewPreset(row[0])
		game.render3d(1)
		var entry: Dictionary = cabin.call(&"find", row[1])
		var pose: Transform3D = cabin.call(&"poseOf", entry)
		var at: Vector2 = game.camera.unproject_position(cabin.to_global(pose.origin))
		check(game.pick3D(at.x, at.y).get("k", "") == row[1], "ray picks " + row[1])
		game.onpointerdown(at, MOUSE_BUTTON_MIDDLE)
		check(game.reading != null, "control takes focus " + row[1])
		game.closeFocus()

func starts() -> void:
	check(root.get_camera_3d() == game.camera and game.camera.current, "active flight camera")
	near(game.camera.near, .02, "camera near")
	near(game.camera.far, 385000, "camera far")
	if is_instance_valid(game.menu):
		game.menu.open_menu()
		game.menu.enter("settings")
		check(game.menu.current == "settings", "settings opens from the main menu")
		game.menu.write("fov", 78)
		near(s.fov, 78, "settings change the pilot FOV")
		game.menu.write("fov", 72)
		game.menu.back()
	for start: Dictionary in flight.flightStarts:
		if is_instance_valid(game.menu):
			game.menu.open_menu()
			game.menu.enter("new")
			check(game.menu.current == "new", "New Flight opens for " + start.id)
			game.menu.draft.start = start.id
			game.menu.launch()
			check(not game.menu.open and flight.flight.start == start.id, "menu launches " + start.id)
		else:
			fly(start.id)
		var initialView: int = game.view
		wait(.5)
		check(not s.crash and s.time > .4 and game.camera.global_transform.is_finite(), "start " + start.id)
		check(game.view == initialView, "the first frame retains the selected initial view")
		for id: int in 17:
			sim.action("view%d" % id)
			main.frame(.016)
			check(game.view == id and game.camera.global_transform.is_finite() and game.camera.fov > 10, "%s view %d" % [start.id, id])
