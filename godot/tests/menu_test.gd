extends SceneTree
# The menu driven the way a player does: keys first, then what the aircraft and the page show.

const stored: String = "user://settings.cfg"
const spare: String = "user://settings.cfg.before-test"
const physical: Dictionary = {
	"ArrowUp": KEY_UP, "ArrowDown": KEY_DOWN, "ArrowLeft": KEY_LEFT, "ArrowRight": KEY_RIGHT, "Enter": KEY_ENTER, "Escape": KEY_ESCAPE,
	"Tab": KEY_TAB, "Space": KEY_SPACE, "F1": KEY_F1, "Home": KEY_HOME, "End": KEY_END, "PageUp": KEY_PAGEUP, "KeyK": KEY_K, "KeyB": KEY_B, "KeyO": KEY_O,
	"KeyW": KEY_W, "KeyC": KEY_C, "KeyR": KEY_R, "KeyG": KEY_G, "KeyV": KEY_V,
}

var sim: Node
var cfg: Node
var flight: Node
var weather: Node
var game: Node
var menu: CanvasLayer
var failures: int = 0

func _initialize() -> void:
	run.call_deferred()

func run() -> void:
	await process_frame
	sim = root.get_node("Sim")
	cfg = root.get_node("Cfg")
	flight = root.get_node("Flight")
	weather = root.get_node("Weather")
	game = root.get_node("Game")
	root.size = Vector2i(1280, 720)
	# The player's own settings come back at the end, or at the next run after a crash.
	if not FileAccess.file_exists(spare) and FileAccess.file_exists(stored):
		DirAccess.copy_absolute(stored, spare)
	cfg.settings.clear()
	menu = load("res://src/ui/menu.gd").new()
	root.add_child(menu)
	menu.setup()
	reload()
	for step: Callable in [testMain, testNewFlight, testSettings, testDamaged, testRegister, testChoices, testPause, testConditions,
			testHelp, testCrash, testKept, testMouse, testGamepad, testResize, testMap]:
		await step.call()
		await process_frame
	menu.free()
	var playbacks: Array[WeakRef] = root.get_node("Sound").stopPlayback()
	var deadline := Time.get_ticks_msec() + 1000
	while Time.get_ticks_msec() < deadline and playbacks.any(func(ref: WeakRef) -> bool: return ref.get_ref() != null):
		await process_frame
	cfg.settings.clear()
	DirAccess.remove_absolute(stored)
	if FileAccess.file_exists(spare):
		DirAccess.rename_absolute(spare, stored)
	print("Menu checks: %d failures" % failures)
	quit(1 if failures else 0)

func check(ok: bool, description: String) -> void:
	if not ok:
		failures += 1
		printerr("FAILED: ", description)

func same(got: Variant, wanted: Variant, description: String) -> void:
	check(got == wanted, "%s: %s instead of %s" % [description, got, wanted])

func press(code: String, character: String = "") -> void:
	var event: InputEventKey = InputEventKey.new()
	event.physical_keycode = physical.get(code, KEY_NONE)
	event.pressed = true
	if character:
		event.unicode = character.unicode_at(0)
	root.push_input(event)
	if not root.is_input_handled():
		game.onkeydown(code, false, false, false, false, false, character)
		game.onkeyup(code)

func fly(seconds: float) -> void:
	for i: int in roundi(seconds * 10):
		var still: bool = sim.pause or sim.help or sim.s.crash
		weather.tick(0.0 if still else .1)
		for j: int in 0 if still else 12:
			sim.simulate(1.0 / 120)
		menu.sync()

func focus() -> Control:
	return root.gui_get_focus_owner()

func focused() -> String:
	var at: Control = focus()
	return "" if not at else at.label if at.get(&"label") else str(at.name)

func names() -> Array:
	return menu.stops(menu.rail).map(func(button: Control) -> String: return button.label)

func opening(label: String) -> void:
	for i: int in 12:
		if focused() == label:
			break
		press("ArrowDown")
	same(focused(), label, "an entry is reached by keyboard")
	press("Enter")

# The game started again: new aircraft state, same disk.
func reload() -> void:
	cfg.settings.clear()
	cfg.settings.load(stored)
	sim.s = sim.State.new()
	cfg.loadSettings(sim.s)
	flight.startFlight({})
	menu.open_menu()

