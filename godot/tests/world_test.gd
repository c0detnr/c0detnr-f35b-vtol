extends SceneTree

const GOLDEN: String = "res://tests/golden_world/"
const EPSILON: float = 1.0e-6

var _errors: int = 0
var _max_ulp: int = 0
var _generator: AstraGenerator = AstraGenerator.new()
var _jobs: Array = []
var _results: Array[Dictionary] = []
var _results_lock: Mutex = Mutex.new()

func _initialize() -> void:
	call_deferred("_run")

func _check(ok: bool, message: String) -> void:
	if not ok:
		if _errors < 20:
			push_error(message)
		_errors += 1

func _equal(actual: Variant, expected: Variant) -> bool:
	if expected is float or expected is int:
		return (actual is float or actual is int) and absf(float(actual) - float(expected)) <= EPSILON
	if expected is Dictionary:
		if not actual is Dictionary or actual.size() != expected.size():
			return false
		for key: Variant in expected:
			if not actual.has(key) or not _equal(actual[key], expected[key]):
				return false
		return true
	if expected is Array:
		if not actual is Array or actual.size() != expected.size():
			return false
		for i: int in expected.size():
			if not _equal(actual[i], expected[i]):
				return false
		return true
	return actual == expected

func _sha(data: PackedByteArray) -> String:
	var hashing: HashingContext = HashingContext.new()
	hashing.start(HashingContext.HASH_SHA256)
	if not data.is_empty():
		hashing.update(data)
	return hashing.finish().hex_encode()

func _bits_order(bits: int) -> int:
	return 0x80000000 - (bits & 0x7fffffff) if bits & 0x80000000 else 0x80000000 + bits

func _float_match(current: PackedByteArray, ref: Dictionary) -> int:
	if _sha(current) == ref.dataHash:
		return 0
	var compressed: PackedByteArray = FileAccess.get_file_as_bytes(GOLDEN + ref.file)
	var expected: PackedByteArray = compressed.decompress_dynamic(ref.vertices * 36, FileAccess.COMPRESSION_GZIP)
	_check(_sha(expected) == ref.dataHash, "Fixture hash differs for " + str(ref.file))
	if expected.size() != current.size():
		return -1
	var max_ulp: int = 0
	for offset: int in range(0, current.size(), 4):
		var a: int = current.decode_u32(offset)
		var b: int = expected.decode_u32(offset)
		if a != b:
			max_ulp = maxi(max_ulp, absi(_bits_order(a) - _bits_order(b)))
			if max_ulp > 1:
				push_error("Float mismatch in %s at vertex %d field %d (%s vs %s)" % [
					ref.file, offset / 36, (offset / 4) % 9, current.decode_float(offset), expected.decode_float(offset)])
				return max_ulp
	return max_ulp

