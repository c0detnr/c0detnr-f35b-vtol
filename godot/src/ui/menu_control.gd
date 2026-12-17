extends RefCounted
# The parts of a menu page. flow(width, room) lays a part out and returns its height; room is the visible height of the page.

const T = preload("res://src/ui/menu_theme.gd")


class Txt extends Control:
	var text: String
	var em: float
	var leading: float
	var color: Color = T.ink
	var weight: int
	var lines: PackedStringArray

	func _init(content: String, size_em: float, line: float = 1.3, bold: int = 500, tint: Color = T.ink) -> void:
		text = content
		em = size_em
		leading = line
		weight = bold
		color = tint
		mouse_filter = MOUSE_FILTER_IGNORE

	func flow(width: float, _room: float = 0) -> float:
		lines = T.balance(text, em * T.rem, width, weight)
		size = Vector2(width, lines.size() * em * T.rem * leading)
		return size.y

	func _draw() -> void:
		for i: int in lines.size():
			T.write(self, lines[i], Vector2(0, i * em * T.rem * leading), em * T.rem, em * T.rem * leading, color, weight)


# <dl>: names on the left, values on the right. Sizes are in rem.
class Facts extends Control:
	var rows: Array
	var keyWidth: float
	var valueWidth: float
	var pad: float
	var em: float = 1.1875
	var ruled: bool = true
	var figures: bool = false
	var keyColor: Color = T.dim
	var valueColor: Color = T.ink
	var lines: Array[PackedStringArray] = []

	func _init(list: Array, keys: float, values: float, padding: float) -> void:
		rows = list
		keyWidth = keys
		valueWidth = values
		pad = padding
		mouse_filter = MOUSE_FILTER_IGNORE

	func tall(i: int) -> float:
		return lines[i].size() * em * T.rem * 1.3 + 2 * pad * T.rem + int(ruled)

	func flow(width: float, _room: float = 0) -> float:
		valueWidth = minf(valueWidth, width / T.rem - keyWidth)
		lines.clear()
		var y: float = 0
		for i: int in rows.size():
			lines.append(T.fold(str(rows[i][1]), em * T.rem, valueWidth * T.rem))
			y += tall(i)
		size = Vector2((keyWidth + valueWidth) * T.rem, y)
		return y

	func _draw() -> void:
		var y: float = 0
		for i: int in rows.size():
			if ruled:
				T.rule(self, y)
			var top: float = y + int(ruled) + pad * T.rem
			var height: float = em * T.rem * 1.3
			T.write(self, " ".join(str(rows[i][0]).split(" ", false)), Vector2(0, top), em * T.rem, height, keyColor)
			for text: String in lines[i]:
				var x: float = size.x - T.width(text, em * T.rem, 500, true) if figures else keyWidth * T.rem
				T.write(self, text, Vector2(x, top), em * T.rem, height, valueColor, 500, figures)
				top += height
			y += tall(i)


# <fieldset>, or a section of the key list.
class Group extends Control:
	var head: Txt
	var pad: float
	var margin: float
	var parts: Array

	func _init(title: String, list: Array, padding: float = .5, after: float = 2) -> void:
		head = Txt.new(title, 1.25, 1.3, 600)
		parts = list
		pad = padding
		margin = after
		mouse_filter = MOUSE_FILTER_IGNORE
		add_child(head)
		for part: Control in parts:
			add_child(part)

	func flow(width: float, room: float = 0) -> float:
		var y: float = head.flow(width) + pad * T.rem + 1
		for part: Control in parts:
			part.position = Vector2(0, y)
			y += part.flow(width, room)
		size = Vector2(width, y)
		return y

	func _draw() -> void:
		T.rule(self, head.size.y + pad * T.rem, T.edge)


# Balanced columns: the lowest height that still fits every group, in order.
class Columns extends Control:
	var count: int
	var groups: Array

	func _init(columns: int, list: Array) -> void:
		count = columns
		groups = list
		mouse_filter = MOUSE_FILTER_IGNORE
		for group: Control in groups:
			add_child(group)

	func flow(width: float, room: float = 0) -> float:
		var n: int = 1 if get_viewport_rect().size.x <= 1000 else count
		var gap: float = 3.5 * T.rem
		var each: float = (width - (n - 1) * gap) / n
		var limit: float = 0
		for group: Group in groups:
			limit = maxf(limit, group.flow(each, room))
		while place(each + gap, limit) > n:
			limit += 1
		size = Vector2(width, limit + (groups[-1].margin * T.rem if n == 1 else 0.0))
		return size.y

	func place(step: float, limit: float) -> int:
		var column: int = 0
		var y: float = 0
		for group: Group in groups:
			if y > 0 and y + group.size.y > limit:
				column += 1
				y = 0
			group.position = Vector2(column * step, y)
			y += group.size.y + group.margin * T.rem
		return column + 1


