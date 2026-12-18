extends Node3D

const stepSeconds: float = 1.0 / 120.0
const roles: Dictionary = {
	"world": "world/world", "airframe": "aircraft/airframe", "effects": "aircraft/effects",
	"ship_view": "ship/ship_view", "stores_view": "stores/stores_view", "escort": "formation/escort",
	"cockpit": "cockpit/cockpit", "panel": "cockpit/panel", "hud": "cockpit/hud",
	"mfd": "cockpit/mfd", "crew": "cockpit/crew", "menu": "ui/menu", "overlay": "ui/overlay",
}

# [start, view, seconds, held keys]. Keep this list unchanged, or old --tour numbers stop being comparable.
const tourLegs: Array[Array] = [
	["deck", 1, 5, ""], ["deck", 12, 5, ""], ["approach", 5, 5, "ArrowUp"], ["port", 12, 5, ""],
	["roof", 1, 5, "ArrowUp"], ["roof", 6, 4, ""], ["road", 5, 6, ""], ["road", 1, 5, "ArrowRight"],
	["isles", 7, 4, ""], ["formation", 5, 4, ""], ["rift", 1, 4, ""], ["ember", 12, 4, ""], ["snow", 5, 4, ""],
]

@onready var aircraft: Node3D = $Aircraft
@onready var cockpitMount: Node3D = $Aircraft/CockpitMount
@onready var camera: Camera3D = $Camera3D
@onready var shade: ColorRect = $CameraTransition/Shade
@onready var inkSurface: Node2D = $GameUI/Ink
@onready var cover: CanvasLayer = $Loading

var options: Dictionary = {}
var accumulator: float = 0
var booted: bool = false
var loading: bool = true
var loadingSince: int
var warmup: RefCounted = preload("warmup.gd").new()
var shotPath: String = ""
var shots: int = 1
var shotsTaken: int = 0
var after: float = 0
var shotElapsed: float = 0
var saving: bool = false
var doubleClick: bool = false
# Frame times of the running --bench or --tour leg, then of all finished legs.
var bench: float = 0
var tour: int = -1
var legTime: float = 0
var legFrames: Array[float] = []
var allFrames: Array[float] = []
var totals: Dictionary = {"draws": 0.0, "tris": 0.0, "cpu": 0.0, "gpu": 0.0}
var lastTick: int = 0
var gpuFrames: int = 0
var exiting: bool = false

func _ready() -> void:
	get_tree().auto_accept_quit = false
	for arg: String in OS.get_cmdline_user_args():
		if arg.begins_with("--"):
			options[arg.get_slice("=", 0).substr(2)] = arg.substr(arg.find("=") + 1) if arg.contains("=") else "1"
	shotPath = options.get("shot", "")
	shots = maxi(1, int(options.get("shots", "1")))
	after = maxf(0, float(options.get("after", "0")))
	bench = maxf(0, float(options.get("bench", "0")))
	$Loading/Cover/Message.text = "C0DETNR   /   FLIGHT SYSTEMS   %s\n\nPREPARING FLIGHT" % ProjectSettings.get_setting("application/config/version")
	Game.aircraft = aircraft
	Game.camera = camera
	Optics.mainCamera = camera
	Game.flightViewReset.connect(clearClock)
	get_viewport().size_changed.connect(Game.resize)
	if bench <= 0 and not options.has("tour") and shotPath.is_empty():
		get_window().focus_exited.connect(Game.onblur)
	inkSurface.draw.connect(drawResetRing)
	Game.resize()
	# The loading screen has to reach the display before the models block this thread.
	for i: int in 2:
		await get_tree().process_frame
	boot()

func boot() -> void:
	var nodes: Array[Node] = []
	for role: String in roles:
		var parent: Node = self
		if role in ["airframe", "effects"]:
			parent = aircraft
		elif role == "cockpit":
			parent = cockpitMount
		var child: Node = loadRole(role, parent)
		if child != null:
			nodes.append(child)
	for child: Node in nodes:
		if child in [Game.effects, Game.stores_view] and not is_instance_valid(Game.airframe):
			Game.set(child.name, null)
			child.queue_free()
			continue
		Lib.callIf(child, &"setup")
	bindOptics()
	if is_instance_valid(Game.cockpit):
		Game.cockpit.set_process(false)
	if is_instance_valid(Game.menu):
		Game.menu.set_process_input(false)
		Game.menu.quitRequested.connect(quitFlight)
	var page: String = options.get("menu", "")
	var measuring: bool = bench > 0 or options.has("tour")
	var showMenu: bool = page not in ["", "0"] or (
		page.is_empty() and not options.has("start") and shotPath.is_empty() and not measuring)
	var linked: String = options.get("start", "deck")
	Flight.startFlight({"start": "isles" if linked == "pulse" else linked})
	if is_instance_valid(Game.menu):
		if showMenu:
			Game.menu.call(&"open_menu")
			if page not in ["", "1"]:
				Game.menu.call(&"enter", page)
		elif Game.menu.get("open"):
			Game.menu.call(&"close")
	if not shotPath.is_empty():
		Game.transitionStart = -INF
	if linked == "pulse":
		Optics.command("arcade")
	applyQuality(options.get("quality", ""))
	if options.has("view"):
		Game.viewPreset(clampi(int(options.view), 0, 16))
	# --orbit=angle,elevation,distance places an outside camera freely, for store screenshots.
	var orbit: PackedFloat64Array = String(options.get("orbit", "")).split_floats(",")
	if orbit.size() == 3:
		Game.setOrbit(orbit[0], orbit[1], orbit[2])
	if measuring:
		DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
		RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), true)
	prepareFlight()
	booted = true

