extends RefCounted
# The tokens of menu.css, and text laid out the way the browser lays it out.

const ground: Color = Color("0b0c0d")
const panel: Color = Color("131516")
const raised: Color = Color("1f2224")
const line: Color = Color("303436")
const edge: Color = Color("6f7576")
const ink: Color = Color("e9e6de")
const dim: Color = Color("a3a5a1")
const accent: Color = Color("e2a12b")
const onAccent: Color = Color("14110a")
# Glyphs are shaped at eight times their size, which allows the fractional sizes of the style sheet.
const detail: int = 8

static var rem: float = 19.2
# As :focus-visible: the ring shows after a key, not after a click.
static var keyboard: bool = true
static var fonts: Dictionary = {}
static var averaged: ShaderMaterial

static func resize(window: Vector2) -> void:
	rem = clampf(minf(.01778 * window.y, .01 * window.x), 14.5, 26)

static func font(weight: int = 500, tabular: bool = false) -> Font:
	var key: int = weight + int(tabular)
	if not fonts.has(key):
		var f: FontVariation = FontVariation.new()
		f.base_font = load("res://assets/fonts/BarlowCondensed-%d.woff2" % weight)
		f.fallbacks = [load("res://assets/fonts/LiberationSans-Regular.ttf")]
		if tabular:
			f.opentype_features = {TextServerManager.get_primary_interface().name_to_tag("tnum"): 1}
		fonts[key] = f
	return fonts[key]

static func width(text: String, size: float, weight: int = 500, tabular: bool = false) -> float:
	return font(weight, tabular).get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, roundi(size * detail)).x / detail

static func fold(text: String, size: float, limit: float, weight: int = 500) -> PackedStringArray:
	var lines: PackedStringArray = []
	var current: String = ""
	for word: String in text.split(" ", false):
		var longer: String = word if current.is_empty() else current + " " + word
		if not current.is_empty() and width(longer, size, weight) > limit:
			lines.append(current)
			current = word
		else:
			current = longer
	lines.append(current)
	return lines

# text-wrap: balance, the narrowest block with the same number of lines.
static func balance(text: String, size: float, limit: float, weight: int) -> PackedStringArray:
	var lines: PackedStringArray = fold(text, size, limit, weight)
	var count: int = lines.size()
	while count > 1 and limit > size:
		limit -= size / 4
		var narrower: PackedStringArray = fold(text, size, limit, weight)
		if narrower.size() > count:
			break
		lines = narrower
	return lines

# Parts stand on whole pixels while the layout counts in fractions. What was cut off is kept, so that
# text and rules inside a part still land where the browser puts them.
static func snap(part: Control, exact: Vector2 = Vector2.ZERO) -> void:
	for child: Node in part.get_children():
		if child is Control:
			var at: Vector2 = exact + child.position
			child.position = at.round() - exact.round()
			child.set_meta(&"rest", at - at.round())
			snap(child, at)

static func rest(on: CanvasItem) -> Vector2:
	return on.get_meta(&"rest", Vector2.ZERO)

# at and height describe the line box. The baseline lands on a whole pixel.
static func write(on: CanvasItem, text: String, at: Vector2, size: float, height: float, color: Color, weight: int = 500, tabular: bool = false) -> void:
	var ascent: float = roundf(size)
	at += rest(on)
	var baseline: float = floorf(at.y + (height - ascent - roundf(size * .2)) / 2 + ascent)
	on.draw_set_transform(Vector2(at.x, baseline), 0, Vector2.ONE / detail)
	on.draw_string(font(weight, tabular), Vector2.ZERO, text, HORIZONTAL_ALIGNMENT_LEFT, -1, roundi(size * detail), color,
		TextServer.JUSTIFICATION_NONE, TextServer.DIRECTION_AUTO, TextServer.ORIENTATION_HORIZONTAL, 1.0 / detail)
	on.draw_set_transform(Vector2.ZERO)

# An outline of whole pixels around a box, gap pixels away from it. A negative gap draws a border inside.
static func outline(on: CanvasItem, box: Rect2, color: Color, thick: float = 1, gap: float = -1) -> void:
	var a: Vector2 = box.position.round() - Vector2.ONE * (gap + thick)
	var b: Vector2 = box.end.round() + Vector2.ONE * (gap + thick)
	on.draw_rect(Rect2(a.x, a.y, b.x - a.x, thick), color)
	on.draw_rect(Rect2(a.x, b.y - thick, b.x - a.x, thick), color)
	on.draw_rect(Rect2(a.x, a.y + thick, thick, b.y - a.y - 2 * thick), color)
	on.draw_rect(Rect2(b.x - thick, a.y + thick, thick, b.y - a.y - 2 * thick), color)

# A rule one pixel high, its top edge at y.
static func rule(on: Control, y: float, color: Color = line) -> void:
	on.draw_rect(Rect2(0, roundf(y + rest(on).y), on.size.x, 1), color)

static func ring(on: Control) -> void:
	if keyboard and on.has_focus():
		outline(on, Rect2(Vector2.ZERO, on.size), accent, 2, 3)

# The photographs are drawn at a fraction of their size and have no mipmaps, so every pixel averages 16 samples.
static func smooth() -> ShaderMaterial:
	if not averaged:
		averaged = ShaderMaterial.new()
		averaged.shader = Shader.new()
		averaged.shader.code = """shader_type canvas_item;
varying vec4 tint;
void vertex() { tint = COLOR; }
void fragment() {
	vec2 a = dFdx(UV), b = dFdy(UV);
	vec4 sum = vec4(0.0);
	for (int i = 0; i < 16; i++) {
		sum += textureLod(TEXTURE, UV + a * (float(i % 4) - 1.5) / 4.0 + b * (float(i / 4) - 1.5) / 4.0, 0.0);
	}
	COLOR = sum / 16.0 * tint;
}"""
	return averaged

# object-fit: cover
static func cover(on: CanvasItem, image: Texture2D, box: Rect2, alpha: float = 1) -> void:
	var full: Vector2 = image.get_size()
	var part: Vector2 = box.size / maxf(box.size.x / full.x, box.size.y / full.y)
	on.draw_texture_rect_region(image, box, Rect2((full - part) / 2, part), Color(1, 1, 1, alpha))

# The ground colour over a box in bands of changing opacity. stops are [position, alpha], along x or y.
static func shade(on: CanvasItem, box: Rect2, stops: Array, along: Vector2) -> void:
	var across: Vector2 = (Vector2.ONE - along) * box.size
	for i: int in stops.size() - 1:
		var a: Vector2 = box.position + along * box.size * stops[i][0]
		var b: Vector2 = box.position + along * box.size * stops[i + 1][0]
		var from: Color = Color(ground, stops[i][1])
		var to: Color = Color(ground, stops[i + 1][1])
		on.draw_polygon([a, b, b + across, a + across], [from, to, to, from])
