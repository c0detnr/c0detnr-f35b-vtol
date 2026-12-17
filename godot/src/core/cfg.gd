extends Node

const path: String = "user://settings.cfg"
const State = preload("res://src/core/state.gd")
const adjustments: Dictionary = {
	"lightMode":[1,0,3], "panelLevel":[.1,0,1], "floodLevel":[.1,0,1], "volume":[.05,0,1],
	"sensitivity":[.1,.3,2], "brightness":[.05,.2,1], "hudBright":[.05,.1,1], "hudSize":[10,100,180], "fov":[2,48,88],
}
const menuKeys: Array[String] = ["quality", "fov", "speedFov", "motion", "body", "sensitivity", "invert",
	"lookFollow", "exterior", "labels", "hudSize", "hudBright", "hudAuto", "brightness", "vol", "volume", "voices"]
const defaults: Dictionary = {
	"dayDurationSeconds": 90.0,
	"autoTimeCycle": true,
	"randomWeather": true,
	"startHour": 12.0,
	"rainEnabled": false,
	"rainIntensity": 0.5,
	"windshieldDrops": true,
	"radioVolume": 0.7,
	"radioSpeakerEffect": true,
	"radioExteriorVolume": 0.25,
	"buttonVolume": 0.8,
	"engineVolume": 1.0,
	"cameraShake": true,
	"cameraSmoothing": true,
	"afterburnerEffects": true,
}

var settings: ConfigFile = ConfigFile.new()

func _ready() -> void:
	var result: Error = settings.load(path)
	if result != OK and result != ERR_FILE_NOT_FOUND:
		settings.clear()

func value(key: String) -> Variant:
	var fallback: Variant = defaults.get(key)
	if fallback == null:
		return null
	var stored: Variant = settings.get_value("config", key, fallback)
	if fallback is bool:
		return stored if stored is bool else fallback
	if not (stored is int or stored is float) or not is_finite(stored):
		return fallback
	var valid: bool = stored >= 0 and stored <= 1
	match key:
		"dayDurationSeconds":
			valid = stored >= 1
		"startHour":
			valid = stored >= 0 and stored < 24
	return float(stored) if valid else fallback

func save() -> Error:
	return settings.save(path)

func readSetting(s: State, key: String) -> Variant:
	match key:
		"quality":
			return 3 if s.autoQuality else s.quality
		"exterior":
			return s.instruments == 0
		_:
			return s.get(key)

func loadSettings(s: State) -> void:
	s.motion = value("cameraShake")
	for key: String in menuKeys:
		if not settings.has_section_key("settings", key):
			continue
		var stored: Variant = settings.get_value("settings", key)
		if key == "quality":
			if (stored is int or stored is float) and stored in [0, 1, 2, 3]:
				s.autoQuality = stored == 3
				s.quality = 1 if s.autoQuality else int(stored)
		elif key == "exterior":
			if stored is bool:
				s.instruments = int(not stored)
		elif s.get(key) is bool:
			if stored is bool:
				s.set(key, stored)
		elif (stored is int or stored is float) and is_finite(stored):
			var limits: Array = adjustments[key]
			s.set(key, clampf(stored, limits[1], limits[2]))

func saveSettings(s: State) -> Error:
	var original: State = State.new()
	original.motion = value("cameraShake")
	if settings.has_section("settings"):
		settings.erase_section("settings")
	for key: String in menuKeys:
		var current: Variant = readSetting(s, key)
		if current != readSetting(original, key):
			settings.set_value("settings", key, current)
	return save()

func flightDraft() -> Dictionary:
	return Flight.flightConfig(settings.get_value("flight", "draft", {}))

func saveFlightDraft(draft: Variant) -> Error:
	settings.set_value("flight", "draft", Flight.flightConfig(draft))
	return save()
