extends Node

# Cockpit screens: two 1536 x 568 layers, three 512 px panes.
# Texture getters: front.get_texture() is the cover ink, deep.get_texture() is the recessed ink.
# Every transparent canvas here holds premultiplied colour in sRGB, without mipmaps:
# shader colour = front.rgb + deep.rgb * (1 - front.a), then decode sRGB.
# Uniforms: tone, screenPower, lean, spread, eye, day. updateDisplays() sets the last four, in plane metres.
# Touch: pickPane(pane, x, y) takes pane pixels and returns the zone or {}.

const MapCanvas = preload("res://src/cockpit/map_canvas.gd")
const StoresPanel = preload("res://src/stores/panel.gd")
const PulseScript = preload("res://src/game/pulse.gd")
const white: String = "#e6edf0"
const gray: String = "#93a6b1"
const mint: String = "#65ffc1"
const cyan: String = "#60defa"
const amber: String = "#ffc458"
const blackInk: String = "#070c10"
const panelLine: String = "#314d59"
const panelBg: String = "#050e14"
const smoke: String = "#09151feb"
const rim: String = "#cedff442"
const font: String = "Arial, sans-serif"
const mono: String = '"Liberation Mono",monospace'
const mfdSize: Vector2 = Vector2(.773, .284)
const mfdDepth: float = .1
const mfdReach: float = 25.0 * .773 / 1536.0
const platePages: Array[String] = ["pfd", "nav", "eng"]

class Face:
	var font: FontFile
	var top: float
	var widths: Dictionary[String, float] = {}

	# `em` is the share of the em box above the baseline, as Chromium measures it.
	func _init(file: String, em: float) -> void:
		top = em
		font = FontFile.new()
		font.data = (load("res://assets/fonts/" + file) as FontFile).data
		font.hinting = TextServer.HINTING_NONE
		font.subpixel_positioning = TextServer.SUBPIXEL_POSITIONING_AUTO
		font.set_cache_capacity(2048, 16)

	func width(text: String, size: int) -> float:
		var key: String = text + "\n" + String.num_int64(size)
		var known: float = widths.get(key, -1.0)
		if known < 0.0:
			if widths.size() > 4096:
				widths.clear()
			known = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
			widths[key] = known
		return known