func _verify_geo(geo: Node, fixture: Dictionary) -> void:
	for p: Dictionary in fixture.points:
		var x: float = p.x
		var z: float = p.z
		var label: String = str(x, ", ", z)
		_check(_equal(geo.height(x, z), p.height), "height " + label)
		_check(_equal(geo.raw(x, z), p.raw), "raw " + label)
		_check(_equal(geo.contact(x, z, p.alt), p.contact), "contact " + label)
		_check(_equal(geo.snowline(x, z), p.snowline), "snowline " + label)
		_check(_equal(geo.surface(x, z), p.surface), "surface " + label)
		_check(geo.region(x, z) == p.region, "region " + label)
	for c: Dictionary in fixture.cities:
		var town: Dictionary = geo.city(c.i, c.j)
		_check(_equal(town, c.city), "city " + str(c.i, ", ", c.j))
		_check(_equal(geo.harbour(town), c.harbour), "harbour " + str(town.name))
		for item: Dictionary in c.lots:
			var lot: Variant = geo.lot(town, item.i, item.j, item.small)
			_check(_equal(lot, item.lot), "lot " + str(town.name, " ", item.i, ", ", item.j))
			if lot != null:
				_check(_equal(geo.parcels(lot), item.parcels), "parcels " + str(town.name, " ", item.i, ", ", item.j))
	_check(_equal(geo.airport, fixture.airport), "airport")
	for item: Dictionary in fixture.lanes:
		_check(_equal(geo.lanes(item.x, item.z, item.r), item.value), "lanes " + str(item.x, ", ", item.z))
	for item: Dictionary in fixture.sites:
		_check(_equal(geo.site(item.i, item.j), item.value), "site " + str(item.i, ", ", item.j))
	for item: Dictionary in fixture.layers:
		var layer: AstraLayer = geo.get(item.layer)
		var paths: Array = layer.within(item.x, item.z, item.r)
		var ids: Array = []
		for path: Dictionary in paths:
			ids.append(path.id)
		_check(ids == item.ids, item.layer + " within")
		if not paths.is_empty():
			_check(_equal(geo.at(paths[0], item.s), item.at), item.layer + " at")
			_check(_equal(layer.near(item.at.x, item.at.z), item.near), item.layer + " near")
			_check(_equal(geo.roadDeck(item.near, item.at.y - 8), item.deck), item.layer + " roadDeck")
			_check(_equal(layer.shape(item.at.x, item.at.z, item.at.y + 100), item.shape), item.layer + " shape")
			if item.layer == "roads":
				_check(_equal(geo.restStop(paths[0], 2), item.stops), "restStop")
	for item: Dictionary in fixture.functions:
		var a: Array = item.args
		_check(roundi(geo.hash(a[0], a[1], a[2]) * 4294967296.0) == int(item.hash32), "hash")
		_check(_equal(geo.noise(a[0], a[1], 128, a[2]), item.noise), "noise")
	_check(_equal(geo.quayContact(geo.city(0, 0), -900, 3910), fixture.quay), "quayContact")
	_check(geo.builtUp(0, -7168) and not geo.builtUp(8700, -7168), "builtUp")
	_check(geo.surface(130, 75, 128, func(x: float, z: float) -> float: return x + 2 * z) == 280, "surface callback")

func _verify_mesh(out: Dictionary, ref: Dictionary) -> void:
	var data: PackedFloat32Array = out.data
	var indices: PackedInt32Array = out.index
	var vertices: PackedVector3Array = out.vertex
	var normals: PackedVector3Array = out.normal
	var colors: PackedColorArray = out.color
	var uv: PackedVector2Array = out.uv
	var custom: PackedFloat32Array = out.custom0
	var label: String = str(ref.file)
	_check(data.size() == ref.vertices * 9 and indices.size() == ref.indices, "Counts " + label)
	_check(_sha(indices.to_byte_array()) == ref.indexHash, "Index hash " + label)
	var ulp: int = _float_match(data.to_byte_array(), ref)
	_check(ulp >= 0 and ulp <= 1, "Float32 tolerance " + label)
	_max_ulp = maxi(_max_ulp, ulp)
	_check(vertices.size() == ref.vertices and normals.size() == ref.vertices and colors.size() == ref.vertices
		and uv.size() == ref.vertices and custom.size() == ref.vertices, "Mesh array lengths " + label)
	if vertices.is_empty():
		return
	var mesh: ArrayMesh = ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, out.arrays, [], {}, out.format)
	_check(mesh.get_surface_count() == 1, "ArrayMesh surface " + label)
	if mesh.get_surface_count() == 1:
		var flags: int = mesh.surface_get_format(0)
		var format: int = (flags >> Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT) & Mesh.ARRAY_FORMAT_CUSTOM_MASK
		_check(format == Mesh.ARRAY_CUSTOM_R_FLOAT, "ArrayMesh CUSTOM0 format " + label)
	var k: int = vertices.size() / 3
	var i: int = k * 9
	_check(vertices[k] == Vector3(data[i], data[i + 1], data[i + 2]) and
		colors[k] == Color(data[i + 3], data[i + 4], data[i + 5]) and uv[k] == Vector2(data[i + 6], data[i + 7])
		and custom[k] == data[i + 8] and absf(normals[k].length() - 1) <= EPSILON, "Mesh data " + label)

