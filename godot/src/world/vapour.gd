extends Node3D
# Wing tip trails and the vapour cone. Trail history uses absolute doubles, vertices stay aircraft-relative.

const N: int = 26

class Trail:
	var side: float
	var view: MeshInstance3D = MeshInstance3D.new()
	var mesh: ImmediateMesh = ImmediateMesh.new()
	var path: Array[Dictionary] = []
	var last: float = -1

	func _init(sign_: float, material: Material) -> void:
		side = sign_
		view.mesh = mesh
		view.material_override = material
		view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		view.custom_aabb = AABB(Vector3(-150, -150, -150), Vector3(300, 300, 300))
		view.visible = false
		reset()

	func reset() -> void:
		path.clear()
		for k: int in N:
			path.append({"x": 0.0, "y": 0.0, "z": 0.0, "t": -1.0, "d": 0.0})
		last = -1

	func tick(strength: float, fresh: bool, ox: float, oy: float, oz: float, eye: Vector3) -> void:
		if fresh:
			reset()
		if strength <= 0 and not view.visible:
			return
		var now: float = Sim.s.time
		var tip: Vector3 = Sim.s.orientation * Vector3(side * 5.338, .07, 1.94)
		if last < 0 or now - last >= .014:
			path.push_front(path.pop_back())
			last = now
		path[0].merge({"x": ox + tip.x, "y": oy + tip.y, "z": oz + tip.z, "t": now, "d": strength}, true)
		view.position = Frame.at(ox, oy, oz)
		var look: Vector3 = eye - view.position
		var points: PackedVector3Array = []
		var colors: PackedVector2Array = []
		var normal: Vector3
		var before: Vector3
		var peak: float = 0
		for i: int in N:
			var e: Dictionary = path[i]
			var age: float = (now - e.t) / .32
			if e.t < 0 or age >= 1:
				break
			var p: Vector3 = Vector3(e.x - ox, e.y - oy, e.z - oz)
			var axis: Vector3 = p - before if i else Sim.s.orientation * Vector3(0, 0, 1)
			before = p
			var edge: Vector3 = axis.cross(look - p).normalized()
			if i and edge.dot(normal) < 0:
				edge = -edge
			normal = edge
			# Squared: a hint in level flight, full in a hard or humid turn. The trail also ends sooner.
			var alpha: float = e.d * e.d * maxf(0, 1 - age / (.3 + .7 * e.d)) ** 2
			peak = maxf(peak, alpha)
			for j: int in 2:
				points.append(p + edge * ((1 if j else -1) * (.04 + .5 * age) * (.45 + .55 * e.d)) - Vector3(0, age * age * .68, 0))
				colors.append(Vector2(age, alpha))
		view.visible = peak > .006 and points.size() > 2
		mesh.clear_surfaces()
		if view.visible:
			mesh.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
			for k: int in points.size():
				mesh.surface_set_uv(Vector2(k % 2, colors[k].x))
				mesh.surface_set_uv2(Vector2(colors[k].y, 0))
				mesh.surface_add_vertex(points[k])
			mesh.surface_end()

var cone: MeshInstance3D = MeshInstance3D.new()
var _veil: ShaderMaterial = ShaderMaterial.new()
var _trails: Array[Trail] = []
var _previous: FlightState
var _stamp: float = -1

func _ready() -> void:
	var ribbon: ShaderMaterial = ShaderMaterial.new()
	ribbon.shader = preload("ribbon.gdshader")
	for side: float in [-1.0, 1.0]:
		var trail: Trail = Trail.new(side, ribbon)
		_trails.append(trail)
		add_child(trail.view)
	var shape: SurfaceTool = SurfaceTool.new()
	shape.begin(Mesh.PRIMITIVE_TRIANGLES)
	# An open cone along +Z, one unit wide at the near end and .35 at the far one.
	for j: int in 12:
		for k: int in 56:
			for corner: Vector2i in [Vector2i(0, 0), Vector2i(1, 0), Vector2i(1, 1), Vector2i(0, 0), Vector2i(1, 1), Vector2i(0, 1)]:
				var u: float = (k + corner.x) / 56.0
				var v: float = (j + corner.y) / 12.0
				var r: float = lerpf(1, .35, v)
				shape.set_uv(Vector2(u, v))
				shape.set_normal(Vector3(sin(u * TAU), cos(u * TAU), .65).normalized())
				shape.add_vertex(Vector3(sin(u * TAU) * r, cos(u * TAU) * r, 1 - v))
	_veil.shader = preload("veil.gdshader")
	cone.mesh = shape.commit()
	cone.material_override = _veil
	cone.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	cone.visible = false
	add_child(cone)

func update(eye: Vector3) -> void:
	var s: FlightState = Sim.s
	var fresh: bool = s != _previous or s.time < _stamp or s.time - _stamp > .16
	_stamp = s.time
	_previous = s
	var y: float = s.y + 2.17 - s.compression
	var pressure: float = Lib.smooth(Lib.clamp01((s.v - 72) / 115))
	var strength: float = 0.0 if s.ground else pressure * Lib.clamp01(.19 + Weather.wet * .42 + absf(s.load - 1) * .27 + absf(s.alpha) * 1.6)
	for trail: Trail in _trails:
		trail.tick(strength, fresh, s.x, y, s.z, eye)
	var phase: float = (s.time - s.sonicAt) / .85
	cone.visible = s.cam and phase >= 0 and phase < 1
	if cone.visible:
		var radius: float = 4.7 + 3.1 * phase
		var turn: Basis = Basis(s.orientation)
		cone.transform = Transform3D(turn * Basis.from_scale(Vector3(radius, radius, 6.7 + 1.8 * phase)), Frame.at(s.x, y, s.z) + turn * Vector3(0, 0, -3.1 + 4 * phase))
		_veil.set_shader_parameter(&"strength", .81 * sin(PI * sqrt(phase)))
