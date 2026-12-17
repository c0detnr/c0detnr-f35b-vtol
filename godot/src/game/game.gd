extends Node

signal flightViewReset

const KeyTable = preload("res://src/core/keys.gd")
const headOffset: Vector3 = Vector3(0, 1.585, -3.89) + Vector3(0, -.75, -1.324)
const dashPosition: Vector3 = Vector3(0, -.43, -.795)
const dashPitch: float = deg_to_rad(-14)
const screenSize: Vector2 = Vector2(.773, .284)
const knobs: Dictionary = {
	"lightMode": "lightMode", "panelLevel": "panelLevel", "floodLevel": "floodLevel",
	"brightness": "brightness", "mapScale": "range", "volume": "volume", "hudBright": "hudBright",
}
const keyCodes: Dictionary = {
	KEY_LEFT: "ArrowLeft", KEY_RIGHT: "ArrowRight", KEY_UP: "ArrowUp", KEY_DOWN: "ArrowDown",
	KEY_ESCAPE: "Escape", KEY_TAB: "Tab", KEY_BACKTAB: "Tab", KEY_SPACE: "Space",
	KEY_ENTER: "Enter", KEY_KP_ENTER: "NumpadEnter", KEY_BACKSPACE: "Backspace",
	KEY_HOME: "Home", KEY_END: "End", KEY_INSERT: "Insert", KEY_DELETE: "Delete",
	KEY_PAGEUP: "PageUp", KEY_PAGEDOWN: "PageDown", KEY_CAPSLOCK: "CapsLock",
	KEY_BRACKETLEFT: "BracketLeft", KEY_BRACKETRIGHT: "BracketRight", KEY_SLASH: "Slash",
	KEY_BACKSLASH: "Backslash", KEY_SEMICOLON: "Semicolon", KEY_APOSTROPHE: "Quote",
	KEY_COMMA: "Comma", KEY_PERIOD: "Period", KEY_MINUS: "Minus", KEY_EQUAL: "Equal",
	KEY_QUOTELEFT: "Backquote", KEY_KP_PERIOD: "NumpadDecimal", KEY_KP_ADD: "NumpadAdd",
	KEY_KP_SUBTRACT: "NumpadSubtract", KEY_KP_MULTIPLY: "NumpadMultiply", KEY_KP_DIVIDE: "NumpadDivide",
}
const modifiers: Dictionary = {KEY_SHIFT: "Shift", KEY_CTRL: "Control", KEY_ALT: "Alt", KEY_META: "Meta"}

var world: Node
var airframe: Node
var effects: Node
var ship_view: Node
var stores_view: Node
var escort: Node
var cockpit: Node
var panel: Node
var hud: Node
var mfd: Node
var crew: Node
var menu: Node
var overlay: Node
var aircraft: Node3D
var camera: Camera3D

var orbit: float = 0
var elev: float = .21
var distance: float = 18
var lookX: float = 0
var lookY: float = 0
var zoom: float = 72
var drag: String = ""
var dragX: float = 0
var dragY: float = 0
var dragPower: float = 0
var view: int = 1
var economy: bool = false
var eye: Vector3
var actualX: float = 0
var actualY: float = 0
var actualZoom: float = 72
var lastView: int = -1
var focusedPane: int = -1
var focusWeight: float = 0
var reading: Variant = null
var inspection: Variant = null
var rightClick: Variant = null
var focusEye: Vector3
var leanOffset: Vector3
var sway: Vector3 # The head trails behind a turn of the eyes.
var headRoll: float = 0
var manualLook: bool = false
var headSpeed: Vector2
var followOffset: Vector3
var shotStart: float = 0
var burn: float = 0
var currentScale: float = 1
var W: float = 1920
var H: float = 1080
var U: float = 1
var captured: bool = false
var pointer: Vector2 = Vector2(-1, -1)
var lastDisplay: float = -1
var lastPress: String = ""
var pressEnd: float = 0
var dialText: String = ""
var dialUntil: float = 0
var resetHeld: Variant = null
var perfVisible: bool = false
var transitionStart: float = -INF
var s: FlightState:
	get: return Sim.s

func pointerAxis(value: float) -> float:
	var t: float = Lib.clamp01((absf(value) - .085) / .915)
	return signf(value) * t * (.38 + .62 * t * t)

func followPointer(buttons: int = 0) -> void:
	if view != 1 or not s.lookFollow or s.mouse or inspection or reading or Optics.full or s.crash or buttons or Sim.keys.get("KeyZ", false):
		return
	var p: Vector2 = pointer / Vector2(W, H) * 2 - Vector2.ONE
	if manualLook and p.length() > .16:
		return
	manualLook = false
	lookX = pointerAxis(p.x) * 1.07
	lookY = -pointerAxis(p.y) * (.91 if p.y > 0 else 1.17)

