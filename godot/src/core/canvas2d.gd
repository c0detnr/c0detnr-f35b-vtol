class_name Canvas2D
extends RefCounted

# The owner retains the server items between redraws. Each batch occupies one
# position in draw order, even when a save/restore changes the active mask.
class DrawList extends RefCounted:
	var root: RID = RenderingServer.canvas_item_create()
	var items: Array[RID] = []
	var materials: Array[ShaderMaterial] = []
	var textures: Array[Texture2D] = []
	var used: int = 0
	var isolated: bool = false

	func _notification(what: int) -> void:
		if what == NOTIFICATION_PREDELETE:
			for item: RID in items:
				RenderingServer.free_rid(item)
			RenderingServer.free_rid(root)

	func reset() -> void:
		for i: int in range(used):
			RenderingServer.canvas_item_clear(items[i])
		used = 0
		textures.clear()
		if isolated:
			RenderingServer.canvas_item_clear(root)
			RenderingServer.canvas_item_set_canvas_group_mode(root, RenderingServer.CANVAS_GROUP_MODE_DISABLED)
			isolated = false

	func isolate() -> void:
		if not isolated:
			RenderingServer.canvas_item_set_canvas_group_mode(
				root, RenderingServer.CANVAS_GROUP_MODE_TRANSPARENT, 0.0, true, 0.0)
			isolated = true

	func batch() -> RID:
		var index: int = used
		used += 1
		if index == items.size():
			var item: RID = RenderingServer.canvas_item_create()
			RenderingServer.canvas_item_set_parent(item, root)
			RenderingServer.canvas_item_set_draw_index(item, index)
			items.append(item)
			materials.append(null)
		return items[index]


class CanvasGradient extends RefCounted:
	var kind: int
	var start: Vector3
	var end: Vector3
	var ramp: GradientTexture1D
	var parser: Callable
	var sampled: bool = false

	func _init(type: int, from: Vector3, to: Vector3, color_parser: Callable) -> void:
		kind = type
		parser = color_parser
		start = from
		end = to
		var stops: Gradient = Gradient.new()
		stops.offsets = PackedFloat32Array()
		stops.colors = PackedColorArray()
		ramp = GradientTexture1D.new()
		ramp.width = 1024
		ramp.gradient = stops

	func addColorStop(offset: float, color: Variant) -> void:
		var parsed: Color = parser.call(color, Color(-1, 0, 0))
		if offset >= 0.0 and offset <= 1.0 and parsed.r >= 0.0:
			if sampled:
				var stops: Gradient = ramp.gradient.duplicate() as Gradient
				ramp = GradientTexture1D.new()
				ramp.width = 1024
				ramp.gradient = stops
				sampled = false
			ramp.gradient.add_point(offset, parsed)


class Pattern extends RefCounted:
	var texture: Texture2D
	var repetition: String
	var matrix: Transform2D = Transform2D.IDENTITY

	func setTransform(value: Transform2D) -> void:
		matrix = value


class ImageData extends RefCounted:
	var width: int
	var height: int
	var data: PackedByteArray

	func _init(w: int, h: int) -> void:
		width = absi(w)
		height = absi(h)
		data.resize(width * height * 4)


class Metrics extends RefCounted:
	var width: float
	var fontBoundingBoxAscent: float
	var fontBoundingBoxDescent: float


class FontSpec extends RefCounted:
	var face: Font
	var size: int
	var scale: float
	var spacing: float
	var top: float
	var ascent: float
	var descent: float



const META: StringName = &"_canvas2d_draw_list"
const PAINT_SHADER: String = """
render_mode unshaded, %s;
uniform vec3 local_x;
uniform vec3 local_y;
uniform vec3 paint_x;
uniform vec3 paint_y;
uniform int paint_kind;
uniform sampler2D paint_image : source_color, filter_linear, repeat_disable;
uniform vec3 start;
uniform vec3 end;
uniform vec2 image_size;
uniform ivec2 pattern_repeat;
uniform sampler2D pattern_image : source_color, filter_linear, repeat_enable;
uniform sampler2D masks : filter_nearest;
uniform int mask_count;
uniform bool soft_mask;
uniform bool clear_pixels;
varying vec2 point;
void vertex() {
	vec3 p = vec3(VERTEX, 1.0);
	point = vec2(dot(p, local_x), dot(p, local_y));
}
float coverage(vec2 p, vec4 header, int first) {
	int winding = 0;
	float distance_to_edge = 1e20;
	for (int j = 0; j < int(header.x); j++) {
		vec4 e = texelFetch(masks, ivec2(j + first, 0), 0);
		vec2 ab = e.zw - e.xy;
		vec2 ap = p - e.xy;
		if ((e.y > p.y) != (e.w > p.y) && p.x < e.x + ap.y * ab.x / ab.y) {
			winding += e.w > e.y ? 1 : -1;
		}
		vec2 v = ap - ab * clamp(dot(ap, ab) / max(dot(ab, ab), 1e-10), 0.0, 1.0);
		distance_to_edge = min(distance_to_edge, dot(v, v));
	}
	bool inside = header.y > 0.0 ? winding %% 2 != 0 : winding != 0;
	float d = sqrt(distance_to_edge) * (inside ? 1.0 : -1.0);
	float feather = max(length(fwidth(p)) * 0.35, 0.001);
	if (header.z > 0.0) {
		feather = header.z;
	}
	return smoothstep(-feather, feather, d);
}
void fragment() {
	float alpha = 1.0;
	int cursor = 0;
	for (int i = 0; i < mask_count; i++) {
		vec4 header = texelFetch(masks, ivec2(cursor, 0), 0);
		vec2 p = point;
		if (soft_mask && i == mask_count - 1) {
			p -= vec2(header.w, texelFetch(masks, ivec2(cursor + 1, 0), 0).x);
			cursor++;
		}
		alpha *= coverage(p, header, cursor + 1);
		cursor += int(header.x) + 1;
	}
	if (alpha <= 0.0) {
		discard;
	}
	if (paint_kind != 0) {
		vec3 p = vec3(point, 1.0);
		vec2 uv = vec2(dot(p, paint_x), dot(p, paint_y));
		vec2 delta = end.xy - start.xy;
		vec2 q = uv - start.xy;
		float t = 0.0;
		if (paint_kind == 1) {
			float len = dot(delta, delta);
			if (len == 0.0) { discard; }
			t = dot(q, delta) / len;
		} else if (paint_kind == 2) {
			float dr = end.z - start.z;
			float a = dot(delta, delta) - dr * dr;
			float b = -2.0 * (dot(q, delta) + start.z * dr);
			float c = dot(q, q) - start.z * start.z;
			if (abs(a) < 0.00001) {
				if (abs(b) < 0.00001) { discard; }
				t = -c / b;
			} else {
				float d = b * b - 4.0 * a * c;
				if (d < 0.0) { discard; }
				float first = (-b + sqrt(d)) / (2.0 * a);
				float second = (-b - sqrt(d)) / (2.0 * a);
				t = max(first, second);
				if (start.z + t * dr < 0.0) { t = min(first, second); }
			}
			if (start.z + t * dr < 0.0) { discard; }
		} else {
			uv /= image_size;
			if ((pattern_repeat.x == 0 && (uv.x < 0.0 || uv.x >= 1.0)) ||
			    (pattern_repeat.y == 0 && (uv.y < 0.0 || uv.y >= 1.0))) { discard; }
			COLOR *= texture(pattern_image, uv);
		}
		if (paint_kind < 3) {
			COLOR *= texture(paint_image, vec2((clamp(t, 0.0, 1.0) * 1023.0 + 0.5) / 1024.0, 0.5));
		}
	}
	COLOR.a *= alpha;
	if (clear_pixels) { COLOR = vec4(0.0); }
}
"""

