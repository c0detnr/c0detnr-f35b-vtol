extends SceneTree

# The sRGB round trip of three.js itself is off by up to 7e-6.
const TOLERANCE: float = 1e-5

var _errors: int = 0

func _initialize() -> void:
	call_deferred("_run")

func _compare(weather: Node, row: Dictionary, label: String) -> void:
	for key: String in row:
		if key == "mode":
			continue
		var value: Variant = weather.get(key)
		var got: Array = [value]
		if value is Color:
			got = [value.r, value.g, value.b]
		elif value is Vector3:
			got = [value.x, value.y, value.z]
		var want: Array = row[key] if row[key] is Array else [row[key]]
		for k: int in want.size():
			if absf(got[k] - want[k]) > TOLERANCE:
				_errors += 1
				push_error("%s %s: %s instead of %s" % [label, key, got, want])
				break

func _run() -> void:
	await process_frame
	var weather: Node = root.get_node("Weather")
	root.get_node("Cfg").settings.clear()
	var rows: Array = JSON.parse_string(FileAccess.get_file_as_string("res://tests/golden/weather.json"))
	var n: int = 0
	for m: String in ["DAY", "SUNSET", "PINK", "NIGHT"]:
		for wet: bool in [false, true]:
			weather.begin(m, 12.0, wet)
			_compare(weather, rows[n], m)
			n += 1
	weather.begin("AUTO")
	for k: int in rows.size() - n:
		weather.tick(1.9 if k % 7 else 2.6)
		if k == 40 or k == 90:
			weather.command("RAIN")
		_compare(weather, rows[n + k], "AUTO %d" % k)
	print("Weather  %d skies, %d errors" % [rows.size(), _errors])
	quit(1 if _errors else 0)