func easeHead(dt: float, blend: float) -> void:
	if view != 1 or manualLook or s.mouse or reading or inspection or not s.lookFollow or not Cfg.value("cameraSmoothing") or dt >= .5:
		headSpeed = Vector2.ZERO
		actualX = lerpf(actualX, lookX, blend)
		actualY = lerpf(actualY, lookY, blend)
		return
	const rate: float = 15
	var decay: float = exp(-rate * dt)
	var dx: float = actualX - lookX
	var dy: float = actualY - lookY
	var vx: float = headSpeed.x + rate * dx
	var vy: float = headSpeed.y + rate * dy
	actualX = lookX + (dx + vx * dt) * decay
	actualY = lookY + (dy + vy * dt) * decay
	headSpeed = Vector2((headSpeed.x - rate * vx * dt) * decay, (headSpeed.y - rate * vy * dt) * decay)

func saveCamera() -> Dictionary:
	return {
		"view": view, "lookX": lookX, "lookY": lookY, "zoom": zoom, "distance": distance,
		"orbit": orbit, "elev": elev, "focusedPane": focusedPane, "reading": reading,
		"eye": focusEye, "offset": leanOffset, "headRoll": headRoll, "manualLook": manualLook,
		"shotStart": shotStart,
	}

func restoreCamera(prev: Dictionary) -> void:
	viewPreset(prev.view)
	lookX = prev.lookX
	lookY = prev.lookY
	zoom = prev.zoom
	setOrbit(prev.orbit, prev.elev, prev.distance)
	focusedPane = prev.focusedPane
	reading = prev.reading
	headRoll = prev.headRoll
	manualLook = prev.manualLook
	shotStart = prev.shotStart
	leanOffset = prev.offset
	focusEye = prev.eye
	drag = ""
	neutralStick()

func neutralStick() -> void:
	s.stickX = 0
	s.stickY = 0

func stickActive() -> bool:
	return flyingMouse() and not Sim.pause and not Sim.help and not s.crash and not Pulse.active

func syncFlightPointer(capture: bool = false) -> void:
	if not stickActive():
		releasePointer()
	elif capture and DisplayServer.get_name() != "headless" and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		captured = Input.mouse_mode == Input.MOUSE_MODE_CAPTURED

func releasePointer() -> void:
	captured = false
	if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		pointer = Vector2(-1, -1)

func syncPointerMode() -> void:
	var locked: bool = Input.mouse_mode == Input.MOUSE_MODE_CAPTURED
	if captured and not locked and stickActive():
		run("pause")
	elif locked and not stickActive():
		releasePointer()
	else:
		captured = locked

func moveStick(dx: float, dy: float) -> void:
	var gain: float = s.sensitivity / (H * .28)
	s.stickX = clampf(s.stickX + dx * gain, -1, 1)
	s.stickY = clampf(s.stickY + dy * gain * (-1 if s.invert else 1), -1, 1)

func flyingMouse() -> bool:
	return s.mouse and inspection == null and reading == null and not Optics.full

func inspect(on: bool) -> void:
	if on and not inspection and not Sim.pause and not Sim.help and not s.crash:
		inspection = saveCamera()
		neutralStick()
		drag = ""
		if s.cam:
			viewPreset(1)
	elif not on and inspection:
		var prev: Dictionary = inspection
		inspection = null
		restoreCamera(prev)

func closeFocus() -> void:
	if reading:
		restoreCamera(reading)

func setReading(prev: Variant) -> void:
	reading = prev

func discardExteriorInspection() -> void:
	if inspection and inspection.view in [5, 6, 7, 10, 11, 12, 13, 14, 15, 16]:
		inspection = null

func clearOpticsInteraction() -> void:
	drag = ""
	if is_instance_valid(overlay):
		overlay.hits.clear()
		overlay.hovered = ""
	syncFlightPointer()

func resetFlightView() -> void:
	flightViewReset.emit()
	# Reset without fading from the previous exterior view.
	view = 1
	transitionStart = -INF
	lastView = -1
	focusWeight = 0
	setOrbit(0, .21, 18)
	burn = 0
	if is_instance_valid(airframe):
		airframe.set("burn", 0.0)
	inspection = null
	reading = null
	rightClick = null
	resetHeld = null
	clearOpticsInteraction()

func invalidateDisplay() -> void:
	lastDisplay = -1
	if is_instance_valid(panel) and panel.get("lastDisplay") != null:
		panel.set("lastDisplay", -1.0)

func cabinTransform() -> Transform3D:
	return Transform3D(Basis(s.orientation), Frame.at(s.x, s.y + 2.17 - s.compression, s.z)).translated_local(headOffset)

func screenTransform() -> Transform3D:
	var plane: Variant = cockpit.get("screenPlane") if is_instance_valid(cockpit) else null
	if plane is Node3D and is_instance_valid(plane) and plane.is_inside_tree():
		return plane.transform
	return Transform3D(Basis(Vector3.RIGHT, dashPitch), dashPosition).translated_local(Vector3(0, .009, .015))

func focusDisplay(i: int) -> void:
	if i < 0 or i > 2:
		return
	if i == focusedPane and reading:
		closeFocus()
		return
	if not reading:
		reading = saveCamera()
	focusedPane = i
	neutralStick()
	var screen: Transform3D = screenTransform()
	focusEye = screen * Vector3((i - 1) * .773 / 3, 0, .43)
	lookX = 0
	lookY = screen.basis.get_euler(EULER_ORDER_YXZ).x + .259
	zoom = maxf(42, rad_to_deg(2 * atan(.15 / (.43 * aspect()))))
	invalidateDisplay()

