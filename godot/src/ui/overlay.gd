extends "res://src/cockpit/panel.gd"

# Screen overlay. It draws whenever `surface` is redrawn: main.gd calls Game.overlay.surface.queue_redraw() once per frame.
# `hovered` is the control under the pointer, for the cockpit, the panels and the menu.
# The HUD node may offer bounds() -> Rect2 (screen pixels) and `visible` glass, so the carrier name stays off it.

const ice: String = "#90dfed"
const lite: String = "#eef7f6"
const dim: String = "#adc4c8"
const ink8: String = "#06151dd9"
const line8: String = "#bedce850"
const good: String = "#8ce3ba"
const lightModes: Array[String] = ["OFF", "WHITE", "GREEN", "RED"]
const flapModes: Array[String] = ["UP", "1", "2", "FULL"]
const knobs: Dictionary = {"lightMode":"lightMode", "panelLevel":"panelLevel", "floodLevel":"floodLevel", "brightness":"brightness", "mapScale":"range", "volume":"volume", "hudBright":"hudBright"}

var layer: CanvasLayer
var surface: Node2D
var _yokeFrame: Node2D
var _yokeCursor: Node2D
var _yokeUnit: float = -1
var _yokeState: Vector4 = Vector4(INF, INF, INF, INF)
var pointer: Vector2 = Vector2(-1, -1)
var W: float
var H: float
var U: float
var innerWidth: float
var innerHeight: float
var reading: bool = false
var inspection: bool = false
var view: int = 1
var actualY: float = 0.0
var perfVisible: bool = false
var dark: float = 0.0
var drag: String = ""
var dialText: String = ""
var dialUntil: int
var hudBounds: Rect2
var hudVisible: bool = false
var carrierLabelBounds: Rect2
var camera: Camera3D
var _frameCount: int
var _lastSample: int
var _fps: int

func _ready() -> void:
	layer = CanvasLayer.new()
	layer.layer = 1
	add_child(layer)
	surface = Node2D.new()
	surface.draw.connect(draw)
	layer.add_child(surface)
	_yokeFrame = Node2D.new()
	_yokeCursor = Node2D.new()
	_yokeFrame.hide()
	_yokeCursor.hide()
	layer.add_child(_yokeFrame)
	layer.add_child(_yokeCursor)

func _sync() -> void:
	camera = Game.camera
	view = Game.view
	actualY = Game.actualY
	reading = Game.reading != null
	inspection = Game.inspection != null
	perfVisible = Game.perfVisible
	drag = Game.drag
	pointer = Game.pointer
	dialUntil = int(Game.dialUntil)
	dialText = "RANGE  "+rangeText() if Game.dialText.begins_with("RANGE  ") else Game.dialText
	dark = Weather.dark
	var glass: Variant = Lib.callIf(Game.hud, &"bounds") if not s.cam and s.labels and s.hud else null
	hudVisible = glass is Rect2 and s.live and s.boot > 2.52 and s.hud
	if hudVisible:
		hudBounds = glass

func stickActive() -> bool:
	return s.mouse and not inspection and not reading and not Optics.full and not Sim.pause and not Sim.help and not s.crash and not Pulse.active

func _dialValue(key: String) -> String:
	match key:
		"range": return rangeText()
		"lightMode": return lightModes[s.lightMode]
		_: return Lib.pct(s.get(key))

func carrierLabel(x: float, y: float) -> Vector2:
	var labelAt: Vector2 = Vector2(x, y-25*U)
	if hudVisible and x > hudBounds.position.x-85*U and x < hudBounds.end.x+85*U and y > hudBounds.position.y and labelAt.y-22*U < hudBounds.end.y:
		if hudBounds.position.y > 90*U:
			labelAt.y = hudBounds.position.y-10*U
		else:
			labelAt.x = hudBounds.end.x+90*U if hudBounds.end.x+175*U < W else hudBounds.position.x-90*U
	return labelAt

func _drawCarrier() -> void:
	if not is_instance_valid(camera):
		return
	var t: Dictionary = hudDestination()
	var point: Vector3 = Frame.at(t.x, t.y, t.z)
	if t.d <= 180 or camera.is_position_behind(point):
		return
	var pos: Vector2 = camera.unproject_position(point)
	if pos.x <= .03*W or pos.x >= .97*W or pos.y >= .55*H or pos.y <= .11*H:
		return
	var labelAt: Vector2 = carrierLabel(pos.x, pos.y)
	carrierLabelBounds = Rect2(labelAt+Vector2(-81,-22)*U, Vector2(162,27)*U)
	c.save()
	c.translate(labelAt.x, labelAt.y)
	c.scale(U,U)
	box2(-81,-22,162,27,"#081826c4",5,rim)
	digits(t.name+"  "+_fixed(t.d/1000.0,1)+" KM",0,-8,14,white)
	c.restore()
	c.save()
	c.translate(pos.x,pos.y-25*U)
	c.scale(U,U)
	poly([[-6,9],[6,9],[0,16]],amber)
	c.restore()

