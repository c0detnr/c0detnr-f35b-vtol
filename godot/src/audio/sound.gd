extends Node

const ENGINE := ["core", "sub", "whine", "harmonic", "fan", "apu", "rush", "hiss",
	"turbine", "rumble", "jet", "crackle"]
const TONES := ["core", "sub", "whine", "harmonic", "apu", "fan", "servo"]
const BYPASS := ["air", "canopy", "servo"]
const NOZZLE_POSITION := Vector3(0.0, -.135, 4.48)
const NOZZLE_SCALE := .68
const LOOP_HZ := {
	"core": 43.0, "sub": 27.0, "whine": 155.0, "harmonic": 309.5, "apu": 127.0,
	"fan": 52.0, "servo": 118.0, "roll": 133.0, "buffet": 67.0, "wind": 566.0,
	"slipstream": 1949.0, "rush": 476.0, "air": 1230.0, "hiss": 1520.0,
	"canopy": 827.0, "brakes": 1910.0, "rain": 2100.0, "turbine": 733.0,
	"rumble": 124.0, "jet": 2157.0, "crackle": 760.0,
}
const SWITCHES := ["hudAuto", "avionics", "aux", "landing", "vent", "demist", "voices",
	"level", "damper", "takeoff", "open", "bat", "bus", "fuelOn", "brake", "down",
	"flap", "nav", "strobe", "light", "hud", "north", "assist", "vol", "labels", "airbrake"]
const POWER_SWITCHES := ["bat", "bus", "avionics", "aux", "engine", "fuelOn"]
const MECHANICAL := ["vtol", "angleUp", "angleDn", "vectorDial", "down", "brake",
	"flap", "flapUp", "flapDn"]
const PULSE_TAPS := {980: "pulse_win", 300: "pulse_end", 720: "pulse_select",
	180: "pulse_fire", 930: "pulse_hit"}
const SPEECH := ["stall", "gear_up", "engine_off", "low_fuel", "battery_low", "caution"]

var playing: bool = false
var nextServo: float = 0.0
var nextWarn: float = 0.0

var _players: Dictionary[String, AudioStreamPlayer] = {}
var _clips: Dictionary[String, AudioStream] = {}
var _targets: Dictionary[String, Vector2] = {}
var _levels: Dictionary[String, float] = {}
var _prev: Dictionary = {}
var _storeVoices: Array[AudioStreamPlayer] = []
var _speech: AudioStreamPlayer
var _ttsVoice: String = ""
var _accumulator: float = 0.025
var _masterGain: float = 0.0
var _masterTarget: float = 0.0
var _cutoff: float = 1040.0
var _pan: float = 0.0
var _storeCutoff: float = 1340.0
var _storeGain: float = 0.35
var _burn: float = 0.0
var _outdoorFilter: AudioEffectLowPassFilter
var _engineFilter: AudioEffectLowPassFilter
var _enginePan: AudioEffectPanner
var _storesFilter: AudioEffectLowPassFilter
var _stopping: bool = false

static func value(source: Variant, key: String, fallback: Variant = null) -> Variant:
	if source is Dictionary:
		return source.get(key, fallback)
	if source is Object and is_instance_valid(source):
		var field: Variant = source.get(key)
		if field != null:
			return field
	return fallback

func state() -> Variant:
	return value(get_node_or_null("/root/Sim"), "s")

func setting(key: String, fallback: Variant) -> Variant:
	var config: Node = get_node_or_null("/root/Cfg")
	if config != null and config.has_method("value"):
		var configured: Variant = config.call("value", key)
		return configured if configured != null else fallback
	return value(config, key, fallback)

func isPaused(s: Variant) -> bool:
	var sim: Node = get_node_or_null("/root/Sim")
	var game: Node = get_node_or_null("/root/Game")
	return bool(value(sim, "pause", value(game, "pause", false))) 		or bool(value(sim, "help", value(game, "help", false))) or (true if value(s, "crash", false) else false)

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_outdoorFilter = _effect(&"Flight Exterior", 0) as AudioEffectLowPassFilter
	_engineFilter = _effect(&"Flight Engine", 1) as AudioEffectLowPassFilter
	_enginePan = _effect(&"Flight Engine", 0) as AudioEffectPanner
	_storesFilter = _effect(&"Flight Stores", 0) as AudioEffectLowPassFilter
	_setBusGain(&"Flight Mix", 0.0)
	if ProjectSettings.get_setting("audio/general/text_to_speech", false):
		var voices: PackedStringArray = DisplayServer.tts_get_voices_for_language("en")
		if not voices.is_empty():
			_ttsVoice = voices[0]
	_speech = AudioStreamPlayer.new()
	_speech.bus = &"Flight Mix"
	add_child(_speech)