func focusAt(x: float, y: float) -> void:
	if s.cam or not drag.is_empty() or Sim.pause or Sim.help or s.crash or not is_instance_valid(camera):
		return
	var pos: Vector2 = Vector2(x, y)
	var from: Vector3 = camera.project_ray_origin(pos)
	var dir: Vector3 = camera.project_ray_normal(pos)
	var hit: Dictionary = geometryHit(from, dir, true)
	if hit.get("screen", false):
		var uv: Vector2 = hit.uv
		focusDisplay(clampi(floori(uv.x * 3), 0, 2))
		return
	if reading:
		closeFocus()
		return
	if hit.is_empty():
		viewPreset(1)
		return
	var area: Dictionary = hit.get("inspection", {})
	if area.is_empty():
		return
	var panelPose: Transform3D = area.transform
	var depth: float = area.depth
	var aim: Vector3 = -panelPose.basis.z.normalized()
	reading = saveCamera()
	neutralStick()
	focusEye = panelPose * Vector3(0, 0, depth)
	lookX = atan2(aim.x, -aim.z)
	lookY = asin(aim.y) + .259
	zoom = rad_to_deg(2 * atan(maxf(area.height, float(area.get("width", 0)) / aspect()) * .6 / depth))

func setZoom(value: float) -> void:
	zoom = value

func setOrbit(a: float, tilt: float, radius: float) -> void:
	orbit = a
	elev = tilt
	distance = radius

func viewPreset(n: int) -> void:
	var outside: bool = (n >= 5 and n <= 7) or n >= 10
	var wasOutside: bool = (view >= 5 and view <= 7) or view >= 10
	if (outside or wasOutside) and n != view and Cfg.value("cameraSmoothing"):
		transitionStart = Time.get_ticks_msec()
	focusedPane = -1
	reading = null
	if outside or wasOutside:
		lastView = -1
		focusWeight = 0
	headSpeed = Vector2.ZERO
	manualLook = false
	leanOffset = Vector3.ZERO
	headRoll = 0
	invalidateDisplay()
	view = n
	s.cam = outside
	lookX = 0
	lookY = 0
	zoom = s.fov
	match n:
		0:
			lookX = 1.08
			lookY = -.625
			zoom = 64
		9:
			lookX = -.1
			lookY = -1.2
			zoom = 64
		2, 4:
			lookX = -.71 if n == 2 else .71
			lookY = -.444
			zoom = 58
		3:
			lookY = -.265
			zoom = maxf(43, rad_to_deg(2 * atan(.527 / maxf(.65, aspect()))))
		5: setOrbit(0, .21, 18)
		6: setOrbit(2.27, .325, 17.6)
		7: setOrbit(.38, .12, 5.95)
		8:
			lookY = -.933
			zoom = 72
		10: setOrbit(2.18, 1.17, 4.9)
		11, 12:
			setOrbit(0, 0, 64 if n == 11 else 20)
			shotStart = s.time
		13: setOrbit(1.16, -.38, 6.9)
		14: setOrbit(PI - .06, -.55, 1.98)
		15: setOrbit(2.27, -.3, 1.93)

func aspect() -> float:
	return W / H

func applyWorldScale() -> void:
	currentScale = Perf.scale
	var cap: float = sqrt([820000., 1510000., 2500000.][s.quality] / (W * H))
	get_viewport().scaling_3d_scale = minf(1, cap) * currentScale

func resize() -> void:
	var size: Vector2 = get_viewport().get_visible_rect().size
	if size.x > 0 and size.y > 0:
		W = size.x
		H = size.y
	U = minf(W / 1300, H / 845)
	economy = s.quality == 0
	applyWorldScale()

func updateNode(node: Node, dt: float) -> void:
	if is_instance_valid(node) and node.has_method(&"update"):
		node.call(&"update", dt)

func render3d(dt: float) -> void:
	if currentScale != Perf.scale:
		applyWorldScale()
	Frame.update(s.x, s.z)
	if is_instance_valid(aircraft):
		aircraft.global_transform = Transform3D(Basis(s.orientation), Frame.at(s.x, s.y + 2.17 - s.compression, s.z))
	updateNode(airframe, dt)
	Optics.update(dt)
	if is_instance_valid(effects) and is_instance_valid(airframe):
		updateNode(effects, dt)
		burn = airframe.get("burn")
	else:
		var power: float = Lib.smooth(Lib.clamp01((s.power - .86) / .14)) * Lib.smooth(Lib.clamp01((s.thrust - .70) / .26))
		burn = lerpf(burn, power, 1 - exp(-dt * 8)) if Cfg.value("afterburnerEffects") and s.engine else 0.0
	Stores.update()
	updateNode(stores_view, dt)
	renderCamera(dt)
	if cockpit is Node3D:
		(cockpit as Node3D).visible = not s.cam and not Optics.full
		if not s.cam:
			updateNode(cockpit, dt)
			updateNode(panel, dt)
	economy = not Perf.shadows
	updateNode(ship_view, dt)
	if is_instance_valid(airframe) and is_instance_valid(camera):
		var detail: Node3D = airframe.get("cabinDetail")
		if detail != null:
			detail.visible = s.cam and camera.global_position.distance_squared_to(aircraft.global_position) < [289, 900, 4900][s.quality]
	updateNode(escort, dt)
	updateNode(world, dt)
	Optics.capture(Frame.ox, Frame.oz)

