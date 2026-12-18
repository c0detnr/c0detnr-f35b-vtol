extends SceneTree

const scene: String = "res://src/core/main.tscn"
const fixture: String = "res://tests/golden/parity.json"

var main: Node
var game: Node
var sim: Node
var flight: Node
var stores: Node
var optics: Node
var pulse: Node
var weather: Node
var radio: Node
var sound: Node
var played: Array[String] = []
var golden: Dictionary
var checks: int
var failures: int
var s: FlightState:
	get: return sim.s

func _initialize() -> void:
	run.call_deferred()

func check(ok: bool, message: String) -> void:
	checks += 1
	if not ok:
		failures += 1
		printerr("FAIL ", message)

func run() -> void:
	await process_frame
	await setup()
	for role: String in main.roles:
		check(is_instance_valid(game.get(role)), "main scene loads " + role)
	var keys: Array = golden.keyTable.duplicate(true)
	for key: Dictionary in keys:
		if key.label == "N":
			key.description = "Next NAV destination"
	check(Keys.keyTable == keys, "browser key table with V10 navigation")
	for row: Dictionary in golden.keyRuns:
		key_case(row)
	for i: int in golden.starts.size():
		var row: Dictionary = golden.starts[i]
		reset("deck")
		game.menu.open_menu()
		menu_entry("new")
		var start: Control = game.menu.find("fly-start")
		start.grab_focus()
		var step: String = "ArrowRight" if start.index < i else "ArrowLeft"
		for passes: int in absi(i - start.index):
			tap_key(step)
		tap_key("Enter")
		check(not game.menu.open and flight.flight.start == row.id, "menu launches " + row.id)
		expect(row.state, "start " + row.id)
		await process_frame
	for row: Dictionary in golden.views:
		reset("road")
		# Two presets have no direct key. Exercise their production dispatch and render too.
		game.run("view%d" % int(row.id))
		expect(row.state, "view %d" % int(row.id))
		game.render3d(.016)
		check(game.camera.global_transform.is_finite(), "finite view %d" % int(row.id))
	touch_cases()
	planned_nav()
	checklist_brake()
	gesture_cases()
	radio_cases()
	menu_cases()
	arcade_cases()
	optics_cases()
	for row: Dictionary in golden.systemsRuns:
		reset(row.start, row.setup)
		tap_key(row.key)
		var tick: int = 0
		for sample: Dictionary in row.samples:
			var stop: int = int(sample.tick)
			for i: int in range(tick, stop):
				main.advanceClock(1.0 / 120)
			expect(sample.state, "%s systems tick %d" % [row.key, stop])
			tick = stop
	await main.stopAudio()
	main.queue_free()
	await process_frame
	print("parity_test: %d checks, %d failures" % [checks, failures])
	quit(1 if failures else 0)

func setup() -> void:
	root.size = Vector2i(1600, 900)
	game = root.get_node("Game")
	sim = root.get_node("Sim")
	flight = root.get_node("Flight")
	stores = root.get_node("Stores")
	optics = root.get_node("Optics")
	pulse = root.get_node("Pulse")
	weather = root.get_node("Weather")
	radio = root.get_node("Radio")
	sound = root.get_node("Sound")
	sound.child_entered_tree.connect(record_clip)
	golden = JSON.parse_string(FileAccess.get_file_as_string(fixture))
	main = (load(scene) as PackedScene).instantiate()
	root.add_child(main)
	while main.loading:
		await process_frame
	main.set_process(false)
	game.menu.close()

func reset(id: String, setup: String = "") -> void:
	if game.menu.open:
		game.menu.close()
	var defaults: FlightState = FlightState.new()
	for field: String in FlightState.DEFAULT_KEYS:
		s.set(field, defaults.get(field))
	flight.startFlight({"start": id})
	game.lastPress = ""
	game.perfVisible = false
	played.clear()
	match setup:
		"outside": game.viewPreset(5)
		"service":
			s.charge = 5
			s.fuel = 50
		"controls":
			s.guardMax = true
			s.guardFuel = true

