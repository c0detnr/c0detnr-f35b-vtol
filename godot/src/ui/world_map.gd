extends Control

signal cancelled
signal applied(points: Array[Dictionary])

const T = preload("res://src/ui/menu_theme.gd")
const Terrain = preload("res://src/ui/chart_terrain.gd")
const GOLD := Color("ffbf51")
const AQUA := Color("87e6e2")
const INK := Color("0e191e")
const DIM := Color("9eb2b8")
const RULE := Color("324247")
const SIDE := 310.0
const TOP := 66.0
const FOOT := 44.0

var live := false
var points: Array[Dictionary] = []
var origin: Vector2
var heading: float
var speed: float
var startName: String
var conditions: String
var showWind := false
var firstRow := 0
var selected: Dictionary
var center: Vector2
var metres := 125.0
var unit := 1.0
var chart: Rect2
var extent: Vector2
var sites: Array[Dictionary] = []
var labels: Array[Rect2] = []
var buttons: Dictionary = {}
var cursor := Vector2(-1, -1)
var pressed := false
var down: Vector2
var panStart: Vector2
var moving := -1
var dragged := false
var tile: Terrain
var pending: Terrain
var texture: ImageTexture
var task := -1
var refresh := 0.0

func setup(inFlight: bool, draft: Dictionary, plan: Array[Dictionary]) -> void:
	live = inFlight
	focus_mode = FOCUS_ALL
	accessibility_name = "World Map"
	clip_contents = true
	if live:
		origin = Vector2(Sim.s.x, Sim.s.z)
		heading = Sim.s.heading
		speed = Lib.hypot(Sim.s.velocity.x, Sim.s.velocity.z)
		startName = "Aircraft"
		conditions = Flight.skies[Weather.mode] + ("   /   Rain" if Weather.rain else "   /   Dry")
		points = Sim.s.route.duplicate(true)
		if points.is_empty():
			points.append(Sim.destination(Sim.s.target))
	else:
		var start: String = draft.start
		startName = Flight.flightStarts.filter(func(row: Dictionary) -> bool: return row.id == start)[0].name
		var state := FlightState.new()
		var mode := "isles" if start == "formation" else start
		if Flight.locations.has(mode):
			state.x = Flight.locations[mode][0]
			state.z = Flight.locations[mode][2]
			Flight.atlasStart(state, mode)
			heading = state.heading
		elif mode == "approach":
			state.z = 640
		origin = Vector2(state.x, state.z)
		speed = 210
		conditions = Flight.skies[draft.time] + "   /   Dry"
		points = plan.duplicate(true)
	selected = Geo.airfields[0] if points.is_empty() else points.back()
	resized.connect(layout)
	layout()
	fit()

func layout() -> void:
	if size.x <= 0 or size.y <= 0:
		return
	unit = minf(size.x / 1180, size.y / 720)
	extent = size / unit
	chart = Rect2(0, TOP, extent.x - SIDE, extent.y - TOP - FOOT)
	changed()

func fit() -> void:
	var bounds := Rect2(origin, Vector2.ZERO)
	for p: Dictionary in points:
		bounds = bounds.expand(positionOf(p))
	if points.is_empty():
		bounds = bounds.expand(origin + Vector2(25000, -12000))
	center = bounds.get_center()
	var minimum := 115.0 if points.is_empty() else 10.0
	metres = clampf(maxf(minimum, maxf(bounds.size.x / (chart.size.x - 160), bounds.size.y / (chart.size.y - 140))), 5, 320)
	changed()

func positionOf(point: Dictionary) -> Vector2:
	return Vector2(point.x, point.z)

func project(pos: Vector2) -> Vector2:
	return chart.get_center() + (pos - center) / metres

func world(at: Vector2) -> Vector2:
	return center + (at - chart.get_center()) * metres

func zoom(at: Vector2, factor: float) -> void:
	var anchor := world(at)
	metres = clampf(metres * factor, 5, 320)
	center += anchor - world(at)
	changed()

