extends Node

const page: int = 11
const modes: Array[String] = ["DAY", "NVG", "WHITE HOT", "BLACK HOT"]
const sizes: Array[int] = [256, 512, 1024]
const rates: Array[float] = [12.0, 20.0, 30.0]
const panelLine: String = "#314d59"
const feedSize: Vector2i = Vector2i(480, 312)
const aircraftLayer: int = 1 << 19
const filmShader: Shader = preload("res://src/game/optics.gdshader")

var full: bool = false
var started: float = NAN
var lastFrame: float = -INF
var prevCamera: Variant = null
var prevPage: int = 2
var yaw: float
var pitch: float
var magnification: float
var wantYaw: float
var wantPitch: float
var wantZoom: float
var stable: bool
var mode: int
var gain: float
var contrast: float
var dim: float = 1.0
var arcadeEntry: bool
var cameraRotation: Quaternion = Quaternion.IDENTITY
var captureFrame: int = 0
var captureSize: int = 0
var captureAspect: float = 0.0
var filmDirty: bool = true

var target: SubViewport
var cameraEO: Camera3D
var filmViewport: SubViewport
var film: ShaderMaterial
var filmRect: TextureRect
var paneMaterial: StandardMaterial3D
var aircraft: Node3D
var rig: Node3D
var lens: Node3D
var mainCamera: Camera3D
var panes: Array[MeshInstance3D] = []
var paneVisible: Array[bool] = [false, false, false]
var panelInk: Pulse.Ink
var overlayInk: Pulse.Ink
var drag: String = ""

func _ready() -> void:
	reset()

func bindScene(aircraftNode: Node3D, viewCamera: Camera3D, paneNodes: Array[MeshInstance3D]) -> void:
	aircraft = aircraftNode
	mainCamera = viewCamera
	panes = paneNodes
	rig = aircraft.get_node("eoRig") as Node3D
	lens = rig.get_node("eoLens") as Node3D
	excludeAircraft(aircraft)
	for pane: MeshInstance3D in panes:
		if is_instance_valid(pane):
			pane.hide()
			pane.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			if paneMaterial != null:
				pane.material_override = paneMaterial
	mainCamera.cull_mask |= aircraftLayer
	lastFrame = -INF

func excludeAircraft(node: Node) -> void:
	if node is VisualInstance3D:
		(node as VisualInstance3D).layers = aircraftLayer
	for child: Node in node.get_children():
		excludeAircraft(child)

func buildTarget() -> void:
	target = SubViewport.new()
	target.own_world_3d = false
	target.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(target)
	cameraEO = Camera3D.new()
	cameraEO.near = .3
	cameraEO.far = mainCamera.far if is_instance_valid(mainCamera) else 23000.0
	cameraEO.cull_mask &= ~aircraftLayer
	target.add_child(cameraEO)
	cameraEO.make_current()

	filmViewport = SubViewport.new()
	filmViewport.disable_3d = true
	filmViewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(filmViewport)
	film = ShaderMaterial.new()
	film.shader = filmShader
	filmRect = TextureRect.new()
	filmRect.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	filmRect.texture = target.get_texture()
	filmRect.material = film
	filmViewport.add_child(filmRect)
	paneMaterial = StandardMaterial3D.new()
	paneMaterial.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	paneMaterial.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR
	paneMaterial.albedo_texture = filmViewport.get_texture()
	for pane: MeshInstance3D in panes:
		if is_instance_valid(pane):
			pane.material_override = paneMaterial

func labels() -> Array[String]:
	return [modes[mode], "STAB" if stable else "MAN", "%.1f×" % magnification]

func available() -> bool:
	var s: FlightState = Sim.s
	return s.display and s.live and s.avionics and not s.crash and s.test <= s.time

func calibrated() -> bool:
	return Pulse.active or (not is_nan(started) and Sim.s.time - started >= 3.0)

