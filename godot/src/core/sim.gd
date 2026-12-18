extends Node

const State = preload("res://src/core/state.gd")
const G: float = 9.81
const deck: float = 17.0
const names: Array[String] = ["Ford", "Bora", "Delta", "Ege", "Lodos"]
const warningRed: String = "#ff6258"
const severityNames: Array[String] = ["INFO", "CAUTION", "WARNING"]
const startupSteps: Array = [[.36, "bat"], [.89, "bus"], [1.4, "avionics"], [1.85, "fuelOn"], [2.25, "aux"], [2.7, "light"], [3.1, "nav"]]
const hoverRates: Dictionary = {"cruise": 12.0, "vertical": 5.0, "fine": 1.05, "fineVertical": .45}
const pageNames: Array = ["PFD", "NAV", "ENG", "FUEL", "ELEC", "VTOL", "CHECK", "SYS", "RD", null, "STORES", "EOTS"]
const deckShortcuts: Dictionary = {"sysFuel": [2,3], "sysElec": [2,4], "sysLift": [2,5], "sysEngine": [2,2], "checklistPage": [0,6], "radioPage": [2,8]}

var s: State = State.new()
var keys: Dictionary = {}
var pause: bool = false
var help: bool = false
var msg: String = ""
var until: float = 0.0
var contactProvider: Callable
var clock: Callable = Time.get_ticks_msec
var tmpQ: State.Quat64 = State.Quat64.new()
var rel: State.Vec64 = State.Vec64.new()
var local: State.Vec64 = State.Vec64.new()
var forward: State.Vec64 = State.Vec64.new()
var upAxis: State.Vec64 = State.Vec64.new()
var rightAxis: State.Vec64 = State.Vec64.new()
var liftDir: State.Vec64 = State.Vec64.new()
var acc: State.Vec64 = State.Vec64.new()
var omega: State.Vec64 = State.Vec64.new()
var checklist: Array = [
	["open", "Canopy locked", func() -> bool: return not s.open and s.canopy < .01],
	["bat", "Battery", powered], ["bus", "Main bus", func() -> bool: return s.live],
	["avionics", "Avionics", func() -> bool: return s.avionics and s.boot >= 2.6],
	["fuelOn", "Fuel feed", func() -> bool: return s.fuelOn and s.fuel > 0],
	["aux", "Auxiliary power", func() -> bool: return s.auxRPM > .96 or s.rpm > .97],
	["engine", "Engine stable", func() -> bool: return s.engine and s.rpm > .97],
	["brake", "Parking brake off", func() -> bool: return not s.brake],
]

func _ready() -> void:
	Cfg.loadSettings(s)

func say(message: String) -> void:
	msg = message
	until = float(clock.call()) + 2000.0

func knots() -> int:
	return Lib.jsRound(s.v * 1.944)

func feet() -> int:
	return Lib.jsRound(s.y * 3.281)

func heading() -> int:
	return posmod(Lib.jsRound(s.heading / Lib.rad), 360)

func destinationCount() -> int:
	return Ford.ships.size() + Geo.airfields.size()

func destination(i: int) -> Dictionary:
	if i < Ford.ships.size():
		var ship: Array = Ford.ships[i]
		return {"id": "ship:" + str(i), "name": Ford.names[i], "x": ship[0], "y": Ford.deck + 24, "z": ship[1]}
	return Geo.airfields[i - Ford.ships.size()].duplicate()

func setRoute(points: Array[Dictionary]) -> void:
	s.route = points.duplicate(true)
	if not points.is_empty():
		for i: int in destinationCount():
			if destination(i).id == points.back().id:
				s.target = i
				break
	Lib.callIf(Game, &"invalidateDisplay")

func routeDistance(points: Array[Dictionary], x: float, z: float) -> float:
	var distance := 0.0
	for point: Dictionary in points:
		distance += Lib.hypot(point.x - x, point.z - z)
		x = point.x
		z = point.z
	return distance

func ete(distance: float, speed: float) -> String:
	if speed <= 1:
		return "—"
	var seconds := floori(distance / speed)
	return "%d:%02d" % [floori(seconds / 60.0), seconds % 60]

func target(i: int = -1) -> Dictionary:
	var point: Dictionary
	if i < 0 and not s.route.is_empty():
		point = s.route[0].duplicate()
	else:
		point = destination(s.target if i < 0 else i)
	var dx: float = point.x - s.x
	var dz: float = point.z - s.z
	point.merge({"dx": dx, "dz": dz, "d": Lib.hypot(dx, dz), "angle": atan2(dx, -dz)})
	return point

func surface(x: float, z: float) -> int:
	return Ford.surface(x, z)

func contact(x: float, z: float, alt: float) -> Dictionary:
	if contactProvider.is_valid():
		return contactProvider.call(x, z, alt)
	return Geo.call(&"contact", x, z, alt)

func newAirframe() -> Dictionary:
	return State.newAirframe()

func severityColor(n: int) -> String:
	return ["#60defa", "#ffc458", warningRed][n]

func journal(message: String) -> void:
	var history: Array = s.health.history
	history.push_front({"time": s.time, "msg": message})
	if history.size() > 32:
		history.pop_back()

func checkAlert(id: String, level: int, active: bool, hint: String) -> bool:
	var h: Dictionary = s.health
	var previous: Variant = h.faults.get(id)
	if active:
		if previous != null and previous.level == level:
			return false
		h.sequence += 1
		h.faults[id] = {"id": id, "level": level, "hint": hint, "serial": h.sequence, "ack": false}
		journal(id)
		return true
	if previous != null:
		h.faults.erase(id)
		journal("CLR  " + id)
		return true
	return false

