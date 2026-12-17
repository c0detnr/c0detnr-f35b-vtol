extends Node

const scales: Array[float] = [1.0, 1.0, 1.0, 1.0, .88, .76, .65, .55]

var dev: bool = OS.get_cmdline_user_args().has("--dev")
var level: int = 0
var elapsed: float = 0.0
var frames: int = 0
var stable: int = 0
var low: int = 0
var cpu: float = 0.0
var gpu: Variant = null
var stream: float = 0.0
var history: Array[float] = []
var stalls: Array[Dictionary] = []
var test: Dictionary = {}
var scale: float:
	get:
		return scales[level] if Sim.s.cam else maxf(.88, scales[level])
var shadows: bool:
	get:
		return Sim.s.quality > 0 and level < 1
var denseTraffic: bool:
	get:
		return Sim.s.quality > 0 and level < 2
var fullWeather: bool:
	get:
		return Sim.s.quality > 0 and level < 3
var shaderBudget: int:
	get:
		return level if Sim.s.quality > 0 else 3

func _ready() -> void:
	if dev:
		RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), true)

func qualityName() -> String:
	return "AUTO" if Sim.s.autoQuality else ["LOW", "MED", "HIGH"][Sim.s.quality]

func benchmark() -> void:
	if dev:
		test = {"time": 0.0, "count": 0, "worst": 0.0}

func reset() -> void:
	level = 0
	resetWindow()

func resetWindow() -> void:
	elapsed = 0
	frames = 0
	stable = 0

func adjust(ms: float) -> void:
	if not Sim.s.autoQuality or ms <= 0 or not get_window().visible or Sim.pause or Sim.help or Sim.s.crash:
		resetWindow()
		return
	elapsed += minf(ms, 70)
	frames += 1
	if elapsed < 750 or frames < 6:
		return
	var mean: float = elapsed / frames
	elapsed = 0
	frames = 0
	stable = stable + 1 if mean < 17.4 else 0
	if mean > 18.6:
		level = mini(scales.size() - 1, level + 1)
	elif stable >= 8:
		level = maxi(0, level - 1)
		stable = 0

func begin(ms: float) -> void:
	adjust(ms)
	if not dev or ms <= 0 or not get_window().visible or Sim.pause or Sim.help:
		return
	if not test.is_empty() and test.time < 5000:
		test.time += ms
		test.count += 1
		test.worst = maxf(test.worst, ms)
	history.append(ms)
	if history.size() > 240:
		history.pop_front()
	if ms >= 50:
		stalls.append({"at": Time.get_ticks_msec(), "ms": Lib.jsRound(ms)})
		if stalls.size() > 64:
			stalls.pop_front()

func end() -> void:
	if not dev:
		return
	var viewport: RID = get_viewport().get_viewport_rid()
	var cpuRender: float = RenderingServer.viewport_get_measured_render_time_cpu(viewport)
	cpu = cpuRender if cpuRender > 0 else Performance.get_monitor(Performance.TIME_PROCESS) * 1000
	var gpuRender: float = RenderingServer.viewport_get_measured_render_time_gpu(viewport)
	gpu = gpuRender if gpuRender > 0 else null

func sample() -> void:
	if not dev or history.is_empty():
		return
	var sorted: Array[float] = history.duplicate()
	sorted.sort()
	var n: int = ceili(sorted.size() * .01)
	var sum: float = 0.0
	for i: int in n:
		sum += sorted[sorted.size() - 1 - i]
	low = Lib.jsRound(1000 * n / sum)

func loaded(ms: float) -> void:
	stream = ms

func overlayData() -> Dictionary:
	var result: Dictionary = {
		"low": low, "cpu": cpu, "gpu": gpu, "stream": stream,
		"width": get_viewport().get_visible_rect().size.x * scale,
		"history": history, "stalls": stalls, "test": test,
	}
	if not test.is_empty() and test.time >= 5000:
		result.average = 1000 * test.count / test.time
	return result