# Canvas2D for screens that are redrawn all the time. Shapes become instanced rectangles, lines and
# nine-patches in device pixels, because every server polygon allocates its own vertex buffer.
class Brush extends Canvas2D:
	static var faces: Dictionary[String, Face] = {}
	static var styles: Dictionary[String, Array] = {}
	static var inks: Dictionary[String, Color] = {}
	static var patches: Dictionary[Vector2i, ImageTexture] = {}
	static var fullRings: Dictionary[float, PackedVector2Array] = {}

	var crisp: bool = false # Snap straight strokes to whole pixels: for targets without MSAA.
	var _quick: bool = false
	var _saved: Array[Array] = []

	func _init(owner: CanvasItem) -> void:
		super(owner)
		# Redraws here do not wait for the node, so its own draw pass must not wipe them.
		if owner.draw.is_connected(_list.reset):
			owner.draw.disconnect(_list.reset)
		_list.reset()

	static func tint(value: Variant) -> Color:
		if value is Color:
			return value
		var known: Variant = inks.get(value)
		if known == null:
			known = parseColor(value)
			if inks.size() > 4096:
				inks.clear()
			inks[value] = known
		return known

	static func face(family: String, bold: int = 600) -> Face:
		var key: String = family + str(int(bold >= 600))
		var known: Face = faces.get(key)
		if known == null:
			var name: String = family.to_lower()
			var weight: String = "Bold" if bold >= 600 else "Regular"
			if name.contains("liberation mono"):
				known = Face.new("LiberationMono-%s.ttf" % weight, .7518841)
			elif name.contains("mono"):
				known = Face.new("JetBrainsMono-%s.ttf" % weight, .7727273)
			elif name.contains("barlow"):
				known = Face.new("BarlowCondensed-%d.woff2" % (600 if bold >= 600 else 500), .8333333)
			else:
				known = Face.new("LiberationSans-%s.ttf" % weight, .7757544)
			faces[key] = known
		return known

	static func style(css: String) -> Array:
		var known: Variant = styles.get(css)
		if known == null:
			var size: int = css.find("px")
			var start: int = css.rfind(" ", size) + 1
			var weight: String = css.left(start).strip_edges()
			known = [face(css.substr(size + 3), 700 if weight == "bold" else weight.to_int()), css.substr(start, size - start).to_float()]
			styles[css] = known
		return known

	func _target(matrix: Transform2D, paint: Variant, mask: ClipMask, blend: String,
			clear: bool = false, soft: bool = false) -> RID:
		_quick = false
		return super(matrix, paint, mask, blend, clear, soft)

	func _item(matrix: Transform2D) -> RID:
		if not _quick or _batch_mask != _mask:
			super._target(matrix, null, _mask, "blend_mix")
			_quick = _mask == null or _mask.count == 0
		elif matrix != _batch_matrix:
			_batch_matrix = matrix
			RenderingServer.canvas_item_add_set_transform(_batch, matrix)
		return _batch

	func save() -> void:
		_saved.append([_matrix, _mask, _dash, fillStyle, strokeStyle, lineWidth, lineCap, lineJoin, globalAlpha,
			font, textAlign, textBaseline, shadowColor, shadowBlur, shadowOffsetX, shadowOffsetY, globalCompositeOperation])

	func restore() -> void:
		if _saved.is_empty():
			return
		var state: Array = _saved.pop_back()
		_matrix = state[0]
		_mask = state[1]
		_dash = state[2]
		fillStyle = state[3]
		strokeStyle = state[4]
		lineWidth = state[5]
		lineCap = state[6]
		lineJoin = state[7]
		globalAlpha = state[8]
		font = state[9]
		textAlign = state[10]
		textBaseline = state[11]
		shadowColor = state[12]
		shadowBlur = state[13]
		shadowOffsetX = state[14]
		shadowOffsetY = state[15]
		globalCompositeOperation = state[16]

	# Rectangular clip without a path.
	func window(x: float, y: float, w: float, h: float) -> void:
		var mask: ClipMask = ClipMask.new()
		mask.bounds = _matrix * Rect2(x, y, w, h)
		if _mask != null:
			mask.bounds = _mask.bounds.intersection(mask.bounds)
			mask.pixels = _mask.pixels
			mask.count = _mask.count
			mask.texture = _mask.texture
		_mask = mask

	func _shade(color: Variant) -> Color:
		var result: Color = tint(color)
		result.a *= globalAlpha
		return result

	func block(x: float, y: float, w: float, h: float, color: Variant, r: float = 0.0,
			edge: Variant = "", lw: float = 1.0) -> void:
		var straight: bool = _matrix.x.y == 0.0 and _matrix.y.x == 0.0
		if r <= 0.0 and not edge:
			if straight:
				RenderingServer.canvas_item_add_rect(_item(Transform2D.IDENTITY), _matrix * Rect2(x, y, w, h), _shade(color))
			else:
				RenderingServer.canvas_item_add_rect(_item(_matrix), Rect2(x, y, w, h), _shade(color))
			return
		var k: float = _matrix.x.length()
		var even: bool = straight and is_equal_approx(k, absf(_matrix.y.y))
		var box: Rect2 = _matrix * Rect2(x, y, w, h) if even else Rect2(x * k, y * k, w * k, h * k)
		if even:
			box = Rect2(box.position.round(), box.size.round())
		var item: RID = _item(Transform2D.IDENTITY if even else Transform2D(_matrix.x / k, _matrix.y / k, _matrix.origin))
		_patch(item, box, _shade(color), r * k, 0.0)
		if edge:
			_patch(item, box, _shade(edge), r * k, maxf(1.0, lw * k))

	# Nine-patch with exact coverage of a rounded rectangle, or of its stroke of width lw.
	static func _patch(item: RID, box: Rect2, color: Color, r: float, lw: float) -> void:
		var key: Vector2i = Vector2i(roundi(r * 4.0), roundi(lw * 4.0))
		var pad: int = ceili(key.y / 8.0)
		var corner: int = pad + ceili(key.x / 4.0) + 1 + pad
		var side: int = corner * 2 + 2
		var texture: ImageTexture = patches.get(key)
		if texture == null:
			var image: Image = Image.create_empty(side, side, false, Image.FORMAT_RGBA8)
			var radius: float = key.x / 4.0
			var half: float = side * .5 - pad
			for j: int in side:
				for i: int in side:
					var q: Vector2 = (Vector2(i + .5, j + .5) - Vector2.ONE * side * .5).abs() - Vector2.ONE * (half - radius)
					var d: float = q.max(Vector2.ZERO).length() + minf(maxf(q.x, q.y), 0.0) - radius
					image.set_pixel(i, j, Color(1, 1, 1, clampf(.5 - (d if lw == 0.0 else absf(d) - key.y / 8.0), 0.0, 1.0)))
			texture = ImageTexture.create_from_image(image)
			patches[key] = texture
		RenderingServer.canvas_item_add_nine_patch(item, box.grow(pad), Rect2(0, 0, side, side), texture.get_rid(),
			Vector2(corner, corner), Vector2(corner, corner), RenderingServer.NINE_PATCH_STRETCH,
			RenderingServer.NINE_PATCH_STRETCH, true, color)

	func disc(x: float, y: float, r: float, color: Variant) -> void:
		var at: Vector2 = _matrix * Vector2(x, y)
		var radius: float = r * _matrix.x.length()
		var item: RID = _item(Transform2D.IDENTITY)
		if radius > 20.0:
			RenderingServer.canvas_item_add_circle(item, at, radius, _shade(color), true)
			return
		_patch(item, Rect2(at - Vector2.ONE * radius, Vector2.ONE * radius * 2.0), _shade(color), radius, 0.0)

	# The server adds a 1.25 px feather outside the width it is given.
	static func _core(width: float) -> float:
		return width - 1.25 if width >= 2.5 else width * .5

	func line(x: float, y: float, X: float, Y: float, color: Variant, w: float = 1.0) -> void:
		var a: Vector2 = _matrix * Vector2(x, y)
		var b: Vector2 = _matrix * Vector2(X, Y)
		if a == b:
			return
		var width: float = w * sqrt(absf(_matrix.determinant()))
		var item: RID = _item(Transform2D.IDENTITY)
		var paint: Color = _shade(color)
		if lineCap == "round":
			var reach: Vector2 = (b - a).normalized() * width * .5
			a -= reach
			b += reach
		if _dash.is_empty():
			_segment(item, a, b, paint, width)
			return
		var k: float = _matrix.x.length()
		var total: float = a.distance_to(b)
		var along: Vector2 = (b - a) / total
		var at: float = 0.0
		var i: int = 0
		while at < total:
			var next: float = minf(total, at + _dash[i % _dash.size()] * k)
			if i % 2 == 0:
				_segment(item, a + along * at, a + along * next, paint, width)
			at = next
			i += 1

	func _segment(item: RID, a: Vector2, b: Vector2, color: Color, width: float) -> void:
		if absf(a.x - b.x) > .01 and absf(a.y - b.y) > .01:
			RenderingServer.canvas_item_add_line(item, a, b, color, _core(width), true)
			return
		var across: Vector2 = Vector2(width, 0) if absf(a.x - b.x) <= .01 else Vector2(0, width)
		var from: Vector2 = a.min(b) - across * .5
		var size: Vector2 = (b - a).abs().max(across)
		if crisp:
			from = from.round()
			size = size.round().max(Vector2.ONE)
		RenderingServer.canvas_item_add_rect(item, Rect2(from, size), color)

	func ring(x: float, y: float, r: float, color: Variant, from: float = 0.0, to: float = TAU, w: float = 1.0) -> void:
		var sweep: float = minf(TAU, to - from)
		if sweep <= 0.0:
			return
		var at: Vector2 = _matrix * Vector2(x, y)
		var k: float = _matrix.x.length()
		if sweep == TAU:
			var radius: float = r*k
			var ring: PackedVector2Array = fullRings.get(radius, PackedVector2Array())
			if ring.is_empty():
				if fullRings.size() >= 128:
					fullRings.clear()
				var segments: int = maxi(6, ceili(TAU*sqrt(radius)*1.3))
				ring.resize(segments+1)
				for i: int in segments:
					ring[i] = Vector2.from_angle(TAU*i/segments)*radius
				ring[segments] = ring[0]
				fullRings[radius] = ring
			RenderingServer.canvas_item_add_polyline(_item(Transform2D(0, at)), ring, PackedColorArray([_shade(color)]), _core(w*k), true)
			return
		var steps: int = maxi(6, ceili(sweep * sqrt(r * k) * 1.3))
		var points: PackedVector2Array = []
		points.resize(steps + 1)
		var start: float = from + _matrix.x.angle()
		for i: int in steps + 1:
			points[i] = at + Vector2.from_angle(start + sweep * i / steps) * r * k
		RenderingServer.canvas_item_add_polyline(_item(Transform2D.IDENTITY), points, PackedColorArray([_shade(color)]), _core(w * k), true)

	func shape(points: Array, color: Variant, edge: Variant = "", lw: float = 1.0) -> void:
		var outline: PackedVector2Array = []
		for p: Array in points:
			outline.append(_matrix * Vector2(p[0], p[1]))
		var item: RID = _item(Transform2D.IDENTITY)
		var paint: PackedColorArray = [_shade(color)]
		if outline.size() <= 4:
			RenderingServer.canvas_item_add_primitive(item, outline, paint, PackedVector2Array(), RID())
		else:
			RenderingServer.canvas_item_add_polygon(item, outline, paint)
		if edge:
			outline.append(outline[0])
			RenderingServer.canvas_item_add_polyline(item, outline, PackedColorArray([_shade(edge)]), _core(lw * _matrix.x.length()), true)

	# Vertical gradient: evenly spaced colours from y = top over `span`, clamped outside it.
	func fade(x: float, y: float, w: float, h: float, top: float, span: float, colors: Array) -> void:
		var levels: PackedFloat32Array = [y]
		var paints: Array[Color] = [_shade(colors[0])]
		var last: int = colors.size() - 1
		for i: int in colors.size():
			var level: float = top + span * i / last
			if level > y and level < y + h:
				levels.append(level)
				paints.append(_shade(colors[i]))
		levels.append(y + h)
		var t: float = clampf((y + h - top) / span, 0.0, 1.0) * last
		var base: int = mini(int(t), last - 1)
		paints.append(_shade(colors[base]).lerp(_shade(colors[base + 1]), t - base))
		var item: RID = _item(_matrix)
		for i: int in levels.size() - 1:
			RenderingServer.canvas_item_add_primitive(item, PackedVector2Array([Vector2(x, levels[i]), Vector2(x + w, levels[i]),
				Vector2(x + w, levels[i + 1]), Vector2(x, levels[i + 1])]),
				PackedColorArray([paints[i], paints[i], paints[i + 1], paints[i + 1]]), PackedVector2Array(), RID())

	func image(texture: Texture2D, x: float, y: float, w: float, h: float) -> void:
		RenderingServer.canvas_item_add_texture_rect(_item(_matrix), Rect2(x, y, w, h), texture.get_rid(), false, _shade(Color.WHITE))

	func stroke() -> void:
		if _has_shadow() or not strokeStyle is Color or not _dash.is_empty():
			super()
			return
		var k: float = sqrt(absf(_matrix.determinant()))
		var item: RID = _item(Transform2D.IDENTITY)
		var color: Color = _shade(strokeStyle)
		for i: int in _path.size():
			var points: PackedVector2Array = _path[i]
			if points.size() == 2:
				_segment(item, points[0], points[1], color, lineWidth * k)
			elif points.size() > 2:
				if _closed[i]:
					points.append(points[0])
				RenderingServer.canvas_item_add_polyline(item, points, PackedColorArray([color]), _core(lineWidth * k), true)

	func trace(points: PackedVector2Array) -> void:
		if points.size() < 2:
			return
		var item: RID = _item(Transform2D.IDENTITY)
		points = _matrix * points
		if not _dash.is_empty():
			for run: PackedVector2Array in _dashed(_inverse(_matrix) * points, false):
				for i: int in run.size() - 1:
					_segment(item, _matrix * run[i], _matrix * run[i + 1], _shade(strokeStyle), lineWidth * _matrix.x.length())
			return
		RenderingServer.canvas_item_add_polyline(item, points, PackedColorArray([_shade(strokeStyle)]), _core(lineWidth * _matrix.x.length()), true)

	func fillText(value: Variant, x: float, y: float, maxWidth: float = INF) -> void:
		var css: Array = style(font)
		write(value, x, y, css[0], css[1], fillStyle, textAlign, 0.0, maxWidth)

	func strokeText(value: Variant, x: float, y: float, maxWidth: float = INF) -> void:
		var css: Array = style(font)
		write(value, x, y, css[0], css[1], strokeStyle, textAlign, lineWidth, maxWidth)

	func measureText(value: Variant) -> Metrics:
		var css: Array = style(font)
		var size: int = maxi(1, roundi(css[1]))
		var result: Metrics = Metrics.new()
		result.width = css[0].width(str(value), size) * css[1] / size
		return result

	func write(value: Variant, x: float, y: float, type: Face, size: float, color: Variant,
			align: String = "center", outline: float = 0.0, limit: float = INF) -> void:
		var text: String = value if value is String else str(value)
		if text.is_empty():
			return
		var whole: int = maxi(1, roundi(size))
		var ratio: float = size / whole
		var width: float = type.width(text, whole) * ratio
		var squeeze: float = minf(1.0, limit / width)
		if align == "center":
			x -= width * squeeze * .5
		elif align == "right":
			x -= width * squeeze
		if textBaseline == "middle":
			y += (type.top - .5) * size
		var at: Vector2 = _matrix * Vector2(x, y)
		if _matrix.x.y == 0.0:
			at = at.round()
		# Glyphs are rasterised at their final size, so a scaled canvas stays sharp.
		var dense: float = _matrix.x.length() * ratio
		var matrix: Transform2D = Transform2D(_matrix.x * ratio * squeeze, _matrix.y * ratio, at)
		var paint: Color = _shade(color)
		if shadowColor.a > 0.0 and shadowBlur > 0.0:
			var halo: Color = _shade(shadowColor)
			var spread: int = maxi(1, roundi(shadowBlur * .5 / dense))
			halo.a *= .3
			_glyphs(matrix, type, text, whole, halo, roundi(outline / ratio) + spread * 2, dense)
			halo.a *= 2.2
			_glyphs(matrix, type, text, whole, halo, roundi(outline / ratio) + spread, dense)
		_glyphs(matrix, type, text, whole, paint, roundi(outline / ratio), dense)

	func _glyphs(matrix: Transform2D, type: Face, text: String, size: int, color: Color, outline: int, dense: float) -> void:
		var item: RID
		var at: Vector2 = Vector2.ZERO
		if is_equal_approx(dense, 1.0) and matrix.x.y == 0.0 and matrix.x.x == 1.0 and matrix.y.y == 1.0:
			item = _item(Transform2D.IDENTITY)
			at = matrix.origin
		else:
			item = _item(matrix)
		if outline > 0:
			type.font.draw_string_outline(item, at, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, outline, color,
				TextServer.JUSTIFICATION_NONE, TextServer.DIRECTION_LTR, TextServer.ORIENTATION_HORIZONTAL, dense)
		else:
			type.font.draw_string(item, at, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, color,
				TextServer.JUSTIFICATION_NONE, TextServer.DIRECTION_LTR, TextServer.ORIENTATION_HORIZONTAL, dense)


