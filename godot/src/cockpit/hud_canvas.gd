extends Node

# HUD canvases. Owner: hud.gd adds this node, calls updatePose() every frame and refreshDisplays(visible) after it.
# Texture getters: ink.get_texture() (readouts, 1536 x 820 for 768 x 410 HUD units), numerals.get_texture() (8 x 5 cells of 128 x 64, -90 to 90 by 5)
# and sheen.get_texture() (512 x 256). All hold premultiplied sRGB without mipmaps, so use the rgb as it is, not rgb * a.
# Uniform values: angle, power, box, centre, marker, level, sheenOffset, rootHeight, depth.

const PanelCanvas = preload("res://src/cockpit/panel.gd")
const hudUnits: float = 1620
const hudPane: Vector2 = Vector2(.502, .281)
const hudAngle: float = hudUnits * 1.03
const hudTilt: float = deg_to_rad(-9)
const green: String = "#87ffad"
const mono: String = '"Liberation Mono",monospace'

var ink: SubViewport
var sheen: SubViewport
var numerals: SubViewport
var c: PanelCanvas.Brush
var centre: float # Where the readouts stand in the image at infinity: straight through the middle of the glass from the normal eye point.
var box: float = 1.0 # The image fades when the eye leaves the box that the projector fills.
var marker: Vector2
var angle: float = hudAngle
var power: float = 1.0
var rootHeight: float
var depth: float
var sheenOffset: Vector2
var level: Basis
var _lastDisplay: float = -1.0
var _wasLive: bool = false
var _lastInk: Array = []

func _ready() -> void:
	ink = PanelCanvas.surfaceTexture(self, Vector2i(1536, 820))
	sheen = PanelCanvas.surfaceTexture(self, Vector2i(512, 256))
	numerals = PanelCanvas.surfaceTexture(self, Vector2i(1024, 320))
	buildSheen()
	buildNumerals()

func hudProfile() -> String:
	var s: FlightState = Sim.s
	return "VTOL" if s.vtol or s.vector > .01 else "LANDING" if s.gear > 0 and not s.ground else "FLIGHT"

func updatePose(eye: Vector3, dark: float) -> void:
	var s: FlightState = Sim.s
	var scale: float = s.hudSize/100.0
	# The clamps on the cowl stay where they are when the glass grows.
	rootHeight = .143*cos(hudTilt)*(scale-1)-.017
	depth = 1.03-.143*sin(hudTilt)*(scale-1)
	power = s.hudBright*(1-.3*dark if s.hudAuto else 1)
	angle = hudAngle/scale
	centre = rootHeight/depth*angle
	box = 1-smoothstep(.06, .125, Vector2(eye.x, eye.y*1.25).length())
	sheenOffset = Vector2(.5-eye.x*1.4, .5-eye.y*1.4)
	level = Basis(Quaternion(Vector3.UP, s.heading)*s.orientation)
	var track: Vector3 = s.orientation.inverse()*s.velocity
	var ahead: float = maxf(1, -track.z)
	var real: float = Lib.clamp01((-track.z-20)/15)
	var cue: float = 1.4/scale if hudProfile() == "VTOL" else 0
	var x: float = lerpf(s.drift*8*cue, track.x/ahead*angle, real)
	var y: float = lerpf(s.travel*7*cue, track.y/ahead*angle, real)
	# It stops between the readouts when the flight path is out of view.
	marker = Vector2(clampf(x, -127, 127), clampf(y, centre-122, centre+88))

func buildSheen() -> void:
	var g: Canvas2D = PanelCanvas.beginCanvas(sheen.get_child(0))
	g.fillStyle = "#3f8f7a1c"
	g.fillRect(0, 0, 512, 256)
	var f: Canvas2D.CanvasGradient = g.createLinearGradient(0, 0, 0, 256)
	f.addColorStop(0, "#bfe6ff20")
	f.addColorStop(.45, "#bfe6ff00")
	g.fillStyle = f
	g.fillRect(0, 0, 512, 256)
	for band: Array in [[86, 46, "16"], [152, 13, "12"], [392, 24, "0e"]]:
		var a: int = band[0]
		var b: int = band[1]
		g.fillStyle = "#e8fbff"+band[2]
		g.beginPath()
		g.moveTo(a+70, 0)
		g.lineTo(a+70+b, 0)
		g.lineTo(a+b-70, 256)
		g.lineTo(a-70, 256)
		g.fill()
	sheen.render_target_update_mode = SubViewport.UPDATE_ONCE

