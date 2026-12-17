extends Node

const rad: float = PI / 180.0
var seed: int = 347

func clamp01(x: float) -> float:
	return clampf(x, 0.0, 1.0)

func mix(a: float, b: float, t: float) -> float:
	return a + (b - a) * t

func smooth(t: float) -> float:
	return t * t * (3.0 - 2.0 * t)

func hypot(x: float, y: float) -> float:
	var size: float = maxf(absf(x), absf(y))
	if size == 0 or is_inf(size):
		return size
	x /= size
	y /= size
	return sqrt(x * x + y * y) * size

func jsRound(x: float) -> int:
	var whole: float = floorf(x)
	return int(whole) + int(x - whole >= .5)

func stamp(t: float) -> String:
	return "%02d:%02d" % [floori(t / 60.0), floori(fmod(t, 60.0))]

func pct(t: float) -> String:
	return "%d%%" % jsRound(t * 100.0)

func rand() -> float:
	seed = (1664525 * seed + 1013904223) & 0xffffffff
	return seed / 4294967296.0

func colour(hex: int) -> Color:
	return Color.hex((hex << 8) | 0xff)

func callIf(node: Object, method: StringName, args: Array = []) -> Variant:
	if is_instance_valid(node) and node.has_method(method):
		return node.callv(method, args)
	return null
