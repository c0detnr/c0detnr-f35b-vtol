extends CanvasLayer
# The main menu, the pause menu and the end of a flight. The simulation stands still behind all three.
# Other modules add or replace an entry with register(id, {label, note, available, open}). note may be a Callable.
# An entry either acts and calls close(), or fills the pane with screen(title, parts...).
# The game only sets Sim.pause, Sim.help or s.crash. sync() then brings up the matching menu.

signal quitRequested

const T = preload("res://src/ui/menu_theme.gd")
const Parts = preload("res://src/ui/menu_control.gd")
const FlightPage = preload("res://src/ui/menu_flight.gd")
const WorldMap = preload("res://src/ui/world_map.gd")

const lists: Dictionary = {
	"main": ["new", "resume", "map", "tutorial", "settings", "about", "quit"],
	"pause": ["continue", "map", "restart", "conditions", "settings", "controls", "leave", "quit"],
	"crash": ["restart", "new", "leave"],
}
const buttons: Dictionary = {
	JOY_BUTTON_DPAD_UP: "ArrowUp", JOY_BUTTON_DPAD_DOWN: "ArrowDown", JOY_BUTTON_DPAD_LEFT: "ArrowLeft", JOY_BUTTON_DPAD_RIGHT: "ArrowRight",
	JOY_BUTTON_A: "Enter", JOY_BUTTON_B: "Escape", JOY_BUTTON_START: "Escape",
}

var version: String = ProjectSettings.get_setting("application/config/version")
# null is a switch, a list of names is a choice, [min, max, step, format] a slider.
var settings: Dictionary = {
	"Graphics": [["window", "Window mode", ["Windowed", "Fullscreen"]], ["quality", "Quality", ["Low", "Medium", "High", "Auto"]], ["fov", "Field of view", [48, 88, 2, func(v: float) -> String: return "%d°" % v]], ["speedFov", "Widen view with speed"], ["motion", "Camera shake"], ["body", "Show pilot"]],
	"Controls": [["sensitivity", "Mouse sensitivity", [.3, 2, .1, func(v: float) -> String: return "%.1f" % v]], ["invert", "Invert mouse Y"], ["lookFollow", "Head follows pointer"]],
	"Displays": [["exterior", "Exterior HUD"], ["labels", "Carrier marker"], ["hudSize", "HUD size", [100, 180, 10, func(v: float) -> String: return "%d%%" % v]], ["hudBright", "HUD brightness", [.1, 1, .05, Lib.pct]], ["hudAuto", "Dim HUD at night"], ["brightness", "Cockpit screens", [.2, 1, .05, Lib.pct]]],
	"Sound": [["vol", "Sound"], ["volume", "Master volume", [0, 1, .05, Lib.pct]], ["voices", "Voice warnings"]],
}
var entries: Dictionary = {}
var root: Control
var rail: ScrollContainer
var pane: Control
var body: ScrollContainer
var actions: Control
var deck: Texture2D
var draft: Dictionary = {}
var planned: Array[Dictionary] = []
var fromFlightPage := false
var open: bool = false
var current: String = ""
var mode: String = "main"
var helpOnly: bool = false
# The photograph hides the world, so there is nothing to draw.
var covers: bool:
	get:
		return open and (mode == "main" or current == "map")
var held: String = ""
var heldFor: float = 0

func setup() -> void:
	layer = 10
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	registerAll()
	var full: Variant = Cfg.settings.get_value("window", "fullscreen", fullscreen())
	if full is bool and full != fullscreen():
		write("window", int(full))
	get_viewport().size_changed.connect(relayout)
	get_viewport().gui_focus_changed.connect(reveal)
	Game.menu = self

func register(id: String, entry: Dictionary) -> void:
	entries[id] = entry
	if open and current.is_empty():
		render()

