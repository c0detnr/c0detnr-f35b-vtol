extends SceneTree

var main: Node
var game: Node
var flight: Node
var frame: Node
var sim: Node
var failures: int

func _initialize() -> void:
	run.call_deferred()

func check(ok: bool, message: String) -> void:
	if not ok:
		failures += 1
		printerr("FAIL ", message)

func run() -> void:
	await process_frame
	game = root.get_node("Game")
	flight = root.get_node("Flight")
	frame = root.get_node("Frame")
	sim = root.get_node("Sim")
	main = (load("res://src/core/main.tscn") as PackedScene).instantiate()
	root.add_child(main)
	while main.loading:
		await process_frame
	main.set_process(false)
	game.menu.close()
	flight.startFlight({"start": "approach", "freeFuel": true})
	var s: FlightState = sim.s
	s.windOn = false
	s.x = 200000.125
	s.z = -200000.25
	s.y = 2900
	s.holdAlt = s.y
	s.hover = true
	s.lockX = s.x
	s.lockZ = s.z
	s.motion = false
	game.viewPreset(1)
	var world: Node = game.world
	if not is_instance_valid(world):
		printerr("FAIL main scene did not load World")
		await main.stopAudio()
		quit(1)
		return
	var deadline: int = Time.get_ticks_msec() + 20000
	while not world.call("ready") and Time.get_ticks_msec() < deadline:
		main.frame(0)
		await process_frame
	check(world.call("ready"), "streamed surroundings at 200 km")
	for i: int in 80:
		main.frame(.25)
		if i % 8 == 0:
			await process_frame
	var nodes: int = get_node_count()
	var objects: int = int(Performance.get_monitor(Performance.OBJECT_COUNT))
	var memory: int = OS.get_static_memory_usage()
	var startTime: float = s.time
	for i: int in 2400:
		main.frame(.25)
		if i % 24 == 0:
			await process_frame
	for i: int in 4:
		await process_frame
	var endNodes: int = get_node_count()
	var endObjects: int = int(Performance.get_monitor(Performance.OBJECT_COUNT))
	var endMemory: int = OS.get_static_memory_usage()
	print("600 simulated seconds: nodes %d → %d, objects %d → %d, static bytes %d → %d" %
		[nodes, endNodes, objects, endObjects, memory, endMemory])
	check(absf(s.time - startTime - 600) < .001 and not s.crash, "600 seconds completed in flight")
	check(endNodes <= nodes, "no node growth after warm-up")
	check(endObjects <= objects + 4, "no accumulating engine objects after warm-up")
	check(endMemory <= memory + 512 * 1024, "static memory remains within allocator noise")
	origin(s)
	await main.stopAudio()
	main.queue_free()
	await process_frame
	quit(1 if failures else 0)

func origin(s: FlightState) -> void:
	game.effects.touch(s, .5, 0)
	game.render3d(0)
	var before: Vector2 = Vector2(frame.ox, frame.oz)
	var aircraft: Node3D = game.aircraft
	var cabin: Node3D = game.cockpit
	var camera: Node3D = game.camera
	var nozzle: Node3D = game.airframe.nozzle
	var effect: Node3D = game.effects.jet
	var contact: Node3D = game.effects.touches[posmod(game.effects.nextTouch - 1, 3)].view
	var nodes: Array[Node3D] = [aircraft, cabin, camera, nozzle, effect, contact]
	var places: Array[Transform3D] = []
	for node: Node3D in nodes:
		places.append(node.global_transform)
	# Choose an adjacent origin that still contains the same aircraft position.
	frame.update(before.x + 4100 * signf(s.x - before.x), before.y + 4100 * signf(s.z - before.y))
	var moved: Vector2 = Vector2(frame.ox, frame.oz)
	game.render3d(0)
	var shift: Vector3 = Vector3(before.x - moved.x, 0, before.y - moved.y)
	check(before != moved and Vector2(frame.ox, frame.oz) == moved, "origin shifted near 200 km")
	for i: int in nodes.size():
		var t: Transform3D = nodes[i].global_transform
		check(t.basis.is_equal_approx(places[i].basis) and t.origin.distance_to(places[i].origin + shift) < .002,
			"continuous transform after rebase " + str(nodes[i].name))
	traffic_origin(s, before, moved)

func traffic_origin(s: FlightState, before: Vector2, after: Vector2) -> void:
	var city: Dictionary = root.get_node("Geo").nearest(s.x, s.z)
	var traffic: Object = game.world.traffic.scenery
	var input: Dictionary = {"x": city.x, "y": 100, "z": city.z, "time": s.time, "ox": before.x, "oz": before.y}
	var a: Dictionary = traffic.traffic(input)
	input.merge({"ox": after.x, "oz": after.y}, true)
	var b: Dictionary = traffic.traffic(input)
	check(a.counts == b.counts and a.counts.cars > 0, "same active traffic near the remote city")
	for key: String in a.counts:
		var count: int = a.counts[key]
		if count == 0:
			continue
		var old: PackedFloat32Array = a[key]
		var moved: PackedFloat32Array = b[key]
		for i: int in count:
			var x: int = i * 16 + 3
			var y: int = i * 16 + 7
			var z: int = i * 16 + 11
			check(absf(old[x] + before.x - moved[x] - after.x) < .01 and old[y] == moved[y]
				and absf(old[z] + before.y - moved[z] - after.y) < .01, "continuous traffic transform " + key)