func value(key: String) -> Variant:
	match key:
		"keys":
			var held: Array = sim.keys.keys().filter(func(code: String) -> bool: return sim.keys[code])
			held.sort()
			return held
		"pause", "help": return sim.get(key)
		"reading", "inspection": return game.get(key) != null
		"view", "perfVisible", "resetHeld", "lastPress", "drag", "headRoll", "lookX", "lookY", "zoom": return game.get(key)
		"health": return s.health.screen
		"healthOffset": return s.health.offset
		"service": return s.health.service
		"store": return stores.mode
		"bay": return stores.manual
		"full": return optics.full
		"pulse": return pulse.active
		"eoMode": return optics.mode
		"eoStable": return optics.stable
		"eoZoom": return optics.wantZoom
		"eoGain": return optics.gain
		"eoContrast": return optics.contrast
		"eoYaw": return optics.wantYaw
		"eoPitch": return optics.wantPitch
		"weather": return weather.mode
		"rain": return weather.rain
		"radioVolume": return radio.volume
		"radioMuted": return radio.muted
		"radioListing": return radio.listing
		"radioLoop": return radio.loop
		"velocity": return {"x": s.velocity64.x, "y": s.velocity64.y, "z": s.velocity64.z}
		"lean": return [game.leanOffset.x, game.leanOffset.y, game.leanOffset.z]
		_: return s.get(key)

func same(actual: Variant, expected: Variant) -> bool:
	if actual is float or actual is int:
		return (expected is float or expected is int) and absf(float(actual) - float(expected)) < .003
	if actual is Dictionary and expected is Dictionary:
		return actual.size() == expected.size() and expected.keys().all(func(k: String) -> bool: return same(actual.get(k), expected[k]))
	if actual is Array and expected is Array:
		if actual.size() != expected.size():
			return false
		for i: int in actual.size():
			if not same(actual[i], expected[i]):
				return false
		return true
	return actual == expected

func expect(expected: Dictionary, label: String) -> void:
	for field: String in expected:
		var actual: Variant = value(field)
		check(same(actual, expected[field]), "%s %s = %s (JS %s)" % [label, field, actual, expected[field]])

func record_clip(node: Node) -> void:
	var stream: AudioStream = (node as AudioStreamPlayer).stream
	if stream != null and stream.resource_path.begins_with("res://assets/audio/fx/"):
		played.append(stream.resource_path.get_file().get_basename())

func expect_sound(expected: Array, label: String) -> void:
	var after: int = 0
	for key: String in expected:
		var clip: String = sound.clipForKey(key, key in sound.SWITCHES and bool(s.get(key)))
		if clip.is_empty():
			continue
		var at: int = played.find(clip, after)
		check(at >= 0, "%s plays %s for %s" % [label, clip, key])
		after = at + 1 if at >= 0 else after

func key_event(spec: String, pressed: bool) -> void:
	var code: String = spec.get_slice("+", 1) if spec.contains("+") else spec
	var event: InputEventKey = InputEventKey.new()
	event.pressed = pressed
	event.shift_pressed = spec.contains("+")
	if code.begins_with("Key"):
		event.physical_keycode = code.unicode_at(3) as Key
	elif code.begins_with("Digit"):
		event.physical_keycode = code.unicode_at(5) as Key
	elif code.begins_with("F") and code.substr(1).is_valid_int():
		event.physical_keycode = (KEY_F1 + code.substr(1).to_int() - 1) as Key
	elif code.begins_with("Shift"):
		event.physical_keycode = KEY_SHIFT
		event.location = KEY_LOCATION_RIGHT if code == "ShiftRight" else KEY_LOCATION_LEFT
	else:
		event.physical_keycode = game.keyCodes.find_key(code)
	root.push_input(event, true)