func home() -> void:
	wantYaw = 0.0
	wantPitch = -25.0
	wantZoom = 1.0

func reset() -> void:
	Pulse.stop()
	arcadeEntry = false
	home()
	yaw = wantYaw
	pitch = wantPitch
	magnification = 1.0
	stable = true
	mode = 0
	gain = 1.0
	contrast = 1.0
	full = false
	started = NAN
	prevCamera = null
	prevPage = 2
	lastFrame = -INF
	filmDirty = true
	paneVisible.fill(false)
	for pane: MeshInstance3D in panes:
		if is_instance_valid(pane):
			pane.hide()

func expand(on: bool) -> void:
	if full == on:
		return
	if on:
		Lib.callIf(Game, &"discardExteriorInspection")
	full = on
	clearInteraction()
	neutralStick()
	lastFrame = -INF
	Lib.callIf(Game, &"invalidateDisplay")

func clearInteraction() -> void:
	drag = ""
	if overlayInk != null:
		overlayInk.hits.clear()
		overlayInk.hovered = ""
	Lib.callIf(Game, &"clearOpticsInteraction")

func neutralStick() -> void:
	Sim.s.stickX = 0.0
	Sim.s.stickY = 0.0

func toggle() -> void:
	if full:
		expand(false)
		return
	if not available():
		Sim.say("EOTS   /   CHECK AVIONICS AND DISPLAY")
		return
	Lib.callIf(Game, &"inspect", [false])
	if not Sim.s.cam and Sim.s.pages[2] == page:
		var saved: Variant = prevCamera
		Sim.action("page:2:%d" % prevPage)
		if saved != null:
			Lib.callIf(Game, &"restoreCamera", [saved])
		prevCamera = null
		return
	prevCamera = Lib.callIf(Game, &"saveCamera")
	Lib.callIf(Game, &"viewPreset", [3])
	Sim.action("page:2:%d" % page)
	neutralStick()

func pageChange(i: int, next: int) -> void:
	var s: FlightState = Sim.s
	if i == 2 and next == page and s.pages[2] != page:
		prevPage = int(s.pages[2])
	if i == 2 and next != page and not full and s.pages[2] == page and prevCamera != null:
		prevCamera = null
	if next == page and is_nan(started) and available() and s.boot >= 2.5:
		started = s.time
	if next != page:
		for j: int in range(s.pages.size()):
			if j != i and s.pages[j] == page:
				return
		started = NAN
		expand(false)

func command(key: String) -> void:
	var s: FlightState = Sim.s
	if key == "arcade":
		if Pulse.active:
			Pulse.stop()
			Sim.keys.clear()
			clearInteraction()
			expand(arcadeEntry)
			arcadeEntry = false
			lastFrame = -INF
			return
		if Sim.help or s.crash or Sim.pause:
			return
		if not available() or s.boot < 2.5:
			Sim.say("PULSE   /   CHECK AVIONICS")
			return
		arcadeEntry = full
		Sim.keys.clear()
		clearInteraction()
		Pulse.start()
		expand(true)
		lastFrame = -INF
		return
	if key == "toggle":
		toggle()
		return
	if page not in s.pages or not available():
		return
	if key == "full":
		expand(not full)
		return
	match key:
		"home": home()
		"mode": mode = (mode + 1) % modes.size()
		"stab": stable = not stable
		"in", "out": wantZoom = clampf(wantZoom * (1.25 if key == "in" else .8), 1.0, 8.0)
		"b+", "b-": gain = clampf(gain + (.1 if key == "b+" else -.1), .5, 1.6)
		"c+", "c-": contrast = clampf(contrast + (.1 if key == "c+" else -.1), .5, 1.6)
	filmDirty = true
	Lib.callIf(Game, &"invalidateDisplay")