func bindOptics() -> void:
	var rig: Node = aircraft.find_child("eoRig", true, false)
	if rig == null or not is_instance_valid(Game.cockpit):
		return
	var panes: Array[MeshInstance3D] = []
	for i: int in 3:
		var pane: MeshInstance3D = Game.cockpit.find_child("opticsPane%d" % i, true, false) as MeshInstance3D
		if pane != null:
			panes.append(pane)
	Optics.bindScene(rig.get_parent(), camera, panes)

func loadRole(role: String, parent: Node) -> Node:
	var path: String = "res://src/%s.gd" % roles[role]
	if not ResourceLoader.exists(path, "GDScript"):
		return null
	if FileAccess.file_exists(path) and FileAccess.get_file_as_string(path).strip_edges().is_empty():
		return null
	var script: Script = load(path) as Script
	if script == null or not script.can_instantiate():
		return null
	var node: Node = script.new() as Node
	if node == null:
		return null
	node.name = role
	Game.set(role, node)
	parent.add_child(node)
	return node

func applyQuality(value: String) -> void:
	var tier: int = {"low": 0, "med": 1, "high": 2, "auto": 3,
		"0": 0, "1": 1, "2": 2, "3": 3}.get(value.to_lower(), -1)
	if tier < 0:
		return
	Sim.s.autoQuality = tier == 3
	Sim.s.quality = 1 if tier == 3 else tier
	Perf.reset()
	Game.applyWorldScale()

func clearClock() -> void:
	accumulator = 0

func stopAudio() -> void:
	var playbacks: Array[WeakRef] = Sound.stopPlayback()
	var radio: WeakRef = Radio.stopPlayback()
	if radio != null:
		playbacks.append(radio)
	# shortcut: Godot 4.7 needs an audio mix after stop(), remove once godot#122742 is shipped.
	var deadline: int = Time.get_ticks_msec() + 1000
	while Time.get_ticks_msec() < deadline:
		await get_tree().process_frame
		if playbacks.all(func(ref: WeakRef) -> bool: return ref.get_ref() == null):
			break

func quitFlight(code: int = 0) -> void:
	if exiting:
		return
	exiting = true
	set_process(false)
	set_process_input(false)
	set_process_unhandled_input(false)
	await stopAudio()
	get_tree().quit(code)

func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST:
		quitFlight()

func prepareFlight() -> void:
	loadingSince = Time.get_ticks_msec()
	if Game.view == 1 and not Sim.s.cam:
		Game.viewPreset(5)
		Game.render3d(0)
		Game.viewPreset(1)
		Game.transitionStart = -INF
	Game.render3d(0)
	draw()
	cover.visible = true

func loadingFrame() -> void:
	warmup.restore()
	var ready: Variant = Lib.callIf(Game.world, &"ready")
	if ready == false and Time.get_ticks_msec() - loadingSince < 15000:
		Game.render3d(0)
		return
	Game.render3d(0)
	draw()
	if warmup.frames < 3:
		# A flight that starts without the main menu would build the menus at its first pause or crash.
		if is_instance_valid(Game.menu) and not Game.menu.get("root"):
			Game.menu.call(&"build")
		warmup.show(self)
		return
	cover.hide()
	loading = false
	lastTick = Time.get_ticks_usec()
	var actions: String = options.get("run", "")
	for action: String in actions.split(",", false):
		Game.run(action)
	var keys: String = options.get("keys", "")
	for code: String in keys.split("+", false):
		Game.onkeydown(code)
	if DisplayServer.get_name() == "headless" and not shotPath.is_empty():
		printerr("--shot requires a rendering display.")
		quitFlight(1)

func advanceClock(dt: float) -> void:
	accumulator += dt
	while accumulator + 1e-10 >= stepSeconds:
		Sim.simulate(stepSeconds)
		accumulator -= stepSeconds