func key_case(row: Dictionary) -> void:
	reset(row.start, row.setup)
	if row.key in ["ShiftLeft", "ShiftRight"]:
		key_event("ArrowUp", true)
	if row.key == "KeyZ":
		game.render3d(1)
	var fov: float = game.camera.fov
	key_event(row.key, true)
	expect(row.down, row.key + " down " + row.setup)
	if row.key == "KeyZ":
		game.renderCamera(1)
		check(game.camera.fov < fov * .6, "Z changes the active camera FOV")
	for i: int in int(row.ticks):
		if row.key == "KeyR":
			game.holdReset(1.0 / 120)
		elif not sim.pause and not sim.help:
			sim.simulate(1.0 / 120)
	expect(row.held, row.key + " held")
	key_event(row.key, false)
	expect(row.up, row.key + " up")
	expect_sound(row.sounds, row.key)
	if row.key == "KeyZ":
		game.renderCamera(1)
		check(absf(game.camera.fov - fov) < .05, "Z release restores camera FOV")

func click(at: Vector2, k: String = "") -> void:
	mouse_button(at, MOUSE_BUTTON_LEFT, true)
	if k == "throttle":
		mouse_motion(at - Vector2(0, 47), Vector2(0, -47), MOUSE_BUTTON_MASK_LEFT)
	mouse_button(at, MOUSE_BUTTON_LEFT, false)

func mouse_button(at: Vector2, button: MouseButton, pressed: bool, shifted: bool = false, alt: bool = false) -> void:
	var event: InputEventMouseButton = InputEventMouseButton.new()
	event.position = at
	event.global_position = at
	event.button_index = button
	event.pressed = pressed
	event.button_mask = (1 << (button - 1)) as MouseButtonMask if pressed else 0 as MouseButtonMask
	event.shift_pressed = shifted
	event.alt_pressed = alt
	root.push_input(event, true)

func mouse_motion(at: Vector2, delta: Vector2, buttons: MouseButtonMask, shifted: bool = false) -> void:
	var event: InputEventMouseMotion = InputEventMouseMotion.new()
	event.position = at
	event.global_position = at
	event.relative = delta
	event.button_mask = buttons
	event.shift_pressed = shifted
	root.push_input(event, true)

func find_hit(k: String, near: Vector2, reach: int = 4) -> Vector2:
	var bounds: Rect2 = root.get_visible_rect()
	for r: int in range(reach + 1):
		for dir: Vector2 in [Vector2.ZERO, Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT,
				Vector2(-1, -1), Vector2(-1, 1), Vector2(1, -1), Vector2.ONE]:
			var p: Vector2 = near + dir * r * 4
			if bounds.has_point(p) and game.pick(p.x, p.y).get("k", "") == k:
				return p
	return Vector2.INF

# V10 adds two airfields after the ships. Road starts closer to Körfez than Bora.
func controlState(row: Dictionary) -> Dictionary:
	var expected: Dictionary = row.state.duplicate()
	match row.k:
		"near": expected.target = 5
		"prev": expected.target = 6
		"floodLevel": expected.floodLevel = 0.1
	return expected