func stopPlayback() -> Array[WeakRef]:
	_stopping = true
	var playbacks: Array[WeakRef] = []
	for player: AudioStreamPlayer in get_children():
		if player.has_stream_playback():
			playbacks.append(weakref(player.get_stream_playback()))
		player.stop()
		player.stream = null
	cancelSpeech()
	return playbacks

func _effect(bus: StringName, index: int) -> AudioEffect:
	var slot: int = AudioServer.get_bus_index(bus)
	return AudioServer.get_bus_effect(slot, index) if slot >= 0 else null

static func _gainDb(gain: float) -> float:
	return linear_to_db(maxf(gain, 0.0001))

func _setBusGain(bus: StringName, gain: float) -> void:
	var index: int = AudioServer.get_bus_index(bus)
	if index >= 0:
		AudioServer.set_bus_volume_db(index, _gainDb(gain))
		AudioServer.set_bus_mute(index, gain <= 0.0001)

func _loadClip(path: String) -> AudioStream:
	if not _clips.has(path):
		var resource: AudioStream = load("res://assets/audio/" + path + ".wav") as AudioStream
		if resource != null:
			_clips[path] = resource
	return _clips.get(path)

func _startLayers() -> void:
	for key: String in LOOP_HZ:
		var resource: AudioStreamWAV = _loadClip("loops/" + key) as AudioStreamWAV
		if resource == null:
			continue
		resource.loop_mode = AudioStreamWAV.LOOP_FORWARD
		resource.loop_end = resource.data.size() / 2
		var player := AudioStreamPlayer.new()
		player.bus = &"Flight Engine" if key in ENGINE else (
			&"Flight Mix" if key in BYPASS else &"Flight Exterior")
		player.stream = resource
		player.volume_db = _gainDb(0.0)
		add_child(player)
		_players[key] = player
		_levels[key] = 0.0
		player.play(randf() * 2.0 if key not in TONES else 0.0)

static func _num(s: Variant, key: String, fallback: float = 0.0) -> float:
	return float(value(s, key, fallback))

static func _unit(v: float) -> float:
	return clampf(v, 0.0, 1.0)

static func _transit(s: Variant) -> bool:
	var vectorLimit: float = 72.0 if _num(value(s, "health"), "vector") >= 0.5 else 90.0
	var target: float = minf(_num(s, "vectorGoal"), vectorLimit) if value(s, "live", false) else 0.0
	return absf(_num(s, "vector") * 90.0 - target) > 0.05

