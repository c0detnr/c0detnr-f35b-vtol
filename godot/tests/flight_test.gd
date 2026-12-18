extends SceneTree

const State = preload("res://src/core/state.gd")
const KeyTable = preload("res://src/core/keys.gd")
const SWITCHES: Array[String] = ["assist", "level", "damper", "takeoff", "hover", "hold", "guide", "parkAuto"]
const NORMAL: Dictionary = {
	"start": "deck", "time": "DAY", "weapon": 0, "fuel": 100.0, "freeFuel": false, "flag": "tr",
	"assists": {"assist": false, "level": false, "damper": false, "takeoff": false, "guide": false, "parkAuto": false},
	"failures": "OFF",
}

var sim: Node
var flight: Node
var stores: Node
var s: State
var failures: int = 0

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	await process_frame
	sim = root.get_node("Sim")
	flight = root.get_node("Flight")
	stores = root.get_node("Stores")
	sim.contactProvider = func(_x: float, _z: float, _alt: float) -> Dictionary:
		return {"y": 0.0, "landable": false, "pad": false, "name": "", "reason": "Water impact"}
	testConfig()
	testSettingsAndPerf()
	testWeatherConfig()
	testStarts()
	testAirfields()
	testControls()
	testSystems()
	testTransition()
	check(KeyTable.keyTable.size() == 49 and KeyTable.bindings["Shift+KeyG"] == "service", "reference key table")
	var frame: Node = root.get_node("Frame")
	frame.update(4096, 0)
	check(frame.ox == 0, "floating origin holds inside threshold")
	frame.update(4097, -5000)
	check(frame.ox == 4096 and frame.oz == -5120 and frame.at(4097, 15, -5000) == Vector3(1, 15, 120), "floating origin shift")
	print("Flight and configuration checks: %d failures" % failures)
	quit(1 if failures else 0)

func check(ok: bool, description: String) -> void:
	if not ok:
		failures += 1
		printerr(description)

func launch(config: Variant = null) -> void:
	flight.startFlight(config)
	s = sim.s

func fly(seconds: float, pilot: Callable = Callable()) -> void:
	for i: int in roundi(seconds * 120):
		if s.crash:
			break
		if i % 12 == 0 and pilot.is_valid():
			pilot.call()
		sim.simulate(1.0 / 120.0)

func unassisted() -> bool:
	return SWITCHES.all(func(key: String) -> bool: return not s.get(key))

func testConfig() -> void:
	check(flight.flight == NORMAL, "default config")
	s = sim.s
	check(s.ground and not s.bat and not s.engine and s.open and s.fuel == 100 and not s.freeFuel and unassisted(), "cold, unassisted first load")
	for bad: Variant in [null, 7, "x", [], {}]:
		check(flight.flightConfig(bad) == NORMAL, "invalid whole config: %s" % str(bad))
	var badValues: Dictionary = {
		"start": ["moon", 1, null], "time": ["RAIN", "day", {}], "weapon": [9, -1, "2", 1.5, null],
		"fuel": [24, 101, NAN, "full", null, 1e9], "freeFuel": [1, "yes"], "flag": ["xx", 3, "__proto__"],
		"assists": [null, "all", {"assist": 1, "wings": true}], "failures": ["Often", 2],
	}
	for key: String in badValues:
		for bad: Variant in badValues[key]:
			var input: Dictionary = {"start": "bay", "fuel": 55.0}
			var want: Dictionary = NORMAL.duplicate()
			want.merge(input, true)
			input[key] = bad
			want[key] = NORMAL[key]
			check(flight.flightConfig(input) == want, "invalid field %s: %s" % [key, str(bad)])
	check(flight.flightConfig({"fuel": 25}).fuel == 25 and flight.flightConfig({"fuel": "40"}).fuel == 40, "fuel conversion")
	var config: Dictionary = {
		"start": "port", "time": "NIGHT", "weapon": 3, "fuel": 40.0, "freeFuel": false,
		"flag": "jp", "assists": {"assist": true, "level": true, "damper": true, "takeoff": false, "guide": true, "parkAuto": true},
		"failures": "HIGH",
	}
	for i: int in range(2):
		launch(config if i == 0 else null)
		check(flight.flight == config and stores.current.name == "AIM-9X" and stores.tailFlag == "jp", "flight configuration survives restart")
		check(s.vtol and not s.ground and s.engine and s.fuel == 40 and s.failures == "HIGH", "flight configuration applied to s")
		for key: String in config.assists:
			check(s.get(key) == config.assists[key], "assist applied: " + key)
		sim.action("assist")
		sim.action("store:1")
		fly(5)
	launch({})
	check(flight.flight == NORMAL and unassisted() and stores.mode == 0, "new flight clears previous choices")
	for freeFuel: bool in [false, true]:
		launch({"start": "high", "fuel": 30, "freeFuel": freeFuel})
		fly(30)
		check(s.fuel == 30 if freeFuel else s.fuel < 29.5, "fuel burns only when limited")