func touch_cases() -> void:
	var cabin: Node3D = game.cockpit
	var cases: Array = golden.mfd.duplicate()
	cases.append({"page": 1, "panel": 0, "listing": false, "variant": "airfield",
		"k": "city/1/0", "at": [177, 199], "state": {"target": 6, "lastPress": "city/1/0"}, "sounds": ["page:touch"]})
	for row: Dictionary in cases:
		reset("deck" if row.variant == "checklist" else "road")
		radio.volume = .7
		radio.muted = false
		radio.loop = false
		radio.listing = row.listing
		var page: int = int(row.page)
		var panel: int = int(row.panel)
		s.pages = [page, page, page]
		match row.variant:
			"airfield":
				var east: Dictionary = root.get_node("Geo").airfields[1]
				s.x = east.x
				s.z = east.z + 2000
				s.range = 4
			"checklist":
				s.live = true
				s.avionics = true
				s.boot = 3
			"log":
				s.health.screen = "LOG"
				s.health.offset = 1
				for i: int in 12:
					s.health.history.append({"time": i, "msg": "SYSTEM CHECK"})
			"ships":
				s.x = 0
				s.z = 0
				s.range = 4
		game.viewPreset(3)
		game.focusDisplay(panel)
		game.lastView = -1
		game.render3d(1)
		game.panel.renderPanels()
		var plane: Node3D = cabin.screenPlane
		var point: Vector3 = Vector3(((panel * 512 + row.at[0]) / 1536.0 - .5) * .773,
			(.5 - row.at[1] / 568.0) * .284, 0)
		var at: Vector2 = find_hit(row.k, game.camera.unproject_position(plane.to_global(point)))
		var label: String = "touch MFD%d page%d %s" % [panel, page, row.k]
		check(at.is_finite(), label)
		if at.is_finite():
			click(at)
			expect(controlState(row), label)
			expect_sound(row.sounds, label)

func planned_nav() -> void:
	reset("runway")
	var geo := root.get_node("Geo")
	var far: Dictionary = geo.airfield(geo.city(-2, 1))
	var route: Array[Dictionary] = [
		{"name": "WP 01", "id": "fix", "x": s.x + 3000, "y": 0.0, "z": s.z - 4000}, far]
	sim.setRoute(route)
	tap_key("F3")
	game.render3d(0.016)
	game.panel.renderPanels()
	check(s.pages[1] == 1 and game.panel.hudDestination().name == "WP 01", "F3 displays the active map leg")
	check(is_equal_approx(sim.target().d, 5000), "active waypoint distance")
	var distance: float = sim.routeDistance(s.route, s.x, s.z)
	check(distance > 100000 and sim.ete(distance, 200) != "—", "distant airfield contributes to ETE")
	s.x = route[0].x
	s.z = route[0].z
	s.y = geo.contact(s.x, s.z).y + 1000.0
	main.advanceClock(0.02)
	check(not s.crash, "waypoint test above terrain")
	check(sim.target().id == far.id and s.route.size() == 1, "switch to the distant airfield after passing a fix")
	game.render3d(0.016)
	game.panel.renderPanels()
	game.run("ship:1")
	check(s.route.is_empty() and sim.target().id == "ship:1", "direct selection overrides the plan")

func checklist_brake() -> void:
	reset("deck")
	s.live = true
	s.avionics = true
	s.boot = 3
	s.pages[2] = 6
	game.viewPreset(3)
	game.focusDisplay(2)
	game.render3d(1)
	check(s.brake, "cold deck starts with the parking brake on")
	click(pane_point("brake"))
	check(not s.brake, "the checklist parking brake row releases the brake")

func radio_cases() -> void:
	reset("road")
	radio.tracks.assign([
		{"title": "Track 1", "url": ProjectSettings.globalize_path("res://assets/audio/fx/pulse_win.wav")},
		{"title": "Track 2", "url": ProjectSettings.globalize_path("res://assets/audio/fx/pulse_end.wav")},
	])
	radio.listing = true
	s.pages[2] = 8
	game.viewPreset(3)
	game.focusDisplay(2)
	game.render3d(1)
	click(pane_point("rd:track:1"))
	check(radio.selected == 1 and not radio.paused and radio.duration() > 0, "playlist click loads local audio")
	click(pane_point("rd:prev"))
	check(radio.selected == 0 and not radio.paused, "radio previous plays the first track")
	click(pane_point("rd:play"))
	check(radio.paused, "radio play button pauses an active track")
	click(pane_point("rd:play"))
	check(not radio.paused, "radio play button resumes the track")
	click(pane_point("rd:mute"))
	check(radio.muted, "radio can mute independently")
	click(pane_point("rd:volume"))
	check(not radio.muted and absf(radio.volume - .5) < .03, "volume rail changes volume and unmutes")
	tap_key("Escape")
	main.frame(0)
	check(radio.paused, "flight pause also pauses the radio")
	tap_key("Escape")
	main.frame(0)
	check(not radio.paused, "flight resume also resumes the radio")
	radio.scan()

