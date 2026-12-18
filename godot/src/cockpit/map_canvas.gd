extends RefCounted

# NAV map. The terrain, rivers, roads and towns of one tile are collected on a worker thread and painted
# once into a texture twice as fine as the screen. A redraw then costs two quads and the upright labels.

const PanelCanvas = preload("res://src/cockpit/panel.gd")
const ink: Array[Color] = [
	Color8(16, 73, 119), Color8(62, 149, 168), Color8(47, 104, 77),
	Color8(67, 123, 81), Color8(120, 131, 77), Color8(151, 124, 81),
	Color8(148, 117, 96), Color8(202, 221, 232),
]
const r: float = 140.0 # Radius of the scope in panel pixels.
const reach: float = 1.125 # Half size of a tile, as a multiple of the range: the 72 relief cells.
const fine: float = 2.0

# Two sets: the one being painted is never the one on screen.
var _layers: Array[Array] = []
var _current: int = -1
var _tiles: Array[Dictionary] = [{}, {}]
var _painted: int = -1
var _job: Dictionary = {}
var _task: int = -1
var _grids: Dictionary = {}
var _pads: Dictionary = {}

func attach(owner: Node) -> void:
	var side: int = ceili(r * reach * 2.0 * fine)
	for i: int in 2:
		_layers.append([PanelCanvas.surfaceTexture(owner, Vector2i(side, side), false), PanelCanvas.surfaceTexture(owner, Vector2i(side, side))])

func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE and _task >= 0:
		WorkerThreadPool.wait_for_task_completion(_task)

func _relief(cx: float, cz: float, step: float) -> Image:
	var heights: PackedFloat32Array = PackedFloat32Array()
	heights.resize(74 * 74)
	for j: int in 74:
		for i: int in 74:
			heights[j * 74 + i] = Geo.raw(cx + (i - 36.5) * step, cz + (j - 36.5) * step)
	var img: Image = Image.create_empty(72, 72, false, Image.FORMAT_RGBA8)
	for j: int in 72:
		for i: int in 72:
			var k: int = (j + 1) * 74 + i + 1
			var h: float = heights[k]
			var band: int = 2
			if h < -19:
				band = 0
			elif h < 0:
				band = 1
			elif h > Geo.snowline(cx+(i-35.5)*step, cz+(j-35.5)*step):
				band = 7
			elif h > 1700:
				band = 6
			elif h > 950:
				band = 5
			elif h > 530:
				band = 4
			elif h > 190:
				band = 3
			var shade: float = 1.0 if h <= 0 else clampf(.92 + .72 * (heights[k+1]-heights[k-1]+heights[k+74]-heights[k-74])/step, .56, 1.34)
			var col: Color = ink[band]
			img.set_pixel(i, j, Color8(
				clampi(roundi(col.r8*shade), 0, 255),
				clampi(roundi(col.g8*shade), 0, 255),
				clampi(roundi(col.b8*shade), 0, 255)))
	return img


func padsFor(town: Dictionary) -> Array[Dictionary]:
	if _pads.has(town.key):
		return _pads[town.key]
	var pads: Array[Dictionary] = []
	var positions: Array[Vector2i] = [Vector2i(0, 6), Vector2i(-4, 2), Vector2i(5, -4)]
	for i: int in positions.size():
		var at: Vector2i = positions[i]
		var lot: Dictionary = Geo.lot(town, at.x, at.y)
		pads.append({"id": "H%d" % (i + 1), "x": town.x + lot.x, "z": town.z + lot.z, "y": 12 + lot.h})
	if town.coast:
		var pad: Dictionary = Geo.harbour(town).pad
		pads.append({"id": "H4", "x": town.x + pad.x, "z": town.z + pad.z, "y": pad.y})
	if _pads.size() > 64:
		_pads.clear()
	_pads[town.key] = pads
	return pads

func padNear(x: float, z: float) -> Dictionary:
	var nearest: Dictionary = {}
	var limit: float = 610
	for p: Dictionary in padsFor(Geo.nearest(x, z)):
		var distance: float = Lib.hypot(x - p.x, z - p.z)
		if distance < limit:
			nearest = p.duplicate()
			nearest.distance = distance
			limit = distance
	return nearest

func _cityGrid(town: Dictionary) -> Image:
	var img: Image = Image.create_empty(512, 416, false, Image.FORMAT_RGBA8)
	for u: int in range(-15, 16):
		for v: int in range(-12, 13):
			var lot: Variant = Geo.lot(town, u, v)
			var color: Color = Color("#366e57") if not lot else Color("#92a9bc") if lot.h > 70 else Color("#657e94")
			img.fill_rect(Rect2i(249+16*u, 201+16*v, 14, 14), color)
			if lot:
				for p: Dictionary in Geo.parcels(lot):
					color = Color("#5effd4") if p.pad else Color("#d1ae79") if p.industry else Color("#b4c2ca")
					var rect: Rect2 = Rect2(256+(p.x-p.w/2)/8, 208+(p.z-p.d/2)/8, p.w/8, p.d/8)
					var area: Rect2i = Rect2i(Vector2i(rect.position.floor()), Vector2i(rect.end.ceil()-rect.position.floor()))
					for y: int in range(area.position.y, area.end.y):
						for x: int in range(area.position.x, area.end.x):
							var cover: Rect2 = rect.intersection(Rect2(x, y, 1, 1))
							if x >= 0 and x < 512 and y >= 0 and y < 416:
								var paint: Color = color
								paint.a = cover.get_area()
								img.set_pixel(x, y, img.get_pixel(x, y).blend(paint))
	img.generate_mipmaps()
	return img