func registerAll() -> void:
	register("map", {"label": "World Map", "note": "Airfields and route planning", "open": mapScreen})
	var plan: Callable = func() -> String: return Flight.flightPlan().name + ", " + Flight.flightPlan().kind.to_lower()
	register("new", {"label": "New Flight", "note": "Start, aircraft, assists", "open": func() -> void: draft = Cfg.flightDraft(); flightScreen()})
	register("resume", {"label": "Resume Flight", "note": plan, "available": func() -> bool: return Sim.s.time > 0 and not Sim.s.crash, "open": close})
	register("continue", {"label": "Resume", "note": plan, "open": close})
	register("restart", {"label": "Restart Flight", "note": "From the beginning", "open": func() -> void: close(); Flight.startFlight()})
	register("conditions", {"label": "Conditions", "note": func() -> String: return Flight.skies[Weather.mode] + ", " + ("rain" if Weather.rain else "dry"), "open": conditionsScreen})
	register("leave", {"label": "Main Menu", "note": func() -> String: return "Settings and credits" if Sim.s.crash else "This flight stays paused", "open": open_menu})
	register("controls", {"label": "Controls", "note": "Keyboard and mouse", "open": controlsScreen})
	register("settings", {"label": "Settings", "note": "Graphics, controls, displays, sound", "open": settingsScreen})
	register("about", {"label": "About", "note": "Version, credits, licences", "open": aboutScreen})
	register("quit", {"label": "Quit", "note": "Close the game", "open": func() -> void: save(); quitRequested.emit()})

func fullscreen() -> bool:
	return get_window().mode in [Window.MODE_FULLSCREEN, Window.MODE_EXCLUSIVE_FULLSCREEN]

func read(key: String) -> Variant:
	return int(fullscreen()) if key == "window" else Cfg.readSetting(Sim.s, key)

func write(key: String, v: Variant) -> void:
	match key:
		"window":
			get_window().mode = Window.MODE_FULLSCREEN if v else Window.MODE_MAXIMIZED
			Cfg.settings.set_value("window", "fullscreen", v == 1)
			return
		"quality":
			Sim.s.autoQuality = v == 3
			Sim.s.quality = 1 if v == 3 else v
		"exterior":
			Sim.s.instruments = int(not v)
		_:
			Sim.s.set(key, v)
	if not v is bool:
		Sim.adjust(key, 0)
		Sim.until = 0

func save() -> void:
	Cfg.saveSettings(Sim.s)

func control(o: Dictionary) -> Control:
	return Parts.Row.new(o)

func settingsScreen() -> void:
	var groups: Array = []
	for title: String in settings:
		groups.append(Parts.Group.new(title, settings[title].map(func(row: Array) -> Control:
			return control({"id": "set-" + row[0], "label": row[1], "kind": row[2] if row.size() > 2 else null,
				"get": read.bind(row[0]), "set": func(v: Variant) -> void: write(row[0], v); save()}))))
	screen("Settings", Parts.Columns.new(2, groups))

func aboutScreen() -> void:
	screen("About", Parts.Facts.new([
		["Version", version], ["Author", "c0detnr"],
		["Aircraft", "Fictional. Flight physics are simplified and instrument values belong to the game."],
		["Notice", "Fan-made game, not a training simulator. Not affiliated with or endorsed by any aircraft manufacturer or armed force."],
		["Rendering", "Godot Engine, © 2014–present Godot Engine contributors, © 2007–2014 Juan Linietsky, Ariel Manzur. MIT License."],
		["Typeface", "Barlow Condensed, © 2017 The Barlow Project Authors. Liberation Sans and Mono, © 2012 Red Hat, Inc. SIL Open Font License 1.1."],
	], 9, 34, 1))

func controlsScreen() -> void:
	var names: Array = []
	for row: Dictionary in Keys.keyTable:
		if row.group not in names:
			names.append(row.group)
	screen("Controls", Parts.Columns.new(3, names.map(func(title: String) -> Control:
		var facts: Parts.Facts = Parts.Facts.new(Keys.keyTable.filter(func(row: Dictionary) -> bool: return row.group == title)
			.map(func(row: Dictionary) -> Array: return [row.label, row.description]), 11.5, INF, .12)
		facts.em = 1.0625
		facts.keyColor = T.ink
		facts.valueColor = T.dim
		return Parts.Group.new(title, [facts], .4, 1.5))))