class ClipMask extends RefCounted:
	var texture: ImageTexture
	var count: int = 0
	var bounds: Rect2
	var pixels: PackedFloat32Array

	func upload() -> void:
		if count > 0:
			texture = ImageTexture.create_from_image(Image.create_from_data(
				pixels.size() / 4, 1, false, Image.FORMAT_RGBAF, pixels.to_byte_array()))


static var _colors: Dictionary[String, Color] = {}
static var _faces: Dictionary[String, Font] = {}
static var _fonts: Dictionary[String, FontSpec] = {}
static var _shaders: Dictionary[String, Shader] = {}
static var _font_pattern: RegEx

var fillStyle: Variant = Color.BLACK:
	set(value):
		fillStyle = _valid_paint(value, fillStyle)
var strokeStyle: Variant = Color.BLACK:
	set(value):
		strokeStyle = _valid_paint(value, strokeStyle)
var lineWidth: float = 1.0:
	set(value):
		if is_finite(value) and value > 0.0:
			lineWidth = value
var lineCap: String = "butt"
var lineJoin: String = "miter"
var miterLimit: float = 10.0
var lineDashOffset: float = 0.0
var globalAlpha: float = 1.0:
	set(value):
		if value >= 0.0 and value <= 1.0:
			globalAlpha = value
var globalCompositeOperation: String = "source-over":
	set(value):
		if value in ["source-over", "lighter", "copy"]:
			globalCompositeOperation = value
var font: String = "10px sans-serif"
var textAlign: String = "start"
var textBaseline: String = "alphabetic"
var letterSpacing: Variant = "0px"
var shadowColor: Variant = Color.TRANSPARENT:
	set(value):
		shadowColor = parseColor(value, shadowColor)
var shadowBlur: float = 0.0
var shadowOffsetX: float = 0.0
var shadowOffsetY: float = 0.0
var imageSmoothingEnabled: bool = true

var _owner: CanvasItem
var _list: DrawList
var _stack: Array[Dictionary] = []
var _matrix: Transform2D = Transform2D.IDENTITY
var _path: Array[PackedVector2Array] = []
var _closed: Array[bool] = []
var _dash: PackedFloat32Array
var _mask: ClipMask
var _batch: RID
var _batch_index: int = -1
var _batch_matrix: Transform2D
var _batch_mask: ClipMask
var _batch_paint: Variant
var _batch_ramp: GradientTexture1D
var _batch_paint_matrix: Transform2D
var _batch_blend: String
var _batch_filter: RenderingServer.CanvasItemTextureFilter
var _batch_clear: bool

func _init(owner: CanvasItem) -> void:
	_owner = owner
	if owner.has_meta(META):
		_list = owner.get_meta(META) as DrawList
	else:
		_list = DrawList.new()
		owner.set_meta(META, _list)
		owner.draw.connect(_list.reset)
		RenderingServer.canvas_item_set_parent(_list.root, owner.get_canvas_item())


static func parseColor(value: Variant, fallback: Color = Color.TRANSPARENT) -> Color:
	if value is Color:
		return value
	if not value is String:
		return fallback
	var key: String = value.strip_edges().to_lower()
	if _colors.has(key):
		return _colors[key]
	var color: Color = Color(-1, 0, 0)
	var open: int = key.find("(")
	if open > 0 and key.ends_with(")"):
		var kind: String = key.left(open)
		var args: PackedStringArray = key.substr(open + 1, key.length() - open - 2).replace(
			",", " ").replace("/", " ").split(" ", false)
		if args.size() in [3, 4] and kind in ["rgb", "rgba", "hsl", "hsla"]:
			var alpha: float = _component(args[3], 1.0) if args.size() == 4 else 1.0
			if kind.begins_with("rgb"):
				color = Color(_component(args[0], 255.0), _component(args[1], 255.0),
					_component(args[2], 255.0), alpha)
			else:
				var angle: float = args[0].to_float() / 360.0
				if args[0].ends_with("turn"):
					angle = args[0].to_float()
				elif args[0].ends_with("grad"):
					angle = args[0].to_float() / 400.0
				elif args[0].ends_with("rad"):
					angle = args[0].to_float() / TAU
				var lightness: float = _component(args[2], 1.0)
				var saturation: float = _component(args[1], 1.0)
				var value_hsv: float = lightness + saturation * minf(lightness, 1.0 - lightness)
				var saturation_hsv: float = 2.0 * (1.0 - lightness / value_hsv) if value_hsv > 0.0 else 0.0
				color = Color.from_hsv(fposmod(angle, 1.0), saturation_hsv, value_hsv, alpha)
	elif key == "transparent":
		color = Color(0, 0, 0, 0)
	elif key == "green":
		color = Color(0.0, 128.0 / 255.0, 0.0)
	elif key in ["gray", "grey"]:
		color = Color(128.0 / 255.0, 128.0 / 255.0, 128.0 / 255.0)
	elif key == "maroon":
		color = Color(128.0 / 255.0, 0.0, 0.0)
	elif key == "purple":
		color = Color(128.0 / 255.0, 0.0, 128.0 / 255.0)
	elif key == "rebeccapurple":
		color = Color("#663399")
	elif key.begins_with("#") and Color.html_is_valid(key):
		color = Color.html(key)
	else:
		color = Color.from_string(key, color)
	if color.r < 0.0:
		return fallback
	if _colors.size() >= 4096:
		_colors.clear()
	_colors[key] = color
	return color


