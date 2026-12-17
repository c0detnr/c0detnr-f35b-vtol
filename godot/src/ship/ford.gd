extends Node

const deck: float = 17.0
const WIDE: float = 84.0
const LONG: float = 336.0
const ships: Array = [[0, 0], [280, -2350], [-1600, -1350], [1820, 780], [-570, 2300]]
const names: Array[String] = ["Ford", "Bora", "Delta", "Ege", "Lodos"]
const fordDeck: Array = [
	[-12.8, -167],
	[12.8, -167],
	[18.1, -89],
	[34.7, -69],
	[34.7, 154],
	[20.4, 154],
	[20.4, 165],
	[-16, 165],
	[-18, 138],
	[-33, 138],
	[-38, 132],
	[-38.5, 65],
	[-35.5, 58],
	[-35.5, -9],
	[-40.8, -29],
	[-40.8, -55],
	[-18.9, -87],
]
const fordParked: Array = [
	[25, -43, 1.2],
	[26.5, -56, 1.2],
	[26, 7, 1.35],
	[26, 20, 1.35],
	[26, 33, 1.35],
	[27, 62, 1.5],
	[26.5, 135, 1.5],
	[26.5, 147, 1.5],
	[-30, 112, -1.4],
	[-30, 99, -1.4],
]

const ramp: Vector2 = Vector2(4.5, 164)
var skew: float = -atan2(33.5, 233.8)

func track(d: float, off: float = 0.0) -> Vector2:
	return Vector2(ramp.x + sin(skew) * d + cos(skew) * off, ramp.y - cos(skew) * d + sin(skew) * off)

func on(x: float, z: float) -> bool:
	var inside: bool = false
	var j: int = fordDeck.size() - 1
	for i: int in fordDeck.size():
		var a: Array = fordDeck[i]
		var b: Array = fordDeck[j]
		if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]:
			inside = not inside
		j = i
	return inside

func hit(x: float, z: float, h: float) -> String:
	if (absf(x - 25) < 12.5 and absf(z - 86) < 18.5 and h < 26
		or Lib.hypot(x - 25, z - 88) < 9 and h < 47
		or absf(x - 28) < 9 and absf(z - 109) < 9 and h < 8):
		return "Tower impact"
	if h < 3.7:
		for jet: Array in fordParked:
			if Lib.hypot(x - jet[0], z - jet[1]) < 11:
				return "Parking area collision"
	return ""

func surface(x: float, z: float) -> int:
	if on(x, z):
		return 0
	for i: int in range(1, ships.size()):
		var ship: Array = ships[i]
		if x >= ship[0] - 21 and x <= ship[0] + 33 and absf(z - ship[1]) < 112:
			return i
	return -1