func pan(dx: float, dy: float) -> void:
	var scale: float = (75.0 if full else 165.0) / Pulse.screenSize.y / magnification
	wantYaw = clampf(wantYaw + dx * scale, -140.0, 140.0)
	wantPitch = clampf(wantPitch - dy * scale, -88.0, 15.0)

func update(dt: float) -> void:
	var s: FlightState = Sim.s
	if is_instance_valid(rig):
		rig.visible = s.cam
	if not Pulse.active and (not available() or page not in s.pages or s.boot < 2.5):
		started = NAN
		lastFrame = -INF
		expand(false)
		return
	if is_nan(started) and not Pulse.active:
		started = s.time
	var t: float = 1.0 - exp(-10.0 * dt)
	var moving: float = absf(wantYaw - yaw) + absf(wantPitch - pitch)
	yaw = lerpf(yaw, wantYaw, t)
	pitch = lerpf(pitch, wantPitch, t)
	magnification = lerpf(magnification, wantZoom, t)
	var sweep: float = 0.0 if calibrated() else sin((s.time - started) * TAU / 3.0) * 31.0
	var relative: Quaternion = Quaternion.from_euler(Vector3(deg_to_rad(pitch), -deg_to_rad(yaw + sweep), 0.0))
	cameraRotation = (Quaternion(Vector3.UP, -s.heading) if stable else s.orientation) * relative
	if is_instance_valid(lens):
		lens.quaternion = s.orientation.inverse() * cameraRotation
	if calibrated() and moving > .55 and Sound.playing and s.vol and not Sim.pause and not Sim.help and s.time >= Sound.nextServo:
		Sound.tap(360.0 + minf(180.0, moving * 3.0), .105, .017)
		Sound.nextServo = s.time + .09

func intersectsPane(pane: MeshInstance3D, frustum: Array[Plane]) -> bool:
	var bounds: AABB = pane.get_aabb()
	var transform: Transform3D = pane.global_transform
	for plane: Plane in frustum:
		var inside: bool = false
		for i: int in range(8):
			if not plane.is_point_over(transform * bounds.get_endpoint(i)):
				inside = true
				break
		if not inside:
			return false
	return true

func capture(ox: float = NAN, oz: float = NAN) -> void:
	var s: FlightState = Sim.s
	var isReady: bool = calibrated()
	var visible: bool = false
	for i: int in range(paneVisible.size()):
		paneVisible[i] = isReady and not s.cam and not full and s.pages[i] == page and (i != 0 or s.health.bus < .45)
		if i >= panes.size() or not is_instance_valid(panes[i]):
			continue
		panes[i].visible = paneVisible[i]
		if paneVisible[i] and is_instance_valid(mainCamera) and not visible:
			visible = intersectsPane(panes[i], mainCamera.get_frustum())
	if not isReady or (not full and not visible):
		lastFrame = -INF
		return
	if target == null:
		buildTarget()
	var size: int = sizes[s.quality]
	var screen: Vector2 = Pulse.screenSize
	var aspect: float = screen.aspect() if full else float(feedSize.x) / feedSize.y
	if size != captureSize or aspect != captureAspect or s.time - lastFrame >= 1.0 / rates[s.quality] - 1e-7:
		captureSize = size
		captureAspect = aspect
		# Godot derives perspective aspect from the viewport dimensions.
		target.size = Vector2i(size, maxi(2, roundi(size / aspect)))
		cameraEO.fov = rad_to_deg(2.0 * atan(tan(deg_to_rad(23.5)) / magnification))
		var offset: Vector3 = Vector3(0, -.759, -6.82) if not is_instance_valid(rig) else rig.position
		var position: Vector3 = Vector3(s.x - (Frame.ox if is_nan(ox) else ox), s.y, s.z - (Frame.oz if is_nan(oz) else oz))
		if is_instance_valid(aircraft):
			position = aircraft.global_position
		cameraEO.position = position + s.orientation * offset - Vector3(0.0, .15, 0.0)
		cameraEO.quaternion = cameraRotation * Quaternion(Vector3.RIGHT, sin(s.time * 34.0) * .0001 * (magnification - 1.0))
		target.render_target_update_mode = SubViewport.UPDATE_ONCE
		lastFrame = s.time
		captureFrame += 1
		filmDirty = true
	if filmDirty or dim != s.brightness:
		dim = s.brightness
		filmViewport.size = Vector2i(screen) if full else feedSize
		filmRect.size = Vector2(filmViewport.size)
		film.set_shader_parameter(&"mode", float(mode))
		film.set_shader_parameter(&"gain", gain)
		film.set_shader_parameter(&"contrast", contrast)
		film.set_shader_parameter(&"dim", dim)
		film.set_shader_parameter(&"frame", float(captureFrame))
		filmViewport.render_target_update_mode = SubViewport.UPDATE_ONCE
		filmDirty = false