# Everything about the running flight that can change from the pause menu. Assists and fuel also hold for a restart.
func conditionsScreen() -> void:
	var s: Object = Sim.s
	var modes: Array = Flight.skies.keys()
	var setTime: Callable = func(i: int) -> void:
		Weather.command(modes[i])
		Weather.tick(0)
	screen("Conditions", Parts.Columns.new(2, [
		Parts.Group.new("Weather", [
			control({"id": "now-time", "label": "Time", "kind": Flight.skies.values(), "get": func() -> int: return modes.find(Weather.mode), "set": setTime}),
			control({"id": "now-rain", "label": "Rain", "get": func() -> bool: return Weather.rain, "set": func(_v: bool) -> void: Weather.command("RAIN")}),
			control({"id": "now-wind", "label": "Wind", "get": func() -> bool: return s.windOn, "set": func(v: bool) -> void: s.windOn = v})]),
		Parts.Group.new("Aircraft", [
			control({"id": "now-fuel", "label": "Unlimited fuel", "get": func() -> bool: return s.freeFuel, "set": func(v: bool) -> void: s.freeFuel = v; Flight.flight.freeFuel = v})]),
		Parts.Group.new("Assists", Flight.flightAssists.map(func(row: Array) -> Control:
			return control({"id": "now-" + row[0], "label": row[1], "note": row[2], "get": func() -> bool: return s.get(row[0]),
				"set": func(v: bool) -> void: s.set(row[0], v); Flight.flight.assists[row[0]] = v}))),
	]))

func launch() -> void:
	Cfg.saveFlightDraft(draft)
	var config: Dictionary = draft
	close()
	Flight.startFlight(config)
	if not planned.is_empty():
		Sim.setRoute(planned)
		planned.clear()

func mapScreen() -> void:
	clear(pane)
	body = null
	rail.visible = false
	pane.visible = true
	place(pane, Vector2.ZERO, root.size)
	pane.accessibility_name = "World Map"
	var live := mode == "pause"
	var chart := WorldMap.new()
	chart.name = "WorldMap"
	pane.add_child(chart)
	chart.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	chart.setup(live, draft if fromFlightPage else Cfg.flightDraft(), planned)
	chart.cancelled.connect(back)
	chart.applied.connect(func(points: Array[Dictionary]) -> void:
		if live:
			Sim.setRoute(points)
			close()
		else:
			planned = points.duplicate(true)
			if not fromFlightPage:
				draft = Cfg.flightDraft()
			fromFlightPage = false
			current = "new"
			flightScreen())
	chart.grab_focus()

func flightScreen() -> void:
	var field: Callable = func(key: String, label: String, kind: Variant, more: Dictionary = {}) -> Control:
		return control({"id": "fly-" + key, "label": label, "kind": kind, "get": func() -> Variant: return draft[key], "set": func(v: Variant) -> void: draft[key] = v}.merged(more, true))
	var choice: Callable = func(key: String, label: String, list: Array) -> Control:
		return field.call(key, label, list.map(func(k: String) -> String: return k.capitalize()), {"get": func() -> int: return list.find(draft[key]), "set": func(i: int) -> void: draft[key] = list[i]})
	var weapons: Array = Stores.definitionRows.map(func(row: Array) -> String: return row[0])
	weapons[0] = "Off"
	var flags: Array = Stores.tailFlags.map(func(f: Dictionary) -> String: return f.id)
	var aircraft: Array = [
		choice.call("time", "Time", Flight.flightTimes),
		field.call("fuel", "Fuel", [25, 100, 5, func(v: float) -> String: return "%d%%" % v]),
		field.call("freeFuel", "Unlimited fuel", null),
		field.call("weapon", "Weapon", weapons, {"tall": true}),
		field.call("flag", "Tail flag", flags.map(func(id: String) -> Texture2D: return load("res://assets/textures/flag_%s.png" % id)),
			{"tall": true, "get": func() -> int: return flags.find(draft.flag), "set": func(i: int) -> void: draft.flag = flags[i]}),
	]
	var assists: Array = Flight.flightAssists.map(func(row: Array) -> Control:
		return control({"id": "fly-" + row[0], "label": row[1], "note": row[2], "get": func() -> bool: return draft.assists[row[0]], "set": func(v: bool) -> void: draft.assists[row[0]] = v}))
	if Flight.failuresReady:
		assists.append(choice.call("failures", "Failures", Flight.flightFailures))
	aircraft[-1].ruled = false
	assists[-1].ruled = false
	var go: Control = Parts.Action.new("Start Flight")
	go.pressed.connect(launch)
	var map := Parts.Action.new("World Map" if planned.is_empty() else "Route  /  " + planned.back().name, "NAV")
	map.pressed.connect(func() -> void:
		fromFlightPage = true
		enter("map"))
	screen("New Flight", FlightPage.new(draft, launch, [Parts.Group.new("Aircraft", aircraft), Parts.Group.new("Assists", assists)])).add_child(map)
	actions.add_child(go)
	arrange()