# Lets the optics and arcade pages draw through Brush.
class UI extends PulseScript.Ink:
	var ink: Brush

	func _init(canvas: Brush) -> void:
		super(canvas)
		ink = canvas

	func box2(x: float, y: float, w: float, h: float, col: String, r: float = 0.0, border: String = "", lw: float = 1.0) -> void:
		ink.block(x, y, w, h, col, r, border, lw)

	func line(x: float, y: float, X: float, Y: float, col: String, w: float = 1.0) -> void:
		ink.line(x, y, X, Y, col, w)

	func text(t: String, x: float, y: float, size: int, col: String, align: String = "center", bold: int = 600, face: String = "Arial, sans-serif") -> void:
		ink.textBaseline = "middle"
		ink.write(t, x, y, Brush.face(face, bold), size, col, align)

	func arc(x: float, y: float, r: float, col: String, a: float = 0.0, b: float = TAU, w: float = 1.0) -> void:
		ink.ring(x, y, r, col, a, b, w)

	func circle(x: float, y: float, r: float, col: Variant) -> void:
		if col is Canvas2D.CanvasGradient:
			super(x, y, r, col)
		else:
			ink.disc(x, y, r, col)

	func bevelUI(x: float, y: float, w: float, h: float, bg: String, edge: String, r: float) -> void:
		ink.shape([[x + r, y], [x + w, y], [x + w, y + h - r], [x + w - r, y + h], [x, y + h], [x, y + r]], bg, edge)


var c: Brush
var deepInk: Brush
var hits: Array[Dictionary] = []
var zones: Array[Array] = [[], [], []]
var hovered: String = ""
var pane: int = 0
var front: SubViewport
var deep: SubViewport
var frontSurface: Node2D
var deepSurface: Node2D
var wall: SubViewport
var plates: SubViewport
var _horizon: SubViewport
var _engineTicks: SubViewport
var _tabSurfaces: Array[Node2D] = []
var _tabKeys: Array[Vector3i] = [Vector3i(-2, -1, -1), Vector3i(-2, -1, -1), Vector3i(-2, -1, -1)]
var _tabZones: Array[Array] = [[], [], []]
var screenPower: Vector3 = Vector3.ONE
var tone: float = 1.0
var spread: float = 0.0
var eye: Vector3
var lean: Array[Vector2] = [Vector2.ZERO, Vector2.ZERO, Vector2.ZERO]
var day: float = 1.0
var wasLive: bool = false
var renderUsec: int = 0
var _map: MapCanvas = MapCanvas.new()
var _stores: StoresPanel = StoresPanel.new()
var lastDisplay: float:
	get: return Game.lastDisplay
	set(value): Game.lastDisplay = value
var s: FlightState:
	get: return Sim.s
var burn: float:
	get: return Game.burn

static func surfaceTexture(parent: Node, dimensions: Vector2i, transparent: bool = true) -> SubViewport:
	var viewport: SubViewport = SubViewport.new()
	viewport.size = dimensions
	viewport.transparent_bg = transparent
	viewport.disable_3d = true
	if RenderingServer.get_current_rendering_method() != "gl_compatibility":
		viewport.msaa_2d = Viewport.MSAA_4X
	viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
	parent.add_child(viewport)
	viewport.add_child(Node2D.new())
	return viewport

static func beginCanvas(owner: CanvasItem) -> Brush:
	return Brush.new(owner)

func _ready() -> void:
	front = surfaceTexture(self, Vector2i(1536, 568))
	deep = surfaceTexture(self, Vector2i(1536, 568))
	frontSurface = front.get_child(0)
	deepSurface = deep.get_child(0)
	for i: int in 3:
		var tabs: Node2D = Node2D.new()
		tabs.position.x = 512 * i
		tabs.hide()
		frontSurface.add_child(tabs)
		_tabSurfaces.append(tabs)
	wall = surfaceTexture(self, Vector2i(500, 568), false)
	plates = surfaceTexture(self, Vector2i(1500, 410))
	_horizon = surfaceTexture(self, Vector2i(512, 1700), false)
	_buildHorizon()
	_engineTicks = surfaceTexture(self, Vector2i(144, 144))
	_buildEngineTicks()
	_map.attach(self)
	backWall()
	for i: int in platePages.size():
		windowPlate(i, mfdPlates[platePages[i]])
	plates.render_target_update_mode = SubViewport.UPDATE_ONCE

func path(points: Array) -> void:
	c.beginPath()
	if points.is_empty():
		return
	c.moveTo(points[0][0], points[0][1])
	for i: int in range(1, points.size()):
		c.lineTo(points[i][0], points[i][1])
	c.closePath()

func grad(y: float, h: float, ...colors: Array) -> Canvas2D.CanvasGradient:
	var g: Canvas2D.CanvasGradient = c.createLinearGradient(0, y, 0, y+h)
	for i: int in colors.size():
		g.addColorStop(float(i)/maxi(1, colors.size()-1), colors[i])
	return g

