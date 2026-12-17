extends RefCounted
# Shared by every exterior effect: materials and the quad clouds that the vertex shaders animate by INSTANCE_ID.
# Nothing here allocates after setup.

static func material(path: String, values: Dictionary = {}, priority: int = 0) -> ShaderMaterial:
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = load(path)
	m.render_priority = priority
	for key: StringName in values:
		m.set_shader_parameter(key, values[key])
	return m

static func quads(count: int) -> MultiMesh:
	var mm: MultiMesh = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = QuadMesh.new()
	mm.instance_count = count
	for i: int in count:
		mm.set_instance_transform(i, Transform3D.IDENTITY)
	return mm

# radius: how far the shader may move the quads from the node, for culling.
static func cloud(parent: Node, mm: MultiMesh, m: Material, radius: float) -> MultiMeshInstance3D:
	var o: MultiMeshInstance3D = MultiMeshInstance3D.new()
	o.multimesh = mm
	o.material_override = m
	o.custom_aabb = AABB(Vector3.ONE * -radius, Vector3.ONE * radius * 2)
	o.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	o.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	o.visible = false
	parent.add_child(o)
	return o

static func flat(parent: Node, m: Material, w: float, h: float) -> MeshInstance3D:
	var o: MeshInstance3D = MeshInstance3D.new()
	var q: QuadMesh = QuadMesh.new()
	q.size = Vector2(w, h)
	o.mesh = q
	o.material_override = m
	o.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(o)
	return o

static func lamp(parent: Node, tone: Color, reach: float, decay: float = 1.6) -> OmniLight3D:
	var o: OmniLight3D = OmniLight3D.new()
	o.light_color = tone
	o.omni_range = reach
	o.omni_attenuation = decay
	o.light_energy = 0
	o.visible = false
	parent.add_child(o)
	return o
