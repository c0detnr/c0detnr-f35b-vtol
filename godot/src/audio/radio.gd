extends Node

const AudioState = preload("res://src/audio/sound.gd")
const CYAN := Color("#44d6ef")
const MINT := Color("#a9f4d4")
const AMBER := Color("#f9bd62")
const LINE := Color("#275766")
const WHITE := Color("#e2f2f5")
const GRAY := Color("#8ba9b4")

var tracks: Array[Dictionary] = []
var selected: int = 0
var loaded: String = ""
var listing: bool = false
var offset: int = 0
var volume: float = .7
var muted: bool = false
var panel: int = 0
var status: String = ""
var loop: bool = false
var video: Node:
	get:
		return self
var paused: bool:
	get:
		return _player == null or not _player.playing or _player.stream_paused

var _resumeAfterPause: bool = false
var _player: AudioStreamPlayer
var _nextScan: int = 0
var _bus: int = -1
var _gain: float = 0.0
var _targetGain: float = 0.0
var _speaker: bool = true
var _cutoff: float = 5900.0
var _pan: float = 0.0
var _filter: AudioEffectLowPassFilter
var _panner: AudioEffectPanner

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	volume = float(_setting("radioVolume", .7))
	_player = AudioStreamPlayer.new()
	_player.bus = &"Flight Radio"
	_player.volume_db = -80.0
	add_child(_player)
	_player.finished.connect(_ended)
	_bus = AudioServer.get_bus_index(&"Flight Radio")
	if _bus >= 0:
		_filter = AudioServer.get_bus_effect(_bus, 6) as AudioEffectLowPassFilter
		_panner = AudioServer.get_bus_effect(_bus, 4) as AudioEffectPanner
	var userData: DirAccess = DirAccess.open("user://")
	if userData != null and not userData.dir_exists("radio"):
		userData.make_dir("radio")
	scan()

func stopPlayback() -> WeakRef:
	var playback: WeakRef = weakref(_player.get_stream_playback()) if _player.has_stream_playback() else null
	_player.stop()
	_player.stream = null
	return playback

func _setting(key: String, defaultValue: Variant) -> Variant:
	var config: Node = get_node_or_null("/root/Cfg")
	if config != null and config.has_method("value"):
		var configured: Variant = config.call("value", key)
		return configured if configured != null else defaultValue
	return AudioState.value(config, key, defaultValue)

func _state() -> Variant:
	return AudioState.value(get_node_or_null("/root/Sim"), "s")

func scan(background: bool = false) -> void:
	_nextScan = Time.get_ticks_msec() + 12000
	tracks.clear()
	var folders: Array[String] = [ProjectSettings.globalize_path("user://radio"),
		OS.get_executable_path().get_base_dir().path_join("radio")]
	for folder: String in folders:
		var directory: DirAccess = DirAccess.open(folder)
		if directory == null:
			continue
		for filename: String in directory.get_files():
			if filename.get_extension().to_lower() not in ["ogg", "mp3", "wav"]:
				continue
			var path: String = folder.path_join(filename)
			if not tracks.any(func(track: Dictionary) -> bool: return track["url"] == path):
				tracks.append({"title": filename.get_basename(), "url": path})
	tracks.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return str(a["title"]).naturalnocasecmp_to(str(b["title"])) < 0)
	var index: int = tracks.find_custom(func(track: Dictionary) -> bool: return track["url"] == loaded)
	if index < 0 and not loaded.is_empty():
		_resumeAfterPause = false
		_player.stop()
		_player.stream = null
		loaded = ""
		status = ""
	selected = maxi(0, index)
	if not background or offset >= tracks.size():
		offset = (selected / 6) * 6
	_invalidatePanel()

func play(index: int) -> void:
	if tracks.is_empty():
		scan()
		return
	selected = posmod(index, tracks.size())
	var path: String = str(tracks[selected]["url"])
	if loaded != path or _player.stream == null:
		_player.stop()
		loaded = path
		var stream: AudioStream
		match path.get_extension().to_lower():
			"ogg": stream = AudioStreamOggVorbis.load_from_file(path)
			"mp3": stream = AudioStreamMP3.load_from_file(path)
			"wav": stream = AudioStreamWAV.load_from_file(path)
		if stream is AudioStreamWAV:
			(stream as AudioStreamWAV).loop_mode = AudioStreamWAV.LOOP_DISABLED
		_player.stream = stream
		if stream == null:
			status = "UNSUPPORTED MEDIA"
			_invalidatePanel()
			return
	listing = false
	status = ""
	_resumeAfterPause = false
	if _player.has_stream_playback():
		_player.stream_paused = false
	else:
		_player.play()
	syncPause()
	updateAudio()
	_invalidatePanel()