static func _component(token: String, divisor: float) -> float:
	return clampf(token.to_float() / (100.0 if token.ends_with("%") else divisor), 0.0, 1.0)


static func _valid_paint(value: Variant, fallback: Variant) -> Variant:
	if value is CanvasGradient or value is Pattern:
		return value
	var color: Color = parseColor(value, Color(-1, 0, 0))
	return color if color.r >= 0.0 else fallback


func save() -> void:
	_stack.append({
		"fillStyle": fillStyle, "strokeStyle": strokeStyle, "lineWidth": lineWidth,
		"lineCap": lineCap, "lineJoin": lineJoin, "miterLimit": miterLimit,
		"lineDashOffset": lineDashOffset, "globalAlpha": globalAlpha,
		"globalCompositeOperation": globalCompositeOperation, "font": font,
		"textAlign": textAlign, "textBaseline": textBaseline, "letterSpacing": letterSpacing,
		"shadowColor": shadowColor, "shadowBlur": shadowBlur,
		"shadowOffsetX": shadowOffsetX, "shadowOffsetY": shadowOffsetY,
		"imageSmoothingEnabled": imageSmoothingEnabled,
		"matrix": _matrix, "dash": _dash, "mask": _mask,
	})


func restore() -> void:
	if _stack.is_empty():
		return
	var state: Dictionary = _stack.pop_back()
	_matrix = state.matrix
	_dash = state.dash
	_mask = state.mask
	state.erase("matrix")
	state.erase("dash")
	state.erase("mask")
	for key: String in state:
		set(key, state[key])


func translate(x: float, y: float) -> void:
	_matrix = _matrix.translated_local(Vector2(x, y))


func rotate(angle: float) -> void:
	_matrix *= Transform2D(angle, Vector2.ZERO)


func scale(x: float, y: float) -> void:
	_matrix = _matrix.scaled_local(Vector2(x, y))


func transform(a: float, b: float, c: float, d: float, e: float, f: float) -> void:
	_matrix *= Transform2D(Vector2(a, b), Vector2(c, d), Vector2(e, f))


func setTransform(a: Variant, b: float = 0.0, c: float = 0.0, d: float = 1.0,
		e: float = 0.0, f: float = 0.0) -> void:
	if a is Transform2D:
		_matrix = a
	elif a is Dictionary:
		setTransform(a.a, a.b, a.c, a.d, a.e, a.f)
	else:
		_matrix = Transform2D(Vector2(float(a), b), Vector2(c, d), Vector2(e, f))


func resetTransform() -> void:
	_matrix = Transform2D.IDENTITY


func getTransform() -> Dictionary[String, float]:
	return {"a": _matrix.x.x, "b": _matrix.x.y, "c": _matrix.y.x, "d": _matrix.y.y,
		"e": _matrix.origin.x, "f": _matrix.origin.y}


func beginPath() -> void:
	_path.clear()
	_closed.clear()


func moveTo(x: float, y: float) -> void:
	_move(_matrix * Vector2(x, y))


func _move(point: Vector2) -> void:
	_path.append(PackedVector2Array([point]))
	_closed.append(false)


func lineTo(x: float, y: float) -> void:
	_extend(PackedVector2Array([_matrix * Vector2(x, y)]))


func _extend(points: PackedVector2Array) -> void:
	if _path.is_empty():
		_move(points[0])
	if _closed[-1]:
		_move(_path[-1][0])
	var subpath: PackedVector2Array = _path[-1]
	if subpath[-1].is_equal_approx(points[0]):
		points = points.slice(1)
	subpath.append_array(points)
	_path[-1] = subpath


func closePath() -> void:
	if not _path.is_empty():
		_closed[-1] = true


func rect(x: float, y: float, w: float, h: float) -> void:
	_path.append(_matrix * _rect_points(Rect2(x, y, w, h)))
	_closed.append(true)


static func _rect_points(box: Rect2) -> PackedVector2Array:
	return PackedVector2Array([box.position, Vector2(box.end.x, box.position.y),
		box.end, Vector2(box.position.x, box.end.y)])


func roundRect(x: float, y: float, w: float, h: float, radii: Variant = 0.0) -> void:
	var values: Array = radii if radii is Array else [radii]
	if values.is_empty() or values.size() > 4:
		return
	var corners: Array[Vector2] = []
	for i: int in [0, 1 if values.size() >= 2 else 0, 2 if values.size() >= 3 else 0,
			3 if values.size() == 4 else (1 if values.size() >= 2 else 0)]:
		var value: Variant = values[i]
		var radius: Vector2 = value if value is Vector2 else Vector2.ONE * float(value)
		if radius.x < 0.0 or radius.y < 0.0:
			return
		corners.append(radius)
	if w < 0.0:
		corners = [corners[1], corners[0], corners[3], corners[2]]
	if h < 0.0:
		corners = [corners[3], corners[2], corners[1], corners[0]]
	var bounds: Rect2 = Rect2(x, y, w, h).abs()
	var factor: float = 1.0
	for i: int in range(4):
		var j: int = (i + 1) % 4
		if i % 2 == 0:
			factor = minf(factor, bounds.size.x / maxf(corners[i].x + corners[j].x, 0.000001))
		else:
			factor = minf(factor, bounds.size.y / maxf(corners[i].y + corners[j].y, 0.000001))
	var points: PackedVector2Array
	var signs: Array[Vector2] = [Vector2.ONE, Vector2(-1, 1), -Vector2.ONE, Vector2(1, -1)]
	var starts: PackedVector2Array = _rect_points(bounds)
	for i: int in range(4):
		var radius: Vector2 = corners[i] * factor
		var center: Vector2 = starts[i] + signs[i] * radius
		points.append_array(_arc_points(center, radius, 0.0, PI + i * PI / 2.0, PI / 2.0))
	if (w < 0.0) != (h < 0.0):
		points.reverse()
	_path.append(points)
	_closed.append(true)


func arc(x: float, y: float, radius: float, start: float, end: float,
		counterclockwise: bool = false) -> void:
	ellipse(x, y, radius, radius, 0.0, start, end, counterclockwise)


func ellipse(x: float, y: float, rx: float, ry: float, rotation: float,
		start: float, end: float, counterclockwise: bool = false) -> void:
	if rx < 0.0 or ry < 0.0:
		return
	var sweep: float = end - start
	if (sweep >= TAU and not counterclockwise) or (sweep <= -TAU and counterclockwise):
		sweep = -TAU if counterclockwise else TAU
	elif (sweep > 0.0 and counterclockwise) or (sweep < 0.0 and not counterclockwise):
		sweep = -fposmod(-sweep, TAU) if counterclockwise else fposmod(sweep, TAU)
	_extend(_arc_points(Vector2(x, y), Vector2(rx, ry), rotation, start, sweep))