func evaluateAlerts() -> Array:
	var h: Dictionary = s.health
	var changed: int = 0
	changed |= int(checkAlert("STALL", 2, s.stall, "AIRSPEED LOW"))
	changed |= int(checkAlert("ENGINE OFF", 2, not s.ground and not s.engine, "THRUST LOST"))
	changed |= int(checkAlert("GEAR UP", 2, not s.ground and s.gear < .98 and s.y - s.floor < 18 and s.vy < -.8, "LANDING GEAR"))
	changed |= int(checkAlert("FUEL LEAK", 2, h.leak > 0, "FUEL LOSS"))
	changed |= int(checkAlert("LOW FUEL", 2 if s.fuel < 5 else 1, s.fuel < 12, "FUEL RESERVE"))
	changed |= int(checkAlert("BATTERY LOW", 1, s.charge < 12, "BUS VOLTAGE"))
	changed |= int(checkAlert("ENG OVERHEAT", 2 if h.heat > .91 else 1, h.heat >= .68, "REDUCE THRUST"))
	changed |= int(checkAlert("ENG LIMIT", 1, h.engine >= .05, "THRUST LIMITED"))
	changed |= int(checkAlert("GEAR UNSAFE", 1, h.gear >= .42, "SLOW ACTUATOR"))
	changed |= int(checkAlert("HYD PRESS LOW", 1, h.hyd >= .4, "SLOW CONTROLS"))
	changed |= int(checkAlert("FLAP ASYM", 1, h.flap >= .45, "ROLL BIAS"))
	changed |= int(checkAlert("VECTOR FAULT", 1, h.vector >= .5, "LIMITED TRAVEL"))
	changed |= int(checkAlert("BUS FAULT", 1, h.bus >= .45, "MFD 1 OFFLINE"))
	changed |= int(checkAlert("CANOPY DAMAGE", 1, h.glass > .05, "CABIN NOISE"))
	changed |= int(checkAlert("ENG HOT", 0, h.heat > .42 and h.heat < .68, "THERMAL LOAD"))
	changed |= int(checkAlert("GEAR LOAD", 0, not s.ground and s.v > 167 and s.gear > .25 and h.gear < .42, "GEAR STRESS"))
	changed |= int(checkAlert("FLAP LOAD", 0, s.v > 142 and s.flaps > .12 and h.flap < .45, "FLAP STRESS"))
	changed |= int(checkAlert("LIFT LOAD", 0, s.v > 158 and s.vector > .47 and h.vector < .5, "VECTOR STRESS"))
	changed |= int(checkAlert("HIGH G", 0, not s.ground and absf(s.load) > 6.5 and h.hyd < .4, "HYD STRESS"))
	changed |= int(checkAlert("SERVICE", 0, h.service > 0, "ON DECK"))
	if changed:
		h.active = h.faults.values()
		h.active.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.serial < b.serial if a.level == b.level else a.level > b.level)
		h.offset = 0
	s.ack = h.active[0].id if not h.active.is_empty() and h.active[0].ack else ""
	return h.active

func caution() -> String:
	for a: Dictionary in evaluateAlerts():
		if a.level > 0:
			return a.id
	return ""

func nextAlarm() -> Variant:
	for a: Dictionary in evaluateAlerts():
		if a.level > 0 and not a.ack:
			return a
	return null

func confirmAlert(level: int = 0) -> void:
	for a: Dictionary in evaluateAlerts():
		if not a.ack and a.level > 0 and (level == 0 or a.level == level):
			a.ack = true
			s.ack = a.id
			journal("ACK  " + a.id)
			say("ACK   /   " + a.id)
			Lib.callIf(Sound, &"cancelSpeech")
			return
	say("NO NEW ALERTS")

func impactDamage(v: float) -> void:
	if v < 3.4:
		return
	var h: Dictionary = s.health
	var q: float = Lib.clamp01((v - 3.4) / 2.7)
	h.gear = Lib.clamp01(h.gear + q * .98)
	h.hyd = Lib.clamp01(h.hyd + q * .63)
	if v >= 5.1:
		h.glass = Lib.clamp01(h.glass + q * .59)
		h.leak = .046
	if v >= 5.65:
		h.bus = Lib.clamp01(h.bus + .55)
	journal("IMPACT %.1f M/S" % v)

func parked() -> bool:
	return s.ground and s.brake and s.velocity64.length() < .35 and s.power < .04

func startService() -> void:
	var h: Dictionary = s.health
	if h.service:
		return
	if not parked():
		say("SERVICE   /   STOP · PARK · IDLE")
		return
	if s.charge >= 12 and h.engine + h.gear + h.hyd + h.flap + h.bus + h.glass + h.leak + h.vector + h.heat == 0:
		say("NO REPAIR NEEDED")
		return
	h.service = 8.0
	journal("CREW ON SITE")
	say("GROUND CREW   /   8 SEC")

func wearTick(dt: float) -> void:
	var h: Dictionary = s.health
	if h.service > 0:
		if not parked():
			h.service = 0.0
			journal("SERVICE ABORT")
			say("SERVICE CANCELLED")
		else:
			h.service -= dt
			if h.service < 1e-6:
				s.health = newAirframe()
				s.health.history = h.history
				s.health.sequence = h.sequence
				s.ack = ""
				s.fuel = 100.0
				s.charge = 100.0
				journal("SERVICE DONE")
				say("GROUND CREW  /  COMPLETE")
				return
	var hot: bool = s.engine and s.power > .935 and s.rpm > .94
	h.heat = Lib.clamp01(h.heat + dt * (1.0 / 82.0 if hot else (-.005 if s.power > .83 else -.036)))
	if h.heat > .87 and hot:
		h.engine = Lib.clamp01(h.engine + dt * .012)
	if not s.ground:
		h.gear = Lib.clamp01(h.gear + dt * Lib.clamp01((s.v - 167) / 90) * s.gear * .06)
		h.flap = Lib.clamp01(h.flap + dt * Lib.clamp01((s.v - 142) / 85) * s.flaps * .064)
		h.hyd = Lib.clamp01(h.hyd + dt * Lib.clamp01((absf(s.load) - 6.5) / 3) * .052)
		h.vector = Lib.clamp01(h.vector + dt * Lib.clamp01((s.v - 158) / 74) * Lib.clamp01((s.vector - .47) * 3) * .049)
	if s.live and s.charge < 8 and s.watts > 500:
		h.bus = Lib.clamp01(h.bus + .035 * dt)
	if h.engine >= 1 and s.engine:
		shutdown()
		journal("ENGINE TRIP")

func maxVector() -> int:
	return 72 if s.health.vector >= .5 else 90

func vectorTarget() -> int:
	return mini(s.vectorGoal, maxVector()) if s.live else 0