func screw(x: float, y: float, r: float = 5.0) -> void:
	circle(x, y+1, r+2, "#090c0f")
	c.beginPath()
	c.arc(x, y, r, 0, TAU)
	c.fillStyle = grad(y-r, r*2, "#77818a", "#343b43", "#15191e")
	c.fill()
	var a: float = sin(x+y)*r*.69
	var b: float = cos(x+y)*r*.69
	line(x-a, y-b, x+a, y+b, "#101416", 1.7)

func poly(pts: Array, col: Variant, border: Variant = "", lw: float = 1.0) -> void:
	c.shape(pts, col, border, lw)

func line(x: float, y: float, X: float, Y: float, col: Variant, w: float = 1.0) -> void:
	c.line(x, y, X, Y, col, w)

func box2(x: float, y: float, w: float, h: float, col: Variant, r: float = 0.0, border: Variant = "", lw: float = 1.0) -> void:
	c.block(x, y, w, h, col, r, border, lw)

func text(value: Variant, x: float, y: float, size: float = 14.0, col: Variant = white, align: String = "center", bold: int = 600, f: String = font) -> void:
	c.textBaseline = "middle"
	c.write(value, x, y, Brush.face(f, bold), size, col, align)

func digits(value: Variant, x: float, y: float, size: float, color: Variant = white, align: String = "center") -> void:
	text(value, x, y, size, color, align, 600, mono)

func arc(x: float, y: float, r: float, col: Variant, a: float = 0.0, b: float = TAU, w: float = 1.0) -> void:
	c.ring(x, y, r, col, a, b, w)

func circle(x: float, y: float, r: float, col: Variant) -> void:
	c.disc(x, y, r, col)

func hit(k: String, x: float, y: float, w: float, h: float, label: String) -> void:
	var t: Dictionary[String, float] = c.getTransform()
	hits.append({"k": k, "x": x*t.a+t.e, "y": y*t.d+t.f, "w": w*t.a, "h": h*t.d, "label": label})

func zone(k: String, label: String, x: float, y: float, w: float, h: float) -> void:
	zones[pane].append({"k": k, "label": label, "x": x, "y": y, "w": w, "h": h, "deep": c == deepInk, "touch": true})

func pick(x: float, y: float) -> Dictionary:
	for i: int in range(hits.size() - 1, -1, -1):
		var a: Dictionary = hits[i]
		if x >= a.x and x <= a.x+a.w and y >= a.y and y <= a.y+a.h:
			return a
	return {}

func pickPane(i: int, x: float, y: float) -> Dictionary:
	var below: Vector2 = deepPixel(i, x, y)
	for a: Dictionary in zones[i]:
		var p: Vector2 = below if a.deep else Vector2(x, y)
		if p.x >= a.x and p.x <= a.x+a.w and p.y >= a.y and p.y <= a.y+a.h:
			return a
	return {}

func updateDisplays(localEye: Vector3, rest: Vector3, dark: float) -> void:
	eye = localEye
	var nearDepth: float = mfdDepth / maxf(.2, eye.z)
	var restDepth: float = mfdDepth / maxf(.2, rest.z)
	spread = clampf(nearDepth-restDepth, -.06, .06)
	for i: int in 3:
		var x: float = (i-1)*mfdSize.x/3.0
		lean[i] = Vector2(
			mfdReach*tanh(((x-eye.x)*nearDepth-(x-rest.x)*restDepth)/mfdReach),
			mfdReach*tanh((rest.y*restDepth-eye.y*nearDepth)/mfdReach))
	day = 1.0-.9*dark

func deepPixel(i: int, x: float, y: float) -> Vector2:
	var shift: Vector2 = lean[i] * (1536.0 / mfdSize.x)
	return Vector2(x+shift.x+spread*(x-256), y-shift.y+spread*(y-284))

func behind(paint: Callable) -> void:
	var saved: Brush = c
	c = deepInk
	paint.call()
	c = saved

# Faint grid on the back wall, baked once for every page.
func backWall() -> void:
	var g: Brush = beginCanvas(wall.get_child(0))
	g.block(0, 0, 500, 568, panelBg)
	for x: int in range(10, 500, 48):
		g.line(x, 0, x, 568, "#10303c", 1.5)
	for y: int in range(44, 568, 48):
		g.line(0, y, 500, y, "#10303c", 1.5)
	var f: Canvas2D.CanvasGradient = g.createRadialGradient(250, 284, 90, 250, 284, 390)
	f.addColorStop(0, "#05101600")
	f.addColorStop(1, "#020608e0")
	g.fillStyle = f
	g.fillRect(0, 0, 500, 568)
	wall.render_target_update_mode = SubViewport.UPDATE_ONCE

const mfdPlates: Dictionary = {"pfd": [[143, 114, 226, 248, 16]], "nav": [[177, 269, 139]], "eng": [[136, 212, 96], [376, 212, 96]]}

# Front plates with cut-outs: a lit lower lip, a dark upper one and the shadow they throw inwards. Baked once per page.
func windowPlate(column: int, holes: Array) -> void:
	var surface: Node2D = plates.get_child(0)
	if column > 0:
		surface = Node2D.new()
		plates.add_child(surface)
	var g: Brush = beginCanvas(surface)
	var cut: Callable = func() -> void:
		for hole: Array in holes:
			if hole.size() == 5:
				g.roundRect(hole[0], hole[1], hole[2], hole[3], hole[4])
			else:
				g.moveTo(hole[0] + hole[2], hole[1])
				g.arc(hole[0], hole[1], hole[2], 0, TAU)
				g.closePath()
	g.translate(500 * column - 6, -106)
	g.window(6, 106, 500, 410)
	var f: Canvas2D.CanvasGradient = g.createLinearGradient(0, 106, 0, 516)
	f.addColorStop(0, "#0a1820")
	f.addColorStop(1, "#060f15")
	g.fillStyle = f
	g.beginPath()
	g.rect(6, 106, 500, 410)
	cut.call()
	g.fill("evenodd")
	for hole: Array in holes:
		g.save()
		g.beginPath()
		if hole.size() == 5:
			g.roundRect(hole[0], hole[1], hole[2], hole[3], hole[4])
		else:
			g.arc(hole[0], hole[1], hole[2], 0, TAU)
		g.clip()
		g.shadowColor = "#000d"
		g.shadowBlur = 20
		g.shadowOffsetY = 9
		g.fillStyle = "#000"
		g.beginPath()
		g.rect(-60, -60, 620, 630)
		cut.call()
		g.fill("evenodd")
		g.restore()
	g.beginPath()
	cut.call()
	g.lineWidth = 5
	g.strokeStyle = "#020608"
	g.stroke()
	g.lineWidth = 2
	g.strokeStyle = "#4d7482"
	g.stroke()

func frontPlate(key: String) -> void:
	RenderingServer.canvas_item_add_texture_rect_region(c._item(c._matrix), Rect2(6, 106, 500, 410),
		plates.get_texture().get_rid(), Rect2(500 * platePages.find(key), 0, 500, 410))

# The renderer also culls by itself: this only saves the 2D work when the pilot looks away.
func displayInView() -> bool:
	if not is_instance_valid(Game.camera):
		return true
	var center: Vector3 = Game.cabinTransform() * Game.screenTransform().origin
	for plane: Plane in Game.camera.get_frustum():
		if plane.distance_to(center) > .42:
			return false
	return true

func update(_dt: float) -> void:
	hovered = Game.overlay.hovered if is_instance_valid(Game.overlay) else ""
	refreshDisplays(not s.cam)

func refreshDisplays(visible: bool = true) -> bool:
	if not visible:
		return false
	var active: bool = s.live and s.avionics
	var hz: int = [14, 24, 30][s.quality]
	if lastDisplay >= 0 and wasLive == active and (not active or absf(lastDisplay-s.time) <= 1.0/hz):
		return false
	wasLive = active
	lastDisplay = s.time
	if displayInView():
		renderPanels()
	return true

func gearState() -> String:
	return "DN" if s.gear == 1 else "UP" if s.gear == 0 else "TRANS"

func vectorState() -> String:
	return "TRANS" if Sim.vectorMoving() else "VTOL" if s.vector > 0 else ""