func testSettingsAndPerf() -> void:
	var cfg: Node = root.get_node("Cfg")
	var previous: ConfigFile = cfg.settings
	cfg.settings = ConfigFile.new()
	cfg.settings.set_value("config", "startHour", 24)
	cfg.settings.set_value("config", "cameraShake", false)
	cfg.settings.set_value("settings", "quality", 3)
	cfg.settings.set_value("settings", "fov", 1000)
	cfg.settings.set_value("settings", "vol", "off")
	cfg.settings.set_value("settings", "exterior", false)
	var sample: State = State.new()
	cfg.loadSettings(sample)
	check(cfg.value("startHour") == 12 and not sample.motion and sample.vol, "settings type and bounds")
	check(sample.autoQuality and sample.quality == 1 and sample.fov == 88 and sample.instruments == 1, "settings apply game limits")
	cfg.settings.set_value("flight", "draft", {"start":"high", "flag":"missing"})
	check(cfg.flightDraft().start == "high" and cfg.flightDraft().flag == "tr", "draft validated when loaded")
	cfg.settings = previous
	launch({})
	var perf: Node = root.get_node("Perf")
	perf.dev = true
	perf.reset()
	s.autoQuality = true
	for i: int in range(4 * 40):
		perf.begin(20.0)
	check(perf.level == 4 and perf.scale == .88 and perf.qualityName() == "AUTO", "AUTO quality reduces rendering costs")
	perf.benchmark()
	for i: int in range(600):
		perf.begin(11.0)
	perf.begin(65.0)
	perf.end()
	perf.sample()
	var overlay: Dictionary = perf.overlayData()
	check(perf.level < 4 and overlay.test.time >= 5000 and overlay.stalls.size() == 1 and overlay.low > 0, "performance benchmark and recovery")
	perf.dev = false
	perf.reset()

func testWeatherConfig() -> void:
	var weather: Node = root.get_node("Weather")
	if not weather.has_method(&"begin") or not weather.has_method(&"tick") or not weather.has_method(&"command"):
		print("Weather configuration integration pending Weather autoload")
		return
	for entry: Array in [["DAY", 600, 0.0], ["NIGHT", 600, 1.0], ["AUTO", 0, 0.0], ["AUTO", 150, 1.0], ["AUTO", 300, 0.0]]:
		launch({"time": entry[0]})
		var dry: bool = true
		for second: int in entry[1]:
			weather.call(&"tick", 1.0)
			dry = dry and not weather.get("rain") and not weather.get("wet")
		check(dry and weather.get("dark") == entry[2], "sky timing %s %d" % [entry[0], entry[1]])
	weather.call(&"command", "RAIN")
	weather.call(&"tick", 2.0)
	launch()
	check(weather.get("rain"), "restart retains rain")
	launch({})
	check(not weather.get("rain") and not weather.get("wet"), "new flight resets rain")