func calibration(ui: Pulse.Ink, x: float, y: float, w: float, h: float) -> void:
	var t: float = 0.0 if is_nan(started) else clampf((Sim.s.time - started) / 3.0, 0.0, 1.0)
	ui.c.save()
	ui.c.translate(x, y)
	ui.c.scale(w / 480, h / 312)
	ui.box2(0, 0, 480, 312, "#07151c")
	for i: int in range(16):
		ui.line(i * 32, 0, i * 32, 312, "#0c252e")
	for i: int in range(10):
		ui.line(0, i * 32, 480, i * 32, "#0c252e")
	ui.line(0, 312 * t, 480, 312 * t, "#53dfcc62", 3)
	ui.digits("c0detnr   /   OPTICS", 240, 53, 20, Pulse.cyan)
	var phases: Array[String] = ["DISPLAY TEST", "GIMBAL SWEEP", "CALIBRATING"]
	ui.digits(phases[mini(2, floori(t * 3.0))], 240, 135, 29, Pulse.white)
	for i: int in range(30):
		ui.box2(45 + 13 * i, 186, 10, 8, Pulse.mint if i < t * 30 else panelLine)
	ui.digits("%.1f s" % (3 - t * 3), 240, 232, 22, Pulse.gray)
	ui.c.restore()

func touch(ui: Pulse.Ink, k: String, label: String, x: float, y: float,
		w: float, h: float, on: bool = false, size: int = 20) -> void:
	var focus: bool = k == ui.hovered
	ui.box2(x, y, w, h, "#174554" if on else ("#203740" if focus else "#0f222c"),
		3, Pulse.cyan if on or focus else panelLine, 2)
	ui.digits(label, x + w / 2, y + h / 2 + 1, size,
		Pulse.mint if on else (Pulse.white if focus else "#b6cdd6"))
	ui.hit(k, x, y, w, h, label)

func panel(ui: Pulse.Ink = null) -> void:
	ui = panelInk if ui == null else ui
	var l: Array[String] = labels()
	ui.box2(14, 59, 484, 44, "#0c1d27")
	touch(ui, "eo:arcade", "F9 PULSE", 19, 62, 132, 38, true, 19)
	ui.digits("PAN %d°   TILT %d°" % [Lib.jsRound(yaw), Lib.jsRound(pitch)], 310, 81, 19, Pulse.white)
	ui.digits(l[2], 485, 81, 21, Pulse.mint, "right")
	if not calibrated():
		calibration(ui, 16, 108, 480, 312)
	ui.hit("eo:pan", 16, 108, 480, 312, "Drag to look · Double click to expand")
	touch(ui, "eo:mode", l[0], 16, 425, 147, 40, true, 20)
	touch(ui, "eo:stab", l[1], 168, 425, 91, 40, stable, 20)
	touch(ui, "eo:home", "HOME", 264, 425, 102, 40, false, 20)
	touch(ui, "eo:full", "FULL", 371, 425, 125, 40, false, 20)
	var keys: Array[String] = ["out", "in", "b-", "b+", "c-", "c+"]
	var names: Array[String] = ["Z –", "Z +", "B –", "B +", "C –", "C +"]
	for j: int in range(keys.size()):
		touch(ui, "eo:" + keys[j], names[j], 16 + j * 81, 470, 75, 39, false, 19)

