extends SceneTree
# godot --path godot --script res://tools/export_scene/check.gd -- [--shots=/abs/dir]
# Compares every imported model with manifest.json. With --shots (made by export.mjs) it also photographs them from the same cameras.

const Exported := preload("res://assets/models/exported.gd")

var failed := 0

func _initialize() -> void:
	var manifest := Exported.manifest()
	for key: String in manifest.models:
		_compare(key, manifest.models[key])
	for key: String in manifest.textures:
		var row: Dictionary = manifest.textures[key]
		if row.has("file") and not ResourceLoader.exists("res://assets/textures/" + String(row.file).get_file()):
			_fail("missing texture " + key)
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--shots="):
			await _photograph(arg.trim_prefix("--shots="))
	print("export check: %d problems" % failed)
	quit(mini(failed, 1))

func _fail(text: String) -> void:
	failed += 1
	printerr(text)

func _compare(key: String, model: Dictionary) -> void:
	var scene := Exported.model(key)
	for name: String in model.nodes:
		var row: Dictionary = model.nodes[name]
		var node := scene.get_node_or_null(NodePath(row.path)) as Node3D
		if node == null:
			_fail("%s: no node %s" % [key, row.path])
			continue
		for pair: Array in [["position", row.position], ["rotation", row.rotation], ["scale", row.scale]]:
			var want := Vector3(pair[1][0], pair[1][1], pair[1][2])
			if not (node.get(pair[0]) as Vector3).is_equal_approx(want) and (node.get(pair[0]) as Vector3).distance_to(want) > 2e-4:
				_fail("%s/%s %s is %s, expected %s" % [key, name, pair[0], node.get(pair[0]), want])
		var surfaces: Array = row.get("surfaces", [])
		var mesh: ArrayMesh = (node as MeshInstance3D).mesh if node is MeshInstance3D else null
		if (mesh.get_surface_count() if mesh else 0) != surfaces.size():
			_fail("%s/%s has the wrong number of surfaces" % [key, name])
			continue
		var triangles := 0
		for i in surfaces.size():
			triangles += mesh.surface_get_array_index_len(i) / 3
			if mesh.surface_find_by_name(surfaces[i]) < 0 or mesh.surface_get_material(i).resource_name != surfaces[i]:
				_fail("%s/%s surface %d is not %s" % [key, name, i, surfaces[i]])
		if triangles != int(row.get("triangles", 0)):
			_fail("%s/%s has %d triangles" % [key, name, triangles])
	scene.free()

func _photograph(folder: String) -> void:
	var view := SubViewport.new()
	view.size = Vector2i(1280, 720)
	view.own_world_3d = true
	view.msaa_3d = Viewport.MSAA_4X
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(view)
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.html("8fa6b8")
	env.sky = Sky.new()
	var panorama := PanoramaSkyMaterial.new()
	panorama.panorama = load("res://assets/textures/daylight.png")
	panorama.energy_multiplier = .36
	env.sky.sky_material = panorama
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	# three's hemisphere light and environment map together, averaged over all directions.
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(.95, .96, .97)
	env.ambient_light_energy = .42
	var world := WorldEnvironment.new()
	world.environment = env
	var sun := DirectionalLight3D.new()
	sun.light_color = Color.html("ffefdc")
	sun.light_energy = 2.7 / PI
	var camera := Camera3D.new()
	for node: Node in [world, sun, camera]:
		view.add_child(node)
	sun.look_at_from_position(Vector3(-.74, .68, -.48), Vector3.ZERO)
	for shot: Dictionary in JSON.parse_string(FileAccess.get_file_as_string(folder + "/shots.json")):
		var scene := Exported.model(shot.model)
		view.add_child(scene)
		scene.visible = true
		if shot.model == "stores":
			(scene.get_node("stores") as Node3D).visible = not shot.weapons
			(scene.get_node("weapons") as Node3D).visible = shot.weapons
			for i in 7:
				(scene.get_node("weapons/weapon%d" % (i + 1)) as Node3D).position.y = (i - 3) * -.5
		for node: MeshInstance3D in scene.find_children("*", "MeshInstance3D", true, false):
			if node.name in ["screenPlane", "hudImage", "canopyWater"]: # Shader materials, black or empty in the browser picture.
				node.visible = false
		camera.fov = shot.fov
		camera.near = .018 if shot.model == "cockpit" else .1
		camera.far = 5000
		camera.look_at_from_position(Vector3(shot.from[0], shot.from[1], shot.from[2]), Vector3(shot.to[0], shot.to[1], shot.to[2]))
		for i in 2:
			await process_frame
		await RenderingServer.frame_post_draw
		print("%s %s: %d draw calls, %d triangles" % [shot.model, shot.view, RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME), RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)])
		view.get_texture().get_image().save_png("%s/%s_%s_godot.png" % [folder, shot.model, shot.view])
		scene.free()