func testStarts() -> void:
	check(flight.flightStarts.size() == 14 and flight.flightStarts[0].id == "deck", "14 start briefings")
	var kinds: Dictionary = {"COLD START": 0, "HOVER": 0, "AIR": 0}
	var altitude: RegEx = RegEx.create_from_string("([\\d,]+) ft")
	var speed: RegEx = RegEx.create_from_string("(\\d+) kt")
	var course: RegEx = RegEx.create_from_string("heading (\\d+)")
	for f: Dictionary in flight.flightStarts:
		sim.s.floodLevel = 0.8
		var panel: float = sim.s.panelLevel
		launch({"start": f.id})
		check(s.floodLevel == 0.0 and s.panelLevel == panel, "new flight lighting " + f.id)
		sim.adjust("floodLevel", 1)
		check(s.floodLevel > 0 and s.panelLevel == panel, "independent Flood control " + f.id)
		check(unassisted() and not f.situation.is_empty() and not f.position.is_empty() and not f.task.is_empty(), "briefing " + f.id)
		var kind: String = "COLD START" if s.ground else ("HOVER" if s.vtol else "AIR")
		check(kind == f.kind and flight.flightPlan() == f, "plan " + f.id)
		kinds[kind] += 1
		check(absi(altitude.search(f.position).get_string(1).replace(",", "").to_int() - sim.feet()) < 2, "height " + f.id)
		var m: RegExMatch = speed.search(f.position)
		if m:
			check(absi(m.get_string(1).to_int() - sim.knots()) < 2, "speed " + f.id)
		m = course.search(f.position)
		if m:
			check(m.get_string(1).to_int() == sim.heading(), "course " + f.id)
		var y: float = s.y
		fly(4 if s.vtol else (14 if f.id == "rift" else 8))
		check(not s.crash and absf(s.y - y) < (2.0 if s.vtol else 12.0) and absf(s.bank) < .1, "hands-off " + f.id)
		if f.id == "deck":
			sim.action("quick")
			fly(11)
			sim.action("brake")
			sim.keys = {"KeyW": true}
			fly(12, func() -> void:
				if s.v > 75:
					steer(.1, 0))
			sim.keys = {}
			check(not s.crash and not s.ground and s.y > 27, "manual deck takeoff")
			sim.action("down")
			fly(15, trackAltitude.bind(250))
			check(not s.crash and s.gear == 0 and absf(s.y - 250) < 40, "deck climb and gear")
		elif s.vtol:
			var balance: float = s.power
			fly(25, func() -> void:
				var power: float = balance + .06 * (clampf((y + 12 - s.y) * .3, -2, 2) - s.vy)
				sim.keys = {"KeyW": s.power < power - .02, "KeyS": s.power > power + .02}
				s.stickY = clampf((clampf(s.travel * .04, -.12, .12) - s.pitch) * 1.2, -.3, .3)
				s.stickX = clampf((clampf(-s.drift * .04, -.12, .12) - s.bank) * 1.2, -.3, .3))
			check(not s.crash and absf(s.y - y - 12) < 3 and Vector2(s.velocity.x, s.velocity.z).length() < 2, "manual hover climb " + f.id)
		else:
			var top: float = y + 900
			s.power = .9
			fly(22, trackAltitude.bind(top))
			s.power = .45
			check(not s.crash and absf(s.y - top) < 100, "manual climb " + f.id)
			for side: int in [1, -1]:
				var heading: float = s.heading
				fly(8, func() -> void: steer(clampf((top - s.y) * .001, -.15, .35), side * .6))
				check((s.heading - heading) * side > .08, "manual turns " + f.id)
			fly(6, trackAltitude.bind(top))
			check(not s.crash and not s.stall and absf(s.bank) < .1 and absf(s.y - top) < 100, "manual level-off " + f.id)
		check(unassisted(), "pilot flew unassisted " + f.id)
	check(kinds == {"COLD START": 1, "HOVER": 3, "AIR": 10}, "start types")
	for fuel: int in [25, 100]:
		for id: String in ["road", "high", "port", "approach"]:
			launch({"start": id, "fuel": fuel})
			var y: float = s.y
			fly(4)
			check(not s.crash and absf(s.y - y) < 12, "balanced start %s %d" % [id, fuel])
	launch({"start": "high", "freeFuel": true})
	check(flight.flightReport()[1][1] == "34,779 ft" and flight.flightReport()[3][1] == "Unlimited", "flight report")

func rollTo(deg: float) -> void:
	fly(4, func() -> void: s.stickX = clampf((deg_to_rad(deg) - s.bank) * .5, -.6, .6))

func rotation(assist: bool, deg: float, key: String, stick: bool) -> Quaternion:
	launch({"start": "high", "assists": {"assist": assist}})
	s.windOn = false
	s.orientation64.multiply(State.Quat64.new().setFromAxisAngle(State.Vec64.new().setComponents(0, 0, 1), -deg_to_rad(deg)))
	sim.attitude()
	var before: Quaternion = s.orientation.inverse()
	sim.keys = {key: stick}
	fly(.4)
	return before * s.orientation