# One of several options, or with toggle the Off/On switch.
class Choice extends Control:
	signal picked(index: int)
	var options: Array
	var index: int
	var toggle: bool
	var cells: Array[Rect2] = []
	var last: int = -1
	var blend: float = 1
	var pressed: int = -1

	func _init(list: Array, current: int, isSwitch: bool = false) -> void:
		options = list
		index = current
		toggle = isSwitch
		focus_mode = FOCUS_ALL
		mouse_default_cursor_shape = CURSOR_POINTING_HAND
		texture_filter = TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
		focus_entered.connect(queue_redraw)
		focus_exited.connect(queue_redraw)

	# Without a width every option is as wide as its text. Flags share one row; names take a third or a quarter.
	func flow(width: float = 0, _room: float = 0) -> float:
		cells.clear()
		var height: float = (2.1 if options[0] is Texture2D else 1.75) * T.rem
		var at: Vector2 = Vector2.ONE
		for i: int in options.size():
			var wide: float
			if width == 0:
				wide = T.width(options[i], 1.1875 * T.rem) + 1.4 * T.rem
			elif options[i] is Texture2D:
				wide = (width - 2) / options.size()
			else:
				wide = (width - 2) / (4 if i < 4 else 3)
			if width > 0 and at.x + wide > width:
				at = Vector2(1, at.y + height)
			cells.append(Rect2(at, Vector2(wide, height)))
			at.x += wide
		size = Vector2(width if width > 0 else at.x + 1, at.y + height + 1)
		return size.y

	func _draw() -> void:
		T.outline(self, Rect2(Vector2.ZERO, size), T.edge)
		for i: int in options.size():
			var on: float = blend if i == index else 1 - blend if i == last else 0.0
			var cell: Rect2 = cells[i]
			if on > 0:
				var a: Vector2 = cell.position.round()
				draw_rect(Rect2(a, cell.end.round() - a), Color(T.ink, on))
			if options[i] is Texture2D:
				var flag: Vector2 = Vector2(1.65, 1.1) * T.rem
				draw_texture_rect(options[i], Rect2((cell.get_center() - flag / 2).round(), flag.round()), false)
			else:
				var fs: float = 1.1875 * T.rem
				T.write(self, options[i], Vector2(cell.get_center().x - T.width(options[i], fs) / 2, cell.position.y), fs, cell.size.y, T.dim.lerp(T.ground, on))
		if toggle:
			T.ring(self)
		elif has_focus():
			T.outline(self, Rect2(Vector2.ZERO, size), T.accent, 2, 3)

	func pick(i: int) -> void:
		if i == index:
			return
		last = index
		index = i
		blend = 0
		create_tween().tween_method(func(t: float) -> void: blend = t; queue_redraw(), 0.0, 1.0, .1)
		queue_redraw()
		picked.emit(i)

	func click() -> void:
		if toggle:
			pick(1 - index)

	func steer(code: String, echo: bool = false) -> bool:
		match code:
			"ArrowLeft", "ArrowRight":
				if not echo or not toggle:
					var step: int = 1 if code == "ArrowRight" else -1
					pick(maxi(step, 0) if toggle else posmod(index + step, options.size()))
			"Enter", "Space":
				if not echo:
					click()
			_:
				return false
		return true

	func cellAt(at: Vector2) -> int:
		return cells.find_custom(func(cell: Rect2) -> bool: return cell.has_point(at))

	func _gui_input(event: InputEvent) -> void:
		if not event is InputEventMouseButton or event.button_index != MOUSE_BUTTON_LEFT:
			return
		accept_event()
		var at: int = cellAt(event.position)
		if event.pressed:
			pressed = at
		elif at >= 0 and toggle:
			click()
		elif at >= 0 and at == pressed:
			pick(at)