func draw() -> void:
	_sync()
	var size: Vector2 = surface.get_viewport_rect().size
	drawAt(size, size / DisplayServer.screen_get_scale())

func drawAt(size: Vector2, cssSize: Vector2) -> void:
	W = size.x
	H = size.y
	if W <= 0 or H <= 0 or cssSize.x <= 0 or cssSize.y <= 0:
		return
	innerWidth = cssSize.x
	innerHeight = cssSize.y
	U = minf(W/1300.0, H/845.0)
	var begin: int = Time.get_ticks_usec()
	c = beginCanvas(surface)
	c.crisp = true
	hits.clear()
	carrierLabelBounds = Rect2()
	var running: bool = not Sim.pause and not Sim.help and not s.crash
	var yoke: bool = not s.clean and running and stickActive() and (not s.cam or not s.instruments)
	_yokeFrame.visible = yoke
	_yokeCursor.visible = yoke
	if Optics.full and running:
		Pulse.screenSize = size
		var ui: UI = UI.new(c)
		ui.pointer = pointer
		ui.hovered = hovered
		Optics.renderFull(ui)
		Optics.overlay(ui)
		hits.assign(ui.hits)
		hovered = ui.hovered
		performanceOverlay(Time.get_ticks_msec())
		renderUsec = Time.get_ticks_usec() - begin
		return
	if running:
		canopyDamage()
	if not s.clean and running:
		if not s.cam and s.labels and s.live and s.boot > 2.5 and not reading and view == 1 and actualY > -.16:
			_drawCarrier()
		if s.cam:
			if not s.instruments:
				flightOverlay()
		else:
			padCue()
			healthOverlay()
		if yoke:
			drawYoke()
	if not s.clean or not running:
		overlays()
	if not s.cam:
		_stores.storesOverlay(self)
	if not s.cam and not s.clean and running and (reading or inspection):
		c.save()
		c.translate(W/2,66*U)
		c.scale(U,U)
		c.shadowColor = "#00140b"
		c.shadowBlur = 4
		digits("TAB   RELEASE TO RETURN    •    MIDDLE CLICK   FOCUS" if inspection else "MIDDLE CLICK   RETURN",0,1,14,"#a0ffbb")
		c.restore()
	var b: Dictionary = pick(pointer.x, pointer.y) if pointer.x >= 0 else {}
	if b.is_empty() and pointer.x >= 0:
		b = Game.pick3D(pointer.x, pointer.y)
	hovered = b.get("k", "")
	var dial: bool = Time.get_ticks_msec() < dialUntil
	if not s.clean and pointer.x >= 0 and dial and not s.cam and not Sim.help and not Sim.pause:
		c.save()
		c.shadowColor = "#00140b"
		c.shadowBlur = 4
		digits(dialText,26*U,H-30*U,17*U,"#a0ffbb","left")
		c.restore()
	if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		Input.set_default_cursor_shape(Input.CURSOR_POINTING_HAND if b else Input.CURSOR_DRAG if drag else Input.CURSOR_ARROW)
	if not s.cam and not Sim.pause and not Sim.help and not s.clean and b.get("label", "") and not b.get("touch",false) and not dial:
		_tooltip(b)
	performanceOverlay(Time.get_ticks_msec())
	renderUsec = Time.get_ticks_usec() - begin

func _tooltip(b: Dictionary) -> void:
	var value: String = ""
	if b.k == "vectorDial":
		value = "%d°" % s.vectorGoal
	elif b.k == "flap":
		value = flapModes[s.flap]
	elif knobs.has(b.k):
		value = _dialValue(knobs[b.k])
	elif b.k == "down":
		value = gearState()
	elif s.get(b.k) is bool:
		value = "ON" if s.get(b.k) else "OFF"
	elif b.k == "timer":
		value = Sim.elapsedText()
	c.save()
	c.scale(U,U)
	c.shadowColor = "#00140b"
	c.shadowBlur = 4
	digits(b.label.to_upper()+("   /   "+value if value else ""),26,H/U-30,16,"#a0ffbb","left")
	c.restore()

