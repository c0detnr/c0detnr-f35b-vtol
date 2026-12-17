extends Node

signal tailFlagChanged(id: String)

const tailFlags: Array[Dictionary] = [
	{"id": "tr", "name": "Türkiye", "ratio": 1.5},
	{"id": "ua", "name": "Ukraine", "ratio": 1.5},
	{"id": "ru", "name": "Russia", "ratio": 1.5},
	{"id": "nl", "name": "Netherlands", "ratio": 1.5},
	{"id": "th", "name": "Thailand", "ratio": 1.5},
	{"id": "us", "name": "USA", "ratio": 1.9},
	{"id": "gb", "name": "United Kingdom", "ratio": 2},
	{"id": "jp", "name": "Japan", "ratio": 1.5},
	{"id": "it", "name": "Italy", "ratio": 1.5},
	{"id": "fr", "name": "France", "ratio": 1.5},
]
const mountData: Array[Dictionary] = [
	{"id": 4, "side": -1, "at": {"x": -0.408, "y": -0.8, "z": -1.34}},
	{"id": 2, "side": -1, "at": {"x": -2.55, "y": -0.706, "z": 0.99}},
	{"id": 6, "side": -1, "at": {"x": -3.64, "y": -0.526, "z": 1.0999999999999999}},
	{"id": 3, "side": -1, "at": {"x": -4.74, "y": -0.324, "z": 1.26}},
	{"id": 5, "side": 1, "at": {"x": 0.408, "y": -0.735, "z": -1.34}},
	{"id": 2, "side": 1, "at": {"x": 2.55, "y": -0.706, "z": 0.99}},
	{"id": 6, "side": 1, "at": {"x": 3.64, "y": -0.526, "z": 1.0999999999999999}},
	{"id": 3, "side": 1, "at": {"x": 4.74, "y": -0.324, "z": 1.26}},
	{"id": 1, "side": 0, "at": {"x": 0, "y": -1.1500000000000001, "z": 0}},
]

const definitionRows: Array = [
	["OFF", 0, 0, 0, 0, 0, 0, 0, 0],
	["GAU-22/A", .085, .114, .34, .34, .096, .006, 17, 0xffb460],
	["AGM-88G", 1.12, .48, .205, 1.96, .29, .008, 24, 0xff9954],
	["AIM-9X", .69, .33, .28, 1.61, .19, .007, 18, 0xffb56e],
	["GBU-32 JDAM", 1.88, .71, .19, 3.8, .27, .009, 0, 0xd4d9dc],
	["AIM-120C", 1.46, .59, .22, 1.94, .263, .009, 27, 0x89cfff],
	["AGM-154 JSOW", .96, .41, .23, 2.08, .245, .009, 23, 0xff9848],
]

var definitions: Array[Dictionary] = []
var mounts: Array[Dictionary] = []
var pool: Array[Dictionary] = []
var flare: Dictionary = {"id": 7, "life": 2.68, "flash": .28, "kick": .002, "light": 12, "color": Color.hex(0xffac51ff)}
var mode: int = 0
var open: float = 0.0
var manual: bool = false
var last: float = 0.0
var holdUntil: float = 0.0
var pending: Variant = null
var opening: bool = false
var cover: float = 0.0
var coverUntil: float = 0.0
var flareAt: float = 0.0
var loadout: int = 0
var tailFlag: String = "tr"
var current: Dictionary:
	get:
		return definitions[mode]
var flareWait: float:
	get:
		return maxf(0, flareAt - Sim.s.time)
var active: bool:
	get:
		return pool.any(func(e: Dictionary) -> bool: return e.active)
var shake: float = 0.0

func _ready() -> void:
	for id: int in definitionRows.size():
		var row: Array = definitionRows[id]
		definitions.append({
			"id": id, "name": row[0], "wait": row[1], "load": row[2], "cool": row[3],
			"life": row[4], "flash": row[5], "kick": row[6], "light": row[7],
			"color": Lib.colour(row[8]), "internal": id == 4 or id == 5,
		})
	for data: Dictionary in mountData:
		mounts.append({"id": data.id, "side": data.side, "at": Vector3(data.at.x, data.at.y, data.at.z)})
	for i: int in 20:
		pool.append({"active": false})
	reset()