func _arc_points(center: Vector2, radius: Vector2, angle: float, start: float,
		sweep: float) -> PackedVector2Array:
	var span: float = radius[maxi(radius.max_axis_index(), 0)] * maxf(_matrix.x.length(), _matrix.y.length())
	var steps: int = clampi(ceili(absf(sweep) * sqrt(maxf(span, 1.0))), 1, 1024)
	var m: Transform2D = _matrix * Transform2D(angle, center)
	var points: PackedVector2Array
	points.resize(steps + 1)
	for i: int in range(steps + 1):
		points[i] = m * (Vector2.from_angle(start + sweep * i / steps) * radius)
	return points


func quadraticCurveTo(cx: float, cy: float, x: float, y: float) -> void:
	var control: Vector2 = _matrix * Vector2(cx, cy)
	var end: Vector2 = _matrix * Vector2(x, y)
	if _path.is_empty():
		_move(control)
	var start: Vector2 = _current()
	_bezier(start.lerp(control, 2.0 / 3.0), end.lerp(control, 2.0 / 3.0), end)


func bezierCurveTo(x1: float, y1: float, x2: float, y2: float, x: float, y: float) -> void:
	var control: Vector2 = _matrix * Vector2(x1, y1)
	if _path.is_empty():
		_move(control)
	_bezier(control, _matrix * Vector2(x2, y2), _matrix * Vector2(x, y))


func _current() -> Vector2:
	return _path[-1][0] if _closed[-1] else _path[-1][-1]


func _bezier(a: Vector2, b: Vector2, end: Vector2) -> void:
	var start: Vector2 = _current()
	var length: float = start.distance_to(a) + a.distance_to(b) + b.distance_to(end)
	var steps: int = clampi(ceili(sqrt(length) * 2.0), 1, 256)
	var points: PackedVector2Array
	points.resize(steps)
	for i: int in range(steps):
		points[i] = start.bezier_interpolate(a, b, end, float(i + 1) / steps)
	_extend(points)


func setLineDash(segments: Variant) -> void:
	var dash: PackedFloat32Array = PackedFloat32Array(segments).duplicate()
	var total: float = 0.0
	for length: float in dash:
		if length < 0.0 or not is_finite(length):
			return
		total += length
	if total == 0.0:
		dash.clear()
	elif dash.size() % 2 == 1:
		dash.append_array(dash.duplicate())
	_dash = dash


func getLineDash() -> PackedFloat32Array:
	return _dash.duplicate()


func createLinearGradient(x0: float, y0: float, x1: float, y1: float) -> CanvasGradient:
	return CanvasGradient.new(1, Vector3(x0, y0, 0), Vector3(x1, y1, 0), parseColor)


func createRadialGradient(x0: float, y0: float, r0: float,
		x1: float, y1: float, r1: float) -> CanvasGradient:
	return CanvasGradient.new(2, Vector3(x0, y0, r0), Vector3(x1, y1, r1), parseColor)


func createPattern(image: Variant, repetition: String = "repeat") -> Pattern:
	var pattern: Pattern = Pattern.new()
	pattern.texture = _as_texture(image)
	pattern.repetition = repetition
	return pattern


static func _inverse(matrix: Transform2D) -> Transform2D:
	return matrix.affine_inverse() if matrix.determinant() != 0.0 else Transform2D.IDENTITY


static func _bounds(paths: Array[PackedVector2Array]) -> Rect2:
	var box: Rect2 = Rect2(paths[0][0], Vector2.ZERO)
	for path: PackedVector2Array in paths:
		for point: Vector2 in path:
			box = box.expand(point)
	return box


static func _edges(paths: Array[PackedVector2Array]) -> PackedFloat32Array:
	var edges: PackedFloat32Array
	for path: PackedVector2Array in paths:
		if path.size() < 3:
			continue
		var previous: Vector2 = path[-1]
		for point: Vector2 in path:
			if not point.is_equal_approx(previous):
				edges.append_array(PackedFloat32Array([previous.x, previous.y, point.x, point.y]))
			previous = point
	return edges


func clip(rule: String = "nonzero") -> void:
	var mask: ClipMask = ClipMask.new()
	mask.bounds = _bounds(_path) if not _path.is_empty() else Rect2()
	if _mask != null:
		mask.bounds = _mask.bounds.intersection(mask.bounds)
		mask.pixels = _mask.pixels
		mask.count = _mask.count
	var is_rect: bool = _path.size() == 1 and _path[0].size() == 4
	if is_rect:
		var points: PackedVector2Array = _path[0]
		for i: int in range(4):
			var delta: Vector2 = points[(i + 1) % 4] - points[i]
			is_rect = is_rect and (is_zero_approx(delta.x) or is_zero_approx(delta.y))
	if not is_rect:
		var edges: PackedFloat32Array = _edges(_path)
		mask.pixels.append_array(PackedFloat32Array([edges.size() / 4.0, float(rule == "evenodd"), 0, 0]))
		mask.pixels.append_array(edges)
		mask.count += 1
	mask.upload()
	_mask = mask


static func _shader(blend: String) -> Shader:
	if not _shaders.has(blend):
		var shader: Shader = Shader.new()
		shader.code = "shader_type canvas_item;\n" + PAINT_SHADER % blend
		_shaders[blend] = shader
	return _shaders[blend]


static func _uniform_transform(material: ShaderMaterial, prefix: String, matrix: Transform2D) -> void:
	material.set_shader_parameter(prefix + "_x", Vector3(matrix.x.x, matrix.y.x, matrix.origin.x))
	material.set_shader_parameter(prefix + "_y", Vector3(matrix.x.y, matrix.y.y, matrix.origin.y))