func renderCamera(dt: float) -> void:
	if not is_instance_valid(camera):
		return
	var smoothCamera: bool = Cfg.value("cameraSmoothing")
	var changed: bool = lastView != view
	var blend: float = 1.0 if lastView == -1 or not smoothCamera else 1 - exp(-dt * (9 if view == 1 and not manualLook and not s.mouse and not reading else 16))
	lastView = view
	var before: Vector2 = Vector2(actualX, actualY)
	if changed and blend == 1:
		actualX = lookX
		actualY = lookY
		headSpeed = Vector2.ZERO
	else:
		easeHead(dt, blend)
	actualZoom = lerpf(actualZoom, zoom, blend)
	var optical: float = .55 if Sim.keys.get("KeyZ", false) and not Sim.help and not Sim.pause else 1.0
	var flyingView: bool = (view == 1 or view == 5) and not reading and not inspection and optical == 1
	var motion: bool = flyingView and s.motion
	var speedMix: float = Lib.smooth(Lib.clamp01((s.v - 55) / 230))
	var widen: float = speedMix * (6 if s.cam else 4) if flyingView and s.speedFov else 0.0
	var baseFov: float = actualZoom
	if s.cam:
		baseFov = 47
		match view:
			11: baseFov = distance
			14: baseFov = 72
			16: baseFov = 79
	baseFov += widen
	var t: float = s.time
	var runway: float = Lib.clamp01(absf(s.travel) / 52) if s.ground else 0.0
	var amplitude: float = .00032 * s.rpm + .00135 * speedMix + .0019 * runway + (.005 if s.stall else 0.0) + .00095 * s.impact if motion else 0.0
	var stability: float = .24 if s.floor <= .1 else 1.0
	var jitter: float = (amplitude + (.00045 if s.hover and motion else 0.0) + (Stores.shake if motion else 0.0)) * stability * (.61 * sin(46 * t) + .27 * sin(67.3 * t) + .12 * sin(29.7 * t))
	camera.fov = Lib.jsRound(lerpf(camera.fov, baseFov * optical, 1.0 if changed else blend) * 100) / 100.0
	if s.cam:
		renderExterior(dt, changed or not smoothCamera)
		if motion:
			camera.rotate_object_local(Vector3.RIGHT, jitter * .56 - .0018 * s.springV)
		elif s.motion and optical == 1 and Stores.shake:
			camera.rotate_object_local(Vector3.RIGHT, sin(t * 49) * Stores.shake * .48)
	else:
		var trail: Vector3 = Vector3.ZERO
		if motion and not changed and dt > 0 and dt < .5:
			var turning: Vector2 = (Vector2(actualX, actualY) - before) / dt
			trail = Vector3(clampf(-turning.x * .007, -.016, .016), clampf(-turning.y * .006, -.011, .011), 0)
		sway = sway.lerp(trail, 1 - exp(-dt * 7)) if motion and dt < .5 else Vector3.ZERO
		var lean: float = .075 if view == 2 or view == 4 else 0.0
		var heave: float = jitter - s.headG * .0055 - .105 * maxf(0, s.compression - .043) if motion else 0.0
		eye = Vector3(sin(actualX) * (.072 + lean) + (s.headSide if motion else 0.0), heave,
			-.036 * (1 - cos(actualX)) - (.108 if view == 3 else 0.0) + (.013 * s.thrust if motion else 0.0))
		eye += sway
		if view == 1 and not reading:
			var turn: float = Lib.smooth(Lib.clamp01((absf(actualX) - .6) / 1.5))
			eye += Vector3(signf(actualX) * turn * .161, .108 * turn, -.052 * turn) + leanOffset
		if view == 8:
			eye += Vector3(0, .068, -.098)
		if view == 9:
			# Look down past the throttle so its grip clears the power switches at full travel.
			eye += Vector3(-.545, .135, -.29)
		if view == 0:
			eye += Vector3(sin(actualX) * .215, .135, .067)
		focusWeight = lerpf(focusWeight, 1.0 if reading else 0.0, blend)
		eye = eye.lerp(focusEye, focusWeight)
		var nod: float = jitter * .49 - .0031 * s.springV - .0014 * s.headG if motion else 0.0
		var angles: Vector3 = Vector3(-.259 + actualY + nod, -actualX,
			(s.headSide * .32 if motion else 0.0) + (headRoll if view == 1 and not reading else 0.0))
		camera.global_transform = cabinTransform() * Transform3D(Basis.from_euler(angles, EULER_ORDER_YXZ), eye)