func fuelBurn() -> float:
	return 0.0 if s.freeFuel else s.flow + s.health.leak

func approachStart() -> void:
	var settings: Dictionary = {
		"engine": true, "open": false, "canopy": 0.0, "bat": true, "bus": true, "avionics": true,
		"fuelOn": true, "live": true, "charge": 100.0, "rpm": 1.0, "boot": 3.0, "ground": false, "brake": false,
		"airTime": 3.0, "flow": .0385, "x": 0.0, "y": deck + 61, "z": 640.0, "floor": 0.0, "down": true,
		"gear": 1.0, "vtol": true, "vectorGoal": 90, "actuator": 1.0, "vector": 1.0, "door": 1.0, "fan": 1.0,
		"power": .5, "thrust": .5, "target": 0, "range": 1.0,
	}
	for key: String in settings:
		s.set(key, settings[key])
	viewPreset(1)

func trimStart() -> void:
	if s.ground:
		return
	s.hold = false
	s.hover = false
	var mass: float = .89 + .11 * s.fuel / 100
	var rho: float = exp(-maxf(0, s.y) / 9400)
	var speed: float = s.velocity64.length()
	if s.vector == 1:
		s.power = G * mass / (19.62 * pow(rho, .43))
	else:
		var pressure: float = .00337 * rho * speed * speed
		var cl: float = G * mass / pressure
		s.orientation64.multiply(tmpQ.setFromAxisAngle(omega.setComponents(1, 0, 0), (cl - .414) / 5.34))
		attitude()
		s.power = pressure * (.049 + .066 * cl * cl) / (18.87 * pow(rho, .54))
	s.thrust = s.power

func powered() -> bool:
	return s.bat and (s.charge > 0 or s.auxRPM > .94 or s.rpm > .93)

func shutdown() -> void:
	s.engine = false
	s.power = 0
	s.hold = false
	s.quick = false
	s.hover = false

func startup() -> void:
	if s.health.engine >= 1:
		s.quick = false
		say("ENGINE   /   SERVICE REQUIRED")
		return
	for i: int in range(6):
		if not checklist[i][2].call():
			say("START INHIBIT  /  " + checklist[i][1])
			return
	s.engine = true

func step() -> Array:
	if s.crash:
		return ["reset", "Flight ended • R to restart"]
	if s.stall:
		return ["", "STALL  /  LOW AIRSPEED"]
	if s.health.service:
		return ["", "Crew working  /  Keep brake on and power idle"]
	if s.ground and s.health.engine >= 1:
		return ["", "SHIFT + G   Ground crew required"]
	if s.ground and parked() and s.health.active.any(func(a: Dictionary) -> bool: return a.level > 0):
		return ["", "SHIFT + I   Inspect systems    /    SHIFT + G   Ground crew"]
	if not s.engine or s.rpm < .97:
		const labels: Dictionary = {"open":"CANOPY", "bat":"BAT", "bus":"BUS", "avionics":"AVION", "fuelOn":"FUEL", "aux":"APU", "engine":"START"}
		const pendingLabels: Dictionary = {"open":"Canopy closing", "aux":"APU starting", "avionics":"Avionics self-test", "engine":"Engine accelerating"}
		for i: int in range(7):
			var item: Array = checklist[i]
			if item[2].call():
				continue
			var key: String = item[0]
			var pending: bool = not s.open if key == "open" else bool(s.get(key))
			if pending:
				return ["", pendingLabels.get(key, item[1]) + "…"]
			return [key, ("SHIFT + 2" if key == "open" else "9") + "    /    " + labels[key]]
	if vectorMoving():
		return ["", "VTOL TRANSITION   %d°" % Lib.jsRound(s.vector * 90)]
	if s.brake and s.ground:
		return ["brake", "P   Release parking brake"]
	return ["", ("W   Increase power above 50%" if s.vtol else "W   Advance throttle to full") if s.ground else ""]

func adjust(k: String, d: int) -> void:
	match k:
		"instruments":
			s.instruments = 1 - s.instruments
		"range":
			s.range = clampf(s.range * pow(2, d), .5, 32)
		"quality":
			var option: int = posmod((3 if s.autoQuality else s.quality) + d, 4)
			s.autoQuality = option == 3
			s.quality = 1 if s.autoQuality else option
			Perf.reset()
			Lib.callIf(Game, &"resize")
			say(Perf.qualityName())
		_:
			if not Cfg.adjustments.has(k):
				return
			var limits: Array = Cfg.adjustments[k]
			var value: float = clampf(s.get(k) + limits[0] * d, limits[1], limits[2])
			s.set(k, int(value) if k == "lightMode" else value)
			if k == "lightMode":
				s.light = s.lightMode != 0
			if k == "fov" and not s.cam:
				Lib.callIf(Game, &"setZoom", [s.fov])

func fineHold() -> bool:
	return keys.get("ShiftLeft", false) or keys.get("ShiftRight", false)

func holdMode() -> String:
	return "PRECISION" if fineHold() else ("TRANSLATE" if absf(s.pitchInput) + absf(s.rollInput) > .012 else "POS HOLD")

func vectorMoving() -> bool:
	return absf(s.vector * 90 - vectorTarget()) > .05

func liftMode() -> String:
	return ["CRUISE", "ASSIST", "SHORT", "HYBRID", "APPROACH", "TRANSIT", "VERTICAL"][Lib.jsRound(s.vector * 6)]

func clearLock() -> void:
	s.lockX = null
	s.lockZ = null

func selectVector(angle: float) -> void:
	if not powered() and not s.quick:
		say("BATTERY OFF")
		return
	var next: int = clampi(Lib.jsRound(angle), 0, 90)
	if next == s.vectorGoal:
		return
	if s.hover and next < 90:
		s.hover = false
		clearLock()
		if next == 0 and s.assist:
			s.power = 1
			say("TRANSITION  /  MAX POWER")
	s.vtol = next > 0
	s.vectorGoal = next
	s.hold = false

