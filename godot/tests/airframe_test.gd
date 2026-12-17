extends SceneTree
# godot --headless --path godot --script res://tests/airframe_test.gd: every moving part against tests/golden/airframe.json

const tolerance: float = 1e-3
var failed: int = 0

func _initialize() -> void:
	await process_frame
	run()
	print("airframe test: %d failures" % failed)
	quit(mini(failed, 1))

func check(ok: bool, text: String) -> void:
	if not ok:
		failed += 1
		printerr(text)

func run() -> void:
	var Sim: Node = root.get_node("Sim")
	var Frame: Node = root.get_node("Frame")
	var Stores: Node = root.get_node("Stores")
	var airframe: Node3D = load("res://src/aircraft/airframe.gd").new()
	root.add_child(airframe)
	airframe.setup()
	var stores: Node3D = load("res://src/stores/stores_view.gd").new()
	root.add_child(stores)
	stores.setup()
	var planes: Dictionary = {"shadow": airframe.shadow, "shine": airframe.shine}
	var rows: Array = JSON.parse_string(FileAccess.get_file_as_string("res://tests/golden/airframe.json"))
	var worst: float = 0.0
	var compared: int = 0
	for row: Dictionary in rows:
		var s: FlightState = Sim.s
		for key: String in row.state:
			if key not in ["q", "open", "cover"]:
				s.set(key, row.state[key])
		var q: Array = row.state.q
		s.orientation = Quaternion.from_euler(Vector3(q[0], q[1], q[2]))
		s.health.flap = row.flap
		Stores.open = row.state.open
		Stores.cover = row.state.cover
		airframe.fan.rotation.y = 0
		for g: Dictionary in airframe.undercarriage:
			g.wheel.rotation.x = 0
		Frame.update(s.x, s.z)
		airframe.update(.05)
		stores.update(0)
		for name: String in row.seen:
			var node: Node3D = planes.get(name)
			if node == null:
				node = airframe.get_node_or_null(name)
			if node == null:
				node = airframe.find_child(name, true, false)
			check(node != null, "no node " + name)
			if node == null:
				continue
			check(node.is_visible_in_tree() == row.seen[name], "%s: %s visible is %s" % [row.id, name, node.is_visible_in_tree()])
			if not row.parts.has(name):
				continue
			var want: Array = row.parts[name]
			var t: Transform3D = node.global_transform
			var have: Array = [t.basis.x, t.basis.y, t.basis.z, t.origin + Vector3(Frame.ox, 0, Frame.oz)]
			compared += 1
			for k: int in 12:
				var off: float = absf(have[k / 3][k % 3] - want[k])
				worst = maxf(worst, off)
				if off > tolerance:
					check(false, "%s: %s[%d] is %f, expected %f" % [row.id, name, k, have[k / 3][k % 3], want[k]])
					break
		doors(airframe, row)
	print("%d states, %d transforms, largest difference %.6f" % [rows.size(), compared, worst])
	check(airframe.cockpit_mount.position.is_equal_approx(Vector3(0, .835, -5.214)), "cockpit mount")

# tests/visual.test.cjs: gear doors are mirror images and stay below the wing at every gear position.
func doors(airframe: Node3D, row: Dictionary) -> void:
	if row.boxes.is_empty():
		return
	for name: String in row.boxes:
		var box: AABB = bounds(airframe.get_node(name))
		var want: Array = row.boxes[name]
		for k: int in 3:
			check(absf(box.position[k] - want[k]) < 2e-3 and absf(box.end[k] - want[k + 3]) < 2e-3, "%s: bounds of %s" % [row.id, name])
	if row.id == "gear_down": # rolled and turned, so the world axes say nothing about symmetry
		return
	var x: float = airframe.global_position.x
	for pair: Array in [["Door0L", "Door0R"], ["Door1L", "Door2R"], ["Door1R", "Door2L"]]:
		var a: AABB = bounds(airframe.get_node(pair[0]))
		var b: AABB = bounds(airframe.get_node(pair[1]))
		for off: float in [a.position.x + b.end.x - 2 * x, a.end.x + b.position.x - 2 * x, a.position.y - b.position.y, a.end.y - b.end.y]:
			check(absf(off) < .06, "%s: %s is no mirror image" % [row.id, pair[0]])
		check(a.end.y < airframe.global_position.y - .5, "%s: %s reaches the wing" % [row.id, pair[0]])

func bounds(node: MeshInstance3D) -> AABB:
	var box: AABB
	var first: bool = true
	for i: int in node.mesh.get_surface_count():
		for v: Vector3 in node.mesh.surface_get_arrays(i)[Mesh.ARRAY_VERTEX]:
			var p: Vector3 = node.global_transform * v
			box = AABB(p, Vector3.ZERO) if first else box.expand(p)
			first = false
	return box
