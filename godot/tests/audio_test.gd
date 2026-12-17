extends SceneTree

const Audio = preload("res://src/audio/sound.gd")
const LOOP_NAMES := ["core", "sub", "whine", "harmonic", "apu", "fan", "servo", "roll",
	"buffet", "wind", "slipstream", "rush", "air", "hiss", "canopy", "brakes", "rain",
	"turbine", "rumble", "jet", "crackle"]
const BUTTONS := ["button", "pause", "help", "reset", "cam", "mouse", "throttle",
	"clean", "quick", "engine", "hover", "hold", "target", "prev", "near", "range",
	"plus", "minus", "up", "dn", "center", "idle", "full", "pfd", "map", "sys",
	"lampTest", "test", "ack", "warnAck", "cautAck", "service", "refuel", "quality",
	"status", "training", "previousStore", "stores", "bay", "checklistPage",
	"sysFuel", "sysElec", "sysLift", "sysEngine", "radioPage", "playlist",
	"labels", "body", "freeFuel", "instruments", "motion", "invert", "speedFov",
	"lookFollow", "display", "guide", "windOn", "parkAuto", "eo:full", "eo:arcade", "eo:toggle", "eo:home", "performance",
	"health:ALERTS", "store:3", "wx:RAIN",
	"ship:2", "rd:play", "rd:seek", "rd:volume"]
const REQUIRED_FX := ["tap", "ignite", "power", "canopy_start", "canopy_open",
	"canopy_close", "gear_start", "gear_down", "gear_up", "hatch_stop", "vector_stop",
	"sonic", "warning", "caution", "pulse_win", "pulse_end", "pulse_select",
	"pulse_fire", "pulse_hit", "thunder"]

var _failures: int = 0
var _checked: Dictionary[String, bool] = {}

func _initialize() -> void:
	call_deferred("_run")

func _check(condition: bool, message: String) -> void:
	if not condition:
		push_error(message)
		_failures += 1

func _wav(path: String, looping: bool = false) -> void:
	if _checked.has(path):
		return
	_checked[path] = true
	var fullPath: String = "res://assets/audio/" + path + ".wav"
	_check(FileAccess.file_exists(fullPath) or ResourceLoader.exists(fullPath), "Missing WAV " + path)
	if not FileAccess.file_exists(fullPath) and not ResourceLoader.exists(fullPath):
		return
	var clip: AudioStreamWAV = load(fullPath) as AudioStreamWAV
	_check(clip != null, "Cannot load " + path)
	if clip == null:
		return
	_check(clip.mix_rate == 44100 and clip.format == AudioStreamWAV.FORMAT_16_BITS and not clip.stereo,
		"Expected mono 44.1 kHz 16-bit PCM for " + path)
	var bytes: PackedByteArray = clip.data
	_check(bytes.size() > 2, "Empty WAV " + path)
	if bytes.size() <= 2:
		return
	if looping:
		_check(abs(bytes.decode_s16(0) - bytes.decode_s16(bytes.size() - 2)) <= 256,
			"Discontinuous loop boundary for " + path)
	var peak: int = 0
	for offset: int in range(0, bytes.size(), 2):
		peak = maxi(peak, absi(bytes.decode_s16(offset)))
	_check(peak > 0 and peak < 32767, "Silent or clipped WAV " + path)

func _key(k: String, expected: String, on: bool = false) -> void:
	var clip: String = Audio.clipForKey(k, on)
	_check(clip == expected, "Wrong sound mapping for %s: %s" % [k, clip])
	if not clip.is_empty():
		_wav("fx/" + clip)

func _run() -> void:
	await process_frame
	_check(Audio.LOOP_HZ.size() == LOOP_NAMES.size(), "Unexpected loop layer count")
	for layer: String in LOOP_NAMES:
		_wav("loops/" + layer, true)
	for clip: String in REQUIRED_FX:
		_wav("fx/" + clip)
	for index: int in range(8):
		_wav("stores/%d" % index)
	for key: String in Audio.SPEECH:
		_wav("speech/" + key)
	for index: int in range(13, 101):
		_wav("fx/landing/%d" % index)
	for hz: int in range(360, 541):
		_wav("fx/servo/%d" % hz)
	for k: String in ["", "preview", "flares"]:
		_key(k, "")
	for k: String in BUTTONS:
		_key(k, "switch_off" if k == "labels" else "button")
	for k: String in Audio.MECHANICAL:
		_key(k, "deep" if k in ["down", "brake"] else "mechanical")
	for k: String in Audio.SWITCHES:
		if k in Audio.MECHANICAL:
			continue
		_key(k, "switch_on", true)
		_key(k, "switch_off")
	for k: String in ["lightMode", "panelLevel", "floodLevel", "brightness", "range", "volume", "hudBright"]:
		_key("adj:" + k + ":-20", "adjust")
	for k: String in ["page:touch", "page:rd", "page:1:0", "page:2:8"]:
		_key(k, "page")
	for k: String in ["guardFuel", "guardMax"]:
		_key(k, "guard")
	for i: int in range(16):
		_key("view%d" % i, "button")
	_key("thunder", "thunder")
	_checkTargets()
	_check(root.get_node_or_null("Sound") != null, "Missing Sound autoload")
	for bus: StringName in [&"Flight Mix", &"Flight Engine", &"Flight Exterior", &"Flight Stores", &"Flight Radio"]:
		_check(AudioServer.get_bus_index(bus) >= 0, "Missing bus " + str(bus))
	if _failures == 0:
		print("Audio OK (%d WAVs, %d loop layers and three v91 states)" % [_checked.size(), LOOP_NAMES.size()])
	quit(1 if _failures else 0)