func translateHold(right: float, pitch: float) -> void:
	var sn: float = sin(s.heading)
	var cs: float = cos(s.heading)
	var v: State.Vec64 = s.velocity64
	var speed: float = (hoverRates.fine if fineHold() else hoverRates.cruise) / maxf(1, Lib.hypot(right, pitch))
	var vx: float = (right * cs - pitch * sn) * speed
	var vz: float = (right * sn + pitch * cs) * speed
	if absf(right) + absf(pitch) > .0001 or (s.lockX == null and Lib.hypot(v.x, v.z) > 3):
		clearLock()
		var dx: float = vx - v.x
		var dz: float = vz - v.z
		var braking: bool = v.x * dx + v.z * dz < 0
		var gain: float = minf(3, (12.0 if braking else 9.0) / maxf(.001, Lib.hypot(dx, dz)))
		acc.x = dx * gain
		acc.z = dz * gain
	else:
		if s.lockX == null:
			var stop: float = maxf(.32, Lib.hypot(v.x, v.z) / 24 + .08)
			s.lockX = s.x + v.x * stop
			s.lockZ = s.z + v.z * stop
		acc.x = clampf((s.lockX - s.x) * 9 - v.x * 6, -12, 12)
		acc.z = clampf((s.lockZ - s.z) * 9 - v.z * 6, -12, 12)

func viewPreset(i: int) -> void:
	s.cam = i >= 5 and i <= 7 or i >= 10
	Lib.callIf(Game, &"viewPreset", [i])

func neutralStick() -> void:
	s.stickX = 0
	s.stickY = 0
	Lib.callIf(Game, &"neutralStick")

func healthCommand(k: String) -> void:
	var h: Dictionary = s.health
	if k == "next" or k == "prev":
		var list: Array = h.history if h.screen == "LOG" else h.active
		h.offset = clampi(h.offset + (1 if k == "next" else -1), 0, maxi(0, ceili(list.size() / 5.0) - 1))
	else:
		h.screen = k
		h.offset = 0

func elapsedText() -> String:
	var time: int = floori(s.elapsed + (0 if s.timerStart == null else s.time - s.timerStart))
	return "%02d:%02d" % [floori(time / 60.0) % 100, time % 60]

func deckAction(k: String) -> bool:
	if deckShortcuts.has(k):
		action("page:%d:%d" % deckShortcuts[k])
		return true
	match k:
		"homePanels":
			s.pages = [1, 0, 2]
		"guide":
			s.guide = not s.guide
			say("START GUIDE  /  " + ("ON" if s.guide else "OFF"))
		"timer":
			if s.timerStart == null:
				s.timerStart = s.time
			else:
				s.elapsed += s.time - s.timerStart
				s.timerStart = null
		"zeroTimer":
			s.elapsed = 0
			if s.timerStart != null:
				s.timerStart = s.time
		"zoomIn", "zoomOut":
			adjust("range", -1 if k == "zoomIn" else 1)
			Lib.callIf(Game, &"showDial", ["range"])
		"playlist":
			var visible: bool = s.pages[2] == 8
			action("page:2:8")
			if visible or not Radio.get("listing"):
				Lib.callIf(Radio, &"command", ["list"])
		_:
			return false
	return true

