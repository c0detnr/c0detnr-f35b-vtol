extends Node

const palette: Array[String] = ["#5ef5ff", "#ffbf62", "#cf9aff"]
const white: String = "#e6edf0"
const gray: String = "#93a6b1"
const mint: String = "#65ffc1"
const cyan: String = "#60defa"
const amber: String = "#ffc458"
const blackInk: String = "#070c10"
const ice: String = "#90dfed"
const lite: String = "#eef7f6"
const scoreFile: String = "user://pulse.cfg"
const scoreKey: String = "cfs88.pulse"

class Ink:
	var c: Canvas2D
	var hits: Array[Dictionary] = []
	var hovered: String = ""
	var pointer: Vector2 = Vector2(-1, -1)

	func _init(canvas: Canvas2D) -> void:
		c = canvas

	func hit(k: String, x: float, y: float, w: float, h: float, label: String) -> void:
		var t: Dictionary[String, float] = c.getTransform()
		hits.append({"k": k, "x": x * t.a + t.e, "y": y * t.d + t.f,
			"w": w * t.a, "h": h * t.d, "label": label})

	func pick() -> String:
		for entry: Dictionary in hits:
			if Rect2(entry.x, entry.y, entry.w, entry.h).has_point(pointer):
				return entry.k
		return ""

	func box2(x: float, y: float, w: float, h: float, col: String,
			r: float = 0.0, border: String = "", lw: float = 1.0) -> void:
		c.beginPath()
		c.roundRect(x, y, w, h, r)
		c.fillStyle = col
		c.fill()
		if not border.is_empty():
			c.strokeStyle = border
			c.lineWidth = lw
			c.stroke()

	func line(x: float, y: float, X: float, Y: float, col: String, w: float = 1.0) -> void:
		c.strokeStyle = col
		c.lineWidth = w
		c.beginPath()
		c.moveTo(x, y)
		c.lineTo(X, Y)
		c.stroke()

	func text(t: String, x: float, y: float, size: int, col: String,
			align: String = "center", bold: int = 600, face: String = "Arial, sans-serif") -> void:
		c.fillStyle = col
		c.font = "%d %dpx %s" % [bold, size, face]
		c.textBaseline = "middle"
		c.textAlign = align
		c.fillText(t, x, y)

	func digits(t: String, x: float, y: float, size: int, col: String, align: String = "center") -> void:
		text(t, x, y, size, col, align, 600, '"Liberation Mono",monospace')

	func arc(x: float, y: float, r: float, col: String,
			a: float = 0.0, b: float = TAU, w: float = 1.0) -> void:
		c.beginPath()
		c.arc(x, y, r, a, b)
		c.strokeStyle = col
		c.lineWidth = w
		c.stroke()

	func circle(x: float, y: float, r: float, col: Variant) -> void:
		c.beginPath()
		c.arc(x, y, r, 0.0, TAU)
		c.fillStyle = col
		c.fill()

	func bevelUI(x: float, y: float, w: float, h: float, bg: String, edge: String, r: float) -> void:
		c.beginPath()
		c.moveTo(x + r, y)
		c.lineTo(x + w, y)
		c.lineTo(x + w, y + h - r)
		c.lineTo(x + w - r, y + h)
		c.lineTo(x, y + h)
		c.lineTo(x, y + r)
		c.closePath()
		c.fillStyle = bg
		c.fill()
		c.strokeStyle = edge
		c.lineWidth = 1.0
		c.stroke()

var round: Dictionary = {}
var active: bool:
	get:
		return not round.is_empty()
var status: Variant:
	get:
		return round if active else null
var ink: Ink
var screenSize: Vector2:
	get:
		return _screenSize if _screenSize != Vector2.ZERO else get_viewport().get_visible_rect().size
	set(value):
		_screenSize = value
var _screenSize: Vector2 = Vector2.ZERO

func makeInk(canvas: Canvas2D) -> Ink:
	return Ink.new(canvas)

func tone(hz: float, duration: float = .075) -> void:
	if Sim.s.vol:
		Sound.tap(hz, duration, .05)

func start() -> void:
	var config: ConfigFile = ConfigFile.new()
	var best: int = 0
	if config.load(scoreFile) == OK:
		best = int(config.get_value("arcade", scoreKey, 0))
	round = {"time": 0.0, "started": false, "best": best, "score": 0, "hits": 0,
		"chain": 0, "last": -10.0, "selected": -1, "dead": 0, "burst": null, "done": false}