func testAirfields() -> void:
	launch({"start": "runway", "time": "NIGHT"})
	var geo := root.get_node("Geo")
	sim.action("prev")
	var east: Dictionary = sim.target()
	check(east.id == "city/1/0" and east.d > 32000, "distant field beyond NAV range")
	sim.action("target")
	check(sim.target().id == "ship:0", "cycle back to Ford")
	s.z -= 500.0
	sim.action("near")
	check(sim.target().id == "city/0/0", "nearest destination on final approach")
	for field: Dictionary in geo.airfields:
		sim.action(field.id)
		check(sim.target().id == field.id, "NAV selection " + field.name)
		for signum: int in [-1, 1]:
			for axis: Vector2 in [Vector2.RIGHT, Vector2.DOWN]:
				var half_size: float = (geo.RUNWAY_WIDTH if axis.x else geo.RUNWAY_LENGTH) / 2.0
				for margin: float in [-0.5, 0.5]:
					var delta := axis * signum * (half_size + margin)
					var hit: Dictionary = geo.contact(field.x + delta.x, field.z + delta.y)
					var runway: bool = hit.get("landable", false) and hit.name == field.name + " RWY" and is_equal_approx(hit.y, field.y)
					check(runway == (margin < 0), "runway boundary " + field.name + str(delta))
		s.x = field.x
		s.z = field.z
		check(sim.target().d == 0.0 and geo.contact(s.x, s.z).landable, "NAV runway centre")
	sim.action("ship:2")
	check(sim.target().id == "ship:2", "ship marker after airfield selection")

func testControls() -> void:
	launch({})
	sim.action("quick")
	fly(11)
	check(s.engine and s.rpm == 1 and unassisted(), "quick start keeps assists off")
	launch({"start": "road"})
	sim.action("hold")
	check(s.hold, "altitude hold toggles")
	launch({"start": "roof"})
	sim.action("hover")
	check(s.hover, "hover hold toggles")
	launch({"start": "roof"})
	check(unassisted(), "new flight clears holds")
	for assist: bool in [false, true]:
		for deg: int in [90, -90]:
			launch({"start": "high", "assists": {"assist": assist}})
			s.windOn = false
			rollTo(deg)
			s.stickX = 0
			check(absf(rad_to_deg(s.bank) - deg) < 12, "bank at %d degrees" % deg)
			var before: Vector3 = s.orientation * Vector3.FORWARD
			var lift: Vector3 = s.orientation * Vector3.UP
			sim.keys = {"ArrowDown": true}
			fly(.8)
			var nose: Vector3 = s.orientation * Vector3.FORWARD
			var moved: Vector3 = nose - before
			check(moved.dot(lift) > .3 and moved.y < .1 and signf(deg) * atan2(nose.x, -nose.z) > .25, "banked pull follows body axis")
		for deg: int in [0, 45, 100, 135, 180, -45, -120]:
			for control: Array in [["ArrowDown", 0, 1], ["ArrowUp", 0, -1], ["ArrowRight", 2, -1], ["KeyD", 1, -1]]:
				var change: Quaternion = rotation(assist, deg, control[0], false).inverse() * rotation(assist, deg, control[0], true)
				var components: Array[float] = [change.x, change.y, change.z]
				var axis: int = control[1]
				var ok: bool = components[axis] * control[2] > .01
				for other: int in 3:
					if other != axis:
						ok = ok and absf(components[other]) < absf(components[axis]) * .35
				check(ok, "body axis %s %d %s" % [str(assist), deg, control[0]])
	for deg: int in [30, -45, 55, 80]:
		launch({"start": "high", "assists": {"assist": true}})
		s.windOn = false
		s.power = .8
		rollTo(deg)
		var y: float = s.y
		var heading: float = s.heading
		fly(12, func() -> void: s.stickX = clampf((deg_to_rad(deg) - s.bank) * 2, -.4, .4))
		var turned: float = absf(wrapf(s.heading - heading, -PI, PI))
		check(not s.crash and (y - s.y > 100 if deg == 80 else absf(y - s.y) < 25 and turned > .15), "coordination at %d degrees" % deg)

