extends RefCounted
# A single relief raster and vector paths in world metres. Only the worker writes
# these fields, and the chart reads them after wait_for_task_completion.
var area: Rect2
var image: Image
var rivers: Array[PackedVector2Array] = []
var roads: Array[PackedVector2Array] = []

func collect(bounds: Rect2) -> void:
	area = bounds
	var step := bounds.size.x / (300.0 if OS.has_feature("web") else 480.0)
	var w := roundi(bounds.size.x / step)
	var h := roundi(bounds.size.y / step)
	var samples := PackedFloat32Array()
	samples.resize((w + 2) * (h + 2))
	for j: int in h + 2:
		for i: int in w + 2:
			samples[j * (w + 2) + i] = Geo.raw(bounds.position.x + (i - 0.5) * step, bounds.position.y + (j - 0.5) * step)
	image = Image.create_empty(w, h, false, Image.FORMAT_RGB8)
	var water := Color("123449")
	var shelf := Color("236074")
	var plain := Color("375650")
	var ridge := Color("77785c")
	var peak := Color("b4aa90")
	for j: int in h:
		for i: int in w:
			var k := (j + 1) * (w + 2) + i + 1
			var y := samples[k]
			var tone: Color
			if y < 0:
				tone = shelf.lerp(water, minf(1, -y / 125))
			else:
				tone = plain.lerp(ridge, y / 950) if y < 950 else ridge.lerp(peak, minf(1, (y - 950) / 1400))
				var slope := (samples[k+1] - samples[k-1] + samples[k+w+2] - samples[k-w-2]) / step
				tone *= clampf(0.96 + 0.64 * slope, 0.53, 1.42)
				if minf(samples[k-1], samples[k-w-2]) < 0 or minf(samples[k+1], samples[k+w+2]) < 0:
					tone = Color("75998c")
			image.set_pixel(i, j, tone)
	var center := bounds.get_center()
	var reach := bounds.size.x * 0.5
	if reach < 95000:
		paths(Geo.rivers.within(center.x, center.y, reach), rivers)
		paths(Geo.roads.within(center.x, center.y, reach), roads)

func paths(source: Array, output: Array[PackedVector2Array]) -> void:
	for path: Dictionary in source:
		var line := PackedVector2Array()
		for i: int in range(0, path.x.size(), 3 if area.size.x > 45000 else 1):
			line.append(Vector2(path.x[i], path.z[i]))
		if line.size() >= 2:
			output.append(line)