func performanceOverlay(now: int) -> void:
	_frameCount += 1
	if now-_lastSample >= 650:
		_fps = Lib.jsRound(_frameCount*1000.0/(now-_lastSample))
		_frameCount = 0
		_lastSample = now
		Perf.sample()
	if not perfVisible or s.clean or Sim.pause or Sim.help:
		return
	c.save()
	c.scale(U,U)
	box2(21,18,372,32,smoke,2,rim)
	var calls: int = int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
	var triangles: int = Lib.jsRound(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME)/1000)
	digits("%d FPS    %d CALLS    %dK TRI    %s" % [_fps,calls,triangles,Perf.qualityName()],207,35,14,mint)
	if Perf.dev:
		var data: Dictionary = Perf.overlayData()
		box2(21,54,480,141,smoke,2,rim)
		var gpu: String = "N/A" if data.gpu == null else "%.1f ms" % data.gpu
		digits("1%% LOW %d   CPU %.1f ms   GPU %s" % [data.low,data.cpu,gpu],32,73,13,mint,"left")
		digits("WORLD %dpx   STREAM %.0f ms   STALLS %d" % [data.width,data.stream,data.stalls.size()],32,94,13,mint,"left")
		if not data.test.is_empty():
			var measure: Dictionary = data.test
			var detail: String = "TEST  %.1f / 5 s" % (measure.time/1000.0) if measure.time<5000 else "5s AVG  %.1f FPS    MAX  %.1f ms" % [data.average,measure.worst]
			digits(detail,32,181,13,mint,"left")
		for i: int in data.history.size():
			var ms: float = data.history[i]
			var h: float = minf(58,ms)
			box2(29+i*1.92,162-h,1.8,h,"#ffaf56" if ms>25 else mint)
	c.restore()

func padCue() -> void:
	if (reading or inspection) or ((not s.cam) and (view != 1)):
		return
	var pad: Dictionary = approachPad()
	if not pad:
		return
	var landed: bool = s.ground and (pad.distance <= 26)
	var inside: bool = pad.distance <= 26
	var dx: float = pad.x - s.x
	var dz: float = pad.z - s.z
	var sn: float = sin(s.heading)
	var cs: float = cos(s.heading)
	var right: float = (dx * cs) + (dz * sn)
	var forward: float = (dx * sn) - (dz * cs)
	var color: Variant = (good if inside else ice)
	c.save()
	c.scale(U, U)
	var y: int = ((((88 if s.cam else 72)) + ((42 if perfVisible else 0))) + ((54 if Stores.mode or Stores.open else 0))) + ((34 if Stores.flareWait else 0))
	c.translate(26, y)
	bevelUI(0, 0, 308, 105, ink8, line8)
	var scale: float = 37 / maxf(52, pad.distance)
	circle(53, 52, 26 * scale, "#68f1ca27")
	arc(53, 52, 40, line8)
	arc(53, 52, 26 * scale, good)
	line(13, 52, 93, 52, line8)
	line(53, 12, 53, 92, line8)
	poly([[48, 14], [53, 7], [58, 14]], ice)
	circle(53 + (right * scale), 52 - (forward * scale), 5, color)
	digits((str(pad.id) + "    /    ") + (("ON DECK" if landed else ("ALIGNED" if inside else "APPROACH"))), 108, 22, 16, color, "left")
	digits(((str(Lib.jsRound(pad.distance)) + " M    Δ ") + str(Lib.jsRound(s.y - pad.y))) + " M", 108, 51, 17, lite, "left")
	var hint: String = (("PARKED" if s.brake else "P  /  BRAKE") if landed else (("GEAR TRANS" if s.down else "G   /   GEAR") if s.gear < 1 else ("ARROWS   /   MOVE" if not inside else ("SHIFT + S   /   FINE" if (s.y - pad.y) < 12 else "S   /   DESCEND"))))
	digits(hint, 108, 81, 14, (amber if s.gear < 1 else dim), "left")
	c.restore()