func stops(part: Node) -> Array[Control]:
	var list: Array[Control] = []
	if is_instance_valid(part):
		for child: Node in part.get_children():
			if child is Control and child.focus_mode == Control.FOCUS_ALL:
				list.append(child)
			list.append_array(stops(child))
	return list

func find(id: String) -> Control:
	return root.find_child(id, true, false)

func wide() -> bool:
	return pane.visible and current in ["new", "controls", "map"]

func render() -> void:
	clear(rail)
	var page: Control = Control.new()
	page.mouse_filter = Control.MOUSE_FILTER_PASS
	rail.add_child(page)
	var width: float = 25 * T.rem - 1
	var small: Control = Parts.Txt.new("c0detnr" if mode == "main" else Flight.flightPlan().name, 1.25, 1, 500, T.dim)
	var title: Control = Parts.Txt.new({"main": "FLIGHT SYSTEMS", "pause": "FLIGHT PAUSED", "crash": "FLIGHT ENDED"}[mode], 3.5, .92, 600)
	var nav: Array[Control] = []
	for id: String in lists[mode]:
		if not entries.has(id) or (entries[id].has("available") and not entries[id].available.call()):
			continue
		var button: Control = Parts.Entry.new()
		button.entry = id
		button.label = entries[id].label
		button.note = entries[id].note.call() if entries[id].note is Callable else entries[id].note
		button.accessibility_name = button.label + ". " + button.note
		button.pressed.connect(enter.bind(id))
		button.mouse_entered.connect(func() -> void:
			if current.is_empty():
				button.grab_focus())
		nav.append(button)
	nav[-1].final = true
	var words: float = small.flow(width - 4.5 * T.rem) + .5 * T.rem + title.flow(width - 4.5 * T.rem)
	var list: float = 0
	for button: Control in nav:
		list += button.flow(width)
	# The added Quit entry must not push the last line off a 720-line window, so the heading gives way first.
	var air: float = clampf((rail.size.y - words - list - 4.3 * T.rem) / (6.5 * T.rem), .4, 1)
	var y: float = 3.5 * T.rem * air
	for part: Control in [small, title]:
		part.position = Vector2(2.25 * T.rem, y)
		page.add_child(part)
		y += part.size.y + .5 * T.rem
	y += -.5 * T.rem + 3 * T.rem * air
	for button: Control in nav:
		button.position = Vector2(0, y)
		page.add_child(button)
		y += button.size.y
	var foot: Control = Control.new()
	foot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	foot.position = Vector2(0, maxf(y, rail.size.y - 4.3 * T.rem))
	foot.draw.connect(drawFoot.bind(foot, width))
	page.add_child(foot)
	page.custom_minimum_size = Vector2(0, foot.position.y + 4.3 * T.rem)
	T.snap(rail)
	mark()
	nav[0].grab_focus()

func drawFoot(on: Control, width: float) -> void:
	var top: float = 1.5 * T.rem
	var height: float = 1.3 * T.rem
	T.write(on, "V" + version, Vector2(2.25 * T.rem, top), T.rem, height, T.ink)
	var x: float = width - 2.25 * T.rem
	for pair: Array in [["Enter", "Open"], ["↑ ↓", "Select"]]:
		x -= T.width(pair[1], T.rem)
		T.write(on, pair[1], Vector2(x, top), T.rem, height, T.dim)
		x -= T.width(pair[0], T.rem) + 1.2 * T.rem + 2
		Parts.Action.keycap(on, pair[0], Vector2(x, top), height, T.rem)
		x -= 1.25 * T.rem

