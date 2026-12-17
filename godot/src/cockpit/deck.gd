extends RefCounted
# Everything the pilot can move: keys, switches, dials, covers, handles, pedals and needles, and what lights up on them.

const Cockpit = preload("res://src/cockpit/cockpit.gd")
const shortcuts: Dictionary = {"sysFuel": [2, 3], "sysElec": [2, 4], "sysLift": [2, 5], "sysEngine": [2, 2], "checklistPage": [0, 6], "radioPage": [2, 8]}
const axes: Array[Vector3] = [Vector3.RIGHT, Vector3.UP, Vector3.BACK]
# The glow of a control under the pointer, next in the start guide, pressed, or on.
static var hoverGlow: Color = Color("226078").srgb_to_linear()
static var guideGlow: Color = Color("894409").srgb_to_linear()
static var pressGlow: Color = Color("804414").srgb_to_linear()
static var onGlow: Color = Color("083526").srgb_to_linear()
static var greenLamp: Color = Color("65e6b2").srgb_to_linear()
static var gearDown: Color = Color("65e7b2").srgb_to_linear()
static var gearMoving: Color = Color("ffb139").srgb_to_linear()

class Lever:
	var k: String
	var part: int
	var push: bool # A key: it only travels while it is pressed.
	var home: Transform3D
	var moves: Array[Move] = []
	var share: float = INF # 0 is off or the low end, 1 is on or the high end.
	var glow: Color = Color.BLACK

class Move:
	var kind: String # turn and slide are about and along the control's own axis, position is in the cabin.
	var axis: int
	var lo: float
	var hi: float

class Needle:
	var part: int
	var lo: float
	var hi: float
	var angle: float = INF

var cabin: Cockpit
var controls: Array[Lever] = []
var grips: Array[Lever] = []
var needles: Array[Needle] = []
var pedals: PackedInt32Array = []
var lampNames: PackedStringArray
var lamps: PackedVector4Array = []
var glows: PackedVector4Array = []
var lampsChanged: bool = true
var glowsChanged: bool = true
var stick: int
var stickAt: Vector3
var needleAt: Vector3
var s: FlightState:
	get: return Sim.s

func _init(owner: Cockpit, registry: Dictionary, lampOrder: PackedStringArray) -> void:
	cabin = owner
	var model: Dictionary = Cockpit.Exported.manifest().models.cockpit.nodes
	for row: Dictionary in registry.controls:
		var node: Dictionary = model[row.node]
		var o: Lever = Lever.new()
		o.k = row.k
		o.part = cabin.index[row.node]
		o.push = row.kind in ["Key", "Grip"]
		o.home = Cockpit.local(node)
		if node.has("home"):
			var q: Array = node.home.quaternion
			var p: Array = node.home.position
			o.home = Transform3D(Basis(Quaternion(q[0], q[1], q[2], q[3])), Vector3(p[0], p[1], p[2]))
		# update() turns the stick about both axes at once.
		for d: Dictionary in node.dof if row.kind != "Stick" else []:
			var m: Move = Move.new()
			m.kind = d.prop.get_slice(".", 0)
			m.axis = "xyz".find(d.prop.get_slice(".", 1))
			m.lo = d.from
			m.hi = d.to
			o.moves.append(m)
		controls.append(o)
		if row.kind == "Grip":
			grips.append(o)
	for key: String in registry.pedals: pedals.append(cabin.index[key])
	for row: Dictionary in registry.gauges:
		var o: Needle = Needle.new()
		o.part = cabin.index[row.needle]
		o.lo = row.min
		o.hi = row.max
		needles.append(o)
	needleAt = Cockpit.local(model.needle0).origin
	stick = cabin.index.Stick
	stickAt = Cockpit.local(model.Stick).origin
	lampNames = lampOrder
	lamps.resize(lampNames.size())
	glows.resize(cabin.names.size())

func active(k: String) -> bool:
	if shortcuts.has(k):
		var page: Array = shortcuts[k]
		return s.display and s.avionics and s.pages[page[0]] == page[1]
	match k:
		"stores": return s.pages[2] == 10
		"training": return Stores.mode != 0
		"preview": return Stores.state(Stores.current) == "READY"
		"timer": return s.timerStart != null
		"rd:play": return not Radio.paused
		"rd:mute": return Radio.muted
		"playlist": return s.pages[2] == 8 and Radio.listing
		"rd:loop": return Radio.loop
	var value: Variant = s.get(k)
	return value is bool and value