func changed() -> void:
	refresh = 0.10
	sites.clear()
	labels.clear()
	var near := Geo.nearest(center.x, center.y)
	var span := ceili(chart.size.length() * metres / (2 * Geo.cell)) + 1
	for i: int in range(near.i - span, near.i + span + 1):
		for j: int in range(near.j - span, near.j + span + 1):
			var field := Geo.airfield(Geo.city(i, j))
			if chart.has_point(project(positionOf(field))):
				sites.append(field)
	for i: int in (Ford.ships.size() if metres < 34 else 1):
		var ship := Sim.destination(i)
		if chart.has_point(project(positionOf(ship))):
			sites.append(ship)
	queue_redraw()

func _process(delta: float) -> void:
	if task >= 0:
		if not WorkerThreadPool.is_task_completed(task):
			return
		WorkerThreadPool.wait_for_task_completion(task)
		task = -1
		tile = pending
		texture = ImageTexture.create_from_image(tile.image)
		queue_redraw()
	if refresh > 0:
		refresh -= delta
		if refresh <= 0:
			var span := chart.size * metres * 1.18
			pending = Terrain.new()
			task = WorkerThreadPool.add_task(pending.collect.bind(Rect2(center - span / 2, span)))

func _exit_tree() -> void:
	if task >= 0:
		WorkerThreadPool.wait_for_task_completion(task)

func isFix(p: Dictionary) -> bool:
	return p.id == "fix"

func routeHere() -> void:
	if not points.is_empty() and not isFix(points.back()):
		points.pop_back()
	points.append(selected)
	firstRow = maxi(0, points.size() - visibleRows())
	queue_redraw()

func numberFixes() -> void:
	for i: int in points.size():
		if isFix(points[i]):
			points[i].name = "WP %02d" % (i + 1)

func removePoint(index: int) -> void:
	if index >= 0:
		points.remove_at(index)
		numberFixes()
		if isFix(selected):
			selected = Geo.airfields[0] if points.is_empty() else points.back()
		queue_redraw()

func addFix(at: Vector2) -> void:
	var pos := world(at)
	var index := points.size()
	if index and not isFix(points.back()):
		index -= 1
	var fix := {"id": "fix", "name": "", "x": pos.x, "y": 0.0, "z": pos.y}
	points.insert(index, fix)
	numberFixes()
	firstRow = maxi(0, points.size() - visibleRows())
	selected = fix
	queue_redraw()

func hitPoint(at: Vector2) -> int:
	for i: int in points.size():
		if project(positionOf(points[i])).distance_to(at) <= 14:
			return i
	return -1

func selectAt(at: Vector2) -> void:
	var nearest := 18.0
	var found: Dictionary = {}
	for i: int in sites.size():
		var site := sites[i]
		var d := project(positionOf(site)).distance_to(at)
		if i < labels.size() and labels[i].has_point(at):
			found = site
			break
		if d < nearest:
			nearest = d
			found = site
	if found.is_empty():
		addFix(at)
	else:
		selected = found
	queue_redraw()

func activate(id: String) -> void:
	match id:
		"back": cancelled.emit()
		"apply": applied.emit(points)
		"route": routeHere()
		"remove": removePoint(points.find(selected))
		"clear":
			points.clear()
			selected = Geo.airfields[0]
		"fit": fit()
		"wind": showWind = not showWind
		"plus": zoom(chart.get_center(), 0.7)
		"minus": zoom(chart.get_center(), 1.0 / 0.7)
		"home":
			center = origin
			changed()
		_:
			if id.begins_with("row") and id.substr(3).to_int() < points.size():
				selected = points[id.substr(3).to_int()]
				center = positionOf(selected)
				changed()
	queue_redraw()