func _process(_delta: float) -> void:
	if not booted:
		return
	if loading:
		loadingFrame()
		return
	if saving:
		return
	if shotPath.is_empty():
		var now: int = Time.get_ticks_usec()
		var elapsed: float = (now - lastTick) / 1000000.0
		lastTick = now
		if options.has("tour") and tour < 0 and bench <= 0:
			nextLeg()
			return
		frame(elapsed)
		if (bench > 0 or tour >= 0) and elapsed > 0:
			measure(elapsed, (Time.get_ticks_usec() - now) / 1000.0)
		return
	var scripted: float = 1.0 / 60 if shotsTaken > 0 else minf(1.0 / 60, maxf(0, after - shotElapsed))
	shotElapsed += scripted
	frame(scripted)
	if shotElapsed + 1e-10 >= after:
		saveShot()

func frame(elapsed: float) -> void:
	Game.syncPointerMode()
	Perf.begin(elapsed * 1000)
	var dt: float = minf(elapsed, .25)
	if Sim.pause or Sim.help or Sim.s.crash:
		dt = 0
	if Pulse.active:
		Pulse.advance(dt)
		dt = 0
	Lib.callIf(Weather, &"tick", [elapsed if dt > 0 else 0.0])
	advanceClock(dt)
	Sound.tick(not Sim.pause and not Sim.help and not Sim.s.crash)
	Radio.syncPause()
	Radio.updateAudio()
	Lib.callIf(Game.menu, &"sync")
	# The photograph of the main menu and the full targeting camera hide the world.
	var covered: bool = is_instance_valid(Game.menu) and Game.menu.get("covers") == true
	if covered:
		get_viewport().disable_3d = true
		return
	Game.render3d(dt)
	get_viewport().disable_3d = Optics.full and not Sim.pause and not Sim.help and not Sim.s.crash
	draw()
	var held: bool = Game.resetHeld != null
	Game.holdReset(minf(elapsed, .25))
	if held and Game.resetHeld == null and is_instance_valid(Game.menu) and Game.menu.get("open") and not Sim.pause:
		Lib.callIf(Game.menu, &"close")
	Perf.end()

func draw() -> void:
	var full: bool = Optics.full and not Sim.pause and not Sim.help and not Sim.s.crash
	var fraction: float = Lib.clamp01((Time.get_ticks_msec() - Game.transitionStart) / 250.0)
	shade.visible = full or fraction < 1
	shade.color = Color(0, 0, 0, 1.0 if full else .55 * pow(1 - fraction, 3))
	Pulse.screenSize = Vector2(Game.W, Game.H)
	Optics.drag = Game.drag
	if is_instance_valid(Game.overlay):
		var surface: CanvasItem = Game.overlay.get("surface") as CanvasItem
		if surface != null:
			surface.queue_redraw()
	var needsInk: bool = Game.resetHeld != null or (full and not is_instance_valid(Game.overlay))
	if needsInk or inkSurface.visible:
		inkSurface.visible = needsInk
		inkSurface.queue_redraw()

func drawResetRing() -> void:
	var c: Canvas2D = Canvas2D.new(inkSurface)
	var ui: Pulse.Ink = Pulse.Ink.new(c)
	if Optics.full and not is_instance_valid(Game.overlay) and not Sim.pause and not Sim.help and not Sim.s.crash:
		ui.pointer = Game.pointer
		Optics.overlayInk = ui
		Optics.renderFull(ui)
		Optics.overlay(ui)
	if Game.resetHeld == null:
		return
	c.translate(Game.W / 2, Game.H / 2)
	c.scale(Game.U, Game.U)
	ui.box2(-92, -62, 184, 124, "#06141ae6", 3, "#cedff442")
	ui.arc(0, -12, 27, "#314d59", 0, TAU, 5)
	ui.arc(0, -12, 27, "#ffc458", -PI / 2, -PI / 2 + TAU * float(Game.resetHeld), 5)
	ui.digits("R", 0, -11, 22, "#e6edf0")
	ui.digits("HOLD TO RESET", 0, 40, 15, "#ffc458")

func saveShot() -> void:
	saving = true
	await RenderingServer.frame_post_draw
	var image: Image = get_viewport().get_texture().get_image()
	var path: String = shotPath
	if shotsTaken > 0:
		path = "%s-%02d.png" % [shotPath.get_basename(), shotsTaken + 1]
	if image == null or image.is_empty():
		printerr("Cannot read viewport for --shot.")
		quitFlight(1)
		return
	var result: Error = image.save_png(path)
	if result != OK:
		printerr("Cannot save %s (%s)." % [path, error_string(result)])
		quitFlight(1)
		return
	print("Saved ", path)
	shotsTaken += 1
	if shotsTaken == shots:
		quitFlight()
	else:
		saving = false

