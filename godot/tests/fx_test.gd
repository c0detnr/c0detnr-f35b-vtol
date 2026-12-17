extends SceneTree
# godot --headless --path godot --script res://tests/fx_test.gd: every effect is set up, driven and pooled. Shader errors go
# to the log, so run it with `2>&1 | grep -c "SHADER ERROR"` as well.

var failed: int = 0

func _initialize() -> void:
	await process_frame
	run()
	print("fx test: %d failures" % failed)
	quit(mini(failed, 1))

func check(ok: bool, text: String) -> void:
	if not ok:
		failed += 1
		printerr(text)

func run() -> void:
	var Sim: Node = root.get_node("Sim")
	var Stores: Node = root.get_node("Stores")
	var Game: Node = root.get_node("Game")
	var nodes: Array[Node3D] = []
	for path: String in ["aircraft/airframe", "aircraft/effects", "stores/stores_view", "ship/ship_view", "formation/escort"]:
		var node: Node3D = load("res://src/%s.gd" % path).new()
		root.add_child(node)
		node.setup()
		nodes.append(node)
	var effects: Node3D = nodes[1]
	var stores: Node3D = nodes[2]
	var count: int = root.find_children("*", "", true, false).size()
	Sim.action("reset")
	var s: FlightState = Sim.s
	for key: String in {"cam": true, "engine": true, "live": true}:
		s.set(key, true)
	s.ground = false
	s.floor = 17.0
	s.y = 24.0
	s.rpm = 1.0
	s.thrust = 1.0
	s.power = 1.0
	s.vector = 1.0
	var step: Callable = func(dt: float) -> void:
		s.time += dt
		Stores.update()
		for node: Node3D in nodes:
			node.update(dt)
	for i: int in 60:
		step.call(1.0 / 60)
	check(nodes[0].burn > .95 and effects.jet.visible, "afterburner lights")
	check(effects.wash.visible, "downwash over the deck")
	s.vector = 0.0
	s.power = .5
	for i: int in 60:
		step.call(1.0 / 60)
	check(nodes[0].burn < .01 and not effects.jet.visible and not effects.wash.visible, "afterburner goes out")
	s.landings += 1
	s.ground = true
	s.v = 40.0
	s.velocity = Vector3(0, 0, -40)
	step.call(1.0 / 60)
	check(effects.touches.any(func(t: Dictionary) -> bool: return t.view.visible), "tyre smoke")
	check(effects.markMesh.visible_instance_count == 3, "three skid marks")
	for i: int in 240:
		step.call(1.0 / 60)
	check(not effects.touches.any(func(t: Dictionary) -> bool: return t.view.visible), "tyre smoke ends")
	s.ground = false
	for id: int in [1, 2, 3, 5, 6, 7, 4]:
		var d: Dictionary = Stores.flare if id == 7 else Stores.definitions[id]
		s.y = 30.0 if id == 4 else 400.0
		var e: Dictionary = Stores.start(d, 1, Vector3(1, -1, 0))
		check(not e.is_empty(), "store %d starts" % id)
		var k: int = Stores.pool.find(e)
		step.call(1.0 / 60)
		check(stores.slots[k].view.visible == (id != 4), "trail of store %d" % id)
		for i: int in 300:
			step.call(1.0 / 60)
			if id == 5 and i == 30:
				check(stores.blast.slots.any(func(b: Dictionary) -> bool: return b.on), "AMRAAM burst")
			if id == 4 and i == 120:
				check(stores.blast.slots.any(func(b: Dictionary) -> bool: return b.on), "bomb on the ground")
		check(not e.active and not stores.slots[k].view.visible, "store %d ends" % id)
	check(root.find_children("*", "", true, false).size() == count, "no nodes are created in flight")
	s.formation = true
	step.call(1.0 / 60)
	check(nodes[4].escort.visible and nodes[4].escort.global_position.distance_to(nodes[0].global_position) > 15, "escort")
	check(Game.get("airframe") == nodes[0] and Game.get("stores_view") == stores, "nodes register in Game")