func everyText(part: Node) -> String:
	var all: String = ""
	for child: Node in part.get_children():
		if child.get(&"text") is String:
			all += child.text + "\n"
		if child.get(&"label") is String:
			all += child.label + "\n"
		if child.get(&"rows") is Array:
			for row: Array in child.rows:
				all += "%s\n%s\n" % row
		if child.get(&"options") is Array and child.get(&"cells") is Array:
			all += "\n".join(child.options.map(str))
		all += everyText(child)
	return all

func launch(start: String) -> void:
	flight.startFlight({"start": start})
	if menu.open:
		menu.close()

func testMain() -> void:
	check(menu.open and menu.covers, "the game opens on the menu")
	same(names(), ["New Flight", "World Map", "Settings", "About", "Quit"], "only the entries that work")
	for code: String in ["KeyK", "KeyB", "KeyO", "KeyW", "KeyC", "F1", "Escape", "KeyR"]:
		press(code)
	fly(3)
	check(menu.open and sim.s.time == 0 and not sim.s.bat and not sim.s.quick and sim.s.open and not sim.s.cam and not sim.help, "flight keys and time stand still")
	same(sim.keys.size(), 0, "no key stays down")

func testNewFlight() -> void:
	opening("New Flight")
	check(menu.open and focused() == "fly-start" and focus().index == 0, "the carrier is preselected")
	press("Enter")
	check(not menu.open and not sim.pause, "Enter starts the flight")
	fly(1)
	check(sim.s.time > .5 and sim.s.ground and sim.s.brake and not sim.s.engine and not sim.s.bat, "a cold aircraft on the carrier")

func testSettings() -> void:
	menu.open_menu()
	opening("Settings")
	menu.find("set-volume").value = .3
	menu.find("set-invert").grab_focus()
	press("Enter")
	menu.find("set-voices").grab_focus()
	press("ArrowLeft")
	press("ArrowLeft")
	menu.find("set-quality").grab_focus()
	press("ArrowRight")
	check(sim.s.autoQuality and sim.s.quality == 1, "Auto quality")
	press("ArrowRight")
	var s: Object = sim.s
	check(s.volume == .3 and s.invert and not s.voices and s.quality == 0 and not s.autoQuality, "settings apply at once")
	menu.find("set-fov").grab_focus()
	press("ArrowLeft")
	same(s.fov, 70.0, "a slider moves one step")
	press("End")
	same(s.fov, 88.0, "a slider jumps to its end")
	menu.find("set-fov").value = 72
	menu.find("set-exterior").click()
	same(s.instruments, 1, "Exterior HUD off")
	menu.find("set-exterior").click()
	press("Escape")
	same(focused(), "Settings", "Back returns to its entry")
	opening("New Flight")
	press("Enter")
	flight.startFlight()
	check(sim.s.volume == .3 and sim.s.invert, "settings survive a restart")
	reload()
	check(sim.s.volume == .3 and sim.s.invert and not sim.s.voices and sim.s.quality == 0 and not sim.s.autoQuality, "settings survive a new session")
	same(cfg.settings.get_section_keys("settings").size(), 4, "only changes are stored")
	menu.close()
	sim.adjust("fov", 2)
	menu.notification(Node.NOTIFICATION_WM_CLOSE_REQUEST)
	reload()
	same(sim.s.fov, 76.0, "a change made in flight is stored when the window closes")

func testDamaged() -> void:
	for bad: Variant in [null, 7, [], {"volume": "loud", "fov": null, "invert": 1, "quality": 9, "sensitivity": 1e9, "gear": 0}]:
		cfg.settings.clear()
		if bad is Dictionary:
			for key: String in bad:
				cfg.settings.set_value("settings", key, bad[key])
		cfg.settings.set_value("flight", "draft", bad)
		cfg.settings.set_value("window", "fullscreen", bad)
		cfg.save()
		reload()
		check(menu.open and sim.s.volume == .72 and sim.s.fov == 72 and not sim.s.invert and sim.s.quality == 2 and sim.s.sensitivity <= 2 and sim.s.gear == 1, "damaged settings fall back")
		opening("New Flight")
		same(focus().index, 0, "a damaged draft falls back")
		press("Escape")
	cfg.settings.clear()
	DirAccess.remove_absolute(stored)

