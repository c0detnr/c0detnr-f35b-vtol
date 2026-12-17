extends Node

const flightStarts: Array[Dictionary] = [
	{"id": "deck", "name": "Carrier", "kind": "COLD START", "situation": "The aircraft is parked on the flight deck of the Ford. Battery off, engine off, canopy open.", "position": "Flight deck, 56 ft", "task": "Power up, start the engine and take off."},
	{"id": "approach", "name": "Ford Approach", "kind": "HOVER", "situation": "Holding astern of the Ford with the lift fan running and the landing gear down.", "position": "640 m south of the ship, 256 ft", "task": "Bring the aircraft over the deck and land."},
	{"id": "port", "name": "Harbour", "kind": "HOVER", "situation": "The offshore platform at Körfez harbour is clear to receive you.", "position": "336 m south of platform H4, 387 ft", "task": "Cross the water, hold over the platform and land."},
	{"id": "roof", "name": "Rooftop", "kind": "HOVER", "situation": "You are over the centre of Körfez. The landing pad is marked on the roof below.", "position": "Directly above pad H1, 814 ft", "task": "Descend between the towers and land on the pad."},
	{"id": "road", "name": "Highway", "kind": "AIR", "situation": "The motorway leaves Körfez for the towns in the east. Hills close in on both sides.", "position": "1,445 ft, 369 kt, heading 120", "task": "Follow the road and stay below the ridges."},
	{"id": "river", "name": "Valley", "kind": "AIR", "situation": "The river winds through high ground on its way to the bay.", "position": "2,409 ft, 369 kt, heading 159", "task": "Descend into the valley and follow the water."},
	{"id": "bay", "name": "Gulf", "kind": "AIR", "situation": "Open water, with the coast and the city of Körfez ahead.", "position": "1,870 ft, 408 kt, heading 000", "task": "Cross the coastline. The Ford is 3 km behind you for recovery."},
	{"id": "isles", "name": "Islands", "kind": "AIR", "situation": "An island chain lies between you and the Ford.", "position": "1,558 ft, 408 kt, heading 000", "task": "Run north up the channel to the ship, 8 km ahead."},
	{"id": "formation", "name": "F-16 Flight", "kind": "AIR", "situation": "A Turkish F-16 is holding station off your left wing.", "position": "1,558 ft, 408 kt, heading 000", "task": "Lead the pair north over the islands. Fly smoothly."},
	{"id": "runway", "name": "Körfez Airport", "kind": "AIR", "situation": "The runway is straight ahead and free of traffic.", "position": "705 ft, 408 kt, heading 000", "task": "Make a low pass, or slow down, turn back and land."},
	{"id": "rift", "name": "Red Strait", "kind": "AIR", "situation": "You are low over the water between cliffs. A bridge spans the strait ahead.", "position": "341 ft, 408 kt, heading 000", "task": "Pass under the bridge, then climb clear of the walls."},
	{"id": "ember", "name": "Ember Island", "kind": "AIR", "situation": "A volcano rises ahead, still smoking, with a lake in its crater.", "position": "6,464 ft, 408 kt, heading 000", "task": "Cross the rim and circle the crater."},
	{"id": "snow", "name": "Highlands", "kind": "AIR", "situation": "Snow country, far north of the Ford. A lake and a town lie ahead.", "position": "2,034 ft, 408 kt, heading 000", "task": "Cross the lake to the town. Watch your height above the ground."},
	{"id": "high", "name": "High Altitude", "kind": "AIR", "situation": "You are above the weather in thin air. The aircraft answers slowly here.", "position": "34,779 ft, 593 kt, heading 000", "task": "Hold speed and level flight, then plan your descent."},
]

const skies: Dictionary = {"AUTO": "Auto", "PINK": "Dawn", "DAY": "Day", "SUNSET": "Dusk", "NIGHT": "Night"}
const flightTimes: Array[String] = ["DAY", "AUTO", "NIGHT"]
const flightFailures: Array[String] = ["OFF", "LOW", "MEDIUM", "HIGH"]
const flightAssists: Array = [
	["assist", "Assist", "Holds the path and coordinates turns"],
	["level", "Level", "Levels the wings, needs Assist"],
	["damper", "Damp", "Steadies the nose, stops rolls sooner"],
	["takeoff", "T/O", "Lifts the nose at speed, needs Assist"],
	["guide", "Guide", "Marks the next start switch and the pad"],
	["parkAuto", "Auto brake", "Parking brake on at touchdown"],
]
const failuresReady: bool = false
const State = preload("res://src/core/state.gd")