func renderExterior(dt: float, snap: bool) -> void:
	var p: Vector3 = Frame.at(s.x, s.y + 2.17 - s.compression, s.z)
	var q: Quaternion = s.orientation
	var L: float = distance * cos(elev)
	var offset: Vector3 = Vector3(-L * sin(orbit), distance * sin(elev), L * cos(orbit))
	var up: Vector3 = q * Vector3.UP
	match view:
		16:
			var nearFloor: float = maxf(s.floor + .22, p.y - 2.6)
			var pos: Vector3 = Vector3(p.x, nearFloor, p.z)
			camera.look_at_from_position(pos, pos + Vector3.DOWN, Vector3(sin(s.heading), 0, -cos(s.heading)))
		7:
			var nozzle: Vector3 = Vector3(0, -.135, 4.48)
			var tip: Vector3 = p + q * (nozzle + Vector3(0, 0, .84 + 2.1 * burn).rotated(Vector3.RIGHT, s.vector * PI / 2))
			var angle: float = elev - .28 * s.vector
			var radius: float = distance + 1.45 * burn
			var span: float = radius * cos(angle)
			var pos: Vector3 = tip + q * Vector3(-span * sin(orbit), radius * sin(angle), span * cos(orbit))
			pos.y = maxf(pos.y, s.floor + .43)
			camera.look_at_from_position(pos, tip, up)
		11:
			camera.look_at_from_position(p + q * Vector3(5.24, 1.07, 1.65), p + q * Vector3(-.5, .42, -1.45), up)
			camera.rotate_object_local(Vector3.UP, -orbit)
			camera.rotate_object_local(Vector3.RIGHT, -elev)
		10, 13, 14, 15:
			var targetOffset: Vector3
			var clearance: float
			match view:
				10:
					targetOffset = Vector3(0, .82, -3.1)
					clearance = .35
				13:
					targetOffset = Vector3(0, -1.25, -.9)
					clearance = .18
				14:
					targetOffset = Vector3(0, -1.13, -1.34)
					clearance = .105
				15:
					targetOffset = Vector3(0, -1.2, .3)
					clearance = .105
			var target: Vector3 = p + q * targetOffset
			var pos: Vector3 = target + q * offset
			pos.y = maxf(pos.y, s.floor + clearance)
			camera.look_at_from_position(pos, target, up)
		_:
			var a: float = s.heading + orbit
			var tilt: float = elev
			if view == 12:
				var t: float = s.time - shotStart
				a += 1.17 + 2.02 * sin(t * .144)
				tilt = clampf(tilt + .25 + .17 * sin(t * .36), -1.15, 1.3)
				L = distance * (1.11 + .2 * cos(t * .31)) * cos(tilt)
			var goal: Vector3 = Vector3(-sin(a) * L, L * tan(tilt) if view == 12 else distance * sin(tilt), cos(a) * L)
			if view == 5:
				goal.y -= distance * clampf(s.pitch * .58, -.155, .17)
			followOffset = followOffset.lerp(goal, 1.0 if snap else 1 - exp(-dt * 8))
			var pos: Vector3 = p + followOffset
			var x: float = pos.x + Frame.ox
			var z: float = pos.z + Frame.oz
			var limit: float = Sim.deck if Sim.surface(x, z) >= 0 else Sim.contact(x, z, pos.y).y
			pos.y = maxf(limit + .31, pos.y)
			camera.look_at_from_position(pos, p + Vector3(0, .34, 0))
			if view == 5:
				camera.rotate_object_local(Vector3.BACK, -s.bank * .13)

func screenHit(from: Vector3, dir: Vector3) -> Dictionary:
	var screen: Transform3D = cabinTransform() * screenTransform()
	var inv: Transform3D = screen.affine_inverse()
	var start: Vector3 = inv * from
	var delta: Vector3 = inv.basis * dir
	if delta.z >= -1e-7:
		return {}
	var depth: float = -start.z / delta.z
	var local: Vector3 = start + delta * depth
	var uv: Vector2 = Vector2(local.x, local.y) / screenSize + Vector2(.5, .5)
	if depth < 0 or uv.x < 0 or uv.x > 1 or uv.y < 0 or uv.y > 1:
		return {}
	return {"screen": true, "uv": uv, "point": from + dir * depth, "depth": depth}

func intersectBox(ray_from: Vector3, ray_dir: Vector3, pose: Transform3D, box: AABB) -> float:
	var inv: Transform3D = pose.affine_inverse()
	var origin: Vector3 = inv * ray_from
	var dir: Vector3 = inv.basis * ray_dir
	var near: float = -INF
	var far: float = INF
	for i: int in 3:
		if absf(dir[i]) < 1e-8:
			if origin[i] < box.position[i] or origin[i] > box.end[i]:
				return INF
			continue
		var a: float = (box.position[i] - origin[i]) / dir[i]
		var b: float = (box.end[i] - origin[i]) / dir[i]
		near = maxf(near, minf(a, b))
		far = minf(far, maxf(a, b))
		if far < maxf(near, 0):
			return INF
	return near if near >= 0 else far

func geometryHit(from: Vector3, dir: Vector3, focusing: bool) -> Dictionary:
	if not is_instance_valid(cockpit) or cockpit.get("screenPlane") == null:
		return screenHit(from, dir)
	var best: Dictionary = cockpit.call(&"pick", from, dir)
	if not focusing:
		return best
	var closest: float = best.get("depth", INF)
	var clickable: Variant = cockpit.get("clickable")
	if not clickable is Array:
		return best
	for entry: Variant in clickable:
		if not entry is Dictionary or not entry.has("box") or (entry.get("focusOnly", false) and not focusing):
			continue
		var pose: Transform3D = entry.get("transform", Transform3D.IDENTITY)
		var node: Variant = entry.get("node")
		if node is Node3D and is_instance_valid(node):
			pose = node.global_transform * pose
		var box: AABB = entry.box
		var depth: float = intersectBox(from, dir, pose, box)
		if depth >= closest:
			continue
		closest = depth
		best = entry.duplicate()
		best["point"] = from + dir * depth
	return best