func approachPad() -> Dictionary:
	return _map.padNear(s.x, s.z) if s.guide and (s.hover or s.ground) else {}

func hudDestination() -> Dictionary:
	var pad: Dictionary = approachPad() if s.route.is_empty() else {}
	if pad.is_empty():
		var t: Dictionary = Sim.target()
		t.name = t.name.to_upper()
		return t
	pad.merge({"name": pad.id, "d": pad.distance, "angle": atan2(pad.x-s.x, s.z-pad.z)})
	return pad

func rangeText() -> String:
	return "%d KM" % int(s.range) if s.range >= 1.0 else "0.5 KM"

func _fixed(value: float, places: int) -> String:
	return ("%." + str(places) + "f") % value

func airIcon(x: float, y: float, col: Variant, w: float = 1) -> void:
	c.save()
	c.translate(x, y)
	c.scale(w, w)
	poly([[0, -14], [3, -7], [3, -2], [13, 6], [13, 8], [2, 5], [2, 10], [6, 13], [6, 15], [0, 13], [-6, 15], [-6, 13], [-2, 10], [-2, 5], [-13, 8], [-13, 6], [-3, -2], [-3, -7]], col)
	c.restore()

func touch(k: String, label: String, x: float, y: float, w: float, h: float, on: bool = false, size: int = 20) -> void:
	var focus: bool = k == hovered
	if k.begins_with("page:"):
		box2(x, y, w, h, (cyan if on else ("#254655" if focus else "#12242e")), 2)
		if not on:
			box2(x, ((y + h) - 3 if y < 100 else y), w, 3, (cyan if focus else panelLine))
		digits(label, x + (w / float(2)), (y + (h / float(2))) + 1, size, (blackInk if on else (white if focus else "#c1d4de")))
		zone(k, label, x, y, w, h)
		return
	box2(x, y, w, h, ("#174554" if on else ("#203740" if focus else "#0f222c")), 3, (cyan if on or focus else panelLine), 2)
	digits(label, x + (w / float(2)), (y + (h / float(2))) + 1, size, (mint if on else (white if focus else "#b6cdd6")))
	zone(k, label, x, y, w, h)

func bar(label: Variant, value: Variant, v: Variant, y: Variant, col: String = mint) -> void:
	digits(label, 28, y, 22, gray, "left")
	box2(177, y - 7, 175, 14, "#203846")
	box2(177, y - 7, 175 * Lib.clamp01(v), 14, col)
	digits(value, 484, y, 22, white, "right")

func header(a: Variant, b: Variant, col: String = mint) -> void:
	box2(12, 58, 486, 48, "#0c1a23")
	box2(12, 58, 5, 48, cyan)
	digits(a, 27, 83, 24, white, "left")
	digits(b, 486, 83, 24, col, "right")

func field(k: Variant, v: Variant, x: Variant, y: Variant, col: String = mint) -> void:
	digits(k, x, y, 21, gray)
	digits(v, x, y + 30, 28, col)

func _buildHorizon() -> void:
	var g: Brush = beginCanvas(_horizon.get_child(0))
	g.translate(256,850)
	g.fade(-256,-850,512,850,-180,180,["#11406a", "#206c9d", "#66a5c8"])
	g.fade(-256,0,512,850,0,177,["#966f48", "#67492f", "#362b27"])
	g.line(-256,0,256,0,white,3)
	g.textBaseline = "middle"
	var face: Face = Brush.face(mono)
	for j: int in range(-18,19):
		if j == 0:
			continue
		var w: int = 26 if j%2 else 49
		var y: float = 25.22*j
		g.line(-w,y,w,y,white,2)
		if not j%2:
			g.write(-j*5,74,y,face,17,white)
	_horizon.render_target_update_mode = SubViewport.UPDATE_ONCE

func pfd() -> void:
	var mode: Variant = ("STALL" if s.stall else ("HOVER" if s.hover else ("ALT HOLD" if s.hold else (vectorState() if vectorState() else ("GROUND" if s.ground else ("ASSIST" if s.assist else "DIRECT"))))))
	header(("HDG  " + str(Sim.heading()).pad_zeros(3)) + "°", mode, ("#ff6947" if s.stall else mint))
	behind(func() -> void:
		c.save()
		c.window(98, 66, 316, 346)
		c.translate(256, 239)
		c.rotate(s.bank)
		c.translate(0, s.pitch * 289)
		c.image(_horizon.get_texture(), -256, -850, 512, 1700)
		c.restore()
		for i: Variant in [-1, 1]:
			line(256 + (i * 14), 239, 256 + (i * 65), 239, "#ffdd68", 5)
			line(256 + (i * 14), 239, 256 + (i * 14), 250, "#ffdd68", 5)
		circle(256, 239, 5, amber)
	)
	frontPlate("pfd")
	for i: Variant in [-1, 1]:
		var x: int = (80 if i < 0 else 432)
		var value: int = (Sim.knots() if i < 0 else Sim.feet())
		var step: int = (10 if i < 0 else 100)
		box2(x - 61, 117, 122, 244, "#05131d")
		for t: int in range(-5, 5 + 1):
			var n: int = floori(value / float(step)) + t
			var y: float = 239 + (((value / float(step)) - n) * 26)
			if (((y < 151) or (y > 350)) or (n < 0)) or (absf(y - 239) < 36):
				continue
			line(x - (i * 60), y, x - (i * ((48 if n % 2 else 40))), y, white, 2)
			if not (n % 2):
				digits(n * step, x + (i * 7), y, 22, "#c2d8df")
		box2(x - 61, 206, 122, 66, blackInk, 2, white, 3)
		digits(value, x, 241, (34 if str(value).length() > 4 else 41), mint)
		box2(x - 43, 118, 86, 29, "#102832")
		digits(("KTS" if i < 0 else "FT"), x, 133, 22, white)
	for j: int in range(-6, 6 + 1):
		var a: float = (j * PI) / float(18)
		line(256 + (sin(a) * 109), 239 - (cos(a) * 109), 256 + (sin(a) * ((102 if j % 3 else 96))), 239 - (cos(a) * ((102 if j % 3 else 96))), white, 2)
	c.save()
	c.translate(256, 239)
	c.rotate(s.bank)
	poly([[0, -102], [-7, -88], [7, -88]], amber)
	c.restore()
	for j: int in range(6):
		box2(15 + ((j % 3) * 162), (367 if j < 3 else 435), 158, 65, "#0c1b24")
	var _rows1: Array = [["PITCH", str(Lib.jsRound(s.pitch / Lib.rad)) + "°"], ["BANK", str(Lib.jsRound(s.bank / Lib.rad)) + "°"], ["AOA", ("—" if s.v < 6 else str(Lib.jsRound(s.alpha / Lib.rad)) + "°")], ["V/S M/S", _fixed(s.vy, 1)], ["LOAD", _fixed(s.load, 2) + " G"], ["TRIM", Lib.pct(s.trim)]]
	for i: int in _rows1.size():
		var _parts2: Array = _rows1[i]
		var a: Variant = _parts2[0]
		var b: Variant = _parts2[1]
		field(a, b, 92 + (164 * (i % 3)), 384 + (66 * ((1 if i >= 3 else 0))))