# How far a control is along its travel.
func shareOf(k: String) -> float:
	match k:
		"throttle": return s.power
		"mapScale": return log(s.range * 2) / log(2) * .76 / 4.6
		"lightMode": return s.lightMode / 3.0
		"flap": return s.flap / 3.0
		"vectorDial": return s.vectorGoal / 90.0
	return float(s.get(k))

func pose(o: Lever) -> void:
	var t: Transform3D = o.home
	for m: Move in o.moves:
		var x: float = lerpf(m.lo, m.hi, o.share)
		match m.kind:
			"turn": t.basis = o.home.basis * Basis(axes[m.axis], x)
			"slide": t.origin += o.home.basis[m.axis] * x
			"position": t.origin[m.axis] = x
	cabin.place(o.part, t)

func update(dt: float, test: bool) -> void:
	cabin.place(stick, Transform3D(Basis.from_euler(Vector3(s.pitchInput * .32, 0, -s.rollInput * .36), EULER_ORDER_XYZ), stickAt))
	for i: int in 2:
		cabin.place(pedals[i], Transform3D(Basis.IDENTITY, Vector3(-.247 if i == 0 else .247, -.946, -.632 + (-1 if i else 1) * s.yawInput * .047)))
	updateGauges(dt, test)
	updateControls(1 - exp(-dt * 22))
	# The stick carries its buttons.
	for o: Lever in grips:
		pose(o)
	updateLamps(test)
	if glowsChanged:
		glowsChanged = false
		cabin.cabinMaterial.set_shader_parameter(&"glow", glows)
	if lampsChanged:
		lampsChanged = false
		cabin.cabinMaterial.set_shader_parameter(&"lamps", lamps)

func updateControls(ease: float) -> void:
	var guide: String = Sim.step()[0] if s.guide and not s.quick else ""
	var pressed: String = Game.lastPress if Time.get_ticks_msec() < Game.pressEnd else ""
	var hovered: String = cabin.panel.hovered
	var reached: Array[String] = ["", ""]
	var pressing: Array[String] = ["", ""]
	for i: int in 2:
		var a: RefCounted = cabin.crewRig.limbs[i]
		if a.owner == s and s.body:
			var t: float = (s.time - a.start) / a.duration
			reached[i] = a.k if t < .75 else ""
			pressing[i] = a.k if t < .4 else ""
	for o: Lever in controls:
		var held: bool = o.k == pressed or o.k in reached
		var glow: Color = hoverGlow if o.k == hovered else guideGlow if o.k == guide else pressGlow if held else onGlow if s.live and active(o.k) else Color.BLACK
		if glow != o.glow:
			o.glow = glow
			glows[o.part] = Vector4(glow.r, glow.g, glow.b, 1)
			glowsChanged = true
		var dragged: bool = o.k == Game.drag
		# The finger is still on its way.
		if o.k in pressing and not dragged:
			continue
		var goal: float = float(held) if o.push else shareOf(o.k)
		if goal != o.share and not o.moves.is_empty():
			o.share = goal if dragged or o.k == "throttle" or is_inf(o.share) or absf(goal - o.share) < 1e-5 else lerpf(o.share, goal, ease)
			pose(o)

func updateLamps(test: bool) -> void:
	for i: int in lampNames.size():
		var key: String = lampNames[i]
		var c: Color
		if key == "gear":
			c = gearDown if test or s.live and s.gear == 1 else gearMoving if s.live and s.gear > 0 else Color.BLACK
		else:
			c = greenLamp * (1.0 if test or s.lampTime > s.time else .78 if s.live and (key in ["logo", "near"] or active(key)) else .045)
		var v: Vector4 = Vector4(c.r, c.g, c.b, 1)
		if lamps[i] != v:
			lamps[i] = v
			lampsChanged = true

func updateGauges(dt: float, test: bool) -> void:
	var booting: bool = s.live and s.boot > 0 and s.boot < 2.5
	var sweep: float = sin(PI * (s.test - s.time) / 2.6) if test else sin(PI * s.boot / 2.5)
	var values: Array[float] = [Sim.knots(), Sim.feet() / 1000.0, s.vy, Sim.engineSpeed() * 100]
	var gain: float = 1 - exp(-dt * 13)
	for i: int in 4:
		var o: Needle = needles[i]
		var t: float = sweep if test or booting else Lib.clamp01((values[i] - o.lo) / (o.hi - o.lo))
		var goal: float = -2.30 - t * 4.825
		goal = goal if is_inf(o.angle) else lerpf(o.angle, goal, gain)
		if absf(goal - o.angle) > 1e-5:
			o.angle = goal
			cabin.place(o.part, Transform3D(Basis(Vector3.BACK, goal), needleAt))