func _ended() -> void:
	play(selected if loop else selected + 1)

func command(k: String) -> void:
	match k:
		"prev": play(selected - 1)
		"next": play(selected + 1)
		"play":
			if paused:
				play(selected)
			else:
				_resumeAfterPause = false
				_player.stream_paused = true
		"loop": loop = not loop
		"mute":
			muted = not muted
			updateAudio()
		"list":
			listing = not listing
			if listing:
				scan()
		"up": offset = maxi(0, offset - 6)
		"down":
			if offset + 6 < tracks.size():
				offset += 6
		"scan": scan()
		_:
			if k.begins_with("track:") and k.get_slice(":", 1).is_valid_int():
				play(k.get_slice(":", 1).to_int())
	_invalidatePanel()

func slider(k: String, fraction: float) -> void:
	fraction = clampf(fraction, 0.0, 1.0)
	if k == "rd:volume":
		volume = fraction
		muted = false
		updateAudio()
	elif k == "rd:seek" and duration() > 0.0:
		_player.seek(duration() * fraction)
	_invalidatePanel()

func stop() -> void:
	_resumeAfterPause = false
	_player.stop()
	_invalidatePanel()

func duration() -> float:
	return _player.stream.get_length() if _player != null and _player.stream != null else 0.0

func position() -> float:
	return _player.get_playback_position() if _player != null else 0.0

func syncPause() -> void:
	if _player == null:
		return
	var sound: Node = get_node_or_null("/root/Sound")
	if sound == null or not sound.has_method("isPaused"):
		return
	if sound.call("isPaused", _state()):
		if not paused:
			_resumeAfterPause = true
			_player.stream_paused = true
	elif _resumeAfterPause:
		_resumeAfterPause = false
		if _player.has_stream_playback():
			_player.stream_paused = false

func updateAudio() -> void:
	var exterior: bool = bool(AudioState.value(_state(), "cam", false))
	var speaker: bool = bool(_setting("radioSpeakerEffect", true))
	if speaker != _speaker and _bus >= 0:
		for effect: int in range(6):
			AudioServer.set_bus_effect_enabled(_bus, effect, speaker)
	_speaker = speaker
	_targetGain = 0.0 if muted else volume * (float(_setting("radioExteriorVolume", .25)) if exterior else 1.0)
	_cutoff = 1550.0 if exterior else (5900.0 if speaker else 21000.0)
	_pan = 0.0
	if speaker and not exterior:
		var game: Node = get_node_or_null("/root/Game")
		var camera: Camera3D = get_viewport().get_camera_3d()
		var airframe: Node3D = AudioState.value(game, "airframe") as Node3D
		if is_instance_valid(camera) and is_instance_valid(airframe):
			var speakerPoint: Vector3 = airframe.to_global(Vector3(.09, .435, -6.044))
			var panelPosition: Vector3 = camera.to_local(speakerPoint).normalized()
			_pan = panelPosition.x

func _process(delta: float) -> void:
	if Time.get_ticks_msec() >= _nextScan:
		scan(true)
	_gain = lerpf(_gain, _targetGain, 1.0 - exp(-delta / .065))
	_player.volume_db = linear_to_db(maxf(_gain, .0001))
	if _filter != null:
		_filter.cutoff_hz = lerpf(_filter.cutoff_hz, _cutoff, 1.0 - exp(-delta / .08))
	if _panner != null:
		_panner.pan = lerpf(_panner.pan, _pan, 1.0 - exp(-delta / .043))

func _invalidatePanel() -> void:
	var game: Node = get_node_or_null("/root/Game")
	if AudioState.value(game, "lastDisplay") != null:
		game.set("lastDisplay", -1)

static func _time(seconds: float) -> String:
	var whole: int = floori(seconds) if is_finite(seconds) else 0
	return "%d:%02d" % [whole / 60, whole % 60]

