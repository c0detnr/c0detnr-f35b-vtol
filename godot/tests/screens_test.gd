extends SceneTree

const PANEL: String = "res://src/cockpit/panel.gd"
const HUD: String = "res://src/cockpit/hud_canvas.gd"
const GAUGES: String = "res://src/cockpit/gauges_canvas.gd"
const OVERLAY: String = "res://src/ui/overlay.gd"

var _failed: int
var _visual: String
var _stack: SubViewport

func _initialize() -> void:
	call_deferred("_run")

func _verify(condition: bool, message: String) -> void:
	if not condition:
		_failed += 1
		push_error(message)

func _node(path: String) -> Node:
	var script: GDScript = load(path)
	if script == null or not script.can_instantiate():
		_verify(false, "Cannot instantiate " + path)
		return null
	var node: Node = script.new()
	root.add_child(node)
	return node

func _run() -> void:
	await process_frame
	var sim: Node = root.get_node("Sim")
	var flight: Node = root.get_node("Flight")
	var panel: Node = _node(PANEL)
	var hud: Node = _node(HUD)
	var gauges: Node = _node(GAUGES)
	var overlay: Node = _node(OVERLAY)
	if not panel or not hud or not gauges or not overlay:
		quit(1)
		return
	overlay.surface.draw.disconnect(overlay.draw)
	for arg: String in OS.get_cmdline_user_args():
		if arg.begins_with("--golden="):
			_visual = arg.substr(9)
	var canvas: SubViewport
	if _visual:
		canvas = SubViewport.new()
		canvas.size = Vector2i(1600,900)
		canvas.disable_3d = true
		canvas.transparent_bg = true
		root.add_child(canvas)
		overlay.reparent(canvas)
		DirAccess.make_dir_recursive_absolute(_visual)
	sim.action("reset")
	var s: FlightState = sim.s
	s.display = true
	panel.renderPanels()
	_verify(panel.zones[0].is_empty(), "Cold display cannot be picked")
	await _capturePanel(panel, "cold")
	flight.start(s, "isles")
	s.display = true
	s.boot = 3
	s.live = true
	s.avionics = true
	s.time = 4
	s.pages = [0,0,0]
	panel.renderPanels()
	_verify(panel.pickPane(1, 51, 26).get("k") == "page:1:0", "PFD page selection")
	var pageNames: Dictionary = {0:"pfd", 1:"nav", 2:"eng", 3:"fuel", 4:"elec", 5:"vtol", 6:"check", 7:"sys", 8:"rd", 10:"stores", 11:"eots"}
	panel.renderPanels()
	await process_frame
	for page: int in pageNames:
		s.pages = [page,page,page]
		panel.renderPanels()
		if page == 1:
			panel._map.flush()
			await process_frame
			if _visual:
				RenderingServer.force_draw(false)
		var sample: PackedInt32Array = []
		for i: int in 30:
			panel.renderPanels()
			sample.append(panel.renderUsec)
		sample.sort()
		print("%-7s x3 panes %.2f ms" % [pageNames[page], sample[15]/1000.0])
		_verify(panel.zones[1].size() >= 11, "Missing MFD touch areas for page %d" % page)
		await _capturePanel(panel, pageNames[page])
	s.pages = [1,0,2]
	panel.renderPanels()
	var sample: PackedInt32Array = []
	for i: int in 60:
		await process_frame
		s.time += 1.0 / 30
		s.x += 7
		s.bank = sin(s.time)
		panel.renderPanels()
		sample.append(panel.renderUsec)
	sample.sort()
	print("NAV+PFD+ENG redraw in flight p50: %.2f ms, max: %.2f ms" % [sample[30]/1000.0, sample[-1]/1000.0])
	flight.start(s, "isles")
	s.bank = 0
	_verify(sample[30] < 3000, "MFD median redraw exceeds the 3 ms budget")
	await _cockpitCost(panel, hud, gauges, overlay, s)
	panel.lastDisplay = -1
	_verify(panel.refreshDisplays(), "First refresh is due")
	_verify(not panel.refreshDisplays(), "Repeated refresh should wait for cadence")
	s.time += 1.0 / 30 + .001
	_verify(panel.refreshDisplays(), "High-quality display refresh is due")
	var navZone: Dictionary = {}
	for z: Dictionary in panel.zones[0]:
		if z.deep:
			navZone = z
			break
	_verify(not navZone.is_empty(), "NAV carrier area belongs to the recessed display")
	var currentRange: float = s.range
	s.range = .5
	_verify(panel.rangeText() == "0.5 KM", "NAV half-kilometre range label")
	s.range = currentRange
	if navZone:
		panel.updateDisplays(Vector3(.01, .01, .7), Vector3(0, 0, .7), .2)
		var xy: Vector2 = Vector2(navZone.x+navZone.w/2, navZone.y+navZone.h/2)
		var shift: Vector2 = panel.deepPixel(0, xy.x, xy.y)-xy
		shift /= 1.0+panel.spread
		_verify(panel.pickPane(0, xy.x-shift.x, xy.y-shift.y).get("k") == navZone.k, "Recessed hit area follows parallax")
	for start: String in ["isles", "approach", "roof"]:
		sim.action("reset")
		s = sim.s
		flight.start(s, start)
		for size: int in [100,140,180]:
			s.hudSize = size
			# An image at infinity stays where it is when the head moves. The glass shows all of it to the normal eye, and it fades outside the eye box.
			hud.updatePose(Vector3.ZERO, .0)
			var half: Vector2 = hud.hudPane*.5*hud.hudUnits
			var centre: float = hud.centre
			_verify(361 < half.x and absf(centre-hud.rootHeight*hud.hudUnits/(size/100.0))+194 < half.y, "Readouts leave combiner at %s %d" % [start,size])
			_verify(hud.box == 1, "HUD fades for the normal eye")
			for eye: Vector3 in [Vector3(.11,.09,-.145),Vector3(-.11,-.055,.035)]:
				hud.updatePose(eye, .0)
				_verify(hud.centre == centre, "Readouts follow the head")
				_verify(hud.box < .2, "HUD is full outside the eye box")
			s.orientation = Quaternion.from_euler(Vector3(.07,-.6,-.4))
			s.velocity = Vector3(3,5,-140).rotated(Vector3.UP,-.6)
			hud.updatePose(Vector3.ZERO, .0)
			var track: Vector3 = s.orientation.inverse()*s.velocity
			var expected: Vector2 = Vector2(track.x,track.y)/-track.z
			_verify((hud.marker/hud.angle).distance_to(expected)<.001, "Flight path marker at %d%%" % size)
		var begin: int = Time.get_ticks_usec()
		hud.renderHud()
		print("HUD %.2f ms" % ((Time.get_ticks_usec() - begin) / 1000.0))
		await _capture(hud.ink, "hud_"+start)
		s.cam = true
		s.mouse = true
		s.stickX = .5
		s.stickY = -.25
		s.instruments = 0
		overlay.drawAt(Vector2(1600,900), Vector2(1600,900))
		print("Exterior overlay %.2f ms" % (overlay.renderUsec / 1000.0))
		await _capture(canvas, "overlay_"+start)
	s.health.glass = .6
	s.health.bus = .5
	s.cam = false
	s.pages = [7,0,2]
	panel.renderPanels()
	await _capturePanel(panel, "fault")
	overlay.dark = 1.0
	s.cam = true
	overlay.drawAt(Vector2(1600,900),Vector2(1600,900))
	await _capture(canvas, "night")
	gauges.buildAnnunciators(false)
	gauges.buildSideDecks()
	await _capture(hud.sheen,"hud_sheen")
	await _capture(hud.numerals,"hud_numerals")
	await _capture(gauges.annunciators,"annunciators")
	await _capture(gauges.readout,"side_readout")
	overlay.hudVisible = true
	overlay.hudBounds = Rect2(650,300,300,180)
	overlay.U = 1.0
	overlay.W = 1600
	for at: Vector2 in [Vector2(800,390),Vector2(660,320),Vector2(970,440)]:
		var labelAt: Vector2 = overlay.carrierLabel(at.x,at.y)
		var box: Rect2 = Rect2(labelAt+Vector2(-81,-22),Vector2(162,27))
		_verify(not overlay.hudBounds.intersects(box), "Carrier label overlaps HUD")
	if _visual:
		await _captureMenus(canvas, s, flight, overlay)
	print("Screens: %d failures" % _failed)
	quit(int(_failed != 0))