func testRegister() -> void:
	var seen: Dictionary = {"saved": false, "resumed": false}
	var before: Dictionary = menu.entries.resume
	menu.register("resume", {"label": "Resume Flight", "note": "Saved", "available": func() -> bool: return seen.saved, "open": func() -> void: seen.resumed = true})
	reload()
	check("Resume Flight" not in names(), "an unavailable entry is hidden")
	seen.saved = true
	menu.open_menu()
	same(names(), ["New Flight", "Resume Flight", "World Map", "Settings", "About", "Quit"], "a later module brings an entry to life")
	opening("Resume Flight")
	check(seen.resumed, "its own action runs")
	menu.register("resume", before)

func testChoices() -> void:
	reload()
	opening("New Flight")
	var starts: Control = focus()
	for pair: Array in [["ArrowRight", "approach"], ["ArrowLeft", "deck"], ["ArrowLeft", "deck"], ["ArrowDown", "port"], ["ArrowUp", "deck"], ["ArrowDown", "port"], ["ArrowRight", "roof"], ["ArrowDown", "bay"]]:
		press(pair[0])
		same(flight.flightStarts[starts.index].id, pair[1], "the grid of starts after " + pair[0])
	var page: String = everyText(menu.pane)
	check("Cross the coastline" in page and "GAU-22/A" in page and "Failures" not in page, "the page describes the start")
	menu.find("fly-time").pick(2)
	menu.find("fly-weapon").pick(5)
	menu.find("fly-flag").pick(1)
	menu.find("fly-assist").grab_focus()
	press("ArrowRight")
	menu.find("fly-damper").grab_focus()
	press("Enter")
	menu.find("fly-fuel").value = 60
	starts.grab_focus()
	press("ArrowUp")
	press("ArrowDown")
	while starts.index < 11:
		starts.steer("ArrowRight")
	var seen: Array = []
	for i: int in 40:
		press("ArrowDown")
		if focus() == starts:
			break
		seen.append(focused())
	for id: String in ["fly-takeoff", "fly-guide", "fly-parkAuto", "Start Flight", "Back"]:
		check(id in seen, "Down passes " + id)
	same(focus(), starts, "Down comes round to the starts")
	starts.pick(6)
	press("Enter")
	check(not menu.open and not sim.s.ground, "Enter on a start flies at once")
	var config: Dictionary = flight.flight.duplicate()
	config.erase("assists")
	same(config, {"start": "bay", "time": "NIGHT", "weapon": 5, "fuel": 60.0, "freeFuel": false, "flag": "ua", "failures": "OFF"}, "the chosen flight")
	check(sim.s.assist and sim.s.damper and not sim.s.level and weather.dark == 1 and sim.s.fuel == 60, "the choices reach the aircraft")
	reload()
	opening("New Flight")
	same(focus().index, 6, "the choices are remembered")
	press("Escape")
	check(menu.open, "Back stays in the menu")

func testPause() -> void:
	launch("high")
	fly(1)
	press("Escape")
	fly(.1)
	check(menu.open and sim.pause and not menu.covers, "Escape pauses")
	same(names(), ["Resume", "World Map", "Restart Flight", "Conditions", "Settings", "Controls", "Main Menu", "Quit"], "the pause menu")
	check("1,870" not in everyText(menu.pane) and "Altitude" in everyText(menu.pane), "the state of the flight is beside it")
	var t: float = sim.s.time
	press("KeyG")
	press("KeyV")
	fly(2)
	check(sim.s.time == t and not sim.s.down and not sim.s.vtol, "the aircraft stands still")
	press("Escape")
	fly(1)
	check(not menu.open and not sim.pause and sim.s.time > t, "the same key resumes")
	game.onblur()
	fly(.1)
	check(menu.open, "a window without focus shows the menu")
	press("Enter")
	check(not menu.open, "Enter resumes")

func testConditions() -> void:
	launch("high")
	press("Escape")
	fly(.1)
	opening("Conditions")
	menu.find("now-time").pick(4)
	menu.find("now-rain").click()
	menu.find("now-wind").grab_focus()
	press("Enter")
	menu.find("now-assist").grab_focus()
	press("ArrowRight")
	menu.find("now-fuel").click()
	press("Escape")
	press("Escape")
	fly(1)
	var holds: Callable = func() -> bool: return weather.rain and weather.wet > .2 and weather.dark == 1 and not sim.s.windOn and sim.s.assist and sim.s.freeFuel
	check(holds.call(), "conditions change in flight")
	press("Escape")
	fly(.1)
	opening("Restart Flight")
	check(not menu.open and sim.s.time == 0, "the flight restarts")
	fly(1)
	check(holds.call(), "conditions hold after a restart")
	sim.s.windOn = true