func _label(canvas: CanvasItem, content: String, at: Vector2, size: int, color: Color,
		alignment: float = 0.0) -> void:
	var font: Font = ThemeDB.fallback_font
	var width: float = font.get_string_size(content, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
	canvas.draw_string(font, at + Vector2(-alignment * width, size * .33), content,
		HORIZONTAL_ALIGNMENT_LEFT, -1, size, color)

func _title(canvas: CanvasItem, content: String, x: float, y: float, width: float) -> void:
	var font: Font = ThemeDB.fallback_font
	var span: float = font.get_string_size(content, HORIZONTAL_ALIGNMENT_LEFT, -1, 21).x
	if span <= width:
		_label(canvas, content, Vector2(x, y), 21, WHITE)
		return
	var shift: float = fposmod(float(AudioState.value(_state(), "time", 0.0)) * 47.0, span + 54.0)
	# Draw complete glyphs inside the title rail so adjacent panel controls remain readable.
	var cursor: float = -shift
	for ch: String in content + "     " + content:
		var advance: float = font.get_string_size(ch, HORIZONTAL_ALIGNMENT_LEFT, -1, 21).x
		if cursor >= 0.0 and cursor + advance <= width:
			_label(canvas, ch, Vector2(x + cursor, y), 21, WHITE)
		cursor += advance

func _zone(register: Callable, key: String, label: String, rect: Rect2) -> void:
	if register.is_valid():
		register.call(key, label, rect)

func _rail(canvas: CanvasItem, register: Callable, key: String, y: float, setting: float) -> void:
	canvas.draw_rect(Rect2(28, y - 3, 456, 6), LINE)
	canvas.draw_rect(Rect2(28, y - 3, 456 * setting, 6), CYAN)
	canvas.draw_circle(Vector2(28 + 456 * setting, y), 8, WHITE)
	_zone(register, "rd:" + key, key, Rect2(28, y - 19, 456, 38))

func _button(canvas: CanvasItem, register: Callable, key: String, label: String, rect: Rect2,
		highlight: bool = false) -> void:
	canvas.draw_rect(rect, Color("#174554") if highlight else Color("#05131e"))
	canvas.draw_rect(rect, CYAN if highlight else LINE, false, 1.0)
	_label(canvas, label, rect.get_center(), 18, CYAN, .5)
	_zone(register, "rd:" + key, label, rect)

func draw(canvas: CanvasItem, register: Callable = Callable()) -> void:
	var count: int = tracks.size()
	_label(canvas, "%d / %d" % [selected + 1 if count else 0, count], Vector2(478, 78), 18, MINT, 1.0)
	var title: String = str(tracks[selected]["title"]) if count else "RADIO"
	_title(canvas, "LOCAL PLAYLIST" if listing else title, 26, 78, 328)
	canvas.draw_rect(Rect2(26, 100, 460, 220), Color("#010608"))
	canvas.draw_rect(Rect2(26, 100, 460, 220), LINE, false, 1.0)
	if listing:
		for index: int in range(offset, mini(offset + 6, count)):
			var y: float = 101 + (index - offset) * 36
			if index == selected:
				canvas.draw_rect(Rect2(28, y, 455, 35), Color("#174554"))
			_label(canvas, str(index + 1), Vector2(52, y + 18), 17, CYAN, .5)
			_title(canvas, str(tracks[index]["title"]), 83, y + 18, 394)
			_zone(register, "rd:track:%d" % index, "Track", Rect2(26, y, 460, 36))
		if count == 0:
			_label(canvas, status if not status.is_empty() else "NO MEDIA", Vector2(256, 210), 23, AMBER, .5)
		var listKeys: Array[String] = ["up", "scan", "down"]
		for i: int in range(listKeys.size()):
			_button(canvas, register, listKeys[i], listKeys[i].to_upper(), Rect2(26 + 155 * i, 328, 150, 51))
	else:
		var message: String = status
		if message.is_empty():
			if count == 0:
				message = "NO MEDIA"
			elif loaded.is_empty():
				message = "PRESS PLAY"
			else:
				message = title
		if message == title:
			_title(canvas, message, 40, 210, 432)
		else:
			_label(canvas, message, Vector2(256, 210), 22, CYAN, .5)
		_label(canvas, _time(position()), Vector2(28, 337), 18, GRAY)
		_label(canvas, _time(duration()), Vector2(484, 337), 18, GRAY, 1.0)
		_rail(canvas, register, "seek", 364, clampf(position() / duration(), 0.0, 1.0) if duration() > 0.0 else 0.0)
	var keys: Array[String] = ["prev", "play", "next", "loop", "list", "mute"]
	var highlights: Array[bool] = [false, not paused, false, loop, listing, muted]
	for i: int in range(keys.size()):
		var label: String = "PAUSE" if keys[i] == "play" and not paused else keys[i].to_upper()
		_button(canvas, register, keys[i], label, Rect2(22 + 79 * i, 388, 74, 49), highlights[i])
	_label(canvas, "SPEAKER", Vector2(28, 458), 16, GRAY)
	_label(canvas, "MUTED" if muted else "%d%%" % roundi(volume * 100.0), Vector2(484, 458), 18, MINT, 1.0)
	_rail(canvas, register, "volume", 487, volume)