func pane_point(k: String) -> Vector2:
	game.panel.renderPanels()
	var plane: Node3D = game.cockpit.screenPlane
	for zone: Dictionary in game.panel.zones[2]:
		if zone.k == k:
			var uv: Vector2 = Vector2((1024 + zone.x + zone.w / 2) / 1536.0, (zone.y + zone.h / 2) / 568.0)
			var world: Vector3 = plane.to_global(Vector3((uv.x - .5) * .773, (.5 - uv.y) * .284, 0))
			var at: Vector2 = find_hit(k, game.camera.unproject_position(world))
			check(at.is_finite(), "right MFD zone " + k)
			return at if at.is_finite() else Vector2.ZERO
	check(false, "right MFD zone " + k)
	return Vector2.ZERO

func gesture_cases() -> void:
	for row: Dictionary in golden.gestures:
		reset("road")
		game.viewPreset(1)
		game.render3d(1)
		match row.kind:
			"look", "lean":
				game.rightClick = null
				mouse_button(Vector2(90, 90), MOUSE_BUTTON_RIGHT, true)
				mouse_motion(Vector2(130, 110), Vector2(40, 20), MOUSE_BUTTON_MASK_RIGHT, row.kind == "lean")
				mouse_button(Vector2(130, 110), MOUSE_BUTTON_RIGHT, false)
			"depth", "roll":
				mouse_button(Vector2(800, 450), MOUSE_BUTTON_WHEEL_DOWN, true, row.kind == "depth", row.kind == "roll")
			"focus":
				game.viewPreset(3)
				game.render3d(1)
				var plane: Node3D = game.cockpit.screenPlane
				var at: Vector2 = game.camera.unproject_position(plane.global_position)
				mouse_button(at, MOUSE_BUTTON_MIDDLE, true)
				mouse_button(at, MOUSE_BUTTON_MIDDLE, false)
				check(game.focusedPane == 1 and game.reading != null, "middle click focuses the central display")
		expect(row.state, "mouse " + row.kind)

func tap_key(code: String) -> void:
	key_event(code, true)
	key_event(code, false)

func menu_entry(k: String) -> void:
	for button: Control in game.menu.stops(game.menu.rail):
		if button.entry == k:
			button.grab_focus()
			tap_key("Enter")
			return
	check(false, "menu entry " + k)

func menu_cases() -> void:
	reset("road")
	tap_key("Escape")
	main.frame(0)
	var menu: Node = game.menu
	check(menu.open and menu.mode == "pause", "Escape opens the main scene's pause menu")
	menu_entry("conditions")
	var time: Control = menu.find("now-time")
	time.grab_focus()
	for row: Dictionary in golden.weatherRuns:
		if row.key == "RAIN":
			var rain: Control = menu.find("now-rain")
			rain.grab_focus()
			tap_key("Enter")
		else:
			var order: Array = flight.skies.keys()
			for i: int in posmod(order.find(row.key) - time.index, order.size()):
				tap_key("ArrowRight")
		check(weather.mode == row.mode and weather.rain == row.rain, "Conditions " + row.key)
	tap_key("Escape")
	menu_entry("settings")
	var cfg: Node = root.get_node("Cfg")
	for group: Array in menu.settings.values():
		for row: Array in group:
			if row[0] == "window":
				continue
			var widget: Control = menu.find("set-" + row[0])
			check(widget != null, "settings row " + str(row[0]))
			if widget == null:
				continue
			var prior: Variant = menu.read(row[0])
			widget.grab_focus()
			tap_key("Enter" if prior is bool else "ArrowRight")
			if same(menu.read(row[0]), prior) and not prior is bool:
				tap_key("ArrowLeft")
			var selected: Variant = menu.read(row[0])
			check(not same(selected, prior), "setting changes from keyboard " + str(row[0]))
			var saved: ConfigFile = ConfigFile.new()
			check(saved.load(cfg.path) == OK and same(saved.get_value("settings", row[0], null), selected),
				"setting saved to disk " + str(row[0]))
	tap_key("Escape")
	menu_entry("controls")
	check(menu.current == "controls", "pause Controls entry opens")
	tap_key("Escape")
	menu_entry("leave")
	check(menu.covers, "Main Menu covers the paused flight")
	menu_entry("about")
	check(menu.current == "about", "About opens")
	tap_key("Escape")
	menu_entry("new")
	check(menu.current == "new", "New Flight opens")
	var start: Control = menu.find("fly-start")
	start.grab_focus()
	tap_key("ArrowRight")
	var chosen: String = flight.flightStarts[start.index].id
	tap_key("Enter")
	check(not menu.open and flight.flight.start == chosen, "the selected start launches")
	s.crash = "Hard landing"
	main.frame(0)
	check(menu.mode == "crash" and menu.open, "a crash opens the crash menu")
	menu_entry("restart")
	check(not menu.open and not s.crash and flight.flight.start == chosen, "crash restart retains start")