func pick3D(x: float, y: float) -> Dictionary:
	if s.cam or flyingMouse() or Sim.help or Sim.pause or s.crash or not drag.is_empty() or not is_instance_valid(camera):
		return {}
	var pos: Vector2 = Vector2(x, y)
	var hit: Dictionary = geometryHit(camera.project_ray_origin(pos), camera.project_ray_normal(pos), false)
	var k: String = hit.get("k", "")
	if k.is_empty() or (k == "full" and not s.guardMax) or (k == "refuel" and not s.guardFuel):
		return {}
	return hit

func pick(x: float, y: float) -> Dictionary:
	var hit: Variant = Lib.callIf(overlay, &"pick", [x, y])
	if hit is Dictionary and not hit.is_empty():
		return hit
	if is_instance_valid(overlay):
		return {} if Optics.full else pick3D(x, y)
	if Optics.full:
		var ink: Pulse.Ink = Optics.overlayInk
		if ink != null:
			for i: int in range(ink.hits.size() - 1, -1, -1):
				var candidate: Dictionary = ink.hits[i]
				if Rect2(candidate.x, candidate.y, candidate.w, candidate.h).has_point(Vector2(x, y)):
					return candidate
		return {}
	return pick3D(x, y)

func showDial(key: String) -> void:
	if key in ["angleUp", "angleDn", "vectorDial", "flap", "flapUp", "flapDn"]:
		dialText = "FLAPS  " + ["UP", "1", "2", "FULL"][s.flap] if key.begins_with("flap") else "VECTOR  %s°" % s.vectorGoal
	else:
		var labels: Dictionary = {"lightMode": "MODE", "panelLevel": "PANEL", "floodLevel": "FLOOD",
			"brightness": "DISPLAY", "hudBright": "HUD", "volume": "VOLUME", "range": "RANGE"}
		if not labels.has(key):
			return
		var value: String
		match key:
			"range": value = "%s KM" % s.range
			"lightMode": value = ["OFF", "WHITE", "GREEN", "RED"][s.lightMode]
			_: value = Lib.pct(s.get(key))
		dialText = labels[key] + "  " + value
	dialUntil = Time.get_ticks_msec() + 850

func run(k: String, touch: bool = false, hit: Variant = null) -> void:
	if k.is_empty():
		return
	if not (k.begins_with("rd:") and hit):
		Lib.callIf(crew, &"reach", [k, hit])
	if k in ["pause", "help", "reset", "cam", "mouse"] or k.begins_with("view"):
		drag = ""
		inspect(false)
		Sim.keys["KeyZ"] = false
		neutralStick()
	if k == "performance":
		perfVisible = not perfVisible
		if perfVisible:
			Perf.benchmark()
		return
	lastPress = k
	pressEnd = Time.get_ticks_msec() + 155
	invalidateDisplay()
	if k.begins_with("rd:"):
		Sound.sound("page:touch" if touch else "button")
	if k in ["preview", "flares"]:
		Sound.sound()
	if k == "reset":
		Flight.startFlight()
	else:
		Sim.action(k)
	syncFlightPointer(k in ["mouse", "pause", "help", "status"])
	if k == "pause" or k == "help":
		Radio.syncPause()
	if k not in ["preview", "flares"] and not k.begins_with("rd:"):
		Sound.sound("page:touch" if touch else k)
	if k.begins_with("adj:"):
		showDial(k.get_slice(":", 1))
	elif k.begins_with("angle") or k.begins_with("flap"):
		showDial(k)

func holdReset(dt: float) -> void:
	if resetHeld == null:
		return
	resetHeld += dt
	if resetHeld + 1e-10 >= 1:
		resetHeld = null
		run("reset")

func physicalCode(event: InputEventKey) -> String:
	var code: Key = event.physical_keycode if event.physical_keycode else event.keycode
	if code >= KEY_A and code <= KEY_Z:
		return "Key" + String.chr(code)
	if code >= KEY_0 and code <= KEY_9:
		return "Digit" + String.chr(code)
	if code >= KEY_KP_0 and code <= KEY_KP_9:
		return "Numpad%d" % (code - KEY_KP_0)
	if code >= KEY_F1 and code <= KEY_F35:
		return "F%d" % (code - KEY_F1 + 1)
	if modifiers.has(code):
		return modifiers[code] + ("Right" if event.location == KEY_LOCATION_RIGHT else "Left")
	return keyCodes.get(code, "")

