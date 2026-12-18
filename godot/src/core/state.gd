class_name FlightState
extends RefCounted

const DEFAULT_KEYS: Array[String] = ["instruments", "body", "windOn", "assist", "level", "damper", "takeoff", "parkAuto", "labels", "freeFuel", "lookFollow", "motion", "speedFov", "vol", "volume", "voices", "invert", "sensitivity", "fov", "autoQuality", "quality", "hudBright", "hudSize", "hudAuto", "brightness", "lightMode", "panelLevel", "guide"]

var instruments: int = 0
var body: bool = true
var windOn: bool = true
var assist: bool = false
var level: bool = false
var damper: bool = false
var takeoff: bool = false
var parkAuto: bool = false
var labels: bool = true
var freeFuel: bool = false
var lookFollow: bool = true
var motion: bool = true
var speedFov: bool = true
var vol: bool = true
var volume: float = 0.72
var voices: bool = true
var invert: bool = false
var sensitivity: float = 1
var fov: float = 72
var autoQuality: bool = false
var quality: int = 2
var hudBright: float = 0.96
var hudSize: float = 140
var hudAuto: bool = true
var brightness: float = 1
var lightMode: int = 1
var panelLevel: float = 0.8
var floodLevel: float = 0.0
var guide: bool = false
var timerStart: Variant = null
var elapsed: float = 0
var mach: float = 0
var sonicAt: float = -9
var sonicReady: bool = true
var wheelSpeed: float = 0
var travel: float = 0
var load: float = 1
var compression: float = 0.043
var springV: float = 0
var headG: float = 0
var headSide: float = 0
var touchSpeed: float = 0
var alpha: float = 0
var slip: float = 0
var flaps: float = 0
var spoiler: float = 0
var yawInput: float = 0
var rollInput: float = 0
var pitchInput: float = 0
var time: float = 0
var airTime: float = 0
var autoClimb: float = 0
var impact: float = 0
var stall: bool = false
var clean: bool = false
var x: float = 0
var z: float = 84
var y: float = 17
var floor: float = 17
var heading: float = 0
var pitch: float = 0
var bank: float = 0
var v: float = 0
var vy: float = 0
var drift: float = 0
var engine: bool = false
var bat: bool = false
var bus: bool = false
var avionics: bool = false
var aux: bool = false
var auxRPM: float = 0
var charge: float = 100
var watts: float = 0
var live: bool = false
var boot: float = 0
var quick: bool = false
var phase: int = 0
var fuelOn: bool = false
var flow: float = 0
var temp: float = 21
var vtol: bool = false
var vectorGoal: int = 0
var hover: bool = false
var settle: float = 0
var lockX: Variant = null
var lockZ: Variant = null
var hold: bool = false
var flap: int = 0
var airbrake: bool = false
var power: float = 0
var rpm: float = 0
var fuel: float = 100
var vector: float = 0
var actuator: float = 0
var door: float = 0
var fan: float = 0
var gear: float = 1
var canopy: float = 1
var ground: bool = true
var brake: bool = true
var down: bool = true
var open: bool = true
var cam: bool = false
var mouse: bool = false
var nav: bool = true
var strobe: bool = false
var landing: bool = false
var hud: bool = true
var display: bool = true
var light: bool = true
var vent: bool = true
var demist: bool = false
var cabinTemp: float = 23
var fog: float = 0
var north: bool = true
var range: float = 4
var pages: Array = [1, 0, 2]
var target: int = 0
var route: Array[Dictionary] = []
var trim: float = 0
var thrust: float = 0
var stickX: float = 0
var stickY: float = 0
var landings: int = 0
var test: float = 0
var ack: String = ""
var guardFuel: bool = false
var guardMax: bool = false
var quickTime: float = 0
var failures: String = "OFF"
var crash: Variant = null
var holdAlt: float = 0.0
var lampTime: float = 0.0
var formation: bool = false
var health: Dictionary = newAirframe()

var velocity64: Vec64 = Vec64.new()
var velocity: Vector3:
	get:
		return velocity64.native()
	set(value):
		velocity64.setComponents(value.x, value.y, value.z)