func buildNumerals() -> void:
	var g: Canvas2D = PanelCanvas.beginCanvas(numerals.get_child(0))
	g.font = "bold 48px "+mono
	g.textAlign = "center"
	g.textBaseline = "middle"
	g.lineJoin = "round"
	g.lineWidth = 10
	g.strokeStyle = "#001708dc"
	g.fillStyle = green
	for i: int in range(-18, 19):
		var x: int = (i+18)%8*128+64
		var y: int = ((i+18)>>3)*64+33
		g.strokeText(i*5, x, y)
		g.fillText(i*5, x, y)
	numerals.render_target_update_mode = SubViewport.UPDATE_ONCE

func refreshDisplays(visible: bool = true) -> bool:
	if not visible:
		return false
	var s: FlightState = Sim.s
	var active: bool = s.live and s.avionics
	var hz: int = [14, 24, 30][s.quality]
	if _lastDisplay >= 0 and active == _wasLive and (not active or absf(_lastDisplay-s.time) <= 1.0/hz):
		return false
	_lastDisplay = s.time
	_wasLive = active
	renderHud()
	return true

func _read(t: Variant, x: float, y: float, size: int, color: String = green, width: float = 200) -> void:
	var face: PanelCanvas.Face = PanelCanvas.Brush.face(mono)
	c.write(t, x, y, face, size, "#001708dc", "center", 5, width)
	c.write(t, x, y, face, size, color, "center", 0, width)

func _stroke(x: float, y: float, a: float, b: float, w: float = 3) -> void:
	c.line(x, y, a, b, "#001e108f", w + 3)
	c.line(x, y, a, b, green, w)

func renderHud() -> void:
	var s: FlightState = Sim.s
	var mode: String = hudProfile()
	var lift: bool = mode == "VTOL"
	var hdg: int = Sim.heading()
	var speed: Variant = "%.1f" % Lib.hypot(s.velocity.x,s.velocity.z) if s.hover else Sim.knots()
	var altitude: Variant = "%.1f" % maxf(0,s.y-s.floor) if s.hover else Sim.feet()
	var throttle: String = "THR "+Lib.pct(s.thrust)
	var vertical: String = "%.1f M/S" % s.vy
	var gear: String = "DN" if s.gear == 1 else "UP" if s.gear == 0 else "TRANS"
	var info: String = "VEC %d°" % Lib.jsRound(s.vector*90) if lift else "GEAR "+gear if mode == "LANDING" else "G %.1f" % s.load
	var agl: String = "AGL %d M" % maxi(0, Lib.jsRound(s.y-s.floor))
	var note: String = mode
	if s.stall:
		note = "STALL"
	elif s.hover:
		note = Sim.holdMode()
	elif s.brake:
		note = "PARK"
	elif s.mach > .84:
		note = "M %.2f" % s.mach
	elif s.hold:
		note = "ALT HOLD"
	elif Game.burn > .1:
		note = "A/B"
	elif lift and Sim.vectorMoving():
		note = "TRANS"
	var next: Array = [hdg, speed, altitude, throttle, vertical, info, agl, note, s.hover, s.stall]
	if next == _lastInk:
		return
	_lastInk = next
	c = PanelCanvas.beginCanvas(ink.get_child(0))
	c.setTransform(2, 0, 0, 2, 768, 410)
	c.lineCap = "round"
	c.textBaseline = "middle"
	for i: int in range(-4, 5):
		var d: int = 10*Lib.jsRound(hdg/10.0)+10*i
		var u: int = (d-hdg)*9
		if absi(u)>344 or absi(u)<69:
			continue
		_stroke(u, -145, u, -135, 2)
		if d%20 == 0:
			_read("%03d" % posmod(d, 360), u, -168, 29)
	c.block(-57, -194, 114, 58, "#03150eba", 3, green, 3)
	_read("%03d" % hdg, 0, -163, 42)
	for side: int in [-1, 1]:
		var x: int = side*264
		c.block(x-97, -44, 194, 85, "#051b12ac", 4, green, 3)
		_read(speed if side<0 else altitude, x, 1, 58, green, 183)
		_read(("M/S" if side<0 else "AGL M") if s.hover else "KTS" if side<0 else "FT", x, -77, 32)
		_read(throttle if side<0 else vertical, x, 81, 33, green, 207)
	_read(info, -254, 151, 36)
	_read(agl, 252, 151, 34, green, 228)
	_read(note, 0, 151, 34, "#ffc458" if s.stall else green, 163)
	ink.render_target_update_mode = SubViewport.UPDATE_ONCE