func onkeydown(code: String, shift: bool = false, repeat: bool = false, ctrl: bool = false,
		meta: bool = false, alt: bool = false, character: String = "") -> bool:
	if code.is_empty() or ctrl or meta or alt:
		return false
	if not Sound.playing:
		Sound.sound()
	if Pulse.active:
		var cmd: String = {"Tab": "next", "Space": "fire", "Escape": "exit", "F9": "exit", "F4": "exit"}.get(code, "")
		if not cmd.is_empty() and not repeat:
			Pulse.input(cmd)
		return not cmd.is_empty()
	if code == "F9" and not Sim.help and not Sim.pause:
		if not repeat:
			Optics.command("arcade")
		return true
	if code == "KeyH" and s.cam and not shift and not Sim.pause and not Sim.help and not Optics.full:
		if not repeat:
			Sim.adjust("instruments", 1)
		return false
	if Optics.full and not Sim.pause and not Sim.help:
		if code == "Escape":
			if not repeat:
				run("eo:full")
			return true
		if code == "Tab":
			return true
		if code not in ["F4", "F1", "F2", "Home", "KeyQ", "Slash", "KeyR"] and KeyTable.bindings.has(code):
			return false
	if code == "Tab" and not Sim.pause and not Sim.help and not s.crash:
		if not repeat:
			inspect(true)
			syncFlightPointer()
		return true
	var blocked: bool = KeyTable.bindings.has(code) or code == "Space" or code.begins_with("Arrow")
	if code == "KeyY" and (Sim.pause or Sim.help or inspection or reading or s.crash):
		return blocked
	if not repeat or code in ["PageUp", "PageDown"]:
		var command: String = KeyTable.bindings.get(code, "")
		if shift:
			command = KeyTable.bindings.get("Shift+" + code, command)
		if character == "?":
			command = "help"
		if command == "reset":
			resetHeld = 0.0
		else:
			run(command)
	Sim.keys[code] = true
	return blocked

func onkeyup(code: String) -> void:
	if code.is_empty():
		return
	Sim.keys[code] = false
	if code == "KeyR":
		resetHeld = null
	if code == "Tab":
		inspect(false)
		syncFlightPointer(true)

func onblur() -> void:
	releasePointer()
	if Pulse.active:
		Pulse.input("exit")
	inspect(false)
	neutralStick()
	pointer = Vector2(-1, -1)
	rightClick = null
	Sim.keys.clear()
	resetHeld = null
	drag = ""
	if (s.engine or s.quick) and not Sim.help and not s.crash:
		Sim.pause = true
	Radio.syncPause()
	Sound.tick(false)

func onpointerdown(pos: Vector2, button: MouseButton) -> void:
	if not Sound.playing:
		Sound.sound()
	pointer = pos
	if Pulse.active:
		if button == MOUSE_BUTTON_RIGHT:
			Pulse.input("fire")
		elif button == MOUSE_BUTTON_LEFT:
			var k: String = pick(pos.x, pos.y).get("k", "")
			if k.begins_with("pulse:"):
				Pulse.input(k.substr(6))
		return
	if stickActive() and button == MOUSE_BUTTON_LEFT and drag.is_empty():
		neutralStick()
		syncFlightPointer(true)
		return
	if Optics.full and button != MOUSE_BUTTON_LEFT:
		return
	if button == MOUSE_BUTTON_MIDDLE:
		focusAt(pos.x, pos.y)
		syncFlightPointer(true)
		return
	if button == MOUSE_BUTTON_RIGHT and not Sim.pause and not Sim.help and not s.crash:
		var now: int = Time.get_ticks_msec()
		if rightClick and now - rightClick.time < 350 and pos.distance_to(rightClick.pos) < 12 * U:
			rightClick = null
			neutralStick()
			viewPreset(view if s.cam else 1)
			return
		rightClick = {"time": now, "pos": pos}
		neutralStick()
	var hit: Dictionary = pick(pos.x, pos.y)
	var k: String = hit.get("k", "")
	if button == MOUSE_BUTTON_LEFT and not k.is_empty():
		if knobs.has(k) or k.begins_with("rd:") or k in ["vectorDial", "flap", "eo:pan"]:
			Lib.callIf(crew, &"reach", [k, hit])
		match k:
			"eo:pan":
				drag = k
				dragX = pos.x
				dragY = pos.y
				neutralStick()
			"rd:volume", "rd:seek":
				drag = k
				Radio.panel = hit.get("panel", 0)
				Radio.slider(k, hit.get("ratio", 0.0))
				Sound.sound("page:rd")
			"vectorDial", "flap":
				drag = k
				dragY = pos.y
				dragPower = s.vectorGoal if k == "vectorDial" else s.flap
				dragX = 0
			"throttle":
				drag = k
				dragY = pos.y
				dragPower = s.power
				Sound.sound()
			_:
				if knobs.has(k):
					drag = k
					dragX = pos.x
					dragY = pos.y
					dragPower = 0
					Sound.sound()
				else:
					run(k, hit.get("touch", false), hit)
	elif not Sim.pause and not Sim.help and (button == MOUSE_BUTTON_RIGHT or s.cam and not flyingMouse()):
		drag = "look"
	if not s.cam and view == 1 and button == MOUSE_BUTTON_LEFT and not hit.is_empty() and not reading and not flyingMouse():
		headSpeed = Vector2.ZERO
		lookX = actualX
		lookY = actualY