func testHelp() -> void:
	launch("high")
	press("F1")
	fly(.2)
	check(menu.open, "F1 opens the keys")
	var page: String = everyText(menu.pane)
	for row: Dictionary in Keys.keyTable:
		check(row.label in page and row.description in page, "the page lists " + row.label)
	press("F1")
	fly(.5)
	check(not menu.open and not sim.help and not sim.pause and sim.s.time > 0, "F1 returns straight to the flight")
	press("Slash", "?")
	fly(.1)
	check(menu.open, "the question mark opens the keys too")
	press("Slash", "?")
	check(not menu.open, "and closes them")
	press("Escape")
	fly(.1)
	press("F1")
	press("Escape")
	check(menu.open, "inside the pause menu it only goes back")
	press("Escape")

func testCrash() -> void:
	launch("rift")
	sim.s.crash = "Water impact"
	fly(.1)
	check(menu.open and "WATER IMPACT" in everyText(menu.pane) and "Lost" in everyText(menu.pane), "a crash ends in a report")
	same(names(), ["Restart Flight", "New Flight", "Main Menu"], "with a way back")
	press("Escape")
	check(menu.open, "Escape does not close it")
	press("Enter")
	check(not menu.open and not sim.s.crash and not sim.s.ground, "the flight starts again")
	fly(1)
	check(sim.s.time > .5, "and runs")

func testKept() -> void:
	launch("high")
	fly(1)
	press("Escape")
	fly(.1)
	opening("Main Menu")
	var t: float = sim.s.time
	fly(1)
	check(sim.s.time == t and "New Flight" in names() and "Resume Flight" in names(), "the main menu keeps the paused flight")
	opening("Resume Flight")
	check(not menu.open, "and returns to it")

func clickAt(at: Vector2, twice: bool = false) -> void:
	for down: bool in [true, false]:
		var event: InputEventMouseButton = InputEventMouseButton.new()
		event.button_index = MOUSE_BUTTON_LEFT
		event.button_mask = MOUSE_BUTTON_MASK_LEFT if down else 0
		event.position = at
		event.global_position = at
		event.pressed = down
		event.double_click = twice and down
		root.push_input(event)

func testMouse() -> void:
	reload()
	clickAt(menu.stops(menu.rail)[2].get_global_rect().get_center())
	same(menu.current, "settings", "a click opens an entry")
	var before: bool = sim.s.invert
	var invert: Control = menu.find("set-invert")
	clickAt(invert.get_global_rect().get_center())
	same(sim.s.invert, not before, "a click turns a switch")
	clickAt(invert.get_parent().global_position + Vector2(20, 20))
	same(sim.s.invert, before, "a click on its name turns it back")
	var quality: Control = menu.find("set-quality")
	clickAt(quality.global_position + quality.cells[0].get_center())
	same(sim.s.quality, 0, "a click picks an option")
	menu.back()
	clickAt(menu.stops(menu.rail)[0].get_global_rect().get_center())
	var starts: Control = menu.find("fly-start")
	clickAt(starts.global_position + starts.cards[4].get_center())
	same(starts.index, 4, "a click picks a start")
	clickAt(starts.global_position + starts.cards[4].get_center(), true)
	check(not menu.open and flight.flight.start == "road", "a double click flies it")