static func layerTargets(s: Variant, burn: float, wet: float, engineVolume: float,
		distance: float, rear: float, spaceBrake: bool, transit: bool) -> Dictionary[String, Vector2]:
	var exterior: bool = bool(value(s, "cam", false))
	var canopy: float = _num(s, "canopy")
	var gear: float = _num(s, "gear")
	var opened: float = 1.0 if exterior else sqrt(maxf(canopy, 0.0))
	var glass: float = _num(value(s, "health"), "glass")
	var ext: float = .54 + .46 * opened + .44 * glass
	var field: float = clampf(15.0 / (distance + 4.0), .23, 1.15) * (.79 + .27 * rear) if exterior else ext
	var w: float = _unit(absf(_num(s, "travel")) / 50.0) if value(s, "ground", false) else 0.0
	var time: float = _num(s, "time")
	var load: float = _num(s, "thrust")
	var power: float = _num(s, "power")
	var rpm: float = _num(s, "rpm")
	var n: float = rpm * (.57 + .43 * load)
	var flutter: float = 1.0 + .052 * sin(21.0 * time) + .035 * sin(33.7 * time)
	var surge: float = _unit(power - load)
	var roar: float = load * load
	var spool: float = _unit(.78 * n + .22 * rpm)
	var shaft: float = (155.0 + 1360.0 * pow(spool, 1.32)) * (1.0 + .0016 * sin(time * 5.2))
	var whistle: float = field * (.015 * spool + .012 * surge + .005 * _unit(load - power))
	var airspeed: float = _unit(_num(s, "v") / 350.0)
	var gust: float = 1.0 + .069 * sin(3.4 * time) + .034 * sin(8.7 * time)
	var edge: float = _unit(absf(_num(s, "slip")) * 1.9 + _num(s, "spoiler") * .7 + gear * .42 + _num(s, "flaps") * .21)
	var body: float = clampf(22.0 / (distance + 3.0), .26, 1.0) if exterior else 1.0
	var gearMoving: bool = gear > 0.0 and gear < 1.0
	var canopyMoving: bool = canopy > 0.0 and canopy < 1.0
	var motor: bool = gearMoving or transit or canopyMoving
	var mech: float = body * (.81 if exterior else 1.0)
	var pitch: float = 159.0 + 28.0 * _num(s, "actuator")
	if gearMoving:
		pitch = 118.0 + 56.0 * sin(PI * gear)
	elif canopyMoving:
		pitch = 79.0 + 37.0 * sin(PI * canopy)
	var buffet: float = .41 if value(s, "stall", false) else (
		airspeed * (.077 + edge * .21) * gust + _unit(_num(s, "impact") / 5.0) * .25)
	var auxRPM: float = _num(s, "auxRPM")
	var fan: float = _num(s, "fan")
	var vent: bool = bool(value(s, "live", false)) and bool(value(s, "vent", false)) and not exterior
	var layers: Dictionary[String, Vector2] = {
		"core": Vector2(43.0 + 64.0*n, .051*n*field),
		"sub": Vector2(27.0 + 28.0*n, (.049*n + .064*burn)*field),
		"whine": Vector2(shaft, whistle),
		"harmonic": Vector2(shaft*1.997, whistle*(.27 + .19*load)),
		"turbine": Vector2(shaft*1.51, (.063*n + .114*surge + .035*load)*field),
		"rumble": Vector2(90.0 + 80.0*load, (.41*n + .97*roar + .63*burn)*field*flutter),
		"jet": Vector2(1530.0 + 1510.0*load, (.035*n + .138*roar + .092*burn)*field),
		"crackle": Vector2(590.0 + 170.0*flutter, .36*burn*field*flutter),
		"apu": Vector2(127.0 + 665.0*auxRPM, .028*auxRPM),
		"fan": Vector2(52.0 + 266.0*fan, .106*fan),
		"servo": Vector2(pitch, .033*mech if motor else 0.0),
		"roll": Vector2(72.0 + 174.0*w, w*.44),
		"buffet": Vector2(49.0 + 42.0*airspeed, buffet*body),
		"wind": Vector2(264.0 + 935.0*airspeed, (.025*opened + .08*glass + pow(airspeed, 1.38)*(.36 + .13*edge))*gust*ext*body),
		"slipstream": Vector2(1120.0 + 2270.0*airspeed, (.08 + .15*opened + .09*edge)*airspeed*airspeed*gust*body),
		"rush": Vector2(265.0 + 590.0*load, (n*.2 + load*.35 + surge*.18)*field),
		"air": Vector2(1230.0, .036*(1.0 - .8*opened) if vent else 0.0),
		"hiss": Vector2(1520.0, .13*auxRPM),
		"rain": Vector2(3600.0 if exterior else 2100.0, wet*.13),
		"canopy": Vector2(580.0 if canopyMoving else (1180.0 if gearMoving else 900.0),
			mech*(.122 if canopyMoving else (.113 if gearMoving else .075)) if motor else 0.0),
		"brakes": Vector2(1910.0, w*.18 if value(s, "brake", false) or spaceBrake else 0.0),
	}
	for key: String in ENGINE:
		layers[key].y *= engineVolume
	return layers