func onpointerup() -> void:
	if drag in ["vectorDial", "flap"] and not dragX:
		run("flap" if drag == "flap" else ("vtol" if s.vectorGoal == 90 else "angleUp"))
	if knobs.has(drag) and not dragPower:
		var k: String = knobs[drag]
		var step: int
		if k == "lightMode":
			step = -3 if s.lightMode == 3 else 1
		else:
			step = -1 if s.get(k) >= (32 if k == "range" else 1) else 1
		run("adj:%s:%d" % [k, step])
	drag = ""

func ondblclick(pos: Vector2) -> void:
	if stickActive() or Pulse.active or Sim.pause or Sim.help or s.crash:
		return
	pointer = pos
	var hit: Dictionary = pick(pos.x, pos.y)
	if hit.get("k", "") == "eo:pan":
		run("eo:full")
	elif hit.is_empty() and not Optics.full:
		viewPreset(5 if s.cam else 1)

func onpointermove(pos: Vector2, relative: Vector2 = Vector2.ZERO, shift: bool = false, buttons: int = 0) -> void:
	var prev: Vector2 = pointer
	pointer = pos
	if Sim.pause or Sim.help:
		return
	if drag == "eo:pan":
		Optics.pan(pos.x - dragX, pos.y - dragY)
		dragX = pos.x
		dragY = pos.y
	elif drag.begins_with("rd:") and is_instance_valid(camera):
		var hit: Dictionary = screenHit(camera.project_ray_origin(pos), camera.project_ray_normal(pos))
		if not hit.is_empty():
			var uv: Vector2 = hit.uv
			Radio.slider(drag, Lib.clamp01((uv.x * 1536 - Radio.panel * 512 - 28) / 456))
	elif drag in ["vectorDial", "flap"]:
		var d: float = pos.y - dragY
		if absf(d) > 3:
			dragX = 1
		if dragX:
			if drag == "vectorDial":
				var before: int = s.vectorGoal
				Sim.selectVector(dragPower + d * .5)
				if floori(before / 15.0) != floori(s.vectorGoal / 15.0):
					Sound.sound(drag)
			else:
				var before: int = s.flap
				s.flap = clampi(Lib.jsRound(dragPower + d / 30), 0, 3)
				if s.flap != before:
					Sound.sound(drag)
			showDial(drag)
	elif knobs.has(drag):
		var steps: int = int((pos.x - dragX + dragY - pos.y) / 9)
		if steps:
			dragX += steps * 9
			dragPower = 1
			var k: String = knobs[drag]
			var before: Variant = s.get(k)
			Sim.adjust(k, steps)
			invalidateDisplay()
			showDial(k)
			if before != s.get(k):
				Sound.sound("adj:%s:%d" % [k, mini(20, absi(steps))])
	elif drag == "throttle":
		if s.engine:
			setThrottle(dragPower + (dragY - pos.y) / 235)
	elif not drag.is_empty():
		if s.cam:
			orbit += relative.x * .007
			elev = clampf(elev + relative.y * .006, .33 if view == 10 else -1.13, 1.48)
		elif shift and view == 1 and not reading:
			leanOffset.x = clampf(leanOffset.x + relative.x * .0007, -.11, .11)
			leanOffset.y = clampf(leanOffset.y - relative.y * .0007, -.055, .09)
		else:
			manualLook = true
			lookX = clampf(lookX + relative.x * .0036 * zoom / 72, -2.58, 2.58)
			lookY = clampf(lookY - relative.y * .0036 * zoom / 72, -1.16, 1.73)
	elif stickActive():
		var delta: Vector2 = relative if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED or prev.x < 0 else pos - prev
		moveStick(delta.x, delta.y)
	else:
		followPointer(buttons)

func setThrottle(power: float) -> void:
	s.power = Lib.clamp01(power)
	s.hover = false
	if s.vtol:
		s.hold = false

func onwheel(pos: Vector2, deltaY: float, shift: bool = false, alt: bool = false) -> void:
	pointer = pos
	if Pulse.active or Sim.help or Sim.pause or not drag.is_empty():
		return
	if view == 1 and not reading and not Optics.full and (shift or alt):
		if alt:
			headRoll = clampf(headRoll + signf(deltaY) * .04, -.32, .32)
		else:
			leanOffset.z = clampf(leanOffset.z + signf(deltaY) * .018, -.145, .035)
		return
	var k: String = pick(pos.x, pos.y).get("k", "")
	if k == "eo:pan" or Optics.full:
		Optics.command("out" if deltaY > 0 else "in")
	elif k == "vectorDial":
		run("angleDn" if deltaY > 0 else "angleUp")
	elif k == "flap":
		run("flapDn" if deltaY > 0 else "flapUp")
	elif knobs.has(k):
		run("adj:%s:%d" % [knobs[k], -1 if deltaY > 0 else 1])
	elif k == "throttle" and s.engine:
		setThrottle(s.power - signf(deltaY) * .025)
	elif k == "plus" or k == "minus":
		run("minus" if deltaY > 0 else "plus")
	elif view == 11:
		distance = clampf(distance + deltaY * .032, 31, 88)
	elif s.cam:
		var minDistance: float = {10: 2.4, 14: 1.35, 15: 1.35, 13: 3.1, 7: 2.3}.get(view, 9.0)
		distance = clampf(distance + deltaY * .012, minDistance, 61)
	else:
		zoom = clampf(zoom + deltaY * .042, 28, 94)