class Slide extends HSlider:
	func _init(kind: Array, current: float) -> void:
		min_value = kind[0]
		max_value = kind[1]
		step = kind[2]
		value = current
		scrollable = false
		mouse_default_cursor_shape = CURSOR_POINTING_HAND
		focus_entered.connect(queue_redraw)
		focus_exited.connect(queue_redraw)
		for part: Array in [["slider", T.edge], ["grabber_area", T.ink], ["grabber_area_highlight", T.ink]]:
			var bar: StyleBoxFlat = StyleBoxFlat.new()
			bar.bg_color = part[1]
			bar.content_margin_top = 1
			bar.content_margin_bottom = 1
			add_theme_stylebox_override(part[0], bar)
		var thumb: Image = Image.create_empty(roundi(.6 * T.rem), roundi(1.375 * T.rem), false, Image.FORMAT_RGB8)
		thumb.fill(T.ink)
		for part: String in ["grabber", "grabber_highlight"]:
			add_theme_icon_override(part, ImageTexture.create_from_image(thumb))

	func flow(width: float, _room: float = 0) -> float:
		size = Vector2(width, 1.75 * T.rem)
		return size.y

	func _draw() -> void:
		T.ring(self)

	func steer(code: String, _echo: bool = false) -> bool:
		match code:
			"ArrowLeft":
				value -= step
			"ArrowRight":
				value += step
			"PageDown":
				value -= maxf(step, (max_value - min_value) / 10)
			"PageUp":
				value += maxf(step, (max_value - min_value) / 10)
			"Home":
				value = min_value
			"End":
				value = max_value
			_:
				return false
		return true


# A named control. kind is null for a switch, a list of names or pictures for a choice, [min, max, step, format] for a slider.
class Row extends Control:
	var label: String
	var note: String
	var kind: Variant
	var read: Callable
	var tall: bool
	var ruled: bool = true
	var widget: Control

	func _init(o: Dictionary) -> void:
		label = o.label
		note = o.get("note", "")
		kind = o.get("kind")
		read = o["get"]
		tall = o.get("tall", false)
		var current: Variant = read.call()
		var store: Callable = o["set"]
		if kind == null:
			widget = Choice.new(["Off", "On"], int(current), true)
			widget.picked.connect(func(i: int) -> void: store.call(i == 1))
		elif kind[0] is String or kind[0] is Texture2D:
			widget = Choice.new(kind, current)
			widget.picked.connect(store)
		else:
			widget = Slide.new(kind, current)
			widget.value_changed.connect(func(v: float) -> void: store.call(snappedf(v, .01)); queue_redraw())
		widget.name = str(o.id).validate_node_name()
		widget.accessibility_name = label
		widget.accessibility_description = note
		widget.focus_entered.connect(queue_redraw)
		widget.focus_exited.connect(queue_redraw)
		add_child(widget)

	func flow(width: float, _room: float = 0) -> float:
		var text: float = 1.1875 * 1.3 * T.rem
		var height: float = maxf(2.875 * T.rem, text + 1)
		if tall:
			var y: float = .6 * T.rem + text + .4 * T.rem
			height = y + widget.flow(width) + .75 * T.rem + int(ruled)
			widget.position = Vector2(0, y)
		else:
			if note:
				height = maxf(height, text + (1.2 + .6) * T.rem + int(ruled))
			widget.flow(8.5 * T.rem if widget is Slide else 0.0)
			var right: float = 3.25 * T.rem if widget is Slide else 0.0
			widget.position = Vector2(width - right - widget.size.x, (height - int(ruled) - widget.size.y) / 2)
		size = Vector2(width, height)
		return height

	func _draw() -> void:
		var fs: float = 1.1875 * T.rem
		var text: float = fs * 1.3
		if widget.has_focus():
			draw_rect(Rect2(-.75 * T.rem, 0, size.x + 1.5 * T.rem, size.y), T.raised)
		if ruled:
			T.rule(self, size.y - 1)
		var y: float = .6 * T.rem if tall else (size.y - int(ruled) - text - (1.2 * T.rem if note else 0.0)) / 2
		T.write(self, label, Vector2(0, y), fs, text, T.ink)
		if note:
			T.write(self, note, Vector2(0, y + text), T.rem, 1.2 * T.rem, T.dim)
		if widget is Slide:
			var value: String = kind[3].call(read.call())
			T.write(self, value, Vector2(size.x - T.width(value, fs, 500, true), y), fs, text, T.ink, 500, true)

	# As <label for>: a click on the name reaches the control.
	func _gui_input(event: InputEvent) -> void:
		if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed and event.position.x < widget.position.x - .5 * T.rem:
			if widget is Slide or widget.toggle:
				accept_event()
				widget.grab_focus()
				if widget is Choice:
					widget.click()