func mapDisplay() -> void:
	var t: Dictionary = hudDestination()
	var planned: bool = not s.route.is_empty()
	var distance: float = Sim.routeDistance(s.route, s.x, s.z) if planned else t.d
	var dir: Variant = (0 if s.north else s.heading)
	var r: int = 140
	var m: int = 177
	var y: int = 269
	var gs: float = Lib.hypot(s.velocity.x, s.velocity.z)
	header("NAV  /  " + str(t.name), rangeText())
	behind(func() -> void:
		circle(m, y, 186, "#0a171e")
		c.save()
		c.window(m - r, y - r, r * 2, r * 2)
		_map.draw(c, s, m, y, dir)
		if planned:
			var previous := Vector2(m, y)
			for point: Dictionary in s.route:
				var delta := Vector2(point.x - s.x, point.z - s.z).rotated(-dir) * (0.14 / s.range)
				var at := Vector2(m, y) + delta
				line(previous.x, previous.y, at.x, at.y, amber, 2)
				if delta.length() < r - 12:
					arc(at.x, at.y, 6, amber, 0, TAU, 2)
				previous = at
		# The map is a square: this band turns it into the round clip of the original.
		arc(m, y, r + 30, "#0a171e", 0, TAU, 60)
		c.restore()
		arc(m, y, 163, "#1b3440", 0, 7, 2)
		for i: int in range(1, 3 + 1):
			arc(m, y, (i * r) / float(3), ("#92c6d8" if i == 3 else "#b4dbea4d"), 0, 7, (2 if i == 3 else 1))
		for i: int in Sim.destinationCount():
			var b: Dictionary = Sim.target(i)
			var selected: bool = not planned and i == s.target
			if not selected and (b.d > (s.range * 1000)):
				continue
			var a: Variant = b.angle - dir
			var d: float = minf(r - 17, (b.d / float(s.range)) * 0.14)
			var X: float = m + (sin(a) * d)
			var Y: float = y - (cos(a) * d)
			if selected:
				c.setLineDash([6, 6])
				line(m, y, X, Y, amber, 2)
				c.setLineDash([])
				arc(X, Y, 17, amber, 0, 7, 2)
			c.save()
			c.translate(X, Y)
			c.rotate(-dir)
			box2(-5, -11, 10, 22, (amber if selected else cyan), 2)
			c.restore()
			if i >= Ford.ships.size():
				digits("RWY", X + 12, Y - 9, 16)
			elif b.d < (s.range * 1000):
				digits(i + 1, X + 15, Y - 9, 20)
			zone(b.id, b.name, X - 19, Y - 19, 38, 38)
		if planned:
			var next := Vector2(t.dx, t.dz).rotated(-dir) * (0.14 / s.range)
			var aim := Vector2(m, y) + next.limit_length(r - 12)
			arc(aim.x, aim.y, 10, amber, 0, TAU, 3)
		c.save()
		c.translate(m, y)
		c.rotate(s.heading - dir)
		airIcon(0, 0, blackInk, 1.48)
		airIcon(0, 0, white, 1.14)
		c.restore()
	)
	frontPlate("nav")
	for i: int in range(36):
		var a: float = ((i * PI) / float(18)) - dir
		line(m + (sin(a) * r), y - (cos(a) * r), m + (sin(a) * ((134 if i % 3 else 129))), y - (cos(a) * ((134 if i % 3 else 129))), gray, 2)
	for j: int in range(4):
		var a: float = ((j * PI) / float(2)) - dir
		circle(m + (sin(a) * 114), y - (cos(a) * 114), 13, "#041524d9")
		digits("NESW"[j], m + (sin(a) * 114), y - (cos(a) * 114), 22, (white if j else cyan))
	line(322, 123, 322, 401, panelLine, 2)
	for i: int in range(3):
		line(340, 191 + (69 * i), 485, 191 + (69 * i), panelLine, 2)
	field("ROUTE" if planned else "DISTANCE", _fixed(distance / 1000, 2) + " KM", 409, 141)
	field("BEARING", str((Lib.jsRound(fmod(((t.angle / float(Lib.rad)) + 360), 360)) % 360)) + "°", 409, 210)
	field("ETE", Sim.ete(distance, gs), 409, 279)
	field("HDG", str(Sim.heading()) + "°", 409, 348)
	digits(((_fixed(s.x, 0) + " E   ") + _fixed(-s.z, 0)) + " N   /   M", 256, 429, 21, gray)
	var _rows3: Array = ["−", "+", "NEXT", "NEAR", ("N UP" if s.north else "HDG")]
	for i: int in _rows3.size():
		var l: Variant = _rows3[i]
		touch((["adj:range:-1", "adj:range:1", "target", "near", "north"])[i], l, 18 + (i * 96), 455, 92, 46, i == 4)

func _buildEngineTicks() -> void:
	var g: Brush = beginCanvas(_engineTicks.get_child(0))
	g.translate(72, 72)
	for j: int in 21:
		var angle: float = 2.42 + j*.229
		var inner: float = 61 if j%5 else 55
		var u: Vector2 = Vector2.from_angle(angle)
		g.line(u.x*inner, u.y*inner, u.x*67, u.y*67, gray, 2)
	_engineTicks.render_target_update_mode = SubViewport.UPDATE_ONCE

func enginePage() -> void:
	var active: bool = burn > 0.1
	var accent: String = ("#bcacff" if active else mint)
	header("ENGINE", ("AFTERBURNER" if active else (("SPOOL" if s.rpm < 0.98 else "RUN") if s.engine else ("COAST" if s.rpm else "OFF"))), accent)
	frontPlate("eng")
	for i: int in range(2):
		var x: int = 136 + (i * 240)
		var y: int = 212
		var v: Variant = (s.power if i else Sim.engineSpeed())
		var a: float = 2.42 + (4.58 * v)
		behind(func() -> void:
			circle(x, y, 118, "#0d1f29")
			arc(x, y, 78, "#243f4b", 2.42, 7, 13)
			if v:
				arc(x, y, 78, (cyan if i else mint), 2.42, a, 13)
			c.image(_engineTicks.get_texture(), x-72, y-72, 144, 144)
			line(x + (cos(a) * 54), y + (sin(a) * 54), x + (cos(a) * 88), y + (sin(a) * 88), white, 4)
		)
		digits(Lib.jsRound(v * 100), x, y, 49)
		digits(("THR %" if i else "RPM %"), x, y + 58, 24, (cyan if i else mint))
	for i: int in range(4):
		box2(17, 314 + (45 * i), 478, 42, ("#0a161e" if i % 2 else "#10212b"))
	bar("EGT", str(Lib.jsRound(s.temp)) + " °C", s.temp / 800, 335, (amber if s.temp > 690 else mint))
	bar("FLOW KG/H", Lib.jsRound((s.flow * 36) * 3600), s.flow / 0.072, 380)
	bar("APU", Lib.pct(s.auxRPM), s.auxRPM, 425, cyan)
	bar("THRUST", Lib.pct(s.thrust), s.thrust, 470, accent)
	var marker: float = 177 + (175 * s.power)
	line(marker, 458, marker, 482, white, 3)
	for i: int in range(18):
		box2(178 + (i * 9.8), 489, 7, 5, ("#baabff" if (burn * 18) > i else panelLine))

func fuelPage() -> void:
	header("FUEL  /  KG", ("LEAK" if s.health.leak else ("FEED ON" if s.fuelOn else "FEED OFF")), (Sim.warningRed if s.health.leak else mint))
	digits(str(Lib.jsRound(s.fuel * 36)) + " KG", 256, 168, 49, white)
	bar("TOTAL", _fixed(s.fuel, 1) + "%", s.fuel / 100, 227, (amber if s.fuel < 12 else mint))
	var reserve: float = minf(20, s.fuel)
	var wing: float = (s.fuel - reserve) / 2
	for i: int in range(3):
		var x: int = 36 + (i * 153)
		var d: float = (reserve if i == 1 else wing)
		var v: float = d / ((20 if i == 1 else 40))
		digits((["LEFT", "CENTRE", "RIGHT"])[i], x + 66, 282, 19, gray)
		box2(x, 302, 132, 72, "#173140", 4, panelLine)
		box2(x + 4, 370 - (64 * v), 124, 64 * v, "#15665f")
		digits(Lib.jsRound(d * 36), x + 66, 340, 26)
	field("FLOW KG/H", Lib.jsRound((s.flow + s.health.leak) * 129600), 133, 430)
	field("ENDURANCE", (_fixed((s.fuel / Sim.fuelBurn()) / 60, 1) + " MIN" if Sim.fuelBurn() else "—"), 379, 430)