func enter(id: String) -> void:
	current = id
	entries[id].open.call()
	if open:
		mark()

func mark() -> void:
	for button: Control in stops(rail):
		button.here = button.entry == current

func clear(part: Node) -> void:
	for child: Node in part.get_children():
		part.remove_child(child)
		child.queue_free()

func place(part: Control, at: Vector2, size: Vector2) -> Control:
	part.position = at
	part.size = size
	return part

# Returns the row of buttons below the page, so that a page can add its own beside Back.
func screen(title: String, ...nodes: Array) -> Control:
	clear(pane)
	pane.visible = true
	rail.visible = not wide()
	var left: float = 0.0 if wide() else 25 * T.rem
	var whole: Vector2 = root.size
	var flight: bool = current == "new"
	place(pane, Vector2(roundf(left), 0), Vector2(whole.x if wide() else minf(57 * T.rem, whole.x - left), whole.y))
	pane.accessibility_name = title
	var inner: float = pane.size.x - (0 if wide() else 1)
	var back_button: Control = Parts.Action.new("Resume" if helpOnly else "Back", "Esc")
	back_button.pressed.connect(back)
	var foot: float = back_button.flow() + (2.0 * T.rem + 1 if flight else 3.0 * T.rem)
	var head: Control = Parts.Txt.new(title.to_upper(), 2.25, 1, 600)
	head.position = Vector2(2.25 if flight else 2.75, 2.25 if wide() else 3.5) * T.rem
	var top: float = head.position.y + head.flow(inner - 2 * head.position.x) + (1.25 if wide() else 1.75) * T.rem
	if flight:
		top = 0
	body = ScrollContainer.new()
	body.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	var page: Control = Control.new()
	page.mouse_filter = Control.MOUSE_FILTER_PASS
	actions = Control.new()
	actions.mouse_filter = Control.MOUSE_FILTER_IGNORE
	actions.add_child(back_button)
	actions.draw.connect(func() -> void:
		if flight:
			actions.draw_rect(Rect2(0, 0, actions.size.x, 1), T.line))
	# In this order for Tab and the arrows; the title is drawn over the New Flight page.
	pane.add_child(place(body, Vector2(0, top), Vector2(inner, whole.y - top - foot)))
	pane.add_child(place(actions, Vector2(0, whole.y - foot), Vector2(inner, foot)))
	pane.add_child(head)
	body.add_child(page)
	for node: Control in nodes:
		page.add_child(node)
	var pad: float = 0.0 if flight else 2.75 * T.rem
	var width: float = inner
	var y: float = 0
	for attempt: int in 2:
		y = 0
		for node: Control in nodes:
			node.position = Vector2(pad, y)
			y += node.flow(width - 2 * pad, body.size.y) if node.has_method(&"flow") else node.get_combined_minimum_size().y
		if y <= body.size.y + .5:
			break
		width = inner - body.get_v_scroll_bar().get_combined_minimum_size().x
	page.custom_minimum_size = Vector2(0, floorf(y))
	arrange()
	T.snap(pane, Vector2(left, 0))
	pane.queue_redraw()
	stops(pane)[0].grab_focus()
	return actions

# Back on the left, anything a page added on the right.
func arrange() -> void:
	var pad: float = (2.25 if current == "new" else 2.75) * T.rem
	var right: float = actions.size.x - pad
	var list: Array[Control] = stops(actions)
	for i: int in range(list.size() - 1, -1, -1):
		list[i].flow()
		right -= list[i].size.x
		list[i].position = Vector2(pad if i == 0 else right, T.rem + 1 if current == "new" else 1.5 * T.rem).round()
		right -= T.rem