func stop() -> void:
	round = {}

func end() -> void:
	round.done = true
	round.selected = -1
	if round.score > round.best:
		round.best = round.score
		round.record = true
		var config: ConfigFile = ConfigFile.new()
		config.set_value("arcade", scoreKey, round.score)
		config.save(scoreFile)
	tone(980.0 if round.hits == 12 else 300.0, .2)

func advance(dt: float) -> void:
	var a: Dictionary = round
	if not active or a.done or not a.started:
		return
	a.time = minf(45.0, a.time + dt)
	if a.burst != null and a.time - a.burst.t >= .55:
		a.burst = null
		if a.hits == 12:
			end()
			return
		if a.dead == 7:
			a.dead = 0
	if a.time >= 45.0:
		end()

func orb(i: int) -> Dictionary:
	var size: Vector2 = screenSize
	var u: float = minf(size.x / 1300.0, size.y / 845.0)
	var wave: int = floori(round.hits / 3.0)
	var phase: float = round.time * (1.25 + .36 * wave) + 2.1 * i
	return {"x": (size.x / u) * (.235 + .265 * i) + sin(phase) * 86.0,
		"y": (size.y / u) * (.474 + .17 * cos(phase * .86 + i)), "r": 39 - 3 * wave}

func input(k: String) -> void:
	var a: Dictionary = round
	if not active:
		return
	if k == "exit":
		Optics.command("arcade")
		return
	if a.done:
		if k == "again" or k == "fire":
			start()
		return
	if k == "next":
		for n: int in range(1, 4):
			var i: int = (a.selected + n) % 3
			if not (int(a.dead) & (1 << i)):
				k = "orb%d" % i
				break
	if k in ["orb0", "orb1", "orb2"]:
		var i: int = int(k.right(1))
		if int(a.dead) & (1 << i):
			return
		a.started = true
		a.selected = i
		tone(720.0)
		return
	if k != "fire" or a.selected < 0 or (a.burst != null and a.time - a.burst.t < .24):
		return
	var i: int = a.selected
	var p: Dictionary = orb(i)
	a.chain = mini(a.chain + 1, 5) if a.time - a.last < 2.5 else 1
	var points: int = 100 + 25 * (a.chain - 1)
	a.score += points
	a.hits += 1
	a.dead |= 1 << i
	a.selected = -1
	a.last = a.time
	p.merge({"t": a.time, "points": points, "color": palette[i]})
	a.burst = p
	tone(180.0, .12)
	if Sim.s.vol:
		Sound.tap(930.0, .13, .05, .09)

func button(ui: Ink, k: String, label: String, x: float, y: float, width: float, hot: bool = false) -> void:
	var hover: bool = ui.hovered == "pulse:" + k
	ui.bevelUI(x, y, width, 48.0, white if hover else (mint if hot else "#081d2bf2"),
		mint if hot else ice, 7.0)
	ui.digits(label, x + width / 2.0, y + 25.0, 17, blackInk if hover or hot else lite)
	ui.hit("pulse:" + k, x, y, width, 48.0, label)