func _cockpitCost(panel: Node, hud: Node, gauges: Node, overlay: Node, s: FlightState) -> void:
	s.quality = 2
	s.cam = false
	s.mouse = true
	overlay.pointer = Vector2(-1, -1)
	var sum: int = 0
	var peak: int = 0
	var mfdUsec: int = 0
	var overlayUsec: int = 0
	for frame: int in 270:
		s.time += 1.0/60
		s.z -= 3.5
		s.stickX = .20*sin(s.time)
		s.rollInput = .08*sin(s.time)
		s.bank = .17*sin(s.time)
		s.heading = .18*sin(s.time*.7)
		s.y += .08
		var start: int = Time.get_ticks_usec()
		panel.refreshDisplays()
		var mfd: int = Time.get_ticks_usec()-start
		hud.updatePose(Vector3.ZERO, 0)
		hud.refreshDisplays()
		gauges.buildAnnunciators(false)
		gauges.buildSideDecks()
		overlay.drawAt(Vector2(1920,1080), Vector2(1920,1080))
		var elapsed: int = Time.get_ticks_usec()-start
		if frame >= 30:
			sum += elapsed
			mfdUsec += mfd
			overlayUsec += overlay.renderUsec
			peak = maxi(elapsed, peak)
		if not _visual:
			await process_frame
	var mean: float = sum/240000.0
	print("Cockpit 2D CPU at 1920×1080 / 60 Hz, mean: %.3f ms, max: %.3f ms" % [mean,peak/1000.0])
	print("  MFD %.3f ms, overlay %.3f ms per frame" % [mfdUsec/240000.0,overlayUsec/240000.0])
	_verify(mean < 2.0, "Cockpit 2D CPU exceeds the 2 ms average budget")
	s.mouse = false

