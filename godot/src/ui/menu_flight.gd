extends Control
# The New Flight page: starts on the left, the chosen one with its briefing, then aircraft and assists.

const T = preload("res://src/ui/menu_theme.gd")
const Parts = preload("res://src/ui/menu_control.gd")

static var photos: Dictionary = {}
static var loading: Array[String] = []

var starts: Starts
var photo: Photo
var brief: Brief
var options: Array

# Pictures load on another thread from the moment the menu opens.
static func prepare() -> void:
	if DisplayServer.get_name() == "headless":
		return
	for f: Dictionary in Flight.flightStarts:
		if not photos.has(f.id) and f.id not in loading and ResourceLoader.load_threaded_request(path(f.id)) == OK:
			loading.append(f.id)

static func path(id: String) -> String:
	return "res://assets/start/start-%s.jpg" % id

static func picture(id: String) -> Texture2D:
	if not photos.has(id):
		photos[id] = ResourceLoader.load_threaded_get(path(id)) if id in loading else load(path(id))
		loading.erase(id)
	return photos[id]

# The pictures take 80 MB, so they go when the flight begins.
static func release() -> void:
	for id: String in loading.duplicate():
		picture(id)
	photos.clear()

func _init(draft: Dictionary, launch: Callable, groups: Array) -> void:
	mouse_filter = MOUSE_FILTER_IGNORE
	options = groups
	starts = Starts.new(draft, launch, Flight.flightStarts.map(func(f: Dictionary) -> Texture2D: return picture(f.id)))
	photo = Photo.new()
	brief = Brief.new()
	starts.picked.connect(choose)
	for part: Control in [starts, photo, brief] + options:
		add_child(part)
	choose(starts.index)

func choose(i: int) -> void:
	var f: Dictionary = Flight.flightStarts[i]
	photo.turn(starts.images[i])
	brief.tell(f)

func flow(width: float, room: float = 0) -> float:
	var narrow: bool = get_viewport_rect().size.x <= 1000
	var left: float = (24 if narrow else 37) * T.rem
	var right: float = width - left
	var inner: float = right - 5.5 * T.rem
	var each: float = inner if narrow else (inner - 2.75 * T.rem) / 2
	var low: float = 0
	for group: Control in options:
		var high: float = group.flow(each, room)
		group.position = Vector2(left + 2.75 * T.rem, low) if narrow else Vector2(left + 2.75 * T.rem + options.find(group) * (each + 2.75 * T.rem), 0)
		low = low + high + 1.25 * T.rem if narrow else maxf(low, high)
	low += 0.0 if narrow else 1.25 * T.rem
	low += 1
	var high: float = maxf(room, maxf(maxf(17 * T.rem, brief.flow(right)) + low, (6.25 + 2.25 + 3 + 5 * 6.6) * T.rem))
	for group: Control in options:
		group.position.y += high - low + 1 + 1.25 * T.rem
	starts.flow(left, high)
	photo.position = Vector2(left, 0)
	photo.size = Vector2(right, high - low)
	brief.position = Vector2(left, high - low - brief.size.y)
	size = Vector2(width, high)
	return high

func _draw() -> void:
	draw_rect(Rect2(photo.position.x, roundf(photo.size.y), size.x, 1), T.line)


class Photo extends Control:
	var image: Texture2D
	var before: Texture2D
	var blend: float = 1

	func _init() -> void:
		mouse_filter = MOUSE_FILTER_IGNORE
		material = T.smooth()

	# The last photograph stays until the next one covers it.
	func turn(next: Texture2D) -> void:
		before = image
		image = next
		if is_inside_tree():
			blend = 0
			create_tween().tween_method(func(t: float) -> void: blend = t; queue_redraw(), 0.0, 1.0, .2)
		queue_redraw()

	func _draw() -> void:
		var box: Rect2 = Rect2(Vector2.ZERO, size)
		draw_rect(box, T.ground)
		if before and blend < 1:
			T.cover(self, before, box)
		T.cover(self, image, box, blend)
		T.shade(self, box, [[0.0, .949], [.45, .749], [.8, .149], [1.0, .149]], Vector2.RIGHT)


class Brief extends Control:
	var parts: Array[Control] = []

	func _init() -> void:
		mouse_filter = MOUSE_FILTER_IGNORE
		accessibility_live = AccessibilityServer.LIVE_POLITE

	func tell(f: Dictionary) -> void:
		for part: Control in parts:
			part.free()
		var facts: Parts.Facts = Parts.Facts.new([["Situation", f.situation], ["Position", f.position], ["Task", f.task]], 6, 27, .3)
		facts.ruled = false
		facts.keyColor = Color(T.ink, .75)
		parts = [Parts.Txt.new(f.name.to_upper(), 3.5, 1, 600), facts]
		for part: Control in parts:
			add_child(part)
		accessibility_name = "%s. %s %s" % [f.name, f.situation, f.task]
		if size.x > 0:
			var bottom: float = position.y + size.y
			position.y = bottom - flow(size.x)

	func flow(width: float, _room: float = 0) -> float:
		var y: float = 2 * T.rem
		for part: Control in parts:
			part.position = Vector2(2.75 * T.rem, y)
			y += part.flow(width - 5.5 * T.rem) + (T.rem if part == parts[0] else 2 * T.rem)
		size = Vector2(width, y)
		return y