func healthOverlay() -> void:
	var h: Dictionary = s.health
	var alarm: Variant = Sim.nextAlarm()
	var first: Variant = alarm if alarm else h.active.front() if h.active.size() else null
	c.save()
	c.scale(U, U)
	var mid: float = (W / float(U)) / 2
	if ((first and (s.cam or (view == 1))) and (not reading)) and (not inspection):
		var color: Variant = (dim if first.ack else Sim.severityColor(first.level))
		var y: int = (132 if s.cam else 94)
		var x: float = mid - 170
		bevelUI(x, y - 16, 340, 36, ink8, color)
		box2(x + 9, y - 7, 4, 18, (ink8 if alarm and ((fmod(s.time, 1)) > 0.68) else color))
		digits(first.id, x + 24, y + 2, 17, color, "left")
		digits(("ACK" if first.ack else ("ENTER" if first.level else "INFO")), x + 310, y + 2, 14, color, "right")
		if h.active.size() > 1:
			digits("+" + str((h.active.size() - 1)), x + 333, y + 2, 13, white, "right")
	if h.service:
		bevelUI(mid - 117, 176, 234, 36, ink8, line8)
		digits(("GROUND CREW    " + str(ceili(h.service))) + " S", mid, 194, 16, ice)
	c.restore()

func canopyDamage() -> void:
	if ((((not s.health.glass) or s.cam) or (view != 1)) or reading) or inspection:
		return
	c.save()
	c.translate(W * 0.815, H * 0.29)
	c.scale(H / float(850), H / float(850))
	c.globalAlpha = Lib.clamp01(0.18 + s.health.glass)
	for j: int in range(0, 8):
		var x: float = 0
		var y: float = 0
		for i: int in range(1, 7):
			var a: float = (j * 0.785) + (0.26 * sin((j * 18) + (i * 1.74)))
			var r: float = i * (9 + (7 * (pow(sin(j + 4), 2))))
			var u: float = cos(a) * r
			var v: float = sin(a) * r
			line(x + 1, y + 1, u + 1, v + 1, "#15202b88", 1.4)
			line(x, y, u, v, "#d8fdffac", 1.3)
			if i == 3:
				line(u, v, u + (cos(a + 0.8) * 31), v + (sin(a + 0.8) * 31), "#e5fafc99", 1)
			x = u
			y = v
	c.restore()

func bevelUI(x: float, y: float, w: float, h: float, bg: Variant = ink8, edge: Variant = line8, r: float = 9) -> void:
	c.shape([[x + r, y], [x + w, y], [x + w, y + h - r], [x + w - r, y + h], [x, y + h], [x, y + r]], bg, edge)