func _target(matrix: Transform2D, paint: Variant, mask: ClipMask, blend: String,
		clear: bool = false, soft: bool = false) -> RID:
	if blend != "blend_mix":
		_list.isolate()
	var special: bool = paint is CanvasGradient or paint is Pattern
	var shader_needed: bool = special or (mask != null and mask.count > 0) or blend != "blend_mix"
	var filter: RenderingServer.CanvasItemTextureFilter = RenderingServer.CANVAS_ITEM_TEXTURE_FILTER_LINEAR 		if imageSmoothingEnabled else RenderingServer.CANVAS_ITEM_TEXTURE_FILTER_NEAREST
	var material_paint: Variant = paint if special else null
	var ramp: GradientTexture1D = paint.ramp if paint is CanvasGradient else null
	var paint_matrix: Transform2D = _matrix * paint.matrix if paint is Pattern else _matrix
	if not _batch.is_valid() or _batch_index != _list.used - 1 or mask != _batch_mask or material_paint != _batch_paint 			or blend != _batch_blend or filter != _batch_filter or clear != _batch_clear 			or (shader_needed and matrix != _batch_matrix) \
			or (special and paint_matrix != _batch_paint_matrix) or ramp != _batch_ramp or soft:
		_batch_index = _list.used
		_batch = _list.batch()
		_batch_matrix = matrix
		_batch_mask = mask
		_batch_paint = material_paint
		_batch_paint_matrix = paint_matrix
		_batch_ramp = ramp
		_batch_blend = blend
		_batch_filter = filter
		_batch_clear = clear
		RenderingServer.canvas_item_set_default_texture_filter(_batch, filter)
		RenderingServer.canvas_item_set_clip(_batch, mask != null)
		RenderingServer.canvas_item_set_custom_rect(_batch, mask != null,
			mask.bounds if mask != null else Rect2())
		if shader_needed:
			var material: ShaderMaterial = _list.materials[_batch_index]
			if material == null:
				material = ShaderMaterial.new()
				_list.materials[_batch_index] = material
			material.shader = _shader(blend)
			_uniform_transform(material, "local", matrix)
			material.set_shader_parameter("mask_count", mask.count if mask != null else 0)
			material.set_shader_parameter("masks", mask.texture if mask != null else null)
			material.set_shader_parameter("soft_mask", soft)
			material.set_shader_parameter("clear_pixels", clear)
			var kind: int = 0
			if paint is CanvasGradient:
				var gradient: CanvasGradient = paint
				gradient.sampled = true
				kind = gradient.kind
				_uniform_transform(material, "paint", _inverse(paint_matrix))
				material.set_shader_parameter("start", gradient.start)
				material.set_shader_parameter("end", gradient.end)
				material.set_shader_parameter("paint_image", gradient.ramp)
			elif paint is Pattern and paint.texture != null:
				var pattern: Pattern = paint
				kind = 3
				_uniform_transform(material, "paint", _inverse(paint_matrix))
				material.set_shader_parameter("pattern_image", pattern.texture)
				material.set_shader_parameter("image_size", pattern.texture.get_size())
				material.set_shader_parameter("pattern_repeat", Vector2i(
					int(pattern.repetition in ["repeat", "repeat-x"]),
					int(pattern.repetition in ["repeat", "repeat-y"])))
			material.set_shader_parameter("paint_kind", kind)
			RenderingServer.canvas_item_set_material(_batch, material.get_rid())
		else:
			RenderingServer.canvas_item_set_material(_batch, RID())
		RenderingServer.canvas_item_add_set_transform(_batch, matrix)
	elif matrix != _batch_matrix:
		_batch_matrix = matrix
		RenderingServer.canvas_item_add_set_transform(_batch, matrix)
	return _batch


func _blend() -> String:
	return "blend_add" if globalCompositeOperation == "lighter" else "blend_mix"


func _prepare_composite() -> void:
	if globalCompositeOperation == "copy" and _list.used > 0:
		var viewport: Rect2 = _owner.get_viewport_rect()
		var area: PackedVector2Array = _inverse(_owner.get_global_transform_with_canvas()) * _rect_points(viewport)
		var item: RID = _target(Transform2D.IDENTITY, null, _mask, "blend_disabled", true)
		RenderingServer.canvas_item_add_polygon(item, area, PackedColorArray([Color.WHITE]))


func _ink(paint: Variant) -> Color:
	var color: Color = paint if paint is Color else Color.WHITE
	if (paint is CanvasGradient and paint.ramp.gradient.get_point_count() == 0) \
			or (paint is Pattern and paint.texture == null):
		color.a = 0.0
	color.a *= globalAlpha
	return color


func fillRect(x: float, y: float, w: float, h: float) -> void:
	var box: Rect2 = Rect2(x, y, w, h).abs()
	if not box.has_area() or _matrix.determinant() == 0.0:
		return
	_prepare_composite()
	if _has_shadow():
		_shadow([_matrix * _rect_points(box)], "nonzero")
	var item: RID = _target(_matrix, fillStyle, _mask, _blend())
	RenderingServer.canvas_item_add_rect(item, box, _ink(fillStyle))


func strokeRect(x: float, y: float, w: float, h: float) -> void:
	if _matrix.determinant() == 0.0 or (w == 0.0 and h == 0.0):
		return
	_prepare_composite()
	_stroke_polyline(_rect_points(Rect2(x, y, w, h)), w != 0.0 and h != 0.0)


func clearRect(x: float, y: float, w: float, h: float) -> void:
	if _list.used == 0 or _matrix.determinant() == 0.0:
		return
	var item: RID = _target(_matrix, null, _mask, "blend_disabled", true)
	RenderingServer.canvas_item_add_rect(item, Rect2(x, y, w, h).abs(), Color.WHITE)


func fill(rule: String = "nonzero") -> void:
	if _path.is_empty():
		return
	_prepare_composite()
	if _has_shadow():
		_shadow(_path, rule)
	var item: RID = _target(Transform2D.IDENTITY, fillStyle, _mask, _blend())
	var color: Color = _ink(fillStyle)
	var can_overlap: bool = fillStyle is Color and color.a == 1.0 and _blend() == "blend_mix"
	_fill_paths(item, _path, color, rule, can_overlap)


static func _fill_paths(item: RID, paths: Array[PackedVector2Array], color: Color, rule: String,
		can_overlap: bool = false) -> void:
	if paths.size() == 1:
		var points: PackedVector2Array = paths[0]
		var indices: PackedInt32Array = Geometry2D.triangulate_polygon(points) if points.size() >= 3 			else PackedInt32Array()
		if not indices.is_empty():
			RenderingServer.canvas_item_add_triangle_array(item, indices, points, PackedColorArray([color]))
			return
	if paths.size() > 64 and can_overlap and rule == "nonzero" and _same_winding(paths):
		# The city shadow silhouettes can be batched without a shared scan conversion.
		for points: PackedVector2Array in paths:
			if points.size() >= 3:
				RenderingServer.canvas_item_add_polygon(item, points, PackedColorArray([color]))
		return
	_fill_scan(item, paths, color, rule == "evenodd")