func action(k: String) -> void:
	if k == "reset":
		Lib.callIf(Game, &"resetFlightView")
		Lib.callIf(Optics, &"reset")
		Stores.reset()
		var old: State = s
		s = State.new()
		for key: String in State.DEFAULT_KEYS:
			s.set(key, old.get(key))
		s.light = s.lightMode != 0
		keys.clear()
		pause = false
		help = false
		viewPreset(1)
		until = 0
		return
	if k == "help":
		help = not help
		keys.clear()
		return
	if k == "pause":
		if help:
			help = false
		else:
			pause = not pause
		keys.clear()
		return
	if help or pause:
		return
	if k == "cam":
		viewPreset(1 if s.cam else 5)
		return
	if k == "clean":
		s.clean = not s.clean
		return
	if k.begins_with("view"):
		viewPreset(k.substr(4).to_int())
		return
	if s.crash:
		return
	if k == "status":
		if not s.live or not s.avionics or not s.display:
			say("SYS   /   NO DISPLAY POWER")
			return
		var reading: Variant = Game.get("reading")
		if reading and Game.get("focusedPane") == 2 and s.pages[2] == 7:
			Lib.callIf(Game, &"closeFocus")
			return
		var previous: Variant = reading if reading else Lib.callIf(Game, &"saveCamera")
		action("page:2:7")
		s.health.screen = "AIR" if evaluateAlerts().is_empty() else "ALERTS"
		s.health.offset = 0
		viewPreset(3)
		Lib.callIf(Game, &"focusDisplay", [2])
		Lib.callIf(Game, &"setReading", [previous])
		return
	if k.begins_with("health:"):
		healthCommand(k.substr(7))
		return
	if k.begins_with("eo:"):
		Lib.callIf(Optics, &"command", [k.substr(3)])
		return
	if deckAction(k):
		return
	if k == "light" and not s.light and s.lightMode == 0:
		s.lightMode = 1
	match k:
		"training", "previousStore":
			Stores.cycle(1 if k == "training" else -1)
			return
		"preview":
			Stores.activate()
			return
		"stores":
			action("page:2:10")
			return
		"flares":
			Stores.flares()
			return
		"bay":
			Stores.bay()
			return
	if k.begins_with("store:"):
		var id: String = k.substr(6)
		if id.is_valid_float():
			var number: float = id.to_float()
			if number >= 0 and number < Stores.definitions.size() and number == int(number):
				Stores.select(int(number))
		return
	if k.begins_with("wx:"):
		Lib.callIf(Weather, &"command", [k.substr(3)])
		Lib.callIf(Weather, &"tick", [0.0])
		return
	if k.begins_with("rd:focus:"):
		Lib.callIf(Game, &"focusDisplay", [k.substr(9).to_int()])
		return
	if k.begins_with("rd:"):
		Lib.callIf(Radio, &"command", [k.substr(3)])
		return
	if k.begins_with("page:"):
		var parts: PackedStringArray = k.split(":")
		if parts.size() != 3 or not parts[1].is_valid_int() or not parts[2].is_valid_int():
			return
		var i: int = parts[1].to_int()
		var j: int = parts[2].to_int()
		if i < 0 or i >= s.pages.size() or j < 0 or j >= pageNames.size() or pageNames[j] == null:
			return
		Lib.callIf(Optics, &"pageChange", [i, j])
		if j == 8:
			Lib.callIf(Radio, &"scan")
		Lib.callIf(Game, &"invalidateDisplay")
		s.pages[i] = j
		return
	if k.begins_with("city/"):
		for i: int in Geo.airfields.size():
			if Geo.airfields[i].id == k:
				s.route.clear()
				s.target = Ford.ships.size() + i
				break
		return
	if k.begins_with("ship:"):
		var id: String = k.substr(5)
		if id.is_valid_int() and id.to_int() >= 0 and id.to_int() < Ford.ships.size():
			s.route.clear()
			s.target = id.to_int()
		return
	if k.begins_with("adj:"):
		var parts: PackedStringArray = k.split(":")
		if parts.size() == 3:
			adjust(parts[1], parts[2].to_int())
		return
	if k in ["bat", "bus", "fuelOn", "aux", "avionics", "engine", "open"]:
		s.quick = false
	match k:
		"mouse":
			s.mouse = not s.mouse
			neutralStick()
			if s.mouse and not s.cam:
				viewPreset(1)
		"quick":
			if s.ground and not s.engine and not s.quick:
				if s.fuel == 0:
					say("REFUEL REQUIRED")
				elif s.charge <= 0:
					say("BATTERY EMPTY   /   RESET")
				else:
					s.brake = true
					s.open = false
					s.quick = true
					s.quickTime = 0
					s.phase = 0
					s.power = 0
		"open":
			if not s.ground or s.engine or s.v > 1:
				say("STOP ENGINE FIRST")
			else:
				s.open = not s.open
		"bat", "fuelOn", "bus":
			s.set(k, not bool(s.get(k)))
			if not s.get(k):
				s.aux = false
				shutdown()
		"aux":
			if not s.aux and not (s.live and s.fuelOn and s.fuel > 0):
				say("CHECK MAIN BUS AND FUEL")
			else:
				s.aux = not s.aux
		"engine":
			if not s.engine:
				startup()
			elif s.ground:
				shutdown()
			else:
				say("ENGINE STOP INHIBITED")
		"vtol":
			selectVector(0 if s.vectorGoal == 90 else 90)
		"angleUp", "angleDn":
			selectVector(s.vectorGoal + (5 if k == "angleUp" else -5))
		"flap":
			s.flap = (s.flap + 1) % 4
		"flapUp", "flapDn":
			s.flap = clampi(s.flap + (1 if k == "flapDn" else -1), 0, 3)
		"brake":
			s.brake = not s.brake
		"down":
			if s.ground:
				say("GEAR LOCKED ON DECK")
			else:
				s.down = not s.down
		"hover":
			if maxVector() < 90 or s.vectorGoal != 90 or s.vector < .98 or not s.engine or not s.live or s.ground:
				say("VTOL NOT READY")
				return
			s.hover = not s.hover
			clearLock()
			if s.hover:
				s.power = .5
				s.hold = false
				s.holdAlt = s.y + signf(s.vy) * s.vy * s.vy / 13
				s.trim = 0
				neutralStick()
		"hold":
			if s.ground or not s.engine:
				say("AIRBORNE ONLY")
				return
			s.hold = not s.hold
			s.hover = false
			s.holdAlt = s.y
		"target", "prev":
			s.route.clear()
			s.target = posmod(s.target + (-1 if k == "prev" else 1), destinationCount())
			say("NAV  /  " + target().name)
		"near":
			s.route.clear()
			var best: float = INF
			for i: int in destinationCount():
				var d: float = target(i).d
				if d < best:
					s.target = i
					best = d
		"range":
			s.range = .5 if s.range >= 32 else s.range * 2
		"plus", "minus":
			adjust("brightness", 1 if k == "plus" else -1)
		"up", "dn":
			s.trim = clampf(s.trim + (.025 if k == "up" else -.025), -.25, .25)
			say("TRIM  %d%%" % Lib.jsRound(s.trim * 100))
		"center":
			s.trim = 0
			s.stickX = 0
			s.stickY = 0
			viewPreset(1)
		"idle":
			s.power = 0
			s.hover = false
			s.hold = false
		"full":
			if s.engine:
				s.power = 1
				s.hover = false
				s.hold = false
		"pfd", "map", "sys":
			s.pages[1] = ["pfd", "map", "sys"].find(k)
		"lampTest":
			s.lampTime = s.time + 1.25
		"test":
			if s.live:
				s.test = s.time + 2.6
			else:
				say("BUS OFF")
		"ack":
			confirmAlert()
		"warnAck":
			confirmAlert(2)
		"cautAck":
			confirmAlert(1)
		"service":
			startService()
		"refuel":
			if s.ground and s.v < .1:
				s.fuel = 100
				say("TANKS FULL")
			else:
				say("STOP ON DECK FIRST")
		"quality":
			adjust(k, 1)
		_:
			var value: Variant = s.get(k)
			if value is bool:
				s.set(k, not value)

func engineSpeed() -> float:
	return s.rpm * (.57 + .43 * s.thrust)

func slew(value: float, goal: float, rate: float, dt: float) -> float:
	return value + clampf(goal - value, -rate * dt, rate * dt)

func damp(value: float, goal: float, k: float, dt: float) -> float:
	return Lib.mix(value, goal, 1 - exp(-dt * k))

func input(a: String, b: String) -> int:
	return int(bool(keys.get(a, false))) - int(bool(keys.get(b, false)))