func _compare(got: Dictionary[String, Vector2], expected: Dictionary, label: String) -> void:
	for key: String in LOOP_NAMES:
		var pair: Array = expected[key]
		_check(absf(got[key].x - float(pair[0])) < .001 and absf(got[key].y - float(pair[1])) < .000001,
			"%s %s expected %s, got %s" % [label, key, pair, got[key]])

func _checkTargets() -> void:
	# Goldens captured by executing Soundscape.tick from the reference with stub audio parameters.
	var idle: Dictionary = {"cam": false, "canopy": 0.0, "health": {"glass": 0.0}}
	var inside: Dictionary = {"rpm": .64, "thrust": .51, "power": .74, "auxRPM": .84,
		"fan": .36, "cam": false, "canopy": .25, "gear": .36, "ground": true,
		"travel": -30.0, "impact": 1.4, "v": 144.0, "slip": -.12, "spoiler": .3,
		"flaps": .55, "live": true, "vent": true, "time": 7.25, "health": {"glass": .2}}
	var outside: Dictionary = {"rpm": .96, "thrust": .91, "power": .99, "cam": true,
		"gear": 1.0, "stall": true, "v": 320.0, "slip": .06, "spoiler": .1,
		"flaps": .2, "live": true, "vent": true, "time": 17.3, "health": {"glass": .1}}
	_compare(Audio.layerTargets(idle, 0.0, 0.0, 1.0, 0.0, 0.0, false, false), {
		"core": [43, 0], "sub": [27, 0], "whine": [155, 0],
		"harmonic": [309.535, 0], "turbine": [234.05, 0], "rumble": [90, 0],
		"jet": [1530, 0], "crackle": [760, 0], "apu": [127, 0],
		"fan": [52, 0], "servo": [159, 0], "roll": [72, 0],
		"buffet": [49, 0], "wind": [264, 0], "slipstream": [1120, 0],
		"rush": [265, 0], "air": [1230, 0], "hiss": [1520, 0],
		"rain": [2100, 0], "canopy": [900, 0], "brakes": [1910, 0],
	}, "idle")
	_compare(Audio.layerTargets(inside, .28, .43, .8, 0.0, 0.0, true, true), {
		"core": [75.329728, 0.017683553], "sub": [41.144256, 0.0292903683], "whine": [750.349821, 0.00740095589],
		"harmonic": [1498.44859, 0.00271541072], "turbine": [1133.02823, 0.052094037], "rumble": [130.8, 0.448894523],
		"jet": [2300.1, 0.05445494], "crackle": [764.859432, 0.0711668837], "apu": [685.6, 0.018816],
		"fan": [147.76, 0.030528], "servo": [168.670315, 0.033], "roll": [176.4, 0.264],
		"buffet": [66.28, 0.160358876], "wind": [648.685714, 0.134914435], "slipstream": [2053.94286, 0.0360916061],
		"rush": [565.9, 0.220286627], "air": [1230, 0.0216], "hiss": [1520, 0.08736],
		"rain": [2100, 0.0559], "canopy": [580, 0.122], "brakes": [1910, 0.108],
	}, "inside")
	_compare(Audio.layerTargets(outside, .71, .8, .65, 48.0, -.4, false, false), {
		"core": [102.062272, 0.00601846859], "sub": [52.839744, 0.0115930902], "whine": [1394.5886, 0.0019085755],
		"harmonic": [2784.99343, 0.000845308089], "turbine": [2105.82879, 0.0126736176], "rumble": [162.8, 0.191453463],
		"jet": [2904.1, 0.0270963903], "crackle": [746.251968, 0.0300416009], "apu": [127, 0],
		"fan": [52, 0], "servo": [159, 0], "roll": [72, 0],
		"buffet": [87.4, 0.176862745], "wind": [1118.85714, 0.199814839], "slipstream": [3195.42857, 0.108383724],
		"rush": [801.9, 0.0661714251], "air": [1230, 0], "hiss": [1520, 0],
		"rain": [3600, 0.104], "canopy": [900, 0], "brakes": [1910, 0],
	}, "outside")
