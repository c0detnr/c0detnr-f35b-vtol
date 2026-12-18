extends SceneTree
# With a rendering display, pass -- --capture to also save matching approaches in user://.

func _initialize() -> void:
	run.call_deferred()

func run() -> void:
	await process_frame
	var game := root.get_node("Game")
	var geo := root.get_node("Geo")
	var frame := root.get_node("Frame")
	var main := (load("res://src/core/main.tscn") as PackedScene).instantiate()
	root.add_child(main)
	while main.loading:
		await process_frame
	main.set_process(false)
	game.menu.close()
	var world: Node = game.world
	var failed := false
	for field: Dictionary in [geo.airfields[0], geo.airfields[1], geo.airfields[0]]:
		for sky: String in ["DAY", "NIGHT"]:
			root.get_node("Flight").startFlight({"start": "runway", "time": sky})
			var sim := root.get_node("Sim")
			sim.action(field.id)
			sim.s.x = field.x
			sim.s.z = field.z + 2000
			sim.s.y = field.y + 48
			game.transitionStart = -INF
			main.frame(0)
			var deadline := Time.get_ticks_msec() + 20000
			while not world.call("ready") and Time.get_ticks_msec() < deadline:
				main.frame(0)
				await process_frame
			main.frame(0)
			if not world.patches.has(field.id) or sim.target().d != 2000:
				push_error("Missing runway or shifted NAV at " + field.name)
				failed = true
			if "--capture" in OS.get_cmdline_user_args():
				await RenderingServer.frame_post_draw
				var path := "user://%s-%s.png" % [field.name, sky]
				if root.get_texture().get_image().save_png(path) != OK:
					failed = true
			for side: int in [-1, 1]:
				for degrees: int in [2, 3, 4]:
					var eye: Vector3 = frame.at(field.x, field.y + 0.8 + tan(deg_to_rad(degrees)) * 1000,
						field.z + side * (geo.RUNWAY_LENGTH / 2 + 700))
					world._approachLights(eye)
					var lamps: MultiMeshInstance3D = world._papi
					# Dummy rendering does not retain instance colours.
					var white: int = world._papiWhite
					if DisplayServer.get_name() != "headless":
						white = 0
						for i: int in 4:
							if lamps.multimesh.get_instance_color(i).g > 0.5:
								white += 1
					if not lamps.visible or white != (degrees - 2) * 2 or (lamps.position.x - eye.x) * side >= 0:
						push_error("Approach lights at %s %s %d degrees, %d white" % [field.name, sky, degrees, white])
						failed = true
		print("Approach checked at ", field.name, " ", field.id)
	await main.stopAudio()
	main.queue_free()
	await process_frame
	quit(1 if failed else 0)