class Press extends BaseButton:
	var fill: Color: set = setFill

	func _init() -> void:
		mouse_default_cursor_shape = CURSOR_POINTING_HAND
		for change: Signal in [focus_entered, focus_exited, mouse_entered, mouse_exited]:
			change.connect(aim)

	func setFill(color: Color) -> void:
		fill = color
		queue_redraw()

	func goal() -> Color:
		return T.panel

	func _ready() -> void:
		fill = goal()

	func aim() -> void:
		queue_redraw()
		if is_inside_tree():
			create_tween().tween_property(self, "fill", goal(), .1)

	func click() -> void:
		pressed.emit()

	func steer(code: String, echo: bool = false) -> bool:
		if code != "Enter" and code != "Space":
			return false
		if not echo:
			click()
		return true


class Entry extends Press:
	var entry: String
	var label: String
	var note: String
	var here: bool:
		set(value):
			here = value
			aim()
	var final: bool = false

	func goal() -> Color:
		return T.accent if has_focus() else T.raised if here or is_hovered() else T.panel

	func flow(width: float, _room: float = 0) -> float:
		size = Vector2(ceilf(width), 1 + (1.7 + 1.75 * 1.15 + 1.0625 * 1.3) * T.rem + int(final))
		return size.y

	func _draw() -> void:
		var on: bool = has_focus()
		draw_rect(Rect2(Vector2.ZERO, size), fill)
		T.rule(self, 0)
		if final:
			T.rule(self, size.y - 1)
		var at: Vector2 = Vector2(2.25 * T.rem, 1 + .8 * T.rem)
		T.write(self, label.to_upper(), at, 1.75 * T.rem, 1.75 * 1.15 * T.rem, T.onAccent if on else T.ink, 600)
		at.y += 1.75 * 1.15 * T.rem
		T.write(self, note, at, 1.0625 * T.rem, 1.0625 * 1.3 * T.rem, T.onAccent if on else T.dim)


# A button below the page, with its key in a frame or in the accent colour.
class Action extends Press:
	var label: String
	var cap: String

	func _init(text: String, key: String = "") -> void:
		super()
		label = text
		cap = key
		accessibility_name = text

	func goal() -> Color:
		if not cap.is_empty():
			return T.raised if is_hovered() else T.panel
		return Color(T.accent.r * 1.12, T.accent.g * 1.12, T.accent.b * 1.12) if is_hovered() else T.accent

	func keyWidth() -> float:
		return 0.0 if cap.is_empty() else T.width(cap, T.rem) + 1.2 * T.rem + 2

	func flow(_width: float = 0, _room: float = 0) -> float:
		var words: float = T.width(label.to_upper(), 1.1875 * T.rem, 600 if cap.is_empty() else 500)
		size = Vector2(2 + words + (6.0 if cap.is_empty() else 2.2) * T.rem + keyWidth(), 2 + (.9 + 1.1875 * 1.3) * T.rem)
		return size.y

	func _draw() -> void:
		var box: Rect2 = Rect2(Vector2.ZERO, size)
		draw_rect(box, fill)
		T.outline(self, box, T.accent if cap.is_empty() else T.edge)
		var at: Vector2 = Vector2(1 + (3.0 if cap.is_empty() else .7) * T.rem, 1 + .45 * T.rem)
		var height: float = 1.1875 * 1.3 * T.rem
		if not cap.is_empty():
			keycap(self, cap, at, height, 1.1875 * T.rem)
			at.x += keyWidth()
		T.write(self, label.to_upper(), at, 1.1875 * T.rem, height, T.onAccent if cap.is_empty() else T.ink, 600 if cap.is_empty() else 500)
		T.ring(self)

	# <kbd>, sharing the baseline of the text of the given size beside it.
	static func keycap(on: CanvasItem, text: String, at: Vector2, height: float, beside: float) -> void:
		var baseline: float = floorf(at.y + T.rest(on).y + (height - roundf(beside) - roundf(beside * .2)) / 2 + roundf(beside))
		var top: float = baseline - roundf(T.rem) - 1
		var box: Rect2 = Rect2(at.x, top, T.width(text, T.rem) + .7 * T.rem + 2, roundf(T.rem) + roundf(T.rem * .2) + 2)
		T.outline(on, box, T.edge)
		T.write(on, text, Vector2(at.x + 1 + .35 * T.rem, top + 1 - T.rest(on).y), T.rem, box.size.y - 2, T.ink)