static func _same_winding(paths: Array[PackedVector2Array]) -> bool:
	var clockwise: bool = Geometry2D.is_polygon_clockwise(paths[0])
	for path: PackedVector2Array in paths:
		if path.size() >= 3 and Geometry2D.is_polygon_clockwise(path) != clockwise:
			return false
	return true


static func _fill_scan(item: RID, paths: Array[PackedVector2Array], color: Color, even_odd: bool) -> void:
	var edges: Array[Vector4] = []
	var rows: PackedFloat32Array
	for path: PackedVector2Array in paths:
		if path.size() < 3:
			continue
		var a: Vector2 = path[-1]
		for b: Vector2 in path:
			if not is_equal_approx(a.y, b.y):
				edges.append(Vector4(a.x, a.y, b.x, b.y))
				rows.append(b.y)
				rows.append(a.y)
			a = b
	for i: int in range(edges.size()):
		var a: Vector4 = edges[i]
		for j: int in range(i):
			var b: Vector4 = edges[j]
			var low: float = maxf(minf(a.y, a.w), minf(b.y, b.w))
			var high: float = minf(maxf(a.y, a.w), maxf(b.y, b.w))
			if high > low:
				var left: float = _edge_x(a, low) - _edge_x(b, low)
				var right: float = _edge_x(a, high) - _edge_x(b, high)
				if left * right < 0.0:
					rows.append(lerpf(low, high, left / (left - right)))
	rows.sort()
	var vertices: PackedVector2Array
	var indices: PackedInt32Array
	var active: Array[Vector3] = []
	for i: int in range(rows.size() - 1):
		var lo: float = rows[i]
		var hi: float = rows[i + 1]
		if is_equal_approx(lo, hi):
			continue
		var mid: float = (lo + hi) * 0.5
		active.clear()
		for edge: Vector4 in edges:
			if mid > minf(edge.y, edge.w) and mid < maxf(edge.y, edge.w):
				active.append(Vector3(_edge_x(edge, lo), _edge_x(edge, hi), signf(edge.w - edge.y)))
		active.sort_custom(func(a: Vector3, b: Vector3) -> bool: return a.x + a.y < b.x + b.y)
		var winding: int = 0
		for j: int in range(active.size() - 1):
			var a: Vector3 = active[j]
			winding += int(a.z)
			if (winding % 2 != 0 if even_odd else winding != 0):
				var b: Vector3 = active[j + 1]
				var k: int = vertices.size()
				vertices.append_array(PackedVector2Array([Vector2(a.x, lo), Vector2(b.x, lo),
					Vector2(b.y, hi), Vector2(a.y, hi)]))
				indices.append_array(PackedInt32Array([k, k + 1, k + 2, k, k + 2, k + 3]))
	if not indices.is_empty():
		RenderingServer.canvas_item_add_triangle_array(item, indices, vertices, PackedColorArray([color]))


static func _edge_x(edge: Vector4, y: float) -> float:
	return lerpf(edge.x, edge.z, (y - edge.y) / (edge.w - edge.y))


func _has_shadow() -> bool:
	return shadowColor.a > 0.0 and (shadowBlur > 0.0 or shadowOffsetX != 0.0 or shadowOffsetY != 0.0)


func _shadow(paths: Array[PackedVector2Array], rule: String) -> void:
	var edges: PackedFloat32Array = _edges(paths)
	if edges.is_empty():
		return
	var radius: float = maxf(shadowBlur, 0.001)
	var mask: ClipMask = ClipMask.new()
	var offset: Vector2 = Vector2(shadowOffsetX, shadowOffsetY)
	var box: Rect2 = _bounds(paths).grow(radius)
	box.position += offset
	mask.bounds = box
	if _mask != null:
		mask.bounds = _mask.bounds.intersection(box)
		mask.pixels = _mask.pixels
		mask.count = _mask.count
	mask.pixels.append_array(PackedFloat32Array([edges.size() / 4.0, float(rule == "evenodd"),
		radius, offset.x, offset.y, 0, 0, 0]))
	mask.pixels.append_array(edges)
	mask.count += 1
	mask.upload()
	var item: RID = _target(Transform2D.IDENTITY, null, mask, "blend_mix", false, true)
	RenderingServer.canvas_item_add_rect(item, box, _ink(shadowColor))


func stroke() -> void:
	if _matrix.determinant() == 0.0:
		return
	if not _path.is_empty():
		_prepare_composite()
	var inverse: Transform2D = _inverse(_matrix)
	for i: int in range(_path.size()):
		_stroke_polyline(inverse * _path[i], _closed[i])


func _stroke_polyline(points: PackedVector2Array, closed: bool) -> void:
	if points.size() < 2:
		return
	if closed and points[0].is_equal_approx(points[-1]):
		points.resize(points.size() - 1)
		closed = points.size() > 2
	var runs: Array[PackedVector2Array] = [points]
	if not _dash.is_empty():
		runs = _dashed(points, closed)
	var is_closed: bool = closed and _dash.is_empty()
	var item: RID = _target(_matrix, strokeStyle, _mask, _blend())
	var color: Color = _ink(strokeStyle)
	for run: PackedVector2Array in runs:
		if run.size() == 2 and lineCap == "butt" and _dash.is_empty() and not _has_shadow():
			RenderingServer.canvas_item_add_polyline(item, run, PackedColorArray([color]), lineWidth, true)
			continue
		var paths: Array[PackedVector2Array] = _stroke_outline(run, is_closed)
		if _has_shadow():
			var transformed: Array[PackedVector2Array] = []
			for path: PackedVector2Array in paths:
				transformed.append(_matrix * path)
			_shadow(transformed, "evenodd")
			item = _target(_matrix, strokeStyle, _mask, _blend())
		_fill_paths(item, paths, color, "evenodd")


func _stroke_outline(run: PackedVector2Array, closed: bool) -> Array[PackedVector2Array]:
	var width: float = lineWidth * 0.5
	var left: PackedVector2Array
	var right: PackedVector2Array
	for i: int in range(run.size()):
		var point: Vector2 = run[i]
		var previous: Vector2 = run[posmod(i - 1, run.size())]
		var next: Vector2 = run[(i + 1) % run.size()]
		var before: Vector2 = (point - previous).normalized()
		var after: Vector2 = (next - point).normalized()
		if not closed and (i == 0 or i == run.size() - 1):
			var direction: Vector2 = after if i == 0 else before
			if lineCap == "square":
				point += direction * width * (-1.0 if i == 0 else 1.0)
			left.append(point + direction.orthogonal() * width)
			right.append(point - direction.orthogonal() * width)
		else:
			_join(left, point, before, after, width)
			_join(right, point, before, after, -width)
	if closed:
		return [left, right]
	if lineCap == "round":
		var last_direction: Vector2 = (run[-1] - run[-2]).normalized()
		_add_round(left, run[-1], width, last_direction.orthogonal().angle(), PI)
	right.reverse()
	left.append_array(right)
	if lineCap == "round":
		var first_direction: Vector2 = (run[1] - run[0]).normalized()
		_add_round(left, run[0], width, (-first_direction.orthogonal()).angle(), PI)
	return [left]