func steer(code: String, echo: bool) -> void:
	match code:
		"Equal", "Add": activate("plus")
		"Minus", "Subtract": activate("minus")
		"Home": fit()
		"Enter":
			if not echo:
				activate("apply")
		"Delete", "Backspace":
			if not echo:
				activate("remove")
		"ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown":
			var dir: Vector2 = {"ArrowLeft": Vector2.LEFT, "ArrowRight": Vector2.RIGHT,
				"ArrowUp": Vector2.UP, "ArrowDown": Vector2.DOWN}[code]
			center += dir * metres * 60
			changed()

func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		cursor = event.position / unit
		if pressed and cursor.distance_to(down) > 4:
			dragged = true
		if pressed and dragged:
			if moving >= 0:
				var pos := world(cursor.clamp(chart.position + Vector2.ONE * 6, chart.end - Vector2.ONE * 6))
				points[moving].x = pos.x
				points[moving].z = pos.y
			else:
				center = panStart - (cursor - down) * metres
				changed()
		queue_redraw()
	if not event is InputEventMouseButton:
		return
	accept_event()
	cursor = event.position / unit
	if event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
		if pressed and not dragged and chart.has_point(cursor):
			var index := hitPoint(cursor)
			if index >= 0:
				selected = points[index]
			else:
				selectAt(cursor)
		pressed = false
		moving = -1
		queue_redraw()
		return
	if not event.pressed:
		return
	if event.button_index == MOUSE_BUTTON_LEFT:
		for id: String in buttons:
			if buttons[id].has_point(cursor):
				activate(id)
				return
	if not chart.has_point(cursor):
		if cursor.x >= chart.end.x and event.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]:
			firstRow = clampi(firstRow + (1 if event.button_index == MOUSE_BUTTON_WHEEL_DOWN else -1), 0, maxi(0, points.size() - visibleRows()))
			queue_redraw()
		return
	match event.button_index:
		MOUSE_BUTTON_WHEEL_UP: zoom(cursor, 0.75)
		MOUSE_BUTTON_WHEEL_DOWN: zoom(cursor, 1.0 / 0.75)
		MOUSE_BUTTON_RIGHT: removePoint(hitPoint(cursor))
		MOUSE_BUTTON_LEFT:
			pressed = true
			dragged = false
			down = cursor
			panStart = center
			var index := hitPoint(cursor)
			if index >= 0 and isFix(points[index]):
				moving = index
				selected = points[index]

func text(word: String, x: float, y: float, px: int, color: Color = T.ink, weight: int = 500) -> void:
	draw_string(T.font(weight), Vector2(x, y), word, HORIZONTAL_ALIGNMENT_LEFT, -1, px, color,
		TextServer.JUSTIFICATION_NONE, TextServer.DIRECTION_AUTO, TextServer.ORIENTATION_HORIZONTAL, unit)

func button(id: String, word: String, rect: Rect2, primary := false) -> void:
	buttons[id] = rect
	var hover := rect.has_point(cursor)
	var fill := GOLD if primary else Color("1a2a31")
	draw_rect(rect, fill.lightened(0.14) if hover else fill)
	draw_rect(rect, GOLD if primary or hover else RULE, false, 1)
	var width := T.font(600).get_string_size(word, HORIZONTAL_ALIGNMENT_LEFT, -1, 17).x
	text(word, rect.get_center().x - width / 2, rect.get_center().y + 6, 17, INK if primary else T.ink, 600)

func _draw() -> void:
	if chart.size.x <= 0:
		return
	buttons.clear()
	draw_set_transform(Vector2.ZERO, 0, Vector2.ONE * unit)
	draw_rect(Rect2(Vector2.ZERO, extent), INK)
	drawTerrain()
	drawRoute()
	drawTools()
	drawPanel()
	mouse_default_cursor_shape = CURSOR_DRAG if pressed else CURSOR_CROSS
	if not pressed and (hitPoint(cursor) >= 0 or labels.any(func(box: Rect2) -> bool: return box.has_point(cursor))):
		mouse_default_cursor_shape = CURSOR_POINTING_HAND
	for rect: Rect2 in buttons.values():
		if rect.has_point(cursor):
			mouse_default_cursor_shape = CURSOR_POINTING_HAND
			break

