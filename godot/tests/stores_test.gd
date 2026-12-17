extends SceneTree

const WEAPONS: Array[String] = ["GAU-22/A", "AGM-88G", "AIM-9X", "GBU-32 JDAM", "AIM-120C", "AGM-154 JSOW"]
const FLAGS: Array[String] = ["Türkiye", "Ukraine", "Russia", "Netherlands", "Thailand", "USA", "United Kingdom", "Japan", "Italy", "France"]

var sim: Node
var stores: Node
var flight: Node
var failures: int = 0

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	await process_frame
	sim = root.get_node("Sim")
	stores = root.get_node("Stores")
	flight = root.get_node("Flight")
	sim.contactProvider = func(_x: float, _z: float, _alt: float) -> Dictionary:
		return {"y": 0.0, "landable": false, "pad": false, "name": "", "reason": "Water impact"}
	for i: int in WEAPONS.size():
		flight.startFlight({"start": "port"})
		sim.s.windOn = false
		sim.action("store:%d" % (i + 1))
		check(stores.current.name == WEAPONS[i], "definition %d" % i)
		fly(1)
		sim.action("preview")
		fly(.3)
		check(stores.active, WEAPONS[i] + " fires")
		var expectedMount: int = i + 1
		for e: Dictionary in stores.pool:
			if e.active:
				check(e.def.id == expectedMount and e.origin.size() == 3, WEAPONS[i] + " releases from station")
		fly(5)
		check(not stores.active and stores.state(stores.current) == "READY", WEAPONS[i] + " cools")
	check(stores.setStart(3) == 3, "starting weapon selection")
	sim.action("reset")
	check(stores.current.name == "AIM-9X", "starting weapon persists on reset")
	sim.action("store:5")
	sim.action("reset")
	check(stores.current.name == "AIM-9X", "in-flight selection does not affect restart")
	for bad: Variant in [99, -1, 1.5, "length", "x", null, {}]:
		check(stores.setStart(bad) == 0, "bad weapon id: " + str(bad))
	check(stores.setStart("3") == 3, "setStart converts saved numeric ids")
	for i: int in FLAGS.size():
		var flag: Dictionary = stores.tailFlags[i]
		check(flag.name == FLAGS[i] and stores.setTailFlag(flag.id) == flag.id, "flag %s" % FLAGS[i])
	for bad: Variant in ["xx", "__proto__", "", 3, null, {}]:
		check(stores.setTailFlag(bad) == "tr", "invalid tail flag returns default")
	flight.startFlight({"weapon": 4})
	fly(2)
	check(stores.open == 0, "cold bay stays shut")
	sim.action("preview")
	check(not stores.active, "cold release inhibited")
	sim.action("bat")
	sim.action("bus")
	fly(2)
	check(stores.open == 1 and not stores.active, "bus opens bay without releasing")
	sim.action("bay")
	check(stores.mode == 0, "bay toggle deselects internal store")
	sim.action("flares")
	var first: float = stores.flareWait
	sim.action("flares")
	check(is_equal_approx(first, 1.55) and stores.flareWait == first and stores.active, "flare release and cooldown")
	fly(3)
	check(stores.flareWait == 0 and not stores.active, "flare pool expires")
	print("Stores checks: %d failures" % failures)
	quit(1 if failures else 0)

func fly(seconds: float) -> void:
	for i: int in roundi(seconds * 120):
		sim.simulate(1.0 / 120.0)
		if (i + 1) % 6 == 0:
			stores.update()

func check(ok: bool, description: String) -> void:
	if not ok:
		failures += 1
		printerr(description)