# shortcut: default seed only when Geo is unavailable, calculate positions once Geo is loaded.
const locations: Dictionary = {
	"port": [-900.0, 118.0, -2922.0, 0.0],
	"roof": [0.0, 248.0, -6400.0, 198.0],
	"road": [2499.7026885626833, 440.29228183288603, -8707.193807892178, 30.160119717975952],
	"river": [-5895.051361701804, 734.2841403894963, -5347.497307924618, 472.76171720288625],
	"bay": [0.0, 570.0, -3090.0, 0.0],
	"isles": [-300.0, 475.0, 8400.0, 326.95168537129797],
	"runway": [2370.0, 215.0, -4300.0, 0.0],
	"rift": [15360.0, 104.0, 11100.0, 0.0],
	"ember": [-15360.0, 1970.0, -15500.0, 0.0],
	"snow": [-900.0, 620.0, -45272.0, 311.48544087417355],
	"high": [0.0, 10600.0, -3090.0, 0.0],
}
const paths: Dictionary = {
	"road": [2.099122871819337, 164.09385136332097, 95.77686539427205],
	"river": [2.7802316550836994, 67.17405555181529, 177.72913734309768],
}
var flight: Dictionary = flightConfig()

func flightConfig(from: Variant = null) -> Dictionary:
	var c: Dictionary = from if from is Dictionary else {}
	var start: Variant = c.get("start")
	var time: Variant = c.get("time")
	var weapon: Variant = c.get("weapon")
	var fuel: Variant = c.get("fuel")
	var freeFuel: Variant = c.get("freeFuel")
	var flag: Variant = c.get("flag")
	var failures: Variant = c.get("failures")
	var choices: Variant = c.get("assists")
	var assists: Dictionary = {}
	for row: Array in flightAssists:
		var value: Variant = choices.get(row[0]) if choices is Dictionary else null
		assists[row[0]] = value is bool and value
	if fuel is String and fuel.strip_edges().is_valid_float():
		fuel = fuel.to_float()
	return {
		"start": start if start is String and flightStarts.any(func(f: Dictionary) -> bool: return f.id == start) else "deck",
		"time": time if time is String and time in flightTimes else "DAY",
		"weapon": int(weapon) if (weapon is int or weapon is float) and weapon >= 0 and weapon < Stores.definitionRows.size() and weapon == int(weapon) else 0,
		"fuel": float(fuel) if (fuel is int or fuel is float) and fuel >= 25 and fuel <= 100 else 100.0,
		"freeFuel": freeFuel is bool and freeFuel,
		"flag": flag if flag is String and Stores.tailFlags.any(func(f: Dictionary) -> bool: return f.id == flag) else "tr",
		"assists": assists,
		"failures": failures if failures is String and failures in flightFailures else "OFF",
	}

func startFlight(config: Variant = null) -> void:
	if config != null:
		flight = flightConfig(config)
		Lib.callIf(Weather, &"begin", [flight.time])
	var wind: bool = Sim.s.windOn
	Stores.setStart(flight.weapon)
	Stores.setTailFlag(flight.flag)
	Sim.action("reset")
	var s: State = Sim.s
	for key: String in flight.assists:
		s.set(key, flight.assists[key])
	s.fuel = flight.fuel
	s.freeFuel = flight.freeFuel
	s.failures = flight.failures
	start(s, flight.start)
	s.windOn = wind
	if flight.start == "roof":
		Sim.viewPreset(1)
		s.pages = [1, 0, 5]
	Lib.callIf(Radio, &"syncPause")