func drawTerrain() -> void:
	if texture:
		draw_texture_rect(texture, Rect2(project(tile.area.position), tile.area.size / metres), false)
		for layer: Array in [tile.rivers, tile.roads]:
			var river := is_same(layer, tile.rivers)
			var transform := Transform2D(0, Vector2.ONE / metres, 0, project(Vector2.ZERO))
			for path: PackedVector2Array in layer:
				draw_polyline(transform * path, Color("5ab6c9ab") if river else Color("efe2bd64"), 1.6 if river else 1.0, true)
	var step := gridStep()
	var corner := world(chart.position)
	var x := ceilf(corner.x / step) * step
	while x < world(chart.end).x:
		var px := project(Vector2(x, 0)).x
		draw_line(Vector2(px, TOP), Vector2(px, chart.end.y), Color("b6d5dc28"))
		text("%+d E" % roundi(x / 1000), px + 4, TOP + 17, 13, Color("d6e7e1af"))
		x += step
	var z := ceilf(corner.y / step) * step
	while z < world(chart.end).y:
		var py := project(Vector2(0, z)).y
		draw_line(Vector2(0, py), Vector2(chart.end.x, py), Color("b6d5dc28"))
		text("%+d N" % roundi(-z / 1000), 7, py - 5, 13, Color("d6e7e1af"))
		z += step
	if showWind:
		drawWind()
	labels.clear()
	for site: Dictionary in sites:
		var at := project(positionOf(site))
		var chosen: bool = selected.id == site.id
		var field: bool = site.id.begins_with("city/")
		var col := GOLD if chosen else (T.ink if field else AQUA)
		if (chosen and not points.has(site)) or at.distance_to(cursor) < 18:
			draw_circle(at, 18, GOLD, false, 2, true)
		draw_circle(at, 11, INK, true, -1, true)
		draw_circle(at, 10, col, false, 1.6, true)
		if field:
			var length := maxf(12, Geo.RUNWAY_LENGTH / metres)
			var width := maxf(3, Geo.RUNWAY_WIDTH / metres)
			draw_rect(Rect2(at.x - width / 2, at.y - length / 2, width, length), col)
		else:
			draw_colored_polygon(PackedVector2Array([at + Vector2(0,-6), at + Vector2(4,4), at + Vector2(-4,4)]), col)
		var label: String = site.name.to_upper()
		var w := T.font(600).get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, 16).x + 12
		var left := at.x + 16 if at.x + w + 16 < chart.end.x else at.x - w - 16
		var box := Rect2(left, at.y - 11, w, 22)
		labels.append(box)
		draw_rect(box, Color(INK, 0.88))
		if box.has_point(cursor):
			draw_rect(box, GOLD, false, 1)
		text(label, left + 6, at.y + 6, 16, col, 600)

func drawWind() -> void:
	var sample := FlightState.Vec64.new()
	var altitude := Sim.s.y if live else 1000.0
	var t := Sim.s.time if live else 0.0
	for x: int in range(60, int(chart.end.x), 110):
		for y: int in range(int(TOP + 70), int(chart.end.y - 40), 90):
			var at := Vector2(x, y)
			var pos := world(at)
			Sim.windAt(sample, pos.x, altitude, pos.y, t)
			var v := Vector2(sample.x, sample.z)
			if v.length() < 0.1:
				continue
			var tip := at + v * 4
			var wing := v.normalized().rotated(0.5) * 7
			draw_line(at - v * 4, tip, AQUA, 1.6, true)
			draw_polyline(PackedVector2Array([tip - wing, tip, tip - wing.rotated(-1)]), AQUA, 1.6, true)
			text("%d" % roundi(v.length() * 1.94384), x - 4, y + 19, 14, AQUA)
	draw_rect(Rect2(14, TOP + 24, 204, 29), Color(INK, 0.92))
	text("WIND OFF" if not Sim.s.windOn else "WIND   /   KT   AT   %d M MSL" % roundi(altitude), 24, TOP + 44, 16, AQUA)

