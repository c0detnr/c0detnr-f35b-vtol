@tool
extends EditorScenePostImport
# What glTF cannot carry, read from manifest.json: Euler order, visibility, blending, draw order, shared shading model.

func _post_import(scene: Node) -> Object:
	var manifest: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://assets/models/manifest.json"))
	var model: Dictionary = manifest.models[get_source_file().get_file().get_basename()]
	var done := {}
	for key: String in model.nodes:
		var row: Dictionary = model.nodes[key]
		var node := scene.get_node_or_null(NodePath(row.path)) as Node3D
		if node == null:
			push_error("%s: no node %s" % [get_source_file(), row.path])
			continue
		node.rotation_order = ["XYZ", "XZY", "YXZ", "YZX", "ZXY", "ZYX"].find(row.order) as EulerOrder
		node.rotation = Vector3(row.rotation[0], row.rotation[1], row.rotation[2])
		node.visible = row.visible
		if not node is MeshInstance3D:
			continue
		var mesh: Mesh = (node as MeshInstance3D).mesh
		for i in mesh.get_surface_count():
			var m := mesh.surface_get_material(i) as StandardMaterial3D
			if row.has("renderOrder"):
				m.render_priority = int(row.renderOrder)
			if not done.has(m):
				done[m] = true
				_finish(m, manifest.materials[m.resource_name], manifest.textures)
	return scene

func _finish(m: StandardMaterial3D, row: Dictionary, textures: Dictionary) -> void:
	m.diffuse_mode = BaseMaterial3D.DIFFUSE_LAMBERT
	if row.get("vertexColors", false):
		m.vertex_color_use_as_albedo = true
		m.vertex_color_is_srgb = true
	if row.get("blending") == "add":
		m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	if row.has("emissive") and row.emissive != "#000000":
		m.emission_enabled = true
		m.emission = Color.html(row.emissive)
		m.emission_energy_multiplier = row.emissiveIntensity
		if row.has("emissiveMap"):
			m.emission_texture = m.albedo_texture
			m.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY
	if row.has("map"):
		var t: Dictionary = textures[row.map]
		m.texture_repeat = t.wrapS == "repeat"
		m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC if t.mipmaps else BaseMaterial3D.TEXTURE_FILTER_LINEAR