func _cameraField(s: Variant, game: Node) -> Vector3:
	var camera: Camera3D = value(game, "camera", get_viewport().get_camera_3d()) as Camera3D
	if not is_instance_valid(camera):
		return Vector3(18.0, 0.0, 0.0)
	var airframe: Node3D = value(game, "airframe") as Node3D
	var nozzle: Node3D = value(game, "nozzle", value(airframe, "nozzle")) as Node3D
	if not is_instance_valid(nozzle) and is_instance_valid(airframe):
		nozzle = airframe.find_child("Nozzle", true, false) as Node3D
	var orientation: Quaternion = value(s, "orientation", Quaternion.IDENTITY)
	var origin: Vector3 = Vector3(_num(s, "x"), _num(s, "y"), _num(s, "z"))
	var frame: Node = get_node_or_null("/root/Frame")
	if is_instance_valid(airframe):
		origin = airframe.global_position
	elif frame != null and frame.has_method("at"):
		origin = frame.call("at", origin.x, origin.y, origin.z)
	var axis: Vector3 = orientation * Vector3.BACK.rotated(Vector3.RIGHT, _num(s, "vector") * PI * .5)
	if is_instance_valid(nozzle):
		origin = nozzle.global_position
		axis = nozzle.global_basis.z.normalized()
	else:
		origin += orientation * NOZZLE_POSITION
	var ear: Vector3 = camera.global_position - (origin + axis * (1.8 * NOZZLE_SCALE))
	var direction: Vector3 = ear.normalized()
	return Vector3(ear.length(), axis.dot(direction), -direction.dot(camera.global_basis.x.normalized()) * .8)

func tick(active: bool) -> void:
	if _stopping:
		return
	var s: Variant = state()
	playing = active and s != null
	var audible: bool = playing and bool(value(s, "vol", true))
	_masterTarget = _num(s, "volume", .72) if audible else 0.0
	if not audible:
		cancelSpeech()
	if not playing or _accumulator < .025:
		return
	var elapsed: float = _accumulator
	_accumulator = 0.0
	if _players.is_empty():
		_startLayers()
	var sim: Node = get_node_or_null("/root/Sim")
	var game: Node = get_node_or_null("/root/Game")
	var exterior: bool = bool(value(s, "cam", false))
	var field: Vector3 = _cameraField(s, game) if exterior else Vector3.ZERO
	var engineVolume: float = float(setting("engineVolume", 1.0))
	var transition: bool = _transit(s)
	if sim != null and sim.has_method("vectorMoving"):
		transition = bool(sim.call("vectorMoving"))
	var wet: float = _num(get_node_or_null("/root/Weather"), "wet")
	if setting("afterburnerEffects", true) and value(s, "engine", false):
		var power: float = smoothstep(0.0, 1.0, _unit((_num(s, "power") - .86) / .14))
		var load: float = smoothstep(0.0, 1.0, _unit((_num(s, "thrust") - .70) / .26))
		_burn = _num(game, "burn", lerpf(_burn, power * load, 1.0 - exp(-elapsed * 8.0)))
	else:
		_burn = 0.0
	_cutoff = 1040.0 + 12100.0 * (1.0 if exterior else sqrt(maxf(_num(s, "canopy"), 0.0)))
	_pan = field.z
	_storeCutoff = 15600.0 if exterior else 1340.0
	_storeGain = .77 if exterior else .35
	_targets = layerTargets(s, _burn, wet, engineVolume, field.x, field.y,
		bool(value(value(sim, "keys"), "Space", false)), transition)
	_edges(s, sim, exterior, field, engineVolume, transition)

func _process(delta: float) -> void:
	_accumulator = minf(_accumulator + delta, .1)
	_masterGain = lerpf(_masterGain, _masterTarget, 1.0 - exp(-delta / .025))
	_setBusGain(&"Flight Mix", _masterGain)
	if _outdoorFilter != null and _engineFilter != null:
		var cutoff: float = lerpf(_outdoorFilter.cutoff_hz, _cutoff, 1.0 - exp(-delta / .12))
		_outdoorFilter.cutoff_hz = cutoff
		_engineFilter.cutoff_hz = cutoff
	if _enginePan != null:
		_enginePan.pan = lerpf(_enginePan.pan, _pan, 1.0 - exp(-delta / .09))
	if _storesFilter != null:
		_storesFilter.cutoff_hz = lerpf(_storesFilter.cutoff_hz, _storeCutoff, 1.0 - exp(-delta / .035))
		var bus: int = AudioServer.get_bus_index(&"Flight Stores")
		var gain: float = db_to_linear(AudioServer.get_bus_volume_db(bus))
		AudioServer.set_bus_volume_db(bus, _gainDb(lerpf(gain, _storeGain, 1.0 - exp(-delta / .035))))
	for key: String in _targets:
		var player: AudioStreamPlayer = _players.get(key)
		if player == null:
			continue
		var target: Vector2 = _targets[key]
		var rate: float = target.x / float(LOOP_HZ[key])
		player.pitch_scale = lerpf(player.pitch_scale, rate, 1.0 - exp(-delta / .075))
		_levels[key] = lerpf(_levels[key], target.y, 1.0 - exp(-delta / .052))
		# Pitching a baked band changes its centre frequency, but leaves its white-noise power fixed.
		var correction: float = 1.0 / .95 if key in TONES else sqrt(player.pitch_scale)
		player.volume_db = _gainDb(_levels[key] * correction)