func gridStep() -> float:
	for step: float in [1000, 2000, 5000, 10000, 20000, 50000]:
		if step / metres >= 100:
			return step
	return 50000

func drawRoute() -> void:
	var prev := project(origin)
	for p: Dictionary in points:
		var at := project(positionOf(p))
		draw_line(prev, at, Color(INK, 0.8), 5, true)
		draw_line(prev, at, GOLD, 2.5, true)
		prev = at
	for i: int in points.size():
		var p := points[i]
		var at := project(positionOf(p))
		draw_circle(at, 13, INK, true, -1, true)
		draw_circle(at, 11, GOLD, true, -1, true)
		text("%02d" % (i + 1), at.x - 7, at.y + 5, 14, INK, 600)
		if p == selected:
			draw_circle(at, 16, GOLD, false, 1.5, true)
	var own := project(origin)
	draw_circle(own, 15, Color(INK, 0.9), true, -1, true)
	var arrow := PackedVector2Array([Vector2(0,-12), Vector2(9,9), Vector2(0,5), Vector2(-9,9)])
	draw_colored_polygon(Transform2D(heading, own) * arrow, AQUA)

func drawTools() -> void:
	draw_rect(Rect2(0, 0, extent.x, TOP), INK)
	draw_line(Vector2(0, TOP), Vector2(extent.x, TOP), RULE)
	button("back", "ESC   BACK", Rect2(20, 15, 100, 36))
	text("WORLD MAP", 142, 43, 30, T.ink, 600)
	text("IN FLIGHT" if live else "PREFLIGHT", 305, 41, 16, AQUA, 600)
	var edge := chart.end.x
	text(conditions.to_upper(), edge - 382, 41, 17, DIM)
	button("wind", "WIND", Rect2(edge - 268, 15, 74, 36), showWind)
	button("home", "CENTER", Rect2(edge - 187, 15, 82, 36))
	button("fit", "FIT ROUTE", Rect2(edge - 98, 15, 92, 36))
	button("minus", "−", Rect2(edge - 108, chart.end.y - 58, 42, 40))
	button("plus", "+", Rect2(edge - 60, chart.end.y - 58, 42, 40))
	var north := Vector2(edge - 42, TOP + 57)
	draw_circle(north, 23, Color(INK, 0.86), true, -1, true)
	text("N", north.x - 5, north.y - 4, 15, T.ink, 600)
	draw_colored_polygon(PackedVector2Array([north + Vector2(0,-1), north + Vector2(7,13), north + Vector2(0,10), north + Vector2(-7,13)]), AQUA)
	var bar := Vector2(26, chart.end.y - 28)
	var width := gridStep() / metres
	draw_rect(Rect2(bar - Vector2(10, 25), Vector2(width + 20, 36)), Color(INK, 0.78))
	text("%d KM" % (gridStep() / 1000), bar.x, bar.y - 7, 14)
	draw_line(bar, bar + Vector2.RIGHT * width, T.ink, 2)
	for dx: float in [0.0, width]:
		draw_line(bar + Vector2(dx, -4), bar + Vector2(dx, 4), T.ink, 2)
	draw_rect(Rect2(0, chart.end.y, edge, FOOT), INK)
	text("Click to add a point     /     Drag to move or pan     /     Right-click to remove     /     Scroll to zoom", 20, extent.y - 16, 16, DIM)
	if chart.has_point(cursor):
		var pos := world(cursor)
		text("%+.1f E    %+.1f N   KM" % [pos.x / 1000, -pos.y / 1000], edge - 176, extent.y - 16, 15, AQUA)