func _points(path: Dictionary, tile: Dictionary) -> PackedVector2Array:
	var points: PackedVector2Array = []
	var xs: Variant = path.x
	var zs: Variant = path.z
	for k: int in range(0, xs.size(), 3 if tile.radius > 8000 else 1):
		points.append(Vector2(xs[k] - tile.cx, zs[k] - tile.cz) * tile.scale)
	return points

# Runs on a worker thread. Geo keeps separate caches per thread.
func _collect(tile: Dictionary) -> void:
	var radius: float = tile.radius
	var cx: float = tile.cx
	var cz: float = tile.cz
	var span: float = radius * reach
	tile.relief = _relief(cx, cz, radius / 32)
	tile.rivers = Geo.rivers.within(cx, cz, span).map(_points.bind(tile))
	tile.roads = []
	for path: Dictionary in Geo.roads.within(cx, cz, span):
		tile.roads.append([_points(path, tile), path.road, path.rail])
	tile.sites = []
	if radius <= 16000:
		for i: int in range(floori((cx - span) / Geo.SITE), floori((cx + span) / Geo.SITE) + 1):
			for j: int in range(floori((cz - span) / Geo.SITE), floori((cz + span) / Geo.SITE) + 1):
				var p: Variant = Geo.site(i, j)
				if p:
					tile.sites.append(p)
	tile.towns = []
	var nearest: Dictionary = Geo.nearest(cx, cz)
	for i: int in range(nearest.i - 1, nearest.i + 2):
		for j: int in range(nearest.j - 1, nearest.j + 2):
			var town: Dictionary = Geo.city(i, j)
			if Lib.hypot(town.x - cx, town.z - cz) <= radius * 1.2 + 4300:
				tile.towns.append(town)
				if not tile.known.has(town.key):
					tile.grids[town.key] = _cityGrid(town)

func _paint(tile: Dictionary, surfaces: Array) -> void:
	var half: float = r * reach
	var scale: float = tile.scale
	var g: PanelCanvas.Brush = PanelCanvas.beginCanvas(surfaces[0].get_child(0))
	g.scale(fine, fine)
	g.translate(half, half)
	tile.texture = ImageTexture.create_from_image(tile.relief)
	g.image(tile.texture, -half, -half, half * 2, half * 2)
	g.strokeStyle = "#4cb9ea"
	g.lineWidth = maxf(2, 60 * scale)
	for points: PackedVector2Array in tile.rivers:
		g.trace(points)
	for road: Array in tile.roads:
		if road[1]:
			g.strokeStyle = "#443420"
			g.lineWidth = 4.8
			g.trace(road[0])
			g.strokeStyle = "#ffbf49"
			g.lineWidth = 2.9
			g.trace(road[0])
		if road[2]:
			g.strokeStyle = "#e9eef0"
			g.lineWidth = 1
			g.setLineDash([5, 5])
			g.trace(road[0])
			g.setLineDash([])
	surfaces[0].render_target_update_mode = SubViewport.UPDATE_ONCE
	g = PanelCanvas.beginCanvas(surfaces[1].get_child(0))
	g.scale(fine, fine)
	g.translate(half, half)
	for key: Variant in tile.grids:
		_grids[key] = ImageTexture.create_from_image(tile.grids[key])
	tile.grids.clear()
	if _grids.size() > 12:
		var currentTowns: Dictionary = {}
		for town: Dictionary in tile.towns:
			currentTowns[town.key] = true
		for key: Variant in _grids.keys():
			if not currentTowns.has(key):
				_grids.erase(key)
				if _grids.size() <= 12:
					break
	for town: Dictionary in tile.towns:
		g.save()
		g.translate((town.x - tile.cx) * scale, (town.z - tile.cz) * scale)
		g.block(-2048 * scale, -1664 * scale, 4096 * scale, 3328 * scale, "#33495c")
		g.image(_grids[town.key], -2048 * scale, -1664 * scale, 4096 * scale, 3328 * scale)
		RenderingServer.canvas_item_set_default_texture_filter(g._batch, RenderingServer.CANVAS_ITEM_TEXTURE_FILTER_LINEAR_WITH_MIPMAPS)
		var strip_width := maxf(4.0, Geo.RUNWAY_WIDTH * scale)
		g.block(Geo.RUNWAY_X * scale - strip_width / 2, -Geo.RUNWAY_LENGTH * scale / 2,
			strip_width, Geo.RUNWAY_LENGTH * scale, "#fff2bc")
		if town.coast:
			g.block(-1664 * scale, 1664 * scale, 1152 * scale, 552 * scale, "#af9170")
			g.block(-1272 * scale, 2239 * scale, 368 * scale, 46 * scale, "#856f58")
		g.restore()
	surfaces[1].render_target_update_mode = SubViewport.UPDATE_ONCE