func arcade_cases() -> void:
	reset("road")
	var before: float = s.time
	for row: Dictionary in golden.arcade:
		tap_key(row.key)
		if row.key == "Tab":
			for i: int in 4:
				main.frame(.25)
			check(s.time == before, "Pulse keeps the flight clock stopped")
		check(pulse.active == row.active and optics.full == row.full, "Pulse action " + row.key)
		if pulse.active:
			check(same(pulse.round.selected, row.selected) and same(pulse.round.score, row.score), "Pulse score " + row.key)
	tap_key("F9")
	for i: int in 3:
		click(overlay_point("pulse:orb%d" % i))
		check(pulse.round.selected == i, "mouse selects Pulse orb %d" % i)
		main.frame(.25)
	click(overlay_point("pulse:fire"))
	check(pulse.round.score == 100, "Pulse FIRE click registers a hit")
	for i: int in 180:
		main.frame(.25)
	check(pulse.round.done, "Pulse finishes at its deadline")
	click(overlay_point("pulse:again"))
	check(not pulse.round.done and pulse.round.score == 0, "Pulse PLAY AGAIN click starts a round")
	click(overlay_point("pulse:next"))
	check(pulse.round.selected == 0, "Pulse SELECT click cycles to the first orb")
	click(overlay_point("pulse:exit"))
	check(not pulse.active, "Pulse EXIT click returns to flight")

func overlay_point(k: String) -> Vector2:
	var size: Vector2 = root.get_visible_rect().size
	game.overlay.drawAt(size, size)
	for hit: Dictionary in game.overlay.hits:
		if hit.k == k:
			return Vector2(hit.x + hit.w / 2, hit.y + hit.h / 2)
	check(false, "overlay hit zone " + k)
	return Vector2.ZERO

func optics_cases() -> void:
	check(not golden.opticsRuns.is_empty(), "reference exports full-screen EOTS buttons")
	for row: Dictionary in golden.opticsRuns:
		reset("road")
		key_event("F4", true)
		key_event("F4", false)
		optics.command("full")
		if row.k == "eo:home":
			optics.pan(80, 40)
		if row.k == "eo:out":
			optics.command("in")
		var at: Vector2 = overlay_point(row.k)
		played.clear()
		if row.k == "eo:pan":
			mouse_button(at, MOUSE_BUTTON_LEFT, true)
			mouse_motion(at + Vector2(40, 20), Vector2(40, 20), MOUSE_BUTTON_MASK_LEFT)
			mouse_button(at, MOUSE_BUTTON_LEFT, false)
		else:
			click(at)
		expect(row.state, "full " + row.k)
		expect_sound(row.sounds, "full " + row.k)
		if row.k == "eo:full":
			check(game.overlay.hits.is_empty(), "return clears full-screen hit zones")