# Three columns. The first start takes two cells, so cell and index differ by one after it.
class Starts extends Control:
	signal picked(index: int)
	var draft: Dictionary
	var launch: Callable
	var images: Array
	var index: int
	var cards: Array[Rect2] = []
	var behind: Control

	func _init(config: Dictionary, go: Callable, pictures: Array) -> void:
		draft = config
		images = pictures
		launch = go
		index = Flight.flightStarts.find_custom(func(f: Dictionary) -> bool: return f.id == draft.start)
		name = "fly-start"
		focus_mode = FOCUS_ALL
		mouse_default_cursor_shape = CURSOR_POINTING_HAND
		behind = Control.new()
		behind.show_behind_parent = true
		behind.mouse_filter = MOUSE_FILTER_IGNORE
		behind.material = T.smooth()
		behind.draw.connect(func() -> void:
			for i: int in cards.size():
				T.cover(behind, images[i], whole(cards[i])))
		add_child(behind)
		accessibility_name = "Start"
		focus_entered.connect(queue_redraw)
		focus_exited.connect(queue_redraw)

	func flow(width: float, room: float = 0) -> float:
		size = Vector2(width, room)
		var gap: float = .75 * T.rem
		var cell: Vector2 = Vector2((width - 1 - 4.5 * T.rem - 2 * gap) / 3, (room - 8.5 * T.rem - 4 * gap) / 5)
		cards.clear()
		for i: int in Flight.flightStarts.size():
			var at: int = i + 1 if i else 0
			var box: Rect2 = Rect2(Vector2(2.25, 6.25) * T.rem + Vector2(at % 3, floori(at / 3.0)) * (cell + Vector2.ONE * gap), cell)
			if i == 0:
				box.size.x += cell.x + gap
			cards.append(box)
		return room

	func _draw() -> void:
		draw_rect(Rect2(size.x - 1, 0, 1, size.y), T.line)
		for i: int in cards.size():
			var f: Dictionary = Flight.flightStarts[i]
			var box: Rect2 = whole(cards[i])
			T.shade(self, box, [[0.0, .2], [.35, .251], [1.0, .851]], Vector2.DOWN)
			var kind: float = .9375 * T.rem
			var tag: Rect2 = Rect2(box.position, Vector2(T.width(f.kind, kind) + 1.2 * T.rem, kind * 1.15 + .4 * T.rem))
			draw_rect(tag, T.accent if i == index else Color(T.ground, .8))
			T.write(self, f.kind, tag.position + Vector2(.6, .2) * T.rem, kind, kind * 1.15, T.onAccent if i == index else T.ink)
			var title: float = 1.1875 * T.rem
			var text: String = f.name
			while T.width(text, title, 600) > box.size.x - .6 * T.rem:
				text = text.left(-1)
			T.write(self, text, Vector2(box.position.x + .6 * T.rem, box.end.y - .4 * T.rem - title * 1.15), title, title * 1.15, T.ink, 600)
		T.outline(self, cards[index], T.accent, 3, 2 if has_focus() and T.keyboard else 0)

	func whole(box: Rect2) -> Rect2:
		return Rect2(box.position.round(), box.end.round() - box.position.round())

	func pick(i: int) -> void:
		if i == index:
			return
		index = i
		draft.start = Flight.flightStarts[i].id
		queue_redraw()
		picked.emit(i)

	func focusBox() -> Rect2:
		return cards[index]

	func steer(code: String, echo: bool = false) -> bool:
		if code == "Enter":
			if not echo:
				launch.call()
			return true
		var step: int = {"ArrowLeft": -1, "ArrowRight": 1, "ArrowUp": -3, "ArrowDown": 3}.get(code, 0)
		if step == 0:
			return false
		var cell: int = (index + 1 if index else 0) + step
		var next: int = index + step if absi(step) == 1 else -1 if cell < 0 else maxi(0, cell - 1)
		if next < 0 or next >= cards.size():
			return absi(step) == 1
		pick(next)
		return true

	func _gui_input(event: InputEvent) -> void:
		if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			accept_event()
			var at: int = cards.find_custom(func(card: Rect2) -> bool: return card.has_point(event.position))
			if at >= 0:
				pick(at)
				if event.double_click:
					launch.call()
