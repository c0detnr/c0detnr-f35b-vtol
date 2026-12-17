extends SceneTree

const Context = preload("res://src/core/canvas2d.gd")
const FRAMES: String = "res://tests/canvas_compare/frames.json"

class Drawing extends Node2D:
	var commands: Array
	var widths: Array[float] = []
	var elapsed: int
	var skip_drawing: bool

	func _draw() -> void:
		if skip_drawing:
			return
		var context: Context = Context.new(self)
		var values: Dictionary = {}
		widths.clear()
		for command: Array in commands:
			var receiver: Object = context
			var name: String = command[0]
			if name.begins_with("$"):
				var parts: PackedStringArray = name.split(".")
				receiver = values[parts[0].substr(1)]
				name = parts[1]
			var args: Array = command.slice(1)
			var id: String = ""
			if name.begins_with("="):
				var parts: PackedStringArray = name.substr(1).split(":")
				id = parts[0]
				name = parts[1]
			for i: int in range(args.size()):
				if args[i] is String and args[i].begins_with("$"):
					args[i] = values[args[i].substr(1)]
			if name == "#put":
				var data: Context.ImageData = values[command[1]]
				for i: int in range(0, data.data.size(), 4):
					var x: int = (i >> 2) % data.width
					var y: int = (i >> 2) / data.width
					data.data[i] = 238 if (x + y) % 2 == 0 else 28
					data.data[i + 1] = 128
					data.data[i + 2] = 210
					data.data[i + 3] = 255
			elif name == "#bench":
				var start: int = Time.get_ticks_usec()
				for i: int in range(1000):
					context.fillRect(float(i % 32) * 8.0, float(i / 32) * 5.0, 7.0, 4.0)
				elapsed = Time.get_ticks_usec() - start
			elif name == "measureText":
				widths.append(context.measureText(args[0]).width)
			elif name == "set":
				receiver.set(args[0], args[1])
			else:
				var result: Variant = receiver.callv(name, args)
				if not id.is_empty():
					values[id] = result


func _initialize() -> void:
	call_deferred("_run")


func _run() -> void:
	assert(Context.parseColor("#abc") == Color("#aabbcc"))
	assert(Context.parseColor("rgba(255,0,0,50%)").is_equal_approx(Color(1, 0, 0, 0.5)))
	assert(Context.parseColor("hsl(120 100% 25%)").is_equal_approx(Color(0, 0.5, 0)))
	assert(Context.parseColor("rebeccapurple") == Color("#663399"))
	var drawing: Drawing = Drawing.new()
	var context: Context = Context.new(drawing)
	context.setLineDash([2, 5, 1])
	assert(context.getLineDash() == PackedFloat32Array([2, 5, 1, 2, 5, 1]))
	context.translate(8, 4)
	context.save()
	context.scale(3, 2)
	context.restore()
	assert(context.getTransform().a == 1.0 and context.getTransform().e == 8.0)
	var output: String = ""
	for arg: String in OS.get_cmdline_user_args():
		if arg.begins_with("--out="):
			output = arg.substr(6)
	if output.is_empty():
		drawing.free()
		print("Canvas2D logic checks passed")
		quit()
		return
	var viewport: SubViewport = SubViewport.new()
	viewport.size = Vector2i(256, 160)
	viewport.transparent_bg = true
	if RenderingServer.get_current_rendering_method() != "gl_compatibility":
		viewport.msaa_2d = Viewport.MSAA_4X
	viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
	root.add_child(viewport)
	viewport.add_child(drawing)
	var frames: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(FRAMES))
	var widths: Dictionary = {}
	for name: String in frames:
		drawing.commands = frames[name]
		drawing.queue_redraw()
		viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
		await RenderingServer.frame_post_draw
		var image: Image = viewport.get_texture().get_image()
		if image.save_png(output.path_join(name + ".png")) != OK:
			quit(1)
			return
		widths[name] = drawing.widths.duplicate()
	drawing.skip_drawing = true
	drawing.queue_redraw()
	viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
	await RenderingServer.frame_post_draw
	if not viewport.get_texture().get_image().is_invisible():
		push_error("Canvas commands survived an empty redraw")
		quit(1)
		return
	var stream: FileAccess = FileAccess.open(output.path_join("metrics.json"), FileAccess.WRITE)
	stream.store_string(JSON.stringify(widths))
	stream.close()
	print("Godot: 1000 fillRect commands took %.3f ms" % (drawing.elapsed / 1000.0))
	quit()