# Wall clock time, because the engine smooths the delta it reports.
func measure(elapsed: float, frameCpu: float) -> void:
	var viewport: RID = get_viewport().get_viewport_rid()
	legTime += elapsed
	legFrames.append(elapsed * 1000)
	totals.draws += Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
	totals.tris += Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME)
	var cpu: float = RenderingServer.viewport_get_measured_render_time_cpu(viewport)
	totals.cpu += cpu if cpu > 0 else frameCpu
	var gpu: float = RenderingServer.viewport_get_measured_render_time_gpu(viewport)
	if gpu > 0:
		totals.gpu += gpu
		gpuFrames += 1
	if bench > 0:
		if legTime >= bench:
			print(statistics("BENCH", legFrames), renderStats(legFrames.size()))
			quitFlight()
	elif legTime >= tourLegs[tour][2]:
		print(statistics("%-9s view %-2d" % [tourLegs[tour][0], tourLegs[tour][1]], legFrames))
		allFrames.append_array(legFrames)
		nextLeg()

func nextLeg() -> void:
	if tour >= 0:
		for code: String in tourLegs[tour][3].split("+", false):
			Game.onkeyup(code)
	tour += 1
	legTime = 0
	legFrames.clear()
	if tour == tourLegs.size():
		print(statistics("TOUR", allFrames), renderStats(allFrames.size()))
		quitFlight()
		return
	var leg: Array = tourLegs[tour]
	if tour == 0 or leg[0] != tourLegs[tour - 1][0]:
		Flight.startFlight({"start": leg[0]})
	Game.viewPreset(leg[1])
	for code: String in leg[3].split("+", false):
		Game.onkeydown(code)

func statistics(label: String, frames: Array[float]) -> String:
	var sorted: Array[float] = frames.duplicate()
	sorted.sort()
	var sum: float = 0
	for ms: float in sorted:
		sum += ms
	var count: int = sorted.size()
	var tail: int = ceili(count * .01)
	var slow: float = 0
	for i: int in range(count - tail, count):
		slow += sorted[i]
	return "%s | avg %.2f ms (%.1f FPS) | 1%% low %.1f FPS | p99 %.2f ms | max %.2f ms | %d frames" % [label,
		sum / count, 1000 * count / sum, 1000 * tail / slow, sorted[ceili(count * .99) - 1], sorted[-1], count]

func renderStats(count: int) -> String:
	var gpu: String = "%.2f ms" % (totals.gpu / gpuFrames) if gpuFrames else "N/A"
	return " | %.1f draw calls | %.1f triangles | CPU %.2f ms | GPU %s" % [
		totals.draws / count, totals.tris / count, totals.cpu / count, gpu]

func _input(event: InputEvent) -> void:
	if loading or options.has("tour") or not is_instance_valid(Game.menu) or not Game.menu.get("open"):
		return
	if event is InputEventKey and not Game.menu.get("covers") and Game.physicalCode(event) == "KeyR":
		if event.pressed:
			Game.onkeydown("KeyR", event.shift_pressed, event.echo, event.ctrl_pressed, event.meta_pressed, event.alt_pressed)
		else:
			Game.onkeyup("KeyR")
		get_viewport().set_input_as_handled()
		return
	Game.menu.call(&"_input", event)

func _unhandled_input(event: InputEvent) -> void:
	if loading or options.has("tour"):
		return
	if event is InputEventKey:
		var code: String = Game.physicalCode(event)
		if event.pressed:
			var character: String = String.chr(event.unicode) if event.unicode > 0 else ""
			if Game.onkeydown(code, event.shift_pressed, event.echo, event.ctrl_pressed, event.meta_pressed, event.alt_pressed, character):
				get_viewport().set_input_as_handled()
		else:
			Game.onkeyup(code)
	elif event is InputEventMouseMotion:
		Game.onpointermove(event.position, event.relative, event.shift_pressed, event.button_mask)
	elif event is InputEventMouseButton:
		var button: MouseButton = event.button_index
		if button in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]:
			if event.pressed:
				var deltaY: float = 100 * (event.factor if event.factor > 0 else 1) * (1 if button == MOUSE_BUTTON_WHEEL_DOWN else -1)
				Game.onwheel(event.position, deltaY, event.shift_pressed, event.alt_pressed)
		# As in the browser, only the first button down and the last button up count.
		elif event.pressed:
			if not event.button_mask & ~(1 << (button - 1)):
				doubleClick = event.double_click and button == MOUSE_BUTTON_LEFT
				Game.onpointerdown(event.position, button)
		elif not event.button_mask:
			Game.onpointerup()
			if doubleClick:
				doubleClick = false
				Game.ondblclick(event.position)