func systemsTick(dt: float) -> void:
	wearTick(dt)
	if s.hover and maxVector() < 90:
		s.hover = false
		clearLock()
	if s.quick:
		s.quickTime += dt
		if s.phase < startupSteps.size():
			var next: Array = startupSteps[s.phase]
			if s.quickTime >= next[0]:
				s.set(next[1], next[1] != "light" or s.lightMode != 0)
				s.phase += 1
		elif not s.engine and s.auxRPM >= .99 and s.boot >= 2.6 and s.canopy == 0:
			startup()
		if s.engine and s.rpm >= .99:
			s.aux = false
			s.quick = false
			say("c0detnr   /   ENGINE STABLE")
	s.canopy = slew(s.canopy, float(s.open), .318, dt)
	s.live = powered() and s.bus
	s.boot = minf(3, s.boot + dt) if s.live and s.avionics else 0.0
	if not s.live or s.fuel == 0:
		s.aux = false
		if s.engine:
			shutdown()
	s.auxRPM = slew(s.auxRPM, float(s.aux), .39 if s.aux else .34, dt)
	s.rpm = slew(s.rpm, float(s.engine), .219 if s.engine else .134, dt)
	s.watts = 0
	if powered():
		s.watts = 40
		if s.live:
			s.watts += (110 + 220 * int(s.avionics) + 135 * int(s.display and s.avionics) * s.brightness
				+ 72 * int(s.vent) + 96 * int(s.demist) + 90 * int(s.landing) + 48 * int(s.light)
				+ 38 * int(s.nav) + 60 * int(s.hud) + 27 * int(s.strobe) + 350 * int(s.aux and s.auxRPM < .96))
	s.charge = clampf(s.charge + dt * ((1550 if s.live and (s.rpm > .94 or s.auxRPM > .96) else 0) - s.watts) / 7800, 0, 100)
	s.cabinTemp = damp(s.cabinTemp, 29 if s.open else (21 if s.live and s.vent else 32), .07, dt)
	s.fog = damp(s.fog, .14 if not s.open and (not s.vent or not s.live) and not (s.demist and s.live) else 0.0, .55 if s.demist else .085, dt)
	s.gear = slew(s.gear, float(s.down), .41 * (1 - .79 * s.health.gear), dt)
	s.actuator = slew(s.actuator, vectorTarget() / 90.0, .165 * (1 - .67 * s.health.vector), dt)
	s.vector = s.actuator
	s.door = Lib.smooth(Lib.clamp01(s.actuator * 2.35))
	s.fan = damp(s.fan, engineSpeed() * s.door, 3, dt)
	if s.fan < 1e-5:
		s.fan = 0
	s.temp = damp(s.temp, 21 + 340 * s.rpm + 385 * s.thrust + 17 * s.auxRPM + 165 * s.health.heat, .69 if s.engine else .116, dt)
	s.flow = (.009 + .059 * s.thrust) * s.rpm + .0021 * s.auxRPM
	s.fuel = maxf(0, s.fuel - dt * fuelBurn())
	if s.fuel == 0:
		s.aux = false
		shutdown()

func attitude() -> void:
	# Match Three.js Euler extraction, including its YXZ singularity threshold.
	var q: State.Quat64 = s.orientation64
	var xy: float = 2 * q.x * q.y
	var xz: float = 2 * q.x * q.z
	var yz: float = 2 * q.y * q.z
	var wx: float = 2 * q.w * q.x
	var wy: float = 2 * q.w * q.y
	var wz: float = 2 * q.w * q.z
	var xx: float = 2 * q.x * q.x
	var yy: float = 2 * q.y * q.y
	var zz: float = 2 * q.z * q.z
	var m23: float = yz - wx
	s.pitch = asin(-clampf(m23, -1, 1))
	if absf(m23) < .9999999:
		s.heading = -atan2(xz + wy, 1 - (xx + yy))
		s.bank = -atan2(xy + wz, 1 - (xx + zz))
	else:
		s.heading = -atan2(wy - xz, 1 - (yy + zz))
		s.bank = 0

func windAt(out: State.Vec64, x: float, y: float, z: float, t: float) -> void:
	var scale: float = float(s.windOn) * Lib.clamp01((y - deck) / 44)
	out.setComponents(2.6 + 1.8 * sin(t * .38 + z * .004),
		.54 * sin(t * .93 + x * .018) + .19 * sin(t * 4.12 + z * .054) + .08 * sin(t * 7.2),
		1.35 * cos(t * .302)).multiplyScalar(scale)