var rates64: Vec64 = Vec64.new()
var rates: Vector3:
	get:
		return rates64.native()
	set(value):
		rates64.setComponents(value.x, value.y, value.z)
var wind64: Vec64 = Vec64.new()
var wind: Vector3:
	get:
		return wind64.native()
	set(value):
		wind64.setComponents(value.x, value.y, value.z)
var momentum64: Vec64 = Vec64.new()
var momentum: Vector3:
	get:
		return momentum64.native()
	set(value):
		momentum64.setComponents(value.x, value.y, value.z)
var orientation64: Quat64 = Quat64.new()
var orientation: Quaternion:
	get:
		return orientation64.native()
	set(value):
		orientation64.setComponents(value.x, value.y, value.z, value.w)

static func newAirframe() -> Dictionary:
	return {"heat": 0, "engine": 0, "gear": 0, "hyd": 0, "flap": 0, "vector": 0, "bus": 0, "leak": 0, "glass": 0, "faults": {}, "active": [], "history": [], "sequence": 0, "service": 0, "screen": "AIR", "offset": 0}


# Godot's native vectors use single precision in standard builds.
class Vec64:
	var x: float = 0.0
	var y: float = 0.0
	var z: float = 0.0

	func setComponents(a: float, b: float, c: float) -> Vec64:
		x = a
		y = b
		z = c
		return self

	func native() -> Vector3:
		return Vector3(x, y, z)

	func copy(v: Vec64) -> Vec64:
		return setComponents(v.x, v.y, v.z)

	func sub(v: Vec64) -> Vec64:
		return setComponents(x - v.x, y - v.y, z - v.z)

	func length() -> float:
		return sqrt(x * x + y * y + z * z)

	func multiplyScalar(scale: float) -> Vec64:
		return setComponents(x * scale, y * scale, z * scale)

	func normalize() -> Vec64:
		var size: float = length()
		return multiplyScalar(1.0 / size) if size > 0.0 else self

	func addScaledVector(v: Vec64, scale: float) -> Vec64:
		return setComponents(x + v.x * scale, y + v.y * scale, z + v.z * scale)

	func dot(v: Vec64) -> float:
		return x * v.x + y * v.y + z * v.z

	func crossVectors(a: Vec64, b: Vec64) -> Vec64:
		return setComponents(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)

	func applyQuaternion(q: Quat64) -> Vec64:
		var tx: float = 2.0 * (q.y * z - q.z * y)
		var ty: float = 2.0 * (q.z * x - q.x * z)
		var tz: float = 2.0 * (q.x * y - q.y * x)
		return setComponents(x + q.w * tx + q.y * tz - q.z * ty,
			y + q.w * ty + q.z * tx - q.x * tz, z + q.w * tz + q.x * ty - q.y * tx)


class Quat64:
	var x: float = 0.0
	var y: float = 0.0
	var z: float = 0.0
	var w: float = 1.0

	func setComponents(a: float, b: float, c: float, d: float) -> Quat64:
		x = a
		y = b
		z = c
		w = d
		return self

	func native() -> Quaternion:
		return Quaternion(x, y, z, w)

	func copy(q: Quat64) -> Quat64:
		return setComponents(q.x, q.y, q.z, q.w)

	func invert() -> Quat64:
		return setComponents(-x, -y, -z, w)

	func setFromAxisAngle(axis: Vec64, angle: float) -> Quat64:
		var half: float = angle * 0.5
		var scale: float = sin(half)
		return setComponents(axis.x * scale, axis.y * scale, axis.z * scale, cos(half))

	func multiply(q: Quat64) -> Quat64:
		return setComponents(
			x * q.w + w * q.x + y * q.z - z * q.y,
			y * q.w + w * q.y + z * q.x - x * q.z,
			z * q.w + w * q.z + x * q.y - y * q.x,
			w * q.w - x * q.x - y * q.y - z * q.z
		)

	func normalize() -> Quat64:
		var size: float = sqrt(x * x + y * y + z * z + w * w)
		if size == 0:
			return setComponents(0, 0, 0, 1)
		var scale: float = 1.0 / size
		return setComponents(x * scale, y * scale, z * scale, w * scale)