func _edges(s: Variant, sim: Node, exterior: bool, field: Vector3, engineVolume: float, transit: bool) -> void:
	var time: float = _num(s, "time")
	var previousTime: float = float(_prev.get("time", time))
	if time < previousTime:
		nextWarn = 0.0
		nextServo = 0.0
		_burn = 0.0
		cancelSpeech()
	var glass: float = _num(value(s, "health"), "glass")
	var gear: bool = _num(s, "gear") > 0.0 and _num(s, "gear") < 1.0
	var canopy: bool = _num(s, "canopy") > 0.0 and _num(s, "canopy") < 1.0
	var hatch: bool = _num(s, "door") > 0.0 and _num(s, "door") < 1.0
	var mech: float = clampf(22.0 / (field.x + 3.0), .26, 1.0) * .81 if exterior else 1.0
	var lit: bool = _burn > .13
	if lit and not _prev.get("lit", false) and engineVolume > 0.0:
		var engineField: float = clampf(15.0 / (field.x + 4.0), .23, 1.15) * (.79 + .27 * field.y) 			if exterior else .54 + .46 * sqrt(maxf(_num(s, "canopy"), 0.0)) + .44 * glass
		_playFx("ignite", engineVolume * engineField)
	_prev["lit"] = lit
	for key: String in POWER_SWITCHES:
		var enabled: bool = bool(value(s, key, false))
		if enabled != _prev.get(key, false):
			_playFx("power")
		_prev[key] = enabled
	if _prev.has("time") and time >= previousTime:
		if canopy and not _prev["canopy"]:
			_playFx("canopy_start", mech)
		if not canopy and _prev["canopy"]:
			_playFx("canopy_open" if value(s, "open", false) else "canopy_close", mech)
		if gear and not _prev["gear"]:
			_playFx("gear_start", mech)
		if not gear and _prev["gear"]:
			_playFx("gear_down" if value(s, "down", false) else "gear_up", mech)
		if not hatch and _prev["hatch"]:
			_playFx("hatch_stop", mech)
		if not transit and _prev["transit"]:
			_playFx("vector_stop", mech)
		if _num(s, "landings") > float(_prev["landings"]):
			var hit: int = roundi(clampf(_num(s, "touchSpeed") / 5.0, .13, 1.0) * 100.0)
			_playFx("landing/%d" % hit)
		var sonicAt: float = _num(s, "sonicAt", -9.0)
		if sonicAt != _prev["sonicAt"] and time - sonicAt < .3:
			_playFx("sonic", 1.0 if exterior else .082 / .24)
	_prev.merge({"canopy": canopy, "gear": gear, "hatch": hatch, "transit": transit,
		"landings": _num(s, "landings"), "sonicAt": _num(s, "sonicAt", -9.0), "time": time}, true)
	var pending: Variant = null
	if sim != null and sim.has_method("nextAlarm"):
		pending = sim.call("nextAlarm")
	var live: bool = bool(value(s, "live", false))
	var alarm: int = int(value(pending, "serial", 0)) if live else 0
	if not live or time < previousTime:
		_prev["alarm"] = 0
		nextWarn = 0.0
	if pending != null and live and (time >= nextWarn or alarm != _prev.get("alarm", 0)):
		var high: bool = int(value(pending, "level", 0)) == 2
		_playFx("warning" if high else "caution")
		speak(str(value(pending, "id", "CAUTION")))
		nextWarn = time + (3.4 if high else 6.5)
	_prev["alarm"] = alarm
	if not value(s, "voices", true):
		cancelSpeech()

static func clipForKey(k: String, on: bool = false) -> String:
	if k in ["", "preview", "flares"]:
		return ""
	if k == "thunder":
		return k
	if k in MECHANICAL:
		return "deep" if k in ["down", "brake"] else "mechanical"
	if k.begins_with("adj:"):
		return "adjust"
	if k in ["guardFuel", "guardMax"]:
		return "guard"
	if k.begins_with("page:"):
		return "page"
	if k in SWITCHES:
		return "switch_on" if on else "switch_off"
	return "button"