func simulate(dt: float) -> void:
	if s.crash:
		return
	s.time += dt
	systemsTick(dt)
	s.flaps = slew(s.flaps, s.flap / 3.0, .55 * (1 - .6 * s.health.hyd), dt)
	s.spoiler = slew(s.spoiler, float(s.airbrake), 1.33, dt)
	s.settle = minf(1, s.settle + dt * 1.25) if s.hover or s.hold else 0.0
	var throttleInput: int = input("KeyW", "KeyS")
	if s.hover and s.engine:
		if throttleInput:
			var holdRate: float = hoverRates.fineVertical if fineHold() else hoverRates.vertical
			s.holdAlt = clampf(s.holdAlt + throttleInput * dt * holdRate, s.y - 5.8, s.y + 5.8)
	elif throttleInput and s.engine:
		s.power = Lib.clamp01(s.power + throttleInput * dt * (.226 if s.vtol else .412))
		s.hover = false
		if s.vtol:
			s.hold = false
	s.thrust = damp(s.thrust, s.rpm * s.rpm * s.power * (1 - .52 * s.health.engine), 2.12 if s.power > s.thrust else 3.32, dt)

	var mass: float = .89 + .11 * s.fuel / 100
	var rho: float = exp(-maxf(0, s.y) / 9400)
	var t: float = s.time
	var vel: State.Vec64 = s.velocity64
	var q: State.Quat64 = s.orientation64
	windAt(s.wind64, s.x, s.y, s.z, t)
	rel.copy(vel).sub(s.wind64)
	s.v = rel.length()
	s.mach = s.v / sqrt(1.4 * 287.05 * (288.15 - .0065 * clampf(s.y, 0, 11000)))
	if s.mach < .97:
		s.sonicReady = true
	if s.sonicReady and s.mach >= 1 and not s.ground:
		s.sonicAt = s.time
		s.sonicReady = false
	local.copy(rel).applyQuaternion(tmpQ.copy(q).invert())
	var speed: float = maxf(0, -local.z)
	var airspeed: float = Lib.hypot(speed, local.y)
	s.alpha = atan2(-local.y, maxf(2, speed))
	s.slip = atan2(local.x, maxf(4, speed))
	var f: float = s.vector
	var tilt: float = f * PI / 2
	var liftMix: float = sin(tilt)
	var wingSpeed: float = Lib.clamp01((speed - 15) / 35)
	var vt: float = liftMix * (1 - .74 * wingSpeed)
	var throttle: float = s.thrust
	var locked: bool = s.brake and s.ground
	var dynamic: float = .00337 * rho * airspeed * airspeed / mass
	var pitch: float = clampf(s.stickY + input("ArrowDown", "ArrowUp") + s.trim, -1, 1)
	var roll: float = clampf(s.stickX + input("ArrowRight", "ArrowLeft"), -1, 1)
	s.rollInput = damp(s.rollInput, roll * (.055 if fineHold() else .18) if s.hover else roll, 7, dt)
	s.pitchInput = damp(s.pitchInput, pitch * (.05 if fineHold() else .19) if s.hover else pitch, 7, dt)
	s.yawInput = damp(s.yawInput, input("KeyD", "KeyA"), 6, dt)
	var pitchDemand: float = s.pitchInput
	var rollDemand: float = s.rollInput
	var clBase: float = .414 + .347 * s.flaps
	var clSlope: float = 5.34
	var required: float = clampf((G * (1 - liftMix) / maxf(.1, dynamic * maxf(.48, cos(s.bank))) - clBase) / clSlope, -.093, .225)
	var trimAngle: float = required * wingSpeed * cos(s.bank)
	var flyPath: float = atan2(vel.y, maxf(5, Lib.hypot(vel.x, vel.z)))
	var lowSpeed: float = Lib.clamp01((speed - 8) / 30)
	var pitchRate: float
	var bankRate: float
	var yawRate: float
	if s.ground:
		var auto: bool = s.assist and s.takeoff and throttle > .71
		var rotation: float = lowSpeed * (.202 if auto else 0.0) * Lib.clamp01((speed - 32) / 10) * (1 - f)
		rotation += maxf(0, pitchDemand) * .223 * lowSpeed
		pitchRate = (clampf(rotation, 0, .221) - s.pitch) * 6
		bankRate = -s.bank * 7
		yawRate = s.yawInput * .465 * Lib.clamp01(speed / 3) * Lib.clamp01(1 - speed / 66)
	else:
		var coord: float = clampf(G * tan(clampf(s.bank, -1.27, 1.27)) / maxf(25, speed), -.69, .69)
		var bankGoal: float = rollDemand * Lib.mix(1.28, .348, vt)
		if s.hold and not s.hover and absf(pitch - s.trim) > .12:
			s.hold = false
		var stickPitch: float = pitchDemand - s.trim
		var pathGoal: float = clampf((s.holdAlt - s.y) * .007, -.217, .217) if s.hold else s.trim * .608 + s.autoClimb
		var goal: float = trimAngle + pathGoal + clampf((pathGoal - flyPath) * .27, -.066, .066)
		if speed < 46 and f < .6:
			goal = minf(goal, flyPath + .21)
		var assisted: bool = s.assist or s.hold or s.hover
		var aid: float = Lib.smooth(Lib.clamp01((1.22 - absf(s.bank)) / .17)) if assisted else 0.0
		var path: float = clampf((goal - s.pitch) * 2.53, -.89, .89) * (1 - Lib.clamp01(absf(stickPitch) / .2))
		var lean: float = clampf((pitchDemand * .256 - s.pitch) * 2.53, -.89, .89)
		var track: float = Lib.mix(path, lean, vt) * aid
		var turn: float = coord * lowSpeed * (1 - vt) * aid
		var limit: float = Lib.clamp01((.27 - s.alpha * signf(stickPitch)) / .09) if assisted else 1.0
		var pull: float = (stickPitch * limit if assisted else pitchDemand) * Lib.mix(1.06 * lowSpeed, .73, vt) * (1 - vt * aid)
		pitchRate = pull + track + turn * sin(s.bank)
		bankRate = clampf((bankGoal - s.bank) * 2.8, -2.2, 2.2) if assisted and (s.level or s.hover or s.hold) else rollDemand * Lib.mix(2.56 * lowSpeed, .78, vt)
		var weathercock: float = G * sin(s.bank) * cos(s.pitch) / maxf(25, speed) * lowSpeed * (1 - vt)
		yawRate = weathercock + s.yawInput * Lib.mix(.35, .77, vt) + clampf(s.slip * 1.41, -.47, .47) * lowSpeed
		if s.hover:
			yawRate = s.yawInput * .77 - track * sin(s.bank)
		if not assisted and s.damper and vt < .5:
			pitchRate += clampf((trimAngle - s.alpha) * .9, -.42, .42)
	s.autoClimb *= exp(-dt * .62)
	var rate: State.Vec64 = s.rates64
	var ix: float = 3.1 * mass
	var iy: float = 3.65 * mass
	var iz: float = 1.46 * mass
	var authority: float = (1.0 if s.ground or s.damper or s.hover else .56) * (1 - .64 * s.health.hyd)
	bankRate += s.flaps * s.health.flap * .39
	var momentum: State.Vec64 = s.momentum64.setComponents(ix * rate.x, iy * rate.y, iz * rate.z)
	omega.crossVectors(rate, momentum)
	rate.x += dt * (5.95 * (pitchRate - rate.x) * authority - omega.x / ix)
	rate.y += dt * (5 * (-yawRate - rate.y) * authority - omega.y / iy)
	rate.z += dt * (6.7 * (-bankRate - rate.z) * authority - omega.z / iz)
	var r: float = rate.length()
	if r > 1e-7:
		q.multiply(tmpQ.setFromAxisAngle(omega.copy(rate).normalize(), r * dt)).normalize()
	attitude()
	forward.setComponents(0, 0, -1).applyQuaternion(q)
	upAxis.setComponents(0, 1, 0).applyQuaternion(q)
	rightAxis.setComponents(1, 0, 0).applyQuaternion(q)
	var absA: float = absf(s.alpha)
	var breakaway: float = Lib.clamp01((absA - .273 - .036 * s.flaps) / .345)
	var cl: float = clampf(clBase + clSlope * s.alpha, -1.36, 1.89 + .24 * s.flaps) * (1 - .83 * breakaway)
	var cd: float = .049 + .066 * cl * cl + .041 * s.gear + .077 * s.flaps + .32 * s.spoiler + .21 * f + .55 * breakaway
	var wing: float = Lib.clamp01(speed / 14)
	var groundBoost: float = 1 + .069 * Lib.clamp01(1 - (s.y - s.floor) / 4)
	var lift: float = dynamic * cl * wing * groundBoost * (1 - s.health.flap * s.flaps * .17)
	var drag: float = .00337 * rho * s.v * cd / mass
	liftDir.crossVectors(rightAxis, rel).normalize()
	var jet: float = 18.87 * throttle * pow(rho, .54) / mass
	var vertical: float = throttle * 19.62 * liftMix * pow(rho, .43) / mass
	acc.copy(rel).multiplyScalar(-drag).addScaledVector(liftDir, lift) \
		.addScaledVector(forward, jet * cos(tilt)).addScaledVector(upAxis, vertical) \
		.addScaledVector(rightAxis, -local.x * (.029 * speed + .05))
	if f > .001 and not s.ground and (s.assist or s.hold or s.hover):
		var fore: float = vel.dot(forward)
		var side: float = vel.dot(rightAxis)
		var assist: float = liftMix * throttle * 2
		if s.hover:
			var x: float = acc.x
			var z: float = acc.z
			translateHold(roll, pitch)
			acc.x = Lib.mix(x, acc.x, s.settle)
			acc.z = Lib.mix(z, acc.z, s.settle)
		else:
			acc.addScaledVector(forward, clampf(-fore * .228, -6.4, 6.4) * assist)
			acc.addScaledVector(rightAxis, clampf(-side * .287, -5, 5) * assist)
		if (s.hover or s.hold) and s.engine:
			var command: float = (clampf((s.holdAlt - s.y) * 3.6 - vel.y * 3.8, -9, 9) if s.hover
				else clampf((s.holdAlt - s.y) * 1.77 - vel.y * 2.57, -7.5, 7.5))
			acc.y += clampf(command + G - acc.y, -maxf(vertical, 4), 9.5) * f * s.settle
		else:
			acc.y -= clampf(vel.y * .525, -8, 8) * liftMix
	s.load = Lib.mix(s.load, acc.dot(upAxis) / G, 1 - exp(-dt * 5))
	acc.y -= G
	s.stall = not s.ground and f < .51 and s.airTime > .66 and (breakaway > .1 or speed < 31)
	if s.ground:
		var sn: float = sin(s.heading)
		var cs: float = cos(s.heading)
		var sideways: float = vel.x * cs + vel.z * sn
		var travel: float = vel.x * sn - vel.z * cs
		var friction: float = minf(absf(travel) / dt, 16.8 if keys.get("Space", false) or s.brake else .32)
		acc.x -= sn * signf(travel) * friction + cs * sideways * 10
		acc.z += cs * signf(travel) * friction - sn * sideways * 10
		if locked and absf(travel) < .28:
			vel.setComponents(0, 0, 0)
			acc.setComponents(0, 0, 0)
		if acc.y < .01 or locked:
			acc.y = minf(0, acc.y)
	vel.addScaledVector(acc, dt)
	s.travel = vel.dot(forward)
	s.drift = vel.dot(rightAxis)
	s.x += vel.x * dt
	s.z += vel.z * dt
	if s.route.size() > 1 and Lib.hypot(s.route[0].x - s.x, s.route[0].z - s.z) < 250:
		s.route.pop_front()
		say("NAV  /  " + s.route[0].name)
	var i: int = surface(s.x, s.z)
	var groundV5: Dictionary = contact(s.x, s.z, s.y) if i < 0 else {}
	s.floor = groundV5.y if i < 0 else deck
	if i < 0 and s.y < s.floor - .2:
		s.crash = groundV5.reason
		return
	if i >= 0 and s.y < deck - .20:
		s.crash = "Deck edge impact"
		return
	if i >= 0:
		var dx: float = s.x - Ford.ships[i][0]
		var dz: float = s.z - Ford.ships[i][1]
		var hit: String = Ford.hit(dx, dz, s.y - deck) if i == 0 else (
			"Tower impact" if absf(dx - 23) < 10 and absf(dz + 15) < 21 and s.y < deck + 23 else "")
		if not hit.is_empty():
			s.crash = hit
			return
	s.y += vel.y * dt
	if s.y <= s.floor:
		if i < 0 and (not groundV5.get("landable", false) or (not s.ground and groundV5.get("pad", false) and s.v > 9)):
			s.crash = groundV5.reason
		elif not s.ground and s.airTime > .14:
			if s.gear < .98:
				s.crash = "Gear up on landing"
			elif vel.y < -6.1 or absf(s.bank) > .298 or absf(s.pitch) > .37 or s.v > 79 or absf(s.drift) > 12:
				s.crash = "Hard landing"
			else:
				s.touchSpeed = maxf(0, -vel.y)
				s.impact = s.touchSpeed
				impactDamage(s.touchSpeed)
				s.springV = .83 * s.touchSpeed
				s.landings += 1
				s.power = 0
				s.brake = s.brake or s.parkAuto
				s.hold = false
				s.hover = false
				s.autoClimb = 0
				var destination: String = groundV5.get("name", "") if i < 0 else names[i]
				say("%s • Landing %d   /   %.1f m/s" % [destination, s.landings, s.impact])
		s.y = s.floor
		vel.y = 0
		s.ground = true
		s.airTime = 0
		s.load = 1
	else:
		if s.ground and s.assist and s.takeoff and f < .15 and speed > 30:
			s.autoClimb = .104
		s.ground = false
		s.airTime += dt
	s.wheelSpeed = damp(s.wheelSpeed, s.travel if s.ground else 0.0, 25.0 if s.ground else (4.0 if s.gear < .91 else .5), dt)
	s.springV += dt * (190 * ((.043 if s.ground else 0.0) - s.compression) - 17 * s.springV)
	s.compression = clampf(s.compression + s.springV * dt, 0, .19)
	if (s.compression == 0 and s.springV < 0) or (s.compression == .19 and s.springV > 0):
		s.springV = 0
	s.impact *= exp(-dt * 4)
	s.vy = vel.y
	s.headG = damp(s.headG, clampf(s.load - 1, -2.5, 5), 8, dt)
	s.headSide = damp(s.headSide, clampf(-rate.z * .007 + s.slip * .018, -.022, .022), 10, dt)
	evaluateAlerts()