func electricPage() -> void:
	header("DC BUS", ("APU" if s.auxRPM > 0.96 else ("GENERATOR" if s.rpm > 0.94 else "BATTERY")))
	bar("CHARGE", Lib.pct(s.charge / 100), s.charge / 100, 150)
	bar("LOAD", _fixed(s.watts, 0) + " W", s.watts / 1800, 201, cyan)
	line(256, 230, 256, 259, cyan, 2)
	line(93, 259, 419, 259, cyan, 2)
	var _rows4: Array = [93, 256, 419]
	for _i4: int in _rows4.size():
		var x: Variant = _rows4[_i4]
		line(x, 259, x, 280, cyan, 2)
	var _rows5: Array = ["nav", "strobe", "landing", "light", "hud", "vent", "demist", "aux", "avionics"]
	for i: int in _rows5.size():
		var k: Variant = _rows5[i]
		touch(k, (["NAV", "STROBE", "LAND", "PANEL", "HUD", "AIR", "DEFOG", "APU", "AVION"])[i], 20 + (159 * (i % 3)), 281 + (56 * floori(i / float(3))), 154, 50, s[k])
	digits(("CABIN   " + _fixed(s.cabinTemp, 1)) + " °C", 256, 476, 21, gray)

func vtolPage() -> void:
	header("LIFT SYSTEM", (Sim.holdMode() if s.hover else Sim.liftMode()))
	behind(func() -> void:
		poly([[31, 221], [91, 193], [116, 167], [180, 155], [207, 186], [331, 187], [389, 121], [412, 121], [407, 203], [412, 234], [104, 234]], "#3d5660")
		poly([[105, 190], [127, 169], [176, 164], [195, 190]], "#142734")
		c.save()
		c.translate(215, 186)
		c.rotate((-s.door) * 1.328)
		box2(0, -5, 66, 8, mint)
		c.restore()
		c.save()
		c.translate(397, 219)
		c.rotate((s.vector * PI) / 2)
		box2(0, -15, 52, 30, gray)
		for j: int in range(-1, 1 + 1):
			line(54, j * 8, 54 + (s.thrust * 36), j * 8, amber, 4)
		c.restore()
		for j: int in range(-1, 1 + 1):
			line(248 + (j * 13), 236, 248 + (j * 13), 236 + (42 * s.fan), cyan, 3)
	)
	bar("NOZZLE", str(Lib.jsRound(90 * s.vector)) + "°", s.vector, 304)
	bar("FAN", Lib.pct(s.fan), s.fan, 345, cyan)
	bar("HATCH", Lib.pct(s.door), s.door, 386)
	digits(((("AGL  " + _fixed(s.y - s.floor, 1)) + " M    V/S  ") + _fixed(s.vy, 1)) + " M/S", 256, 426, 21)
	touch("angleDn", "−", 19, 456, 55, 45, false)
	touch("vtol", ("LIM" if Sim.maxVector() < s.vectorGoal else str(s.vectorGoal) + "°"), 79, 456, 95, 45, s.vtol)
	touch("angleUp", "+", 179, 456, 55, 45, false)
	touch("hover", (Sim.holdMode() if s.hover else "HOVER"), 244, 456, 247, 45, s.hover)

func checklistPage() -> void:
	var count: int = Sim.checklist.filter(func(v: Variant): return v[2].call()).size()
	header("START CHECK", (str(count) + " / ") + str(Sim.checklist.size()))
	var _rows6: Array = Sim.checklist
	for i: int in _rows6.size():
		var _parts7: Array = _rows6[i]
		var k: Variant = _parts7[0]
		var l: Variant = _parts7[1]
		var ok: Variant = _parts7[2]
		var y: int = 116 + (i * 48)
		var done: bool = ok.call()
		var pending: bool = not done and (not s.open if k == "open" else k != "brake" and s[k])
		box2(19, y, 474, 44, ("#0d2829" if done else "#22262a"), 2)
		digits("0" + str((i + 1)), 34, y + 23, 18, gray, "left")
		text(l.to_upper(), 81, y + 23, 20, white, "left")
		digits(("✓" if done else ("WAIT" if pending else "SET")), 461, y + 23, 20, (mint if done else amber), "right")
		if (not done) and (not pending):
			zone(k, l, 19, y, 474, 44)

func airframePage() -> void:
	var h: Dictionary = s.health
	var alerts: Array = Sim.evaluateAlerts()
	var n: int = alerts.size()
	var col: String = (Sim.severityColor(alerts[0].level) if n else mint)
	header("SYS  /  M.E.T.", (str(n) + " ACTIVE" if n else "NOMINAL"), col)
	var _rows8: Array = ["AIR", "ALERTS", "LOG"]
	for i: int in _rows8.size():
		var tab: Variant = _rows8[i]
		touch("health:" + str(tab), tab, 20 + (158 * i), 114, 154, 40, tab == h.screen)
	if h.screen == "AIR":
		var marks: Array = [[0, -126], [12, -86], [21, -57], [25, -12], [88, 38], [86, 56], [32, 41], [28, 73], [49, 100], [47, 111], [12, 96], [8, 115]]
		c.save()
		c.translate(256, 295)
		var shape: Array = marks.duplicate()
		for i: int in range(marks.size()-1, -1, -1):
			shape.append([-marks[i][0], marks[i][1]])
		poly(shape, "#193044", "#80a9b8", 2)
		line(0, -105, 0, 104, "#809da6", 1)
		for sign: Variant in [-1, 1]:
			line(21 * sign, -54, 11 * sign, 72, "#51748a", 2)
			line(18 * sign, 13, 76 * sign, 39, "#51748a", 2)
		c.restore()
		var rows: Array = [["GLASS", h.glass, 0, -72], ["ELEC", h.bus, 17, -53], ["HYD", h.hyd, -16, -20], ["FUEL", (1 if h.leak else 0), 22, -10], ["FLAPS", h.flap, -54, 35], ["GEAR", h.gear, 25, 44], ["ENGINE", h.engine, -10, 70], ["VECTOR", h.vector, 0, 100]]
		var _rows9: Array = rows
		for i: int in _rows9.size():
			var _parts10: Array = _rows9[i]
			var key: Variant = _parts10[0]
			var damage: Variant = _parts10[1]
			var dx: Variant = _parts10[2]
			var dy: Variant = _parts10[3]
			var right: int = i % 2
			var x: int = (364 if right else 19)
			var y: int = 180 + (65 * floori(i / float(2)))
			var color: Variant = (Sim.warningRed if damage >= 0.85 else (amber if damage > 0.035 else mint))
			var v: String = (("LEAK" if h.leak else _fixed(s.fuel, 0) + "%") if key == "FUEL" else Lib.pct(1 - damage))
			var edge: int = (x - 7 if right else x + 137)
			digits(key, x, y, 17, gray, "left")
			digits(v, x + 129, y + 23, 21, color, "right")
			box2(x, y + 40, 128, 4, "#273846")
			box2(x, y + 40, 128 * ((s.fuel / 100 if key == "FUEL" else 1 - damage)), 4, color)
			line(edge, y + 18, 256 + dx, 295 + dy, color, 1)
			circle(256 + dx, 295 + dy, 4, color)
	else:
		var log: bool = h.screen == "LOG"
		var list: Variant = (h.history if log else alerts)
		var index: int = mini(h.offset, maxi(0, ceili(list.size() / float(5)) - 1))
		var offset: int = index * 5
		if not list.size():
			digits(("NO EVENTS" if log else "ALL SYSTEMS CLEAR"), 256, 280, 22, mint)
		for j: int in range(5):
			if not ((offset + j) < list.size()):
				break
			var a: Variant = list[offset + j]
			var y: int = 165 + (j * 47)
			box2(20, y, 472, 43, ("#0b1923" if j % 2 else "#102331"))
			if log:
				digits(Lib.stamp(a.time), 32, y + 22, 18, gray, "left")
				digits(a.msg, 124, y + 22, 20, white, "left")
			else:
				var color: String = Sim.severityColor(a.level)
				box2(20, y, 5, 43, color)
				digits(a.id, 35, y + 14, 19, color, "left")
				digits(a.hint, 35, y + 32, 15, gray, "left")
				digits(("ACK" if a.ack else Sim.severityNames[a.level]), 473, y + 22, 17, (gray if a.ack else color), "right")
		touch("health:prev", "‹", 20, 404, 68, 39)
		touch("health:next", "›", 424, 404, 68, 39)
		digits((str((index + 1)) + " / ") + str(maxi(1, ceili(list.size() / float(5)))), 256, 424, 17, gray)
	touch("ack", "ACK", 20, 455, 125, 46, not (not Sim.nextAlarm()))
	touch("service", (("CREW " + str(ceili(h.service))) + "s" if h.service else "SERVICE"), 154, 455, 170, 46, Sim.parked())
	touch("health:ALERTS", str(n) + " MSG", 333, 455, 159, 46, n > 0)
	if h.screen == "AIR":
		digits("HEAT", 159, 439, 15, gray, "left")
		box2(210, 434, 125, 9, "#263543")
		box2(210, 434, 125 * h.heat, 9, (Sim.warningRed if h.heat > 0.68 else (amber if h.heat > 0.42 else mint)))