func testMap() -> void:
	reload()
	var mouse: bool = sim.s.mouse
	opening("World Map")
	var chart: Control = menu.find("WorldMap")
	var limit := Time.get_ticks_msec() + 15000
	while not chart.texture and Time.get_ticks_msec() < limit:
		await process_frame
	check(chart.texture != null, "terrain loaded")
	var anchor := Vector2(350, 240)
	var world: Vector2 = chart.world(anchor)
	chart.zoom(anchor, 0.8)
	check(world.distance_to(chart.world(anchor)) < 0.1, "zoom anchors on pointer")
	chart.fit()
	var east: Dictionary = root.get_node("Geo").airfields[1]
	await process_frame
	clickAt((chart.project(chart.positionOf(east)) + Vector2(32, 0)) * chart.unit)
	same(chart.selected.id, east.id, "select an airport outside cockpit range")
	await process_frame
	clickAt(chart.buttons.route.get_center() * chart.unit)
	clickAt(chart.project(Vector2(14000, -18000)) * chart.unit)
	clickAt(chart.project(Vector2(24000, -23000)) * chart.unit)
	same(chart.points.size(), 3, "insert two waypoints before the runway")
	if chart.points.size() != 3:
		return
	var drag := InputEventMouseButton.new()
	drag.button_index = MOUSE_BUTTON_LEFT
	drag.pressed = true
	drag.position = chart.project(chart.positionOf(chart.points[0])) * chart.unit
	chart._gui_input(drag)
	var motion := InputEventMouseMotion.new()
	motion.position = chart.project(Vector2(18000, -20000)) * chart.unit
	chart._gui_input(motion)
	drag.position = motion.position
	drag.pressed = false
	chart._gui_input(drag)
	check(absf(chart.points[0].x - 18000) < 0.1, "move a waypoint")
	drag.button_index = MOUSE_BUTTON_RIGHT
	drag.position = chart.project(chart.positionOf(chart.points[1])) * chart.unit
	drag.pressed = true
	chart._gui_input(drag)
	same(chart.points.size(), 2, "delete a waypoint")
	if "--capture" in OS.get_cmdline_user_args():
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("user://chart.png")
	chart.activate("wind")
	await process_frame
	check(chart.showWind, "wind layer toggles")
	if "--capture" in OS.get_cmdline_user_args():
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("user://wind.png")
	press("Enter")
	same(menu.current, "new", "carry route into flight setup")
	press("Enter")
	check(sim.s.route.size() == 2 and sim.target().name == "WP 01", "active leg on NAV")
	var remaining: float = sim.routeDistance(sim.s.route, sim.s.x, sim.s.z)
	check(remaining > sim.target().d, "remaining distance includes final leg")
	sim.s.mouse = true
	press("Escape")
	fly(0.1)
	opening("World Map")
	chart = menu.find("WorldMap")
	chart.activate("clear")
	press("Escape")
	same(sim.s.route.size(), 2, "abandon edits without altering NAV")
	opening("World Map")
	chart = menu.find("WorldMap")
	chart.removePoint(0)
	press("Enter")
	check(not menu.open and sim.target().id == east.id and sim.s.mouse, "resume to selected runway without changing input mode")
	sim.s.mouse = mouse

func testGamepad() -> void:
	reload()
	var tap: Callable = func(button: JoyButton) -> void:
		for down: bool in [true, false]:
			var event: InputEventJoypadButton = InputEventJoypadButton.new()
			event.button_index = button
			event.pressed = down
			root.push_input(event)
	var tilt: Callable = func(amount: float) -> void:
		var event: InputEventJoypadMotion = InputEventJoypadMotion.new()
		event.axis = JOY_AXIS_LEFT_Y
		event.axis_value = amount
		root.push_input(event)
	tap.call(JOY_BUTTON_DPAD_DOWN)
	same(focused(), "World Map", "the pad reaches the chart")
	tap.call(JOY_BUTTON_DPAD_DOWN)
	same(focused(), "Settings", "the pad moves down")
	tilt.call(.9)
	tilt.call(1.0)
	same(focused(), "About", "a held stick counts once")
	menu._process(.5)
	same(focused(), "Quit", "and repeats after a while")
	tilt.call(0.0)
	tilt.call(-.9)
	tilt.call(0.0)
	tap.call(JOY_BUTTON_A)
	same(menu.current, "about", "A opens")
	tap.call(JOY_BUTTON_B)
	same(menu.current, "", "B goes back")

func testResize() -> void:
	reload()
	opening("New Flight")
	menu.find("fly-flag").grab_focus()
	menu.find("fly-fuel").value = 45
	for size: Vector2i in [Vector2i(960, 600), Vector2i(2560, 1080), Vector2i(1280, 720)]:
		root.size = size
		menu.relayout()
		await process_frame
		same(focused(), "fly-flag", "the focus holds at %s" % size)
		same(menu.find("fly-fuel").value, 45.0, "the choices hold at %s" % size)
		var view: Rect2 = menu.body.get_global_rect().grow(1)
		check(view.encloses(menu.find("fly-flag").get_global_rect()), "the focused control is in view at %s" % size)
	menu.close()