func overlay(ui: Pulse.Ink = null) -> void:
	ui = overlayInk if ui == null else ui
	ui.hits.clear()
	ui.c.save()
	var screen: Vector2 = Pulse.screenSize
	var u: float = minf(screen.x / 1300.0, screen.y / 845.0)
	ui.c.scale(u, u)
	var w: float = screen.x / u
	var h: float = screen.y / u
	if Pulse.active:
		Pulse.draw(w, h, ui)
		ui.c.restore()
		Input.set_default_cursor_shape(Input.CURSOR_POINTING_HAND if ui.hovered != "" else Input.CURSOR_ARROW)
		return
	var l: Array[String] = labels()
	if not calibrated():
		ui.box2(0, 0, w, h, "#040d12")
		calibration(ui, w / 2 - 300, h / 2 - 195, 600, 390)
	ui.box2(0, 0, w, 65, "#05111aef")
	ui.line(0, 65, w, 65, panelLine, 2)
	ui.digits("c0detnr   /   EOTS", 34, 33, 22, Pulse.cyan, "left")
	ui.digits("PAN %d°     TILT %d°     %s" % [Lib.jsRound(yaw), Lib.jsRound(pitch), l[2]], w / 2, 33, 21, Pulse.white)
	ui.digits("BRT %s    CONT %s" % [Lib.pct(gain), Lib.pct(contrast)], w - 32, 33, 18, Pulse.mint, "right")
	ui.box2(0, h - 116, w, 116, "#05111aef")
	var tools: Array[Array] = [["mode", l[0], 161], ["stab", l[1], 110], ["home", "HOME", 113],
		["out", "ZOOM –", 103], ["in", "ZOOM +", 103], ["b-", "BRT –", 89], ["b+", "BRT +", 89],
		["c-", "CONT –", 98], ["c+", "CONT +", 98], ["full", "RETURN", 129]]
	var total: float = -8.0
	for tool: Array in tools:
		total += float(tool[2]) + 8.0
	var x: float = (w - total) / 2.0
	for tool: Array in tools:
		var k: String = tool[0]
		var label: String = tool[1]
		var width: float = tool[2]
		var on: bool = k == "mode" or (k == "stab" and stable)
		ui.box2(x, h - 98, width, 47, "#144251" if on else "#0f2430", 4, Pulse.cyan if on else panelLine, 1.5)
		ui.digits(label, x + width / 2, h - 74, 18, Pulse.mint if on else Pulse.white)
		ui.hit("eo:" + k, x, h - 98, width, 47, label)
		x += width + 8
	ui.digits("F9   PULSE ARCADE      DRAG   Pan      WHEEL   Zoom      HOME   Recenter      F4 / ESC   Return",
		w / 2, h - 24, 16, Pulse.gray)
	ui.hit("eo:pan", 0, 65, w, h - 181, "")
	ui.c.restore()
	ui.hovered = ui.pick()
	var cursor: Input.CursorShape = Input.CURSOR_POINTING_HAND
	if drag == "eo:pan":
		cursor = Input.CURSOR_DRAG
	elif ui.hovered == "eo:pan":
		cursor = Input.CURSOR_MOVE
	Input.set_default_cursor_shape(cursor)

func renderFull(ui: Pulse.Ink = null) -> void:
	ui = overlayInk if ui == null else ui
	var size: Vector2 = Pulse.screenSize
	if calibrated() and filmViewport != null:
		ui.c.drawImage(filmViewport.get_texture(), 0, 0, size.x, size.y)
	else:
		ui.box2(0, 0, size.x, size.y, "#000000")