func renderPanels() -> void:
	var begin: int = Time.get_ticks_usec()
	c = beginCanvas(frontSurface)
	deepInk = beginCanvas(deepSurface)
	deepInk.block(0, 0, 1536, 568, "#010608")
	for i: int in 3:
		pane = i
		zones[pane].clear()
		_tabSurfaces[pane].hide()
		var delay: float = [.32, 0, .64][pane]
		var progress: float = (2.6 + s.time - s.test) / 1.85 if s.test > s.time else s.boot / 1.85
		if not s.display or not s.live or not s.avionics or progress < delay / 1.85:
			continue
		for g: Brush in [c, deepInk]:
			g.save()
			g.translate(512 * pane, 0)
			g.window(6, 0, 500, 568)
		deepInk.image(wall.get_texture(), 6, 0, 500, 568)
		var v: float = Lib.clamp01(progress - delay / 1.85)
		if v < 1:
			_bootPage(v)
		elif pane == 0 and s.health.bus >= .45:
			box2(6, 0, 500, 568, "#030607")
			digits("MFD 1   /   BUS FAULT", 256, 290, 22, "#883d2e")
		else:
			var current: int = s.pages[pane]
			_renderTabs(current)
			match current:
				0: pfd()
				1: mapDisplay()
				2: enginePage()
				3: fuelPage()
				4: electricPage()
				5: vtolPage()
				6: checklistPage()
				7: airframePage()
				8: radioPage()
				10: _stores.storesPanel(self)
				11: opticsPage()
		c.restore()
		deepInk.restore()
	front.render_target_update_mode = SubViewport.UPDATE_ONCE
	deep.render_target_update_mode = SubViewport.UPDATE_ONCE
	tone = pow(s.brightness, 2.2)
	renderUsec = Time.get_ticks_usec() - begin

func _bootPage(v: float) -> void:
	box2(16, 15, 480, 538, "#081620", 1, panelLine, 2)
	digits("V9.1   /   MFD 0%d" % (pane+1), 38, 48, 22, gray, "left")
	digits("BIT", 472, 48, 22, cyan, "right")
	line(37, 78, 474, 78, panelLine, 2)
	for j: int in 3:
		poly([[213+j*30,153], [229+j*30,124], [248+j*30,124], [232+j*30,153]], cyan if v*4>j else panelLine)
	text("c0detnr", 256, 207, 73, white, "center", 800)
	digits("Flight Systems", 256, 270, 26, cyan)
	for i: int in 32:
		box2(66+12*i, 317, 9, 10, mint if i<32*v else panelLine)
	digits(["DC BUS", "MEMORY", "SENSORS", "DISPLAY"][floori(v*4)]+"   "+Lib.pct(v), 256, 372, 23, white)
	for j: int in 4:
		var x: int = 82+116*j
		digits(["BUS", "MEM", "SNS", "MFD"][j], x, 478, 21, white if v*4>j else gray)
		box2(x-43, 501, 86, 5, mint if v*4>j+1 else cyan if v*4>j else panelLine)

func _renderTabs(current: int) -> void:
	var focus: int = -1
	var prefix: String = "page:%d:" % pane
	if hovered.begins_with(prefix):
		focus = hovered.get_slice(":", 2).to_int()
	var severity: int = s.health.active[0].level if s.health.active.size() else -1
	var key: Vector3i = Vector3i(current, focus, severity)
	var surface: Node2D = _tabSurfaces[pane]
	surface.show()
	if _tabKeys[pane] != key:
		var saved: Brush = c
		c = beginCanvas(surface)
		_tabs(current)
		c = saved
		_tabKeys[pane] = key
		_tabZones[pane] = zones[pane].duplicate()
	else:
		zones[pane].append_array(_tabZones[pane])

func _tabs(current: int) -> void:
	for n: int in Sim.pageNames.size():
		var label: Variant = Sim.pageNames[n]
		if label == null:
			continue
		var top: bool = n < 4 or n == 7 or n == 8
		var col: int = (n if n<4 else n-3) if top else 4 if n==11 else 3 if n==10 else n-4
		var step: int = 81 if top else 97
		touch("page:%d:%d" % [pane,n], label, 12+col*step, 6 if top else 516, step-3, 46, n==current, 22 if n>=10 else 20 if label.length()>4 else 24)
		if n == 7 and s.health.active.size():
			box2(14+col*step, 47, step-7, 4, Sim.severityColor(s.health.active[0].level))

func _radioRail(k: String, y: float, value: float) -> void:
	box2(28, y - 3, 456, 6, panelLine, 3)
	box2(28, y - 3, 456 * value, 6, cyan, 3)
	circle(28 + 456 * value, y, 8, white)
	zone("rd:" + k, k, 28, y - 19, 456, 38)

func _radioTitle(value: String, x: float, y: float, width: float) -> void:
	c.save()
	c.window(x, y - 16, width, 32)
	var w: float = Brush.face(font).width(value, 21)
	var shift: float = fmod(s.time * 47, w + 54) if w > width else 0.0
	text(value, x - shift, y, 21, white, "left")
	if w > width:
		text(value, x - shift + w + 54, y, 21, white, "left")
	c.restore()

func radioPage() -> void:
	var count: int = Radio.tracks.size()
	digits("%d / %d" % [Radio.selected + 1 if count else 0, count], 478, 78, 18, mint, "right")
	var title: String = Radio.tracks[Radio.selected].title if count else "RADIO"
	_radioTitle("LOCAL PLAYLIST" if Radio.listing else title, 26, 78, 328)
	box2(26, 100, 460, 220, "#010608", 3, panelLine)
	if Radio.listing:
		for j: int in range(Radio.offset, mini(Radio.offset + 6, count)):
			var y: int = 101 + (j - Radio.offset) * 36
			if j == Radio.selected:
				box2(28, y, 455, 35, "#174554")
			digits(j + 1, 52, y + 18, 17, cyan)
			_radioTitle(Radio.tracks[j].title, 83, y + 18, 394)
			zone("rd:track:%d" % j, "Track", 26, y, 460, 36)
		if not count:
			digits(Radio.status if Radio.status else "NO MEDIA", 256, 210, 23, amber)
		for i: int in 3:
			var k: String = ["UP", "SCAN", "DOWN"][i]
			touch("rd:" + k.to_lower(), k, 26 + 155 * i, 328, 150, 51)
	else:
		# The original shows the video here. Local audio has none, so a loaded track shows its title.
		if count and Radio.loaded and not Radio.status:
			_radioTitle(title, 40, 210, 432)
		else:
			digits(Radio.status if Radio.status else "PRESS PLAY" if count else "NO MEDIA", 256, 210, 22, cyan)
		digits(Radio._time(Radio.position()), 28, 337, 18, gray, "left")
		digits(Radio._time(Radio.duration()), 484, 337, 18, gray, "right")
		_radioRail("seek", 364, Lib.clamp01(Radio.position() / Radio.duration()) if Radio.duration() > 0 else 0.0)
	var keys: Array[String] = ["prev", "play", "next", "loop", "list", "mute"]
	var lit: Array[bool] = [false, not Radio.paused, false, Radio.loop, Radio.listing, Radio.muted]
	for i: int in keys.size():
		touch("rd:" + keys[i], "PAUSE" if i == 1 and lit[1] else keys[i].to_upper(), 22 + 79 * i, 388, 74, 49, lit[i], 18)
	digits("SPEAKER", 28, 458, 16, gray, "left")
	digits("MUTED" if Radio.muted else Lib.pct(Radio.volume), 484, 458, 18, mint, "right")
	_radioRail("volume", 487, Radio.volume)

func opticsPage() -> void:
	var ui: UI = UI.new(c)
	ui.hovered = hovered
	Optics.panel(ui)
	for a: Dictionary in ui.hits:
		zone(a.k, a.label, a.x - 512 * pane, a.y, a.w, a.h)