func _captureMenus(viewport: SubViewport, s: FlightState, flight: Node, overlay: Node) -> void:
	var menu: Node = _node("res://src/ui/menu.gd")
	menu.reparent(viewport)
	menu.setup()
	flight.flight = flight.flightConfig({"start": "isles"})
	s.time = 4
	menu.open_menu("pause")
	overlay.drawAt(Vector2(1600,900), Vector2(1600,900))
	await _capture(viewport, "pause")
	s.crash = "Hard landing"
	menu.open_menu("crash")
	await _capture(viewport, "crash")
	var menuFlight: GDScript = load("res://src/ui/menu_flight.gd")
	menuFlight.release()
	menu.queue_free()
	await process_frame

# Both layers as the cockpit shader combines them, without parallax and light.
func _capturePanel(panel: Node, key: String) -> void:
	if _visual.is_empty():
		return
	if _stack == null:
		_stack = SubViewport.new()
		_stack.size = Vector2i(1536, 568)
		_stack.disable_3d = true
		root.add_child(_stack)
		for source: SubViewport in [panel.deep, panel.front]:
			var sprite: Sprite2D = Sprite2D.new()
			sprite.centered = false
			sprite.texture = source.get_texture()
			sprite.material = CanvasItemMaterial.new()
			sprite.material.blend_mode = CanvasItemMaterial.BLEND_MODE_PREMULT_ALPHA
			_stack.add_child(sprite)
	await process_frame
	RenderingServer.force_draw(false)
	await _capture(_stack, key)

func _capture(viewport: SubViewport, key: String) -> void:
	if _visual.is_empty():
		return
	viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
	await process_frame
	RenderingServer.force_draw(false)
	var image: Image = viewport.get_texture().get_image()
	_verify(image != null and not image.is_empty(), "Missing pixels for " + key)
	if image != null and not image.is_empty():
		_verify(image.save_png(_visual.path_join(key+".png")) == OK, "Cannot save " + key)