func flightOverlay() -> void:
	var px: float = W / float(innerWidth)
	var scale: float = px * minf(innerHeight / float(530), maxf(innerWidth / float(1650), minf(innerWidth / float(1180), 1.04)))
	var green: String = "#88ffad"
	var ink: String = "#031e17"
	var nav: Dictionary = Sim.target()
	var bearing: float = nav.angle - s.heading
	c.save()
	c.translate(151 * scale, H - (132 * scale))
	c.scale(scale, scale)
	c.globalAlpha = 0.99 - (0.17 * dark)
	# A wide faint stroke stands in for the 2 px shadow of the original.
	var halo: Color = Color("#00241859")
	var type: Face = Brush.face(mono)
	c.textBaseline = "middle"
	var mark: Callable = func(x: float, y: float, X: float, Y: float, w: float = 1.4) -> void:
		c.line(x, y, X, Y, halo, w + 4)
		c.line(x, y, X, Y, ink, w + 1.25)
		c.line(x, y, X, Y, green, w)
	var label: Callable = func(v: Variant, x: float, y: float, size: float = 13, align: String = "center", color: String = "#88ffad") -> void:
		c.write(v, x, y, type, size, halo, align, 5)
		c.write(v, x, y, type, size, ink, align, 2.2)
		c.write(v, x, y, type, size, color, align)
	var ringAt: Callable = func(x: float, y: float, r: float, a: float = 0, b: float = TAU) -> void:
		c.ring(x, y, r, halo, a, b, 5)
		c.ring(x, y, r, ink, a, b, 2.7)
		c.ring(x, y, r, green, a, b, 1.25)
	var pad: Variant = func(n: Variant): return str(n).pad_zeros(3)
	var alarm: Variant = Sim.nextAlarm()
	var toast: bool = Time.get_ticks_msec() < Sim.until
	var note: Variant = (alarm.id if alarm else (Sim.msg if toast else ("AUTO START" if s.quick else "")))
	var top: int = (-168 if note else -132)
	box2(-140, top, 280, 118 - top, "#03140f70")
	if note:
		label.call(note.to_upper(), -128, -151, 14, "left")
	var mode: Variant = ("HOV" if s.hover else (("PARK" if s.brake else "TAXI") if s.ground else (vectorState() if vectorState() else "FLY")))
	var gear: String = gearState()
	label.call(mode, -128, -116, 15, "left", (amber if mode == "TRANS" else green))
	label.call(("T " + str(Lib.jsRound(s.power * 100))) + "%", -128, -96, 13, "left")
	label.call("GEAR " + gear, 128, -116, 13, "right", (amber if gear == "TRANS" else green))
	label.call(("VEC " + str(Lib.jsRound(s.vector * 90))) + "°", 128, -96, 13, "right")
	c.save()
	c.translate(0, -47)
	for deg: Variant in [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]:
		c.save()
		c.rotate(deg * Lib.rad)
		mark.call(0, -61, 0, (-66 if deg % 30 else -71))
		c.restore()
	c.save()
	c.rotate(s.bank)
	mark.call(-4, -54, 0, -60)
	mark.call(4, -54, 0, -60)
	c.restore()
	c.save()
	c.rotate(s.bank)
	for deg: int in range(-90, 90 + 1, 5):
		var y: float = ((s.pitch / Lib.rad) - deg) * 2.8
		if absf(y) > 54:
			continue
		for d: Variant in [-1, 1]:
			# The ladder ends at the 56 px circle.
			var end: float = d * minf((55 if deg == 0 else (19 if deg % 10 else 29)), sqrt(56 * 56 - y * y))
			if absf(end) <= 9:
				continue
			if deg < 0:
				c.setLineDash([4, 3])
			mark.call(d * 9, y, end, y, (1 if deg else 1.8))
			c.setLineDash([])
			if deg and ((deg % 10) == 0):
				mark.call(end, y, end, y + (signf(deg) * 4))
				if absf(y) < 29:
					label.call(absi(deg), d * 37, y)
	c.restore()
	for d: Variant in [-1, 1]:
		mark.call(0, 4, d * 6, -2, 2)
		mark.call(d * 6, -2, d * 21, -2, 2)
	if s.v > 6:
		var v: Vector3 = s.orientation.inverse()*s.velocity
		var x: Variant = clampf(atan2(v.x, -v.z) * 145, -46, 46)
		var y: Variant = clampf((-atan2(v.y, -v.z)) * 145, -43, 43)
		ringAt.call(x, y, 4)
		mark.call(x - 10, y, x - 4, y)
		mark.call(x + 4, y, x + 10, y)
		mark.call(x, y - 4, x, y - 8)
	c.restore()
	for d: Variant in [-1, 1]:
		var x: Variant = 94 * d
		label.call(("KT" if d < 0 else "FT"), x, -72)
		label.call((Sim.knots() if d < 0 else Sim.feet()), x, -48, 20)
		mark.call(x - 32, -34, x + 32, -34)
		mark.call(x - 32, -34, x - 32, -39)
		mark.call(x + 32, -34, x + 32, -39)
		label.call(("M " + _fixed(s.mach, 2) if d < 0 else (("+" if s.vy > 0 else "")) + str(Lib.jsRound(s.vy * 196.85))), x, -20)
		label.call((_fixed(s.load, 1) + " G" if d < 0 else "FPM"), x, -3)
	label.call(str(pad.call(Sim.heading())) + "°", 0, 16, 18)
	mark.call(-4, 29, 0, 34)
	mark.call(4, 29, 0, 34)
	c.save()
	c.translate(0, 143)
	ringAt.call(0, 0, 105, -2.38, -0.76)
	for i: int in range(0, 360, 5):
		var a: Variant = (i * Lib.rad) - s.heading
		if cos(a) < 0.695:
			continue
		c.save()
		c.rotate(a)
		mark.call(0, -105, 0, (-99 if i % 15 else -95))
		if not (i % 30):
			label.call((i if i % 90 else "NESW"[floori(i / 90.0)]), 0, -84)
		c.restore()
	var delta: float = atan2(sin(bearing), cos(bearing))
	c.rotate(clampf(delta, -0.79, 0.79))
	mark.call(0, -105, -4, -113, 2)
	mark.call(0, -105, 4, -113, 2)
	mark.call(-4, -113, 4, -113, 2)
	c.restore()
	var wind: float = Lib.hypot(s.wind.x, s.wind.z)
	if wind > 0.2:
		label.call(str(Lib.jsRound(wind * 1.944)) + " KT", 127, 46, 13, "right")
		c.save()
		c.translate(110, 24)
		c.rotate(atan2(s.wind.x, -s.wind.z) - s.heading)
		mark.call(0, 8, 0, -8)
		mark.call(0, -8, -4, -3)
		mark.call(0, -8, 4, -3)
		c.restore()
	var distance: String = (str(Lib.jsRound(nav.d)) + " M" if nav.d < 1000 else _fixed(nav.d / float(1000), 1) + " KM")
	label.call(Ford.names[s.target].to_upper(), -128, 102, 15, "left")
	label.call(str(pad.call((Lib.jsRound(nav.angle / float(Lib.rad)) + 360) % 360)) + "°", 0, 102, 15)
	label.call(distance, 128, 102, 15, "right")
	c.restore()