# Beside the entries: nothing in the main menu, the state of the flight otherwise.
func rest() -> void:
	current = ""
	body = null
	clear(pane)
	rail.visible = true
	pane.visible = mode != "main"
	if not pane.visible:
		return
	place(pane, Vector2(roundf(25 * T.rem), 0), Vector2(minf(57 * T.rem, root.size.x - 25 * T.rem), root.size.y))
	pane.accessibility_name = "Flight report"
	var box: ColorRect = ColorRect.new()
	box.color = T.panel
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pane.add_child(box)
	var facts: Parts.Facts = Parts.Facts.new(Flight.flightReport(), 9, 12, .5)
	facts.figures = true
	var y: float = 1.75 * T.rem
	if Sim.s.crash:
		var head: Control = Parts.Txt.new(Sim.s.crash.to_upper(), 2.25, 1, 600)
		box.add_child(place(head, Vector2(2.25 * T.rem, y), Vector2.ZERO))
		y += head.flow(21 * T.rem) + 1.25 * T.rem
	box.add_child(place(facts, Vector2(2.25 * T.rem, y), Vector2.ZERO))
	y += facts.flow(21 * T.rem) + 1.5 * T.rem
	place(box, Vector2(0, root.size.y - y), Vector2(25.5 * T.rem, y))
	T.snap(pane, Vector2(25 * T.rem, 0))
	pane.queue_redraw()

func back() -> void:
	if current == "map" and fromFlightPage:
		fromFlightPage = false
		current = "new"
		flightScreen()
		return
	if helpOnly:
		close()
		return
	var from: String = current
	rest()
	render()
	for button: Control in stops(rail):
		if button.entry == from:
			button.grab_focus()

# Runs before the game sees the event, so no key reaches the aircraft.
func _input(event: InputEvent) -> void:
	if not open:
		return
	if event is InputEventMouseButton:
		T.keyboard = false
	elif event is InputEventKey and event.pressed:
		get_viewport().set_input_as_handled()
		if event.ctrl_pressed or event.meta_pressed or event.alt_pressed:
			return
		key("Help" if event.unicode == 63 else Game.physicalCode(event).trim_prefix("Numpad"), event.echo, event.shift_pressed)
	elif event is InputEventJoypadButton:
		get_viewport().set_input_as_handled()
		hold(buttons.get(event.button_index, "") if event.pressed else "")
	elif event is InputEventJoypadMotion and event.axis in [JOY_AXIS_LEFT_X, JOY_AXIS_LEFT_Y]:
		get_viewport().set_input_as_handled()
		var pair: Array = ["ArrowLeft", "ArrowRight"] if event.axis == JOY_AXIS_LEFT_X else ["ArrowUp", "ArrowDown"]
		if absf(event.axis_value) < .3 and held in pair:
			held = ""
		elif absf(event.axis_value) > .6 and held != pair[int(event.axis_value > 0)]:
			hold(pair[int(event.axis_value > 0)])

# A gamepad has no key repeat of its own.
func hold(code: String) -> void:
	held = code if code.begins_with("Arrow") else ""
	heldFor = -.4
	if code:
		key(code)

func _process(delta: float) -> void:
	if not open or held.is_empty():
		return
	heldFor += delta
	if heldFor > .08:
		heldFor = 0
		key(held, true)

func key(code: String, echo: bool = false, shift: bool = false) -> void:
	if current == "map":
		if code == "Escape" and not echo:
			back()
		elif code != "Escape":
			pane.get_child(0).steer(code, echo)
		return
	if not T.keyboard:
		T.keyboard = true
		var shown: Control = get_viewport().gui_get_focus_owner()
		if shown:
			shown.queue_redraw()
	var at: Control = get_viewport().gui_get_focus_owner()
	var help: bool = code in ["F1", "Help"]
	var dir: int = {"ArrowUp": -1, "ArrowDown": 1}.get(code, 0)
	var list: Array[Control] = stops(rail if current.is_empty() else pane)
	if code == "Escape" or help and current == "controls":
		if echo:
			return
		if current:
			back()
		elif mode == "pause":
			close()
	elif help:
		enter("controls")
	elif not at or not root.is_ancestor_of(at):
		if dir or code == "Enter" or code == "Tab":
			list[0].grab_focus()
	elif code == "Tab":
		var all: Array[Control] = stops(pane) if not rail.visible else stops(rail) + stops(pane)
		all[posmod(all.find(at) + (-1 if shift else 1), all.size())].grab_focus()
	# A control can take over its own keys, like the grid of starts.
	elif at.steer(code, echo):
		reveal(at)
	elif dir and list.size() < 2 and current:
		body.scroll_vertical += dir * 60
	elif dir:
		list[posmod(maxi(list.find(at), 0) + dir, list.size())].grab_focus()