func visibleRows() -> int:
	return maxi(1, floori((extent.y - 514) / 36))

func drawPanel() -> void:
	var x := chart.end.x + 22
	var w := SIDE - 44
	draw_rect(Rect2(chart.end.x, 0, SIDE, extent.y), Color("121d22"))
	draw_line(Vector2(chart.end.x, 0), Vector2(chart.end.x, extent.y), RULE)
	text("FLIGHT PLAN", x, 42, 24, T.ink, 600)
	if not points.is_empty():
		button("clear", "CLEAR", Rect2(x + w - 64, 16, 64, 34))
	draw_line(Vector2(x, TOP), Vector2(x+w, TOP), RULE)
	var distance := Sim.routeDistance(points, origin.x, origin.y)
	text("REMAINING", x, 94, 15, DIM)
	text("ETE   /   MIN:SEC", x + 152, 94, 15, DIM)
	text("%.1f km" % (distance / 1000), x, 132, 34, GOLD, 600)
	text(Sim.ete(distance, speed) if not points.is_empty() else "—", x + 152, 132, 34, T.ink, 600)
	text(("Ground speed" if live else "Planning speed") + "   %d kt" % roundi(speed * 1.94384), x, 157, 16, DIM)
	var base := extent.y - 308
	var y := 194.0
	text("FROM", x, y, 15, AQUA, 600)
	text(startName, x + 50, y, 19)
	if points.is_empty():
		text("Select a runway or ship on the map.", x, y + 40, 18, DIM)
		text("Click open terrain to add a waypoint.", x, y + 66, 17, DIM)
	var rows := visibleRows()
	firstRow = mini(firstRow, maxi(0, points.size() - rows))
	if points.size() > rows:
		var height := rows * 36.0 / points.size()
		draw_rect(Rect2(x + w + 5, y + 13 + firstRow * height, 3, rows * height), DIM)
	for i: int in range(firstRow, mini(points.size(), firstRow + rows)):
		var point := points[i]
		var pos := positionOf(point)
		var last := origin if i == 0 else positionOf(points[i-1])
		y += 36
		var row := Rect2(x, y - 23, w, 32)
		buttons["row%d" % i] = row
		if row.has_point(cursor) or selected == point:
			draw_rect(row, Color("24353a"))
		text("%02d" % (i + 1), x + 5, y, 16, GOLD, 600)
		text(point.name, x + 42, y, 18)
		text("%.1f km" % (last.distance_to(pos) / 1000), x + 190, y, 16, DIM)
	draw_line(Vector2(x, base), Vector2(x+w, base), RULE)
	var field: bool = selected.id.begins_with("city/")
	text("AIRFIELD" if field else ("WAYPOINT" if isFix(selected) else "SHIP"), x, base + 28, 15, AQUA, 600)
	text(selected.id.to_upper() if field else "", x + 170, base + 28, 15, DIM)
	text(selected.name.to_upper(), x, base + 65, 32, T.ink, 600)
	text("%+.2f E     %+.2f N    KM" % [selected.x / 1000, -selected.z / 1000], x, base + 90, 16, DIM)
	if field:
		text("RWY 18 / 36      %d × %d m" % [Geo.RUNWAY_LENGTH, Geo.RUNWAY_WIDTH], x, base + 122, 19)
		text("Elevation  %.1f m" % Geo.RUNWAY_Y, x, base + 146, 16, DIM)
	elif isFix(selected):
		text("Drag this point to change its position.", x, base + 122, 17, DIM)
	else:
		text("Flight deck     %.0f m" % Ford.deck, x, base + 122, 18)
	var remove := points.has(selected)
	button("remove" if remove else "route", "REMOVE FROM ROUTE" if remove else "SET DESTINATION", Rect2(x, base + 165, w, 42))
	button("apply", "APPLY & RESUME" if live else "CONTINUE TO NEW FLIGHT", Rect2(x, extent.y - 72, w, 50), true)