func draw(w: float, h: float, target: Ink = null) -> void:
	target = ink if target == null else target
	var a: Dictionary = round
	var c: Canvas2D = target.c
	var mid: float = w / 2.0
	target.box2(0, 0, w, h, "#02142294")
	for i: int in range(-6, 7):
		target.line(mid + i * 104, 90, mid + i * 104, h - 115, "#b0e8ff12")
	for i: int in range(-3, 4):
		target.line(0, h / 2 + 88 * i, w, h / 2 + 88 * i, "#b0e8ff12")

	target.box2(0, 0, w, 88, "#03121df5")
	target.digits("c0detnr   /   EOTS", 36, 26, 16, ice, "left")
	target.text("PULSE ARCADE", 35, 58, 24, white, "left", 800)
	target.digits("WAVE  0%d / 04" % mini(4, 1 + floori(a.hits / 3.0)), mid - 240, 29, 16, ice)
	for i: int in range(12):
		target.box2(mid - 320 + 14 * i, 54, 11, 7, mint if i < a.hits else "#355364")
	target.digits("%.1f S" % (45 - a.time), mid, 44, 30, amber if a.time > 35 else white)
	target.digits("%d PTS" % a.score, mid + 220, 32, 22, white)
	target.digits("BEST  %d" % a.best, mid + 220, 61, 15, ice)
	button(target, "exit", "ESC   EXIT", w - 190, 20, 156)
	if a.done:
		target.bevelUI(mid - 265, h / 2 - 163, 530, 326, "#031420f7", ice, 18)
		target.digits("NEW PERSONAL BEST" if a.get("record", false) else "PULSE   /   RESULTS",
			mid, h / 2 - 116, 18, mint)
		target.text("All clear" if a.hits == 12 else "Time up", mid, h / 2 - 61, 46, white, "center", 800)
		target.digits("%d / 12     %d PTS     %.1f S" % [a.hits, a.score, a.time], mid, h / 2 + 2, 19, ice)
		button(target, "again", "SPACE   PLAY AGAIN", mid - 143, h / 2 + 59, 286, true)
	else:
		for i: int in range(3):
			if int(a.dead) & (1 << i):
				continue
			var p: Dictionary = orb(i)
			var x: float = p.x
			var y: float = p.y
			var r: float = p.r
			var col: String = palette[i]
			var glow: Canvas2D.CanvasGradient = c.createRadialGradient(x, y, 1, x, y, 2 * r)
			glow.addColorStop(0, col + "aa")
			glow.addColorStop(1, col + "00")
			target.circle(x, y, 2 * r, glow)
			target.circle(x, y, r, "#031420de")
			target.arc(x, y, r, col, 0, TAU, 2.5)
			c.save()
			c.translate(x, y)
			c.rotate(a.time * (i + 1) * .55 + i)
			var n: int = 4 + i
			c.beginPath()
			c.moveTo(0, .68 * r)
			for j: int in range(1, n):
				c.lineTo(.68 * r * sin(TAU * j / n), .68 * r * cos(TAU * j / n))
			c.closePath()
			c.fillStyle = col
			c.fill()
			target.circle(0, 0, .32 * r, "#113042")
			target.circle(0, 0, .13 * r, white)
			c.restore()
			if i == a.selected:
				for j: int in range(4):
					target.arc(x, y, r + 14, mint, j * PI / 2 + .16, (j + 1) * PI / 2 - .16, 4)
				target.box2(x - 53, y - r - 52, 106, 27, blackInk, 3)
				target.digits("LOCKED", x, y - r - 38, 16, mint)
			target.hit("pulse:orb%d" % i, x - r - 10, y - r - 10, 2 * r + 20, 2 * r + 20, "Select")
		if a.burst != null:
			var burst: Dictionary = a.burst
			var f: float = clampf((a.time - burst.t) / .55, 0.0, 1.0)
			c.save()
			c.globalAlpha = 1.0 - f
			if f < .38:
				target.line(mid, h - 112, burst.x, burst.y, burst.color, 9)
				target.line(mid, h - 112, burst.x, burst.y, white, 3)
			target.arc(burst.x, burst.y, 10 + f * 90, burst.color, 0, TAU, 4)
			for j: int in range(18):
				var b: float = j * TAU / 18
				var r: float = (75 + 20 * cos(j * 4)) * f
				target.circle(burst.x + r * cos(b), burst.y + r * sin(b), 3, burst.color)
			target.digits("+%d" % burst.points, burst.x, burst.y - 36 - 64 * f, 25, white)
			c.restore()
		target.box2(0, h - 114, w, 114, "#03131ef5")
		button(target, "next", "TAB   SELECT", mid - 244, h - 98, 214)
		button(target, "fire", "SPACE   FIRE", mid - 12, h - 98, 256, a.selected >= 0)
		var hint: String = "CLICK AN ORB   /   TAB TO CYCLE"
		if not a.started:
			hint = "CLICK AN ORB TO START   /   45 SECONDS"
		elif a.selected >= 0:
			hint = "LOCKED   /   SPACE OR RIGHT CLICK"
		target.digits(hint, mid, h - 24, 16, ice)
		target.digits("FLIGHT PAUSED", 32, h - 73, 15, gray, "left")
		target.digits("CHAIN   ×%d" % (a.chain if a.time - a.last < 2.5 else 0), w - 32, h - 73, 17, amber, "right")
	target.hovered = target.pick()