func setTailFlag(id: Variant) -> String:
	tailFlag = "tr"
	for f: Dictionary in tailFlags:
		if id is String and f.id == id:
			tailFlag = f.id
			break
	tailFlagChanged.emit(tailFlag)
	return tailFlag

func reset() -> void:
	mode = loadout
	last = 0
	open = 0
	holdUntil = 0
	cover = 0
	coverUntil = 0
	flareAt = 0
	shake = 0
	manual = false
	opening = false
	pending = null
	for d: Dictionary in definitions:
		d.heat = 0.0
		d.readyAt = 0.0
		d.hot = false
		d.side = -1
	for m: Dictionary in mounts:
		m.used = -100.0
		m.visible = false
		m.scale = 0.0
		m.offset = m.at
	for e: Dictionary in pool:
		e.active = false
	Lib.callIf(Sound, &"reset")

func setStart(id: Variant) -> int:
	if id is String and id.strip_edges().is_valid_float():
		id = id.to_float()
	loadout = int(id) if (id is int or id is float) and id >= 0 and id < definitions.size() and id == int(id) else 0
	return loadout

func select(id: int) -> void:
	if id < 0 or id >= definitions.size():
		return
	if id != mode:
		mode = id
		manual = false
		pending = null
	Lib.callIf(Game, &"invalidateDisplay")

func cycle(step: int = 1) -> void:
	select(posmod(mode + step, definitions.size()))

func bay() -> void:
	if current.internal:
		select(0)
	else:
		manual = not manual

func state(d: Dictionary) -> String:
	if d.id == 0:
		return "OFF"
	if d.hot:
		return "COOLING"
	if d.readyAt > Sim.s.time:
		return "WAIT"
	if (d.internal and open < 1) or is_same(d, pending):
		return "OPENING"
	return "READY"

func start(d: Dictionary, side: int, at: Vector3) -> Dictionary:
	for e: Dictionary in pool:
		if e.active:
			continue
		var s: FlightState = Sim.s
		var offset: Vector3 = s.orientation * at
		e.active = true
		e.start = s.time
		e.def = d
		e.side = side
		e.q = s.orientation
		e.drift = s.velocity
		e.origin = [s.x + offset.x, s.y + 2.17 - s.compression + offset.y, s.z + offset.z]
		Lib.callIf(Sound, &"play", [d.id])
		Lib.callIf(Game, &"invalidateDisplay")
		return e
	return {}

func blocked() -> bool:
	return Sim.pause or Sim.help or Sim.s.crash != null

func flares() -> void:
	if blocked() or Sim.s.time < flareAt:
		return
	if not start(flare, 0, Vector3(0, .03, 3.56)).is_empty():
		flareAt = Sim.s.time + 1.55

func activate() -> void:
	if blocked() or mode == 0:
		return
	var s: FlightState = Sim.s
	var d: Dictionary = current
	if d.hot or s.time < d.readyAt or d.internal and not s.live:
		return
	if d.internal and open < 1 or mode == 1 and cover < 1:
		pending = d
		return
	for mount: Dictionary in mounts:
		if mount.id != mode or not (mode == 1 or d.internal or mount.side == d.side):
			continue
		var local: Vector3 = mount.at
		if d.internal:
			local.y -= .48
		if mode == 1:
			local.z -= .085
		if start(d, mount.side, local).is_empty():
			return
		d.side *= -1
		d.heat = Lib.clamp01(d.heat + d.load)
		d.hot = d.heat >= .999
		d.readyAt = s.time + d.wait
		mount.used = s.time
		if mode == 1:
			coverUntil = s.time + .24
		if d.internal:
			holdUntil = s.time + .76
		return