func testSystems() -> void:
	launch({})
	check(sim.step()[0] == "open" and sim.step()[1] == "SHIFT + 2    /    CANOPY", "cold startup checklist")
	sim.action("engine")
	check(not s.engine and sim.msg == "START INHIBIT  /  Canopy locked", "checklist inhibits engine")
	sim.action("quick")
	fly(11)
	check(s.engine and sim.step()[0] == "brake", "quick start completes checklist")
	s.fuel = 10
	sim.evaluateAlerts()
	var caution: Dictionary = sim.nextAlarm()
	sim.action("cautAck")
	check(s.ack == "LOW FUEL" and caution.ack, "caution acknowledgment")
	s.fuel = 4
	sim.evaluateAlerts()
	var warning: Dictionary = sim.nextAlarm()
	check(warning.level == 2 and not warning.ack and warning.serial > caution.serial, "escalation has its own acknowledgment")
	s.fuel = 100
	sim.evaluateAlerts()
	check(sim.caution().is_empty() and s.health.history[0].msg == "CLR  LOW FUEL", "alert clearance journals")
	s.health.heat = .88
	s.power = 1
	fly(5)
	check(s.health.engine >= .05 and sim.caution() == "ENG OVERHEAT", "thermal wear limits thrust and alerts")
	s.power = 0
	sim.action("service")
	check(s.health.service == 8, "parked aircraft can request service")
	sim.action("brake")
	fly(.1)
	check(s.health.service == 0 and s.health.history.any(func(item: Dictionary) -> bool: return item.msg == "SERVICE ABORT"), "service aborts when brake releases")
	sim.action("checklistPage")
	sim.action("timer")
	fly(1.5)
	sim.action("timer")
	check(s.pages[0] == 6 and sim.elapsedText() == "00:01", "checklist page and timer commands")

func steer(climb: float, bank: float) -> void:
	s.stickY = clampf((climb - atan2(s.vy, maxf(20, s.v))) * .8, -.25, .25)
	s.stickX = clampf((bank - s.bank) * .7, -.3, .3)

func trackAltitude(y: float) -> void:
	steer(clampf((y - s.y) * .001, -.15, .35), 0)

func testTransition() -> void:
	for assist: bool in [false, true]:
		for hold: bool in [false, true]:
			launch({"start": "roof", "assists": {"assist": assist}})
			s.windOn = false
			s.y += 150
			if hold:
				sim.action("hover")
			fly(1)
			var y: float = s.y
			var tracking: Dictionary = {"low": y, "jolt": 0.0, "velocity": s.velocity, "previous": Vector3.ZERO}
			var smoothly: Callable = func(seconds: float, pilot: Callable = Callable()) -> void:
				for i: int in roundi(seconds * 120):
					if s.crash:
						return
					if i % 12 == 0 and pilot.is_valid():
						pilot.call()
					sim.simulate(1.0 / 120.0)
					var acceleration: Vector3 = (s.velocity - tracking.velocity) * 120
					tracking.jolt = maxf(tracking.jolt, acceleration.distance_to(tracking.previous))
					tracking.previous = acceleration
					tracking.velocity = s.velocity
					tracking.low = minf(tracking.low, s.y)
			sim.action("vtol")
			sim.keys = {"KeyW": true}
			smoothly.call(3.0)
			sim.keys = {}
			smoothly.call(12.0, trackAltitude.bind(y + 60))
			check(not s.crash and s.vector == 0 and s.v > 90 and tracking.low > y - 5, "hover to wingborne")
			s.power = 0
			sim.action("airbrake")
			for i: int in 30:
				if s.v <= 62:
					break
				smoothly.call(1.0, trackAltitude.bind(y + 60))
			sim.action("airbrake")
			sim.action("vtol")
			smoothly.call(16.0, func() -> void:
				trackAltitude(y + 60)
				s.power = clampf(.45 + (y + 60 - s.y) * .01 - s.vy * .05, 0, 1))
			check(not s.crash and s.vector == 1 and tracking.low > y - 5, "wingborne to hover")
			sim.action("hover")
			check(s.hover, "engage hover after transition")
			smoothly.call(12.0)
			check(absf(s.vy) < .2 and s.v < 3 and tracking.jolt < 4, "transition settles without a jolt")