func overlays() -> void:
	# menu.gd draws the pause and crash screens.
	if Sim.pause or Sim.help or s.crash or s.cam or Time.get_ticks_msec() >= Sim.until:
		return
	c.save()
	c.scale(U, U)
	var w: float = W / U
	c.shadowColor = "#00150b"
	c.shadowBlur = 4
	digits(Sim.msg, w / 2, 36, 16, "#92ffb9")
	c.restore()

func drawYoke() -> void:
	var unit: float = W / innerWidth * minf(minf(innerWidth / 850, innerHeight / 540), maxf(.86, minf(innerWidth / 1440, innerHeight / 840)))
	var at: Vector2 = Vector2(W-unit*78, H-unit*79)
	_yokeFrame.position = at
	_yokeCursor.position = at
	var saved: Brush = c
	var resized: bool = unit != _yokeUnit
	if resized:
		_yokeUnit = unit
		c = beginCanvas(_yokeFrame)
		c.scale(unit, unit)
		_yokeReticle()
	var state: Vector4 = Vector4(s.stickX, s.stickY, s.rollInput, s.pitchInput)
	if resized or state != _yokeState:
		_yokeState = state
		c = beginCanvas(_yokeCursor)
		c.scale(unit, unit)
		_yokeNeedle(state)
	c = saved

const yokeGreen: String = "#92ffb3"
const yokeEdge: String = "#03251c"
const yokeRadius: float = 35

func _yokeCaption(value: String, y: float) -> void:
	c.textBaseline = "middle"
	var face: Face = Brush.face("monospace")
	c.write(value, 0, y, face, 12, yokeEdge, "center", 2.6)
	c.write(value, 0, y, face, 12, yokeGreen)

func _yokeReticle() -> void:
	var r: float = yokeRadius
	c.lineCap = "round"
	c.globalAlpha = .78
	for ink: String in [yokeEdge, yokeGreen]:
		var weight: float = 2.7 if ink == yokeEdge else 1.0
		c.save()
		for i: int in 4:
			c.strokeStyle = ink
			c.lineWidth = weight
			c.trace(PackedVector2Array([Vector2(-r, -r+9), Vector2(-r, -r), Vector2(-r+9, -r)]))
			line(0, -r-3, 0, -r+5, ink, weight)
			line(0, -r+10, 0, -6, ink, weight)
			line(-2, -r*.5, 2, -r*.5, ink, weight)
			c.rotate(PI/2)
		c.restore()
	c.globalAlpha = 1
	_yokeCaption("YOKE", -51)

func _yokeNeedle(state: Vector4) -> void:
	c.lineCap = "round"
	var x: float = state.x*yokeRadius
	var y: float = state.y*yokeRadius
	line(0, 0, x, y, yokeEdge, 3)
	line(0, 0, x, y, yokeGreen, 1.3)
	arc(state.z*yokeRadius, state.w*yokeRadius, 3, yokeEdge, 0, TAU, 3)
	arc(state.z*yokeRadius, state.w*yokeRadius, 3, yokeGreen, 0, TAU, 1.3)
	var diamond: PackedVector2Array = [Vector2(x,y-6),Vector2(x+6,y),Vector2(x,y+6),Vector2(x-6,y),Vector2(x,y-6)]
	c.strokeStyle = yokeEdge
	c.lineWidth = 3.5
	c.trace(diamond)
	c.strokeStyle = yokeGreen
	c.lineWidth = 1.8
	c.trace(diamond)
	var roll: int = Lib.jsRound(absf(state.x)*100)
	var pitch: int = Lib.jsRound(absf(state.y)*100)
	var axes: PackedStringArray = []
	if roll:
		axes.append("%s %d%%" % ["L" if state.x < 0 else "R", roll])
	if pitch:
		axes.append("%s %d%%" % ["FWD" if state.y < 0 else "AFT", pitch])
	_yokeCaption("  ".join(axes) if axes.size() else "CENTER", 53)
