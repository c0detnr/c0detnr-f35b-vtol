extends SceneTree

const State = preload("res://src/core/state.gd")
const vectorKeys: Array[String] = ["velocity", "rates", "wind", "momentum"]
const scenarios: Array[String] = ["deck", "quick", "hover", "road", "road_takeoff", "stall", "hard", "service", "approach"]

var sim: Node
var flight: Node
var stepIndex: int
var failed: int = 0
var contacts: Array
var label: String
var usedContact: bool
var nativeContact: bool

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	await process_frame
	sim = root.get_node("Sim")
	flight = root.get_node("Flight")
	var geo: Node = root.get_node_or_null("Geo")
	nativeContact = is_instance_valid(geo) and geo.has_method(&"contact")
	print("Terrain contact: " + ("Geo" if nativeContact else "reference replay"))
	sim.clock = func() -> int: return 0
	sim.contactProvider = Callable() if nativeContact else replayContact
	for id: String in scenarios:
		var fixture: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://tests/golden/%s.json" % id))
		runScenario(fixture)
	quit(1 if failed else 0)

func runScenario(fixture: Dictionary) -> void:
	label = fixture.id
	contacts = fixture.contacts
	flight.startFlight({"start": fixture.get("start", "deck")})
	var s: State = sim.s
	for key: String in fixture.setup:
		var value: Variant = fixture.setup[key]
		if key == "orientation":
			s.orientation64.setComponents(value[0], value[1], value[2], value[3])
		elif key in vectorKeys:
			s.get(key + "64").setComponents(value.x, value.y, value.z)
		elif s.get(key) is int:
			s.set(key, int(value))
		else:
			s.set(key, value)
	stepIndex = 0
	var before: int = failed
	compareState(fixture.initial)
	var cursor: int = 0
	var events: Array = fixture.events
	for tick: int in int(fixture.seconds) * 120:
		stepIndex = tick
		while cursor < events.size() and events[cursor][0] == tick:
			var event: Variant = events[cursor][1]
			if event is String:
				sim.action(event)
			else:
				sim.keys = event
			cursor += 1
		usedContact = false
		sim.simulate(1.0 / 120.0)
		if not nativeContact and tick < contacts.size() and contacts[tick] != null and not usedContact:
			fail("reference contact was skipped")
		if (tick + 1) % 30 == 0:
			compareState(fixture.samples[floori((tick + 1) / 30.0)])
		if failed > before:
			return
	print("%s: %d samples passed" % [label, fixture.samples.size()])

func replayContact(x: float, z: float, alt: float) -> Dictionary:
	usedContact = true
	if stepIndex >= contacts.size() or contacts[stepIndex] == null:
		fail("unexpected contact")
		return {"y": 0.0, "landable": false, "pad": false, "name": "", "reason": "Water impact"}
	var row: Array = contacts[stepIndex]
	compare([x, z, alt], row.slice(0, 3), "contact")
	return row[3]

func compareState(expected: Dictionary) -> void:
	var s: State = sim.s
	for key: String in expected:
		var actual: Variant
		if key == "orientation":
			var q: State.Quat64 = s.orientation64
			actual = [q.x, q.y, q.z, q.w]
		elif key in vectorKeys:
			var v: State.Vec64 = s.get(key + "64")
			actual = {"x": v.x, "y": v.y, "z": v.z}
		else:
			actual = s.get(key)
		compare(actual, expected[key], key)
	for optional: String in ["crash", "holdAlt", "lampTime", "formation"]:
		if not expected.has(optional):
			compare(s.get(optional), {"crash": null, "holdAlt": 0.0, "lampTime": 0.0, "formation": false}[optional], optional)

func compare(actual: Variant, expected: Variant, field: String) -> void:
	if expected is Dictionary and actual is Dictionary:
		if actual.size() != expected.size():
			fail("%s has different keys" % field)
		for key: String in expected:
			compare(actual.get(key), expected[key], field + "." + key)
	elif expected is Array and actual is Array:
		if actual.size() != expected.size():
			fail("%s has different lengths" % field)
		for i: int in mini(actual.size(), expected.size()):
			compare(actual[i], expected[i], "%s[%d]" % [field, i])
	elif expected is float and (actual is float or actual is int):
		# Numbers at machine round-off have no useful relative error near zero.
		if not is_finite(actual) or absf(actual - expected) > maxf(absf(expected) * 1e-3, 1e-14):
			fail("%s actual %s expected %s" % [field, String.num(actual, 16), String.num(expected, 16)])
	elif typeof(actual) != typeof(expected) or actual != expected:
		fail("%s actual %s expected %s" % [field, str(actual), str(expected)])

func fail(message: String) -> void:
	failed += 1
	if failed <= 30:
		printerr("%s at step %d: %s" % [label, stepIndex, message])