func sound(k: String = "") -> void:
	var s: Variant = state()
	tick(not isPaused(s))
	if not value(s, "vol", true):
		return
	if k == "thunder":
		_oneShot("fx/thunder", &"Flight Exterior", 1.0, 1.0)
		return
	click(k)
	if k == "test" and value(s, "live", false):
		speak("CAUTION")

func click(k: String) -> void:
	var clip: String = clipForKey(k, bool(value(state(), k, false)) if k in SWITCHES else false)
	var gain: float = float(setting("buttonVolume", .8))
	if clip.is_empty() or gain <= 0.0:
		return
	_playFx(clip, gain)
	if clip == "adjust":
		var steps: int = mini(20, absi(k.get_slice(":", 2).to_int()))
		for i: int in range(1, steps):
			get_tree().create_timer(.016 * i).timeout.connect(_playFx.bind(clip, gain))

func tap(hz: float = 1130.0, length: float = .065, level: float = .085,
		delay: float = 0.0, noisy: bool = false) -> void:
	if noisy or not value(state(), "vol", true):
		return
	var clip: String = ""
	var gain: float = level / .05
	if PULSE_TAPS.has(roundi(hz)):
		clip = PULSE_TAPS[roundi(hz)]
	elif is_equal_approx(length, .105):
		clip = "servo/%d" % clampi(roundi(hz), 360, 540)
		gain = level / .017
	elif is_equal_approx(hz, 1130.0) and is_equal_approx(length, .065):
		clip = "tap"
		gain = level / .085
	if clip.is_empty():
		return
	if delay > 0.0:
		get_tree().create_timer(delay).timeout.connect(_playFx.bind(clip, gain))
	else:
		_playFx(clip, gain)

func speak(message: String) -> void:
	var s: Variant = state()
	if message.is_empty() or not value(s, "voices", true) or not value(s, "vol", true) or _num(s, "volume", .72) <= 0.0:
		return
	if not _ttsVoice.is_empty():
		DisplayServer.tts_speak(message.to_lower(), _ttsVoice,
			roundi(_num(s, "volume", .72) * 74.0), 1.0, 1.03, 0, true)
	else:
		formants(message)

func cancelSpeech() -> void:
	if not _ttsVoice.is_empty() and DisplayServer.tts_is_speaking():
		DisplayServer.tts_stop()
	if _speech != null:
		_speech.stop()

func formants(message: String) -> void:
	var key: String = message.to_lower().replace(" ", "_")
	_speech.stream = _loadClip("speech/" + (key if key in SPEECH else "caution"))
	_speech.play()

func _playFx(key: String, gain: float = 1.0) -> void:
	_oneShot("fx/" + key, &"Flight Mix", gain, 1.0)

func _oneShot(path: String, bus: StringName, gain: float, pitch: float) -> AudioStreamPlayer:
	if _stopping:
		return null
	var stream: AudioStream = _loadClip(path)
	if stream == null:
		return null
	var player := AudioStreamPlayer.new()
	player.stream = stream
	player.bus = bus
	player.volume_db = _gainDb(gain)
	player.pitch_scale = pitch
	add_child(player)
	player.finished.connect(player.queue_free)
	player.play()
	return player

func play(id: int) -> void:
	var s: Variant = state()
	if id < 0 or id >= 8 or not playing or not value(s, "vol", true) or _num(s, "volume", .72) <= 0.0:
		return
	update()
	var player: AudioStreamPlayer = _oneShot("stores/%d" % id, &"Flight Stores", 1.0, randf_range(.967, 1.033))
	if player != null:
		_storeVoices.append(player)
		player.finished.connect(_storeVoices.erase.bind(player))

func update() -> void:
	var exterior: bool = bool(value(state(), "cam", false))
	_storeCutoff = 15600.0 if exterior else 1340.0
	_storeGain = .77 if exterior else .35

func reset() -> void:
	for player: AudioStreamPlayer in _storeVoices:
		player.stop()
		player.queue_free()
	_storeVoices.clear()

func playStore(id: int) -> void:
	play(id)

func updateStores() -> void:
	update()

func resetStores() -> void:
	reset()