func _request(cx: float, cz: float, radius: float) -> void:
	_job = {"cx": cx, "cz": cz, "radius": radius, "scale": r / radius, "known": _grids.duplicate(), "grids": {}}
	_task = WorkerThreadPool.add_task(_collect.bind(_job))

# Finishes the running job now. Only for tests and the first map.
func flush() -> void:
	if _task >= 0:
		WorkerThreadPool.wait_for_task_completion(_task)
		_task = -1
		_painted = 1 - maxi(_current, 0)
		_tiles[_painted] = _job
		_paint(_job, _layers[_painted])
		_current = _painted

func _update(s: FlightState) -> void:
	var radius: float = s.range * 1000.0
	var step: float = radius / 8
	var cx: float = Lib.jsRound(s.x / step) * step
	var cz: float = Lib.jsRound(s.z / step) * step
	if _painted >= 0 and _painted != _current:
		_current = _painted
	if _task >= 0:
		if WorkerThreadPool.is_task_completed(_task):
			WorkerThreadPool.wait_for_task_completion(_task)
			_task = -1
			_painted = 1 - maxi(_current, 0)
			_tiles[_painted] = _job
			_paint(_job, _layers[_painted])
		return
	if _job.get("cx") != cx or _job.get("cz") != cz or _job.get("radius") != radius:
		_request(cx, cz, radius)

func _label(c: PanelCanvas.Brush, label: String, y: float, size: int, color: Variant, shadow: String) -> void:
	var face: PanelCanvas.Face = PanelCanvas.Brush.face("monospace")
	c.textBaseline = "alphabetic"
	c.write(label, 0, y, face, size, shadow, "center", 3)
	c.write(label, 0, y, face, size, color)

# The caller clips to the square around the scope and masks its corners.
func draw(c: PanelCanvas.Brush, s: FlightState, m: float, y: float, dir: float) -> void:
	_update(s)
	if _current < 0:
		return
	var tile: Dictionary = _tiles[_current]
	var radius: float = s.range * 1000.0
	var scale: float = r / radius
	var half: float = tile.radius * reach * scale
	c.save()
	c.translate(m, y)
	c.rotate(-dir)
	c.image(_layers[_current][0].get_texture(), (tile.cx - s.x) * scale - half, (tile.cz - s.z) * scale - half, half * 2, half * 2)
	for p: Dictionary in tile.sites:
		var at: Vector2 = Vector2(p.x - s.x, p.z - s.z) * scale
		if at.length() > r + 60:
			continue
		var color: String = "#e8d9b0" if p.kind == "village" else "#b9a0e6"
		c.save()
		c.translate(at.x, at.y)
		c.rotate(dir)
		c.block(-2.5, -2.5, 5, 5, color)
		if radius <= 4000 and p.kind == "village":
			_label(c, p.name, -9, 15, color, "#08222d")
		c.restore()
	for marker: Array in [[15360, 8704, "RED SPAN"], [-15360, -22016, "EMBER"], [2370, -7168, "KRF"]]:
		var dx: float = marker[0] - s.x
		var dz: float = marker[1] - s.z
		if Lib.hypot(dx, dz) > radius * .93:
			continue
		c.save()
		c.translate(dx * scale, dz * scale)
		c.rotate(dir)
		c.block(-3, -3, 6, 6, "#ffce82")
		_label(c, marker[2], -10, 13, "#ffce82", "#061321")
		c.restore()
	c.image(_layers[_current][1].get_texture(), (tile.cx - s.x) * scale - half, (tile.cz - s.z) * scale - half, half * 2, half * 2)
	for town: Dictionary in tile.towns:
		var dx: float = town.x - s.x
		var dz: float = town.z - s.z
		var distance: float = Lib.hypot(dx, dz)
		if distance > radius + 4300:
			continue
		c.save()
		c.translate(dx * scale, dz * scale)
		if radius <= 8000:
			for p: Dictionary in padsFor(town):
				c.save()
				c.translate((p.x - town.x) * scale, (p.z - town.z) * scale)
				c.rotate(dir)
				_label(c, p.id, -5, 13, "#75ffdc", "#0a1a20")
				c.restore()
		c.rotate(dir)
		_label(c, town.name, -34 if distance * scale < 32 else -12, 14, "#faf0cc", "#072033")
		c.restore()
	c.textBaseline = "middle"
	c.restore()
