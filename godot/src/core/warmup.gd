extends RefCounted
# Draws every object of the scene for some frames behind the loading screen, hidden and distant ones too,
# so that the GPU pipelines compile there and not in the middle of a flight.

var _undo: Array[Callable] = []
var frames: int = 0

func show(scene: Node) -> void:
	frames += 1
	for node: Node in scene.find_children("*", "Node3D", true, false):
		if not node.visible:
			node.visible = true
			_undo.append(node.set.bind(&"visible", false))
		var shape: GeometryInstance3D = node as GeometryInstance3D
		if not shape:
			continue
		_undo.append(shape.set.bind(&"extra_cull_margin", shape.extra_cull_margin))
		shape.extra_cull_margin = 16384
		var crowd: MultiMesh = shape.multimesh if shape is MultiMeshInstance3D else null
		if crowd and crowd.visible_instance_count == 0 and crowd.instance_count > 0:
			crowd.visible_instance_count = 1
			_undo.append(crowd.set.bind(&"visible_instance_count", 0))

func restore() -> void:
	# In reverse, so a property changed twice ends at its first value.
	while not _undo.is_empty():
		_undo.pop_back().call()