func _join(outline: PackedVector2Array, point: Vector2, a: Vector2, b: Vector2, width: float) -> void:
	var na: Vector2 = a.orthogonal()
	var nb: Vector2 = b.orthogonal()
	var divisor: float = 1.0 + na.dot(nb)
	var miter: Vector2 = (na + nb) / divisor if divisor > 0.00001 else nb
	var outer: bool = a.cross(b) * width > 0.0
	if not outer or (lineJoin == "miter" and miter.length() <= miterLimit):
		outline.append(point + miter * width)
	elif lineJoin == "round":
		_add_round(outline, point, absf(width), (na * width).angle(), na.angle_to(nb))
	else:
		outline.append(point + na * width)
		outline.append(point + nb * width)


func _add_round(points: PackedVector2Array, center: Vector2, radius: float,
		start: float, sweep: float) -> void:
	var length: float = radius * maxf(_matrix.x.length(), _matrix.y.length())
	var steps: int = clampi(ceili(absf(sweep) * sqrt(maxf(length, 1.0))), 2, 128)
	for i: int in range(steps + 1):
		points.append(center + Vector2.from_angle(start + sweep * i / steps) * radius)


func _dashed(points: PackedVector2Array, closed: bool) -> Array[PackedVector2Array]:
	var runs: Array[PackedVector2Array] = []
	var run: PackedVector2Array
	var length: float = 0.0
	for segment: float in _dash:
		length += segment
	var phase: float = fposmod(lineDashOffset, length)
	var index: int = 0
	while phase >= _dash[index]:
		phase -= _dash[index]
		index = (index + 1) % _dash.size()
	var remaining: float = _dash[index] - phase
	for i: int in range(points.size() if closed else points.size() - 1):
		var a: Vector2 = points[i]
		var b: Vector2 = points[(i + 1) % points.size()]
		var edge_length: float = a.distance_to(b)
		var position: float = 0.0
		while position < edge_length:
			var end: float = minf(position + remaining, edge_length)
			if index % 2 == 0:
				if run.is_empty():
					run.append(a.lerp(b, position / edge_length))
				run.append(a.lerp(b, end / edge_length))
			remaining -= end - position
			position = end
			if remaining <= 0.000001:
				if run.size() >= 2:
					runs.append(run)
					run = PackedVector2Array()
				index = (index + 1) % _dash.size()
				while _dash[index] <= 0.000001:
					index = (index + 1) % _dash.size()
				remaining = _dash[index]
	if run.size() >= 2:
		if closed and not runs.is_empty() and runs[0][0].is_equal_approx(run[-1]):
			run.append_array(runs[0].slice(1))
			runs[0] = run
		else:
			runs.append(run)
	return runs


static func _as_texture(image: Variant) -> Texture2D:
	if image is Texture2D:
		return image
	if image is Image:
		return ImageTexture.create_from_image(image)
	if image is SubViewport:
		return image.get_texture()
	if image is ImageData and image.width > 0 and image.height > 0:
		return ImageTexture.create_from_image(Image.create_from_data(
			image.width, image.height, false, Image.FORMAT_RGBA8, image.data))
	return null


func drawImage(image: Variant, a: float, b: float, c: float = NAN, d: float = NAN,
		e: float = NAN, f: float = NAN, g: float = NAN, h: float = NAN) -> void:
	var texture: Texture2D = _as_texture(image)
	if texture == null or _matrix.determinant() == 0.0:
		return
	var size: Vector2 = texture.get_size()
	var source: Rect2 = Rect2(Vector2.ZERO, size)
	var destination: Rect2 = Rect2(Vector2(a, b), size if is_nan(c) else Vector2(c, d)).abs()
	if not is_nan(e):
		source = Rect2(a, b, c, d).abs()
		destination = Rect2(e, f, g, h).abs()
		var visible: Rect2 = source.intersection(Rect2(Vector2.ZERO, size))
		if not visible.has_area() or not source.has_area():
			return
		var ratio: Vector2 = destination.size / source.size
		destination.position += (visible.position - source.position) * ratio
		destination.size = visible.size * ratio
		source = visible
	_prepare_composite()
	_list.textures.append(texture)
	var item: RID = _target(_matrix, null, _mask, _blend())
	RenderingServer.canvas_item_add_texture_rect_region(item, destination, texture.get_rid(),
		source, _ink(Color.WHITE))


func createImageData(width: int, height: int) -> ImageData:
	return ImageData.new(width, height)


func putImageData(image: ImageData, x: float, y: float, dirtyX: float = 0.0, dirtyY: float = 0.0,
		dirtyWidth: float = NAN, dirtyHeight: float = NAN) -> void:
	var texture: Texture2D = _as_texture(image)
	if texture == null:
		return
	_list.textures.append(texture)
	var size: Vector2 = texture.get_size()
	var source: Rect2 = Rect2(Vector2.ZERO, size)
	if not is_nan(dirtyWidth):
		source = source.intersection(Rect2(dirtyX, dirtyY, dirtyWidth, dirtyHeight).abs())
	if not source.has_area():
		return
	var item: RID = _target(Transform2D.IDENTITY, null, null, "blend_disabled")
	var destination: Rect2 = Rect2(Vector2(int(x), int(y)) + source.position, source.size)
	RenderingServer.canvas_item_add_texture_rect_region(item, destination, texture.get_rid(), source)


