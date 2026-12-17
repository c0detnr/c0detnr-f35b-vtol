extends Node

const dayLength: float = 300.0

# Display-space colours, as in the shaders of the original, except for a less violet dawn and a darker sea at dusk. light and ambient are linear.
var sky: Color
var horizon: Color
var cloud: Color
var sea: Color
var tint: Color
var light: Color
var ambient: Color
var sunDir: Vector3
var power: float
var fill: float
var dark: float = 0.0
var wet: float = 0.0
var hour: float = 12.0
var mode: String = "DAY"
var rain: bool = false

var _day: Dictionary = _preset(0x1b65ae, 0xc6dfef, 0xfffef9, 0x135674, 0xffefdc, 0xe3f2ff, Vector3(-.74, .68, -.48), 2.7, 1.26, 0)
var _sunset: Dictionary = _preset(0x4a5c90, 0xffa355, 0xffbf85, 0x1c3044, 0xffa358, 0xd8c6c4, Vector3(-.42, .088, -1), 2.65, 1.02, .08)
var _pink: Dictionary = _preset(0x5f80b4, 0xffc2ad, 0xffded6, 0x28495f, 0xffc89e, 0xdde3f0, Vector3(.61, .15, -1), 1.96, 1.12, .16)
var _night: Dictionary = _preset(0x040c24, 0x354973, 0x35446c, 0x081831, 0x91bcff, 0x779bde, Vector3(.18, .5, -1), .94, .72, 1)
var _stops: Array = [[0.0, _night], [4.0, _night], [6.0, _pink], [10.0, _day], [14.0, _day], [18.0, _sunset], [21.0, _night], [24.0, _night]]
var _modes: Dictionary = {"DAY": _day, "SUNSET": _sunset, "PINK": _pink, "NIGHT": _night}
var _storm: Color = _hex(0x8697aa)

func _hex(value: int) -> Color:
	return Color((value >> 16) / 255.0, ((value >> 8) & 255) / 255.0, (value & 255) / 255.0)

func _preset(zenith: int, rim: int, white: int, water: int, sun: int, hemi: int, direction: Vector3, strength: float, floorLight: float, darkness: float) -> Dictionary:
	return {"sky": _hex(zenith), "horizon": _hex(rim), "cloud": _hex(white), "sea": _hex(water),
		"light": _hex(sun).srgb_to_linear(), "ambient": _hex(hemi).srgb_to_linear(),
		"direction": direction.normalized(), "power": strength, "fill": floorLight, "night": darkness}

func _ready() -> void:
	tick(0)

# The sky of a new or restored flight. Rain starts at full strength.
func begin(k: String, h: float = 12.0, wetNow: bool = false) -> void:
	mode = k
	hour = h
	rain = wetNow
	wet = Cfg.value("rainIntensity") if rain else 0.0
	tick(0)

func command(k: String) -> void:
	if k == "RAIN":
		rain = not rain
	elif k == "AUTO" or _modes.has(k):
		mode = k

func tick(dt: float) -> void:
	if mode == "AUTO":
		hour = fmod(hour + dt * 24 / dayLength, 24)
	var i: int = 1
	while _stops[i][0] < hour:
		i += 1
	var a: Dictionary = _modes.get(mode, _stops[i - 1][1])
	var b: Dictionary = _modes.get(mode, _stops[i][1])
	var f: float = Lib.smooth((hour - _stops[i - 1][0]) / (_stops[i][0] - _stops[i - 1][0]))
	dark = lerpf(a.night, b.night, f)
	wet = lerpf(wet, Cfg.value("rainIntensity") if rain else 0.0, 1 - exp(-dt * 3.8))
	if not rain and wet < .001:
		wet = 0
	horizon = a.horizon.lerp(b.horizon, f).lerp(_storm, wet * .48)
	sky = a.sky.lerp(b.sky, f).lerp(_storm, wet * .38)
	cloud = a.cloud.lerp(b.cloud, f) * (1 - wet * .34)
	cloud.a = 1
	sea = a.sea.lerp(b.sea, f)
	sunDir = a.direction.lerp(b.direction, f).normalized()
	light = a.light.lerp(b.light, f)
	tint = light.linear_to_srgb()
	power = lerpf(a.power, b.power, f) * (1 - wet * .57)
	ambient = a.ambient.lerp(b.ambient, f)
	fill = lerpf(a.fill, b.fill, f)