func _work(i: int) -> void:
	var ref: Dictionary = _jobs[i]
	var start: int = Time.get_ticks_usec()
	var out: Dictionary = _generator.generate(ref.request)
	var ms: float = (Time.get_ticks_usec() - start) / 1000.0
	_results_lock.lock()
	_results[i] = {"mesh": out, "ms": ms}
	_results_lock.unlock()

func _run() -> void:
	await process_frame
	var fixture: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(GOLDEN + "world.json"))
	var geo: Node = root.get_node("Geo")
	_verify_geo(geo, fixture)
	_jobs = fixture.chunks
	_results.resize(_jobs.size())
	var timings: Dictionary = {}
	# Keep the reference browser's worker order and cache history.
	var task: int = WorkerThreadPool.add_task(_work_all, false, "Astra world golden")
	WorkerThreadPool.wait_for_task_completion(task)
	for i: int in _jobs.size():
		var ref: Dictionary = _jobs[i]
		var result: Dictionary = _results[i]
		_verify_mesh(result.mesh, ref)
		var kind: String = ref.request.kind
		var totals: Vector3 = timings.get(kind, Vector3.ZERO)
		timings[kind] = totals + Vector3(ref.ms, result.ms, 1)
		print("%s L%d Q%d (%d, %d)  JS %8.3f ms | C++ %8.3f ms" % [
			kind, ref.request.level, ref.request.quality, ref.request.x, ref.request.z, ref.ms, result.ms])
	for kind: String in timings:
		var total: Vector3 = timings[kind]
		print("%s mean  JS %.3f ms | C++ %.3f ms" % [kind, total.x / total.z, total.y / total.z])

	_jobs = _jobs.slice(8, 12)
	_results.resize(_jobs.size())
	var group: int = WorkerThreadPool.add_group_task(_work, _jobs.size(), _jobs.size(), false, "Astra parallel world")
	WorkerThreadPool.wait_for_group_task_completion(group)
	for i: int in _jobs.size():
		var out: Dictionary = _results[i].mesh
		var ref: Dictionary = _jobs[i]
		var data: PackedFloat32Array = out.data
		var indices: PackedInt32Array = out.index
		_check(_sha(indices.to_byte_array()) == ref.indexHash, "Parallel indices " + str(i))
		var ulp: int = _float_match(data.to_byte_array(), ref)
		_check(ulp >= 0 and ulp <= 1, "Parallel vertices " + str(i))

	_verify_parallel_terrain(fixture.chunks)
	var request: Dictionary = fixture.chunks[8].request.duplicate()
	request.erase("raw")
	var mesh_only: Dictionary = _generator.generate(request)
	_check(not mesh_only.has("data") and mesh_only.has("arrays"), "Raw output flag")
	print("Astra world  %d points, %d chunks, %d max ULP, %d errors" % [fixture.points.size(), fixture.chunks.size(), _max_ulp, _errors])
	quit(1 if _errors else 0)

func _verify_parallel_terrain(chunks: Array) -> void:
	_jobs = []
	for id: int in [0, 3, 5, 7]:
		var request: Dictionary = chunks[id].request.duplicate()
		request.seed = 3518 + id
		_jobs.append({"request": request})
	_results.resize(_jobs.size())
	var task: int = WorkerThreadPool.add_task(_work_all, false, "Astra alternate seeds")
	WorkerThreadPool.wait_for_task_completion(task)
	var serial: Array[Dictionary] = _results.duplicate()
	var group: int = WorkerThreadPool.add_group_task(_work, _jobs.size(), _jobs.size(), false, "Astra parallel terrain")
	WorkerThreadPool.wait_for_group_task_completion(group)
	for i: int in _jobs.size():
		var before: Dictionary = serial[i].mesh
		var after: Dictionary = _results[i].mesh
		_check(before.data == after.data and before.index == after.index, "Parallel cache " + _jobs[i].request.kind)

func _work_all() -> void:
	for i: int in _jobs.size():
		_work(i)