static func _font_spec(css: String, spacing: float) -> FontSpec:
	var key: String = css + "|" + str(spacing)
	if _fonts.has(key):
		return _fonts[key]
	if _font_pattern == null:
		_font_pattern = RegEx.create_from_string("(?i)^(.*?)\\b([0-9]*\\.?[0-9]+)px\\s+(.+)$")
	var match_result: RegExMatch = _font_pattern.search(css)
	if match_result == null:
		return _font_spec("10px sans-serif", spacing)
	var attrs: String = match_result.get_string(1).to_lower()
	var css_size: float = maxf(0.001, match_result.get_string(2).to_float())
	var family: String = match_result.get_string(3).to_lower()
	var weight: int = 700 if attrs.contains("bold") else 400
	for token: String in attrs.split(" ", false):
		if token.is_valid_int():
			weight = token.to_int()
	var mono: bool = family.contains("mono") or family.contains("consolas") or family.contains("courier")
	var italic: bool = attrs.contains("italic") or attrs.contains("oblique")
	var file: String = "Liberation" + ("Mono" if mono else "Sans")
	file += "-Bold.ttf" if weight >= 600 else "-Regular.ttf"
	if family.contains("barlow condensed"):
		file = "BarlowCondensed-600.woff2" if weight >= 600 else "BarlowCondensed-500.woff2"
	var path: String = "res://assets/fonts/" + file
	var face_key: String = file + (" italic" if italic else "")
	var face: Font = _faces.get(face_key)
	if face == null and not italic and FileAccess.file_exists(path):
		var local: FontFile = FontFile.new()
		if local.load_dynamic_font(path) == OK:
			local.hinting = TextServer.HINTING_NONE
			local.subpixel_positioning = TextServer.SUBPIXEL_POSITIONING_AUTO
			face = local
	elif face == null and not italic and ResourceLoader.exists(path):
		face = load(path) as Font
	if face == null:
		var system: SystemFont = SystemFont.new()
		system.font_names = PackedStringArray(["Liberation Mono", "monospace"] if mono
			else ["Liberation Sans", "sans-serif"])
		system.font_weight = weight
		system.font_italic = italic
		face = system
	_faces[face_key] = face
	var spec: FontSpec = FontSpec.new()
	spec.face = face
	spec.size = maxi(1, roundi(css_size))
	spec.scale = css_size / spec.size
	spec.spacing = spacing / spec.scale
	spec.ascent = face.get_ascent(spec.size) * spec.scale
	spec.descent = face.get_descent(spec.size) * spec.scale
	# Chromium uses the font's em box for top, middle and bottom.
	spec.top = css_size * (0.7724609375 if mono else 0.7763671875)
	if _fonts.size() >= 512:
		_fonts.clear()
	_fonts[key] = spec
	return spec


func measureText(value: Variant) -> Metrics:
	var spec: FontSpec = _font_spec(font, str(letterSpacing).to_float())
	var text: String = _canvas_string(value)
	var result: Metrics = Metrics.new()
	result.width = _text_width(spec, text) * spec.scale
	result.fontBoundingBoxAscent = spec.ascent
	result.fontBoundingBoxDescent = spec.descent
	return result


static func _canvas_string(value: Variant) -> String:
	return str(value).replace("\r", " ").replace("\n", " ").replace("\t", " ").replace("\f", " ")


static func _text_width(spec: FontSpec, text: String) -> float:
	return spec.face.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, spec.size).x 		+ spec.spacing * text.length()


func fillText(value: Variant, x: float, y: float, maxWidth: float = INF) -> void:
	_draw_text(_canvas_string(value), Vector2(x, y), maxWidth, false)


func strokeText(value: Variant, x: float, y: float, maxWidth: float = INF) -> void:
	_draw_text(_canvas_string(value), Vector2(x, y), maxWidth, true)


func _draw_text(text: String, at: Vector2, max_width: float, outline: bool) -> void:
	if text.is_empty() or max_width <= 0.0 or _matrix.determinant() == 0.0:
		return
	var spec: FontSpec = _font_spec(font, str(letterSpacing).to_float())
	var width: float = _text_width(spec, text) * spec.scale
	var squeeze: float = minf(1.0, max_width / width) if width > 0.0 else 1.0
	match textAlign:
		"center": at.x -= width * squeeze * 0.5
		"right", "end": at.x -= width * squeeze
	match textBaseline:
		"top": at.y += spec.top
		"hanging": at.y += spec.ascent * 0.8
		"middle": at.y += spec.top - spec.size * spec.scale * 0.5
		"bottom": at.y += spec.top - spec.size * spec.scale
		"ideographic": at.y -= spec.descent
	var matrix: Transform2D = _matrix.translated_local(at).scaled_local(
		Vector2(spec.scale * squeeze, spec.scale))
	var paint: Variant = strokeStyle if outline else fillStyle
	var stroke_size: int = maxi(1, roundi(lineWidth / spec.scale)) if outline else 0
	_prepare_composite()
	if _has_shadow():
		var shadow_matrix: Transform2D = matrix
		shadow_matrix.origin += Vector2(shadowOffsetX, shadowOffsetY)
		var item: RID = _target(shadow_matrix, null, _mask, "blend_mix")
		var shade: Color = _ink(shadowColor)
		var blur: int = roundi(shadowBlur * 0.5 / maxf(matrix.x.length(), 0.01))
		if blur > 0:
			var outer: Color = shade
			outer.a *= 0.3
			_draw_glyphs(item, spec, text, outer, stroke_size + blur)
			shade.a *= 0.65
		_draw_glyphs(item, spec, text, shade, stroke_size)
	var item: RID = _target(matrix, paint, _mask, _blend())
	_draw_glyphs(item, spec, text, _ink(paint), stroke_size)


static func _draw_glyphs(item: RID, spec: FontSpec, text: String, color: Color, outline: int) -> void:
	if spec.spacing == 0.0:
		if outline > 0:
			spec.face.draw_string_outline(item, Vector2.ZERO, text, HORIZONTAL_ALIGNMENT_LEFT,
				-1, spec.size, outline, color)
		else:
			spec.face.draw_string(item, Vector2.ZERO, text, HORIZONTAL_ALIGNMENT_LEFT, -1, spec.size, color)
		return
	var server: TextServer = TextServerManager.get_primary_interface()
	var shaped: RID = server.create_shaped_text()
	server.shaped_text_add_string(shaped, text, spec.face.get_rids(), spec.size,
		{"liga": 0, "clig": 0})
	var cursor: float = 0.0
	var glyphs: Array[Dictionary] = server.shaped_text_get_glyphs(shaped)
	for glyph: Dictionary in glyphs:
		var face: RID = glyph.font_rid
		var offset: Vector2 = Vector2(cursor, 0) + Vector2(glyph.offset)
		for repeat: int in range(glyph.repeat):
			if face.is_valid():
				if outline > 0:
					server.font_draw_glyph_outline(face, item, glyph.font_size, outline, offset,
						glyph.index, color)
				else:
					server.font_draw_glyph(face, item, glyph.font_size, offset, glyph.index, color)
			cursor += float(glyph.advance)
			offset.x += float(glyph.advance)
		cursor += spec.spacing * (int(glyph.end) - int(glyph.start)) if int(glyph.count) > 0 else 0.0
	server.free_rid(shaped)
