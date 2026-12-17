extends RefCounted
# const Exported := preload("res://assets/models/exported.gd")

static var _manifest: Dictionary

static func manifest() -> Dictionary:
	if _manifest.is_empty():
		_manifest = JSON.parse_string(FileAccess.get_file_as_string("res://assets/models/manifest.json"))
	return _manifest

# Use this instead of instantiate(): a scene file stores the transform before rotation_order, and Godot then keeps
# the Euler angles of the wrong order. Assigning the rotation again gives node.rotation the three.js values.
static func model(key: String) -> Node3D:
	var scene := (load("res://assets/models/%s.glb" % key) as PackedScene).instantiate() as Node3D
	for row: Dictionary in manifest().models[key].nodes.values():
		var node := scene.get_node(NodePath(row.path)) as Node3D
		node.rotation = Vector3(row.rotation[0], row.rotation[1], row.rotation[2])
	return scene