func clip(e: Dictionary, t: float) -> void:
	var d: Dictionary = e.def
	var id: int = d.id
	var u: float = t / d.life
	if u >= 1:
		e.active = false
		return
	shake = maxf(shake, recoil(d, t))
	if id == 7:
		return
	var local: Vector3 = Vector3.ZERO
	var spin: float = 0.0
	var point: Vector3 = e.drift * t
	match id:
		1:
			local = Vector3(0, .35 * t, -201 * t)
		2:
			local = Vector3(e.side * 1.7 * t, -.38 * Lib.clamp01(t * 4) + 4 * t * t, -t * (9 + 44 * t))
		3, 6:
			var fast: bool = id == 3
			var age: float = maxf(0, t - (.073 if fast else .12))
			local = Vector3(e.side * (1.2 if fast else 1.85) * age,
				-(.36 if fast else .55) * Lib.smooth(Lib.clamp01(t / .22)) + age * age * 1.7,
				-t * (8 if fast else 5) - age * age * (89 if fast else 53))
		4:
			point.y -= t * (1.38 + 5.9 * t)
			spin = -1.27 * Lib.smooth(Lib.clamp01(t / 1.85))
		5:
			local = Vector3(e.side * 1.95 * t, -.39 * Lib.clamp01(t * 5) + 4.5 * t * t, -t * (14 + 18 * t))
			spin = t * 4
	var q: Quaternion = e.q
	point += q * local
	e.point = [e.origin[0] + point.x, e.origin[1] + point.y, e.origin[2] + point.z]
	e.spin = spin
	e.fade = Lib.clamp01((1 - u) * 3.6)
	e.batch = 7 if id == 6 and t > .3 else id
	e.visible = id != 1 and (id != 5 or t < .36)

func recoil(d: Dictionary, t: float) -> float:
	var age: float = t
	var kick: float = 0.0
	match int(d.id):
		3, 6:
			age -= .073 if d.id == 3 else .12
			kick = d.kick * .42 * Lib.clamp01(1 - t / .15)
			if age < 0:
				return kick
		5:
			if t > .36 and t < .53:
				age = t - .36
		7:
			age = t - clampi(floori(t / .08), 0, 2) * .08
			if age >= .27:
				return 0.0
	return maxf(kick, d.kick * pow(Lib.clamp01(1 - age / d.flash), 2))

func update() -> void:
	var s: FlightState = Sim.s
	var dt: float = maxf(0, s.time - last)
	last = s.time
	for d: Dictionary in definitions:
		d.heat = maxf(0, d.heat - d.cool * dt)
		if d.heat <= .28:
			d.hot = false
	var want: bool = manual or current.internal and s.live or holdUntil > s.time
	if want != opening:
		opening = want
		if not blocked():
			Lib.callIf(Sound, &"play", [0])
	open = Lib.clamp01(open + (1 if want else -1) * dt / .48)
	cover = Lib.clamp01(cover + dt * (11 if (pending != null and pending.id == 1) or s.time < coverUntil else -6))
	if pending != null and (cover == 1 if pending.id == 1 else open == 1) and not blocked():
		pending = null
		activate()
	if mode == 1 and Sim.keys.get("KeyY", false) and not Game.get("inspection") and not Game.get("reading"):
		activate()
	var carriage: float = -.48 * Lib.smooth(Lib.clamp01((open - .61) / .39))
	for mount: Dictionary in mounts:
		var d: Dictionary = definitions[mount.id]
		var age: float = s.time - mount.used
		var scale: float = 1.0 if d.id == 1 else Lib.smooth(Lib.clamp01((age / d.wait - .58) / .36))
		mount.scale = scale
		mount.visible = s.cam and scale > 0 and (not d.internal or open > 0) and (d.id != 1 or cover > 0)
		var offset: Vector3 = mount.at
		if d.internal:
			offset.y += carriage
		if d.id == 1:
			offset.z += .038 * pow(Lib.clamp01(1 - age / .09), 2)
		mount.offset = offset
	Lib.callIf(Sound, &"update")
	shake = 0.0
	for e: Dictionary in pool:
		if e.active:
			clip(e, s.time - e.start)