func atlasStart(s: State, mode: String) -> void:
	if not is_instance_valid(Geo) or not Geo.has_method(&"surface"):
		return
	match mode:
		"port":
			var town: Dictionary = Geo.call(&"city", 0, 0)
			var pad: Dictionary = Geo.call(&"harbour", town).pad
			s.x = town.x + pad.x
			s.z = town.z + pad.z + 336
			s.y = pad.y + 92
		"isles":
			s.y = 475
			for d: int in range(0, 5500, 100):
				s.y = maxf(s.y, Geo.call(&"surface", s.x, s.z - d) + 110)
		"snow":
			s.z = Geo.call(&"city", 0, -1).z + 9000
		"road", "river":
			var path: Dictionary = {}
			if mode == "road":
				for candidate: Dictionary in Geo.get("roads").within(0, -9000, 3000):
					if candidate.id == "0/0/0":
						path = candidate
						break
			else:
				var distance: float = INF
				for candidate: Dictionary in Geo.get("rivers").within(0, -7168, 30000):
					var end: float = Lib.hypot(candidate.x.back(), candidate.z.back())
					if end < distance:
						path = candidate
						distance = end
			s.x = 0
			s.z = -3090
			s.y = 570
			s.velocity64.setComponents(0, 0, -210)
			if not path.is_empty():
				var p: Dictionary = Geo.call(&"at", path, 5000.0 if mode == "road" else path.length * .25)
				var yaw: float = atan2(-p.dx, -p.dz)
				s.x = p.x
				s.z = p.z
				s.y = maxf(p.y, 0) + (170 if mode == "road" else 260)
				s.orientation64.setFromAxisAngle(Sim.omega.setComponents(0, 1, 0), yaw)
				s.heading = -yaw
				s.velocity64.setComponents(p.dx * 190, 0, p.dz * 190)
			for d: int in range(0, 5500, 100):
				s.y = maxf(s.y, Geo.call(&"surface", s.x + sin(s.heading) * d, s.z - cos(s.heading) * d) + 130)

func start(s: State, mode: String = "road") -> void:
	if mode == "formation":
		s.formation = true
		mode = "isles"
	if mode == "return" or mode == "approach":
		Sim.approachStart()
		Sim.trimStart()
		return
	if not locations.has(mode):
		return
	var p: Array = locations[mode]
	var airborne: Dictionary = {
		"engine": true, "open": false, "canopy": 0.0, "bat": true, "bus": true,
		"avionics": true, "fuelOn": true, "live": true, "charge": 100.0, "rpm": 1.0,
		"boot": 3.0, "ground": false, "brake": false, "airTime": 3.0, "down": false,
		"gear": 0.0, "power": .54, "thrust": .54, "hold": true, "windOn": false,
	}
	for key: String in airborne:
		s.set(key, airborne[key])
	s.x = p[0]
	s.y = p[1]
	s.z = p[2]
	s.floor = p[3]
	s.velocity64.setComponents(0, 0, -305 if mode == "high" else -210)
	if paths.has(mode):
		var course: Array = paths[mode]
		s.orientation64.setFromAxisAngle(Sim.omega.setComponents(0, 1, 0), -course[0])
		s.heading = course[0]
		s.velocity64.setComponents(course[1], 0, course[2])
	atlasStart(s, mode)
	if is_instance_valid(Geo) and Geo.has_method(&"contact"):
		s.floor = Geo.call(&"contact", s.x, s.z, s.y).y
	if mode in ["isles", "rift", "runway"]:
		s.range = 8.0
	if mode == "ember":
		s.range = 16.0
	if mode == "port" or mode == "roof":
		s.gear = 1
		s.down = true
		s.hover = true
		s.vtol = true
		s.vectorGoal = 90
		s.hold = false
		s.actuator = 1
		s.vector = 1
		s.door = 1
		s.fan = 1
		s.power = .508
		s.thrust = .508
		s.velocity64.setComponents(0, 0, 0)
		if mode == "port":
			s.range = 1.0
	s.holdAlt = s.y
	s.v = s.velocity64.length()
	s.travel = s.v
	s.compression = 0
	s.mach = s.v / sqrt(1.4 * 287.05 * (288.15 - .0065 * clampf(s.y, 0, 11000)))
	s.sonicReady = s.mach < 1
	Sim.viewPreset(5)
	var elevation: float = {"port": .42, "roof": .91, "high": .72}.get(mode, .21)
	Lib.callIf(Game, &"setOrbit", [0.0, elevation, 28.0])
	Sim.trimStart()

func flightPlan() -> Dictionary:
	for f: Dictionary in flightStarts:
		if f.id == flight.start:
			return f
	return {}

func flightReport() -> Array:
	var altitude: String = str(Sim.feet())
	var signPrefix: String = "-" if altitude.begins_with("-") else ""
	altitude = altitude.trim_prefix("-")
	for i: int in range(altitude.length() - 3, 0, -3):
		altitude = altitude.insert(i, ",")
	var fault: String = Sim.caution() if not Sim.s.crash else "Lost"
	return [
		["Flight time", Lib.stamp(Sim.s.time)], ["Altitude", signPrefix + altitude + " ft"],
		["Airspeed", "%d kt" % Sim.knots()], ["Fuel", "Unlimited" if Sim.s.freeFuel else Lib.pct(Sim.s.fuel / 100)],
		["Landings", Sim.s.landings], ["Airframe", "No faults" if fault.is_empty() else fault],
	]