# Scrolls the focused part of a page into view.
func reveal(at: Control) -> void:
	for view: ScrollContainer in [rail, body]:
		if open and view and view.is_ancestor_of(at) and view.get_child(0).custom_minimum_size.y > view.size.y:
			var box: Rect2 = at.focusBox() if at.has_method(&"focusBox") else Rect2(Vector2.ZERO, at.size)
			var top: float = at.global_position.y + box.position.y - view.get_child(0).global_position.y
			# A page that was just built has not told its scroll bar how long it is.
			view.get_v_scroll_bar().max_value = view.get_child(0).custom_minimum_size.y
			view.get_v_scroll_bar().page = view.size.y
			view.scroll_vertical = roundi(clampf(view.scroll_vertical, top + box.size.y + T.rem - view.size.y, top - T.rem))

func build() -> void:
	deck = load("res://assets/start/menu-deck.jpg")
	root = Control.new()
	root.name = "menu"
	root.accessibility_name = "Menu"
	root.material = T.smooth()
	root.draw.connect(func() -> void:
		if mode == "main":
			T.cover(root, deck, Rect2(Vector2.ZERO, root.size))
		else:
			root.draw_rect(Rect2(Vector2.ZERO, root.size), Color(T.ground, .651)))
	pane = Control.new()
	pane.draw.connect(func() -> void:
		if current:
			pane.draw_rect(Rect2(Vector2.ZERO, pane.size), T.panel)
			if not wide():
				pane.draw_rect(Rect2(pane.size.x - 1, 0, 1, pane.size.y), T.line))
	rail = ScrollContainer.new()
	rail.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	rail.draw.connect(func() -> void:
		rail.draw_rect(Rect2(0, 0, rail.size.x + 1, rail.size.y), T.panel)
		rail.draw_rect(Rect2(rail.size.x, 0, 1, rail.size.y), T.line))
	rail.clip_contents = false
	root.add_child(rail)
	root.add_child(pane)
	add_child(root)

func fit() -> void:
	var window: Vector2 = get_viewport().get_visible_rect().size
	T.resize(window)
	place(root, Vector2.ZERO, window)
	place(rail, Vector2.ZERO, Vector2(roundf(25 * T.rem) - 1, window.y))
	root.queue_redraw()

func open_menu(where: String = "main") -> void:
	mode = where
	open = true
	Sim.pause = true
	Sim.help = false
	helpOnly = false
	Sim.keys.clear()
	Sim.neutralStick()
	Game.releasePointer()
	if not root:
		build()
	if mode != "pause":
		FlightPage.prepare()
	fit()
	visible = true
	rest()
	render()

func close() -> void:
	open = false
	Sim.pause = false
	Sim.help = false
	helpOnly = false
	visible = false
	held = ""
	get_viewport().gui_release_focus()
	body = null
	clear(pane)
	FlightPage.release()
	save()
	Sound.sound()
	Game.syncFlightPointer(true)

func _exit_tree() -> void:
	FlightPage.release()

func sync() -> void:
	if open or not (Sim.pause or Sim.help or Sim.s.crash):
		return
	var keysOnly: bool = Sim.help and not Sim.pause and not Sim.s.crash
	open_menu("crash" if Sim.s.crash else "pause")
	if keysOnly:
		helpOnly = true
		enter("controls")

# The same page at the new size, with the same control in focus.
func relayout() -> void:
	if not open:
		return
	if current == "map":
		fit()
		place(pane, Vector2.ZERO, root.size)
		return
	var at: Control = get_viewport().gui_get_focus_owner()
	var order: int = stops(root).find(at)
	var scroll: int = body.scroll_vertical if current else 0
	var page: String = current
	fit()
	if page.is_empty():
		rest()
	render()
	current = page
	if page == "new":
		flightScreen()
	elif page:
		entries[page].open.call()
	mark()
	if page:
		body.scroll_vertical = scroll
	var list: Array[Control] = stops(root)
	if order >= 0 and order < list.size():
		list[order].grab_focus()

# Covers changes made in the cockpit.
func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST:
		save()
