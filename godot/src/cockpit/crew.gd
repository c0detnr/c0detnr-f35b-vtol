extends Node
# The pilot's own body. The hands rest on the throttle and the stick and go to whatever is operated.

const aliases: Dictionary = {"status": "page:2:7", "angleUp": "vectorDial", "angleDn": "vectorDial", "flapUp": "flap", "flapDn": "flap", "range": "mapScale", "eo:toggle": "page:2:11"}
const gripped: Array[String] = ["vectorDial", "down", "flap", "brake", "open", "fuelOn", "engine"]
const switchKeys: Array[String] = ["hudAuto", "avionics", "aux", "landing", "vent", "demist", "voices", "level", "damper", "takeoff", "open", "bat", "bus", "fuelOn", "brake", "down", "flap", "nav", "strobe", "light", "hud", "north", "assist", "vol", "labels", "airbrake"]

class Limb:
	var side: int
	var upper: int
	var sleeve: int
	var hand: int
	var thigh: int
	var shin: int
	var boot: int
	var fingers: PackedInt32Array = []
	var tips: PackedInt32Array = []
	var k: String
	var kind: String
	var owner: FlightState
	var object: Dictionary
	var start: float = -1
	var duration: float = 1
	var aim: Vector3
	var wrist: Vector3
	var turn: Quaternion
	var redirected: bool
	var from: Vector3
	var fromTurn: Quaternion

var cabin: Node3D
var limbs: Array[Limb] = []
var watch: SubViewport
var minute: int = -1
var chest: int
var s: FlightState:
	get: return Sim.s

func build(owner: Node3D, rows: Array) -> void:
	cabin = owner
	chest = cabin.index.crew_chest
	for row: Dictionary in rows:
		var a: Limb = Limb.new()
		a.side = int(row.side)
		for part: String in ["upper", "sleeve", "hand", "thigh", "shin", "boot"]:
			a.set(part, cabin.index[row[part]])
		for f: Dictionary in row.fingers:
			a.fingers.append(cabin.index[f.f])
			a.tips.append(cabin.index[f.tip])
		limbs.append(a)
	watch = cabin.PanelCanvas.surfaceTexture(self, Vector2i(160, 80), false)
	cabin.watchMaterial.set_shader_parameter(&"watch", watch.get_texture())

func reach(key: String, hit: Variant = null) -> void:
	if cabin == null or s.cam or Sim.pause or Sim.help or not s.body or key == "mouse" or key == "throttle":
		return
	var k: String = aliases.get(key, key.get_slice(":", 1) if key.begins_with("adj:") else key)
	var touch: bool = hit is Dictionary and (hit.get("touch", false) or hit.get("screen", false))
	var object: Dictionary = hit.object if hit is Dictionary and hit.get("object") is Dictionary else cabin.find(k)
	var target: Vector3
	if touch or (object.is_empty() and k.begins_with("page:")):
		object = {"screen": true}
		if touch:
			target = cabin.global_transform.affine_inverse() * (hit.point as Vector3)
		else:
			var i: int = k.get_slice(":", 1).to_int()
			for z: Dictionary in cabin.panel.zones[i] if i < 3 else []:
				if z.k == k:
					target = cabin.screenPlane.transform * Vector3(((i * 512 + z.x + z.w * .5) / 1536 - .5) * .773, (.5 - (z.y + z.h * .5) / 568) * .284, 0)
					break
			if target == Vector3.ZERO:
				return
	elif not object.is_empty():
		target = cabin.poseOf(object).origin
	else:
		return
	var a: Limb = limbs[int(target.x > 0)]
	var since: float = s.time - a.start
	var mine: bool = a.owner == s
	var repeat: bool = a.k == k and mine and since < a.duration * .7
	# Start a redirected reach from the current pose, avoiding a snap to the grip.
	if not repeat:
		a.redirected = mine and since < a.duration
		a.from = a.wrist
		a.fromTurn = a.turn
		a.start = s.time
	a.object = object
	a.owner = s
	a.aim = target
	a.kind = "grip" if k in gripped else "twist" if Game.knobs.has(k) else "flick" if k in switchKeys else "tap"
	if repeat:
		a.start = maxf(a.start, s.time - .45 * a.duration)
	a.k = k
	a.duration = .69 if a.kind == "grip" else .39 if a.kind == "tap" else .49

func bone(part: int, a: Vector3, b: Vector3) -> void:
	var along: Vector3 = b - a
	var length: float = along.length()
	var basis: Basis = Basis(Quaternion(Vector3.UP, along / length))
	basis.y *= length
	cabin.setPose(part, Transform3D(basis, a))

func pose() -> void:
	cabin.meshes.crew.visible = s.body
	cabin.meshes.watch.visible = s.body
	if not s.body:
		return
	var clock: int = floori(Weather.hour * 60)
	if clock != minute:
		minute = clock
		drawWatch()
	var x: float = clampf(Game.actualX / 2.25, -1, 1)
	var body: Transform3D = Transform3D(Basis.from_euler(Vector3(-.05 - .09 * clampf(-Game.actualY, 0, 1), -.29 * x, 0), EULER_ORDER_XYZ),
		Vector3(0, -.389 + .003 * sin(s.time * 2.1) - .002 * clampf(s.load - 1, 0, 4), .083))
	cabin.setPose(chest, body)
	for a: Limb in limbs:
		var side: int = a.side
		var left: bool = side < 0
		var yaw: float = side * s.yawInput
		var knee: Vector3 = Vector3(side * .181, -.633 + .009 * yaw, -.276 - .021 * yaw)
		var foot: Vector3 = Vector3(.247 * side, -.904, -.539 - .047 * yaw)
		bone(a.thigh, Vector3(side * .142, -.619, .072), knee)
		bone(a.shin, knee, foot)
		cabin.setPose(a.boot, Transform3D(Basis(Vector3.RIGHT, -.44), foot))
		var shoulder: Vector3 = body * Vector3(.236 * side, .193, 0)
		var grip: Transform3D = cabin.poses[cabin.index.Throttle if left else cabin.index.Stick]
		var wrist: Vector3 = grip * (Vector3(.014, .222, .055) if left else Vector3(.036, .113, .028))
		var turn: Quaternion = grip.basis.get_rotation_quaternion() * Basis.from_euler(Vector3(-.12, .09, -.16) if left else Vector3(.04, .61, 1.37), EULER_ORDER_XYZ).get_rotation_quaternion()
		var t: float = (s.time - a.start) / a.duration if a.owner == s else 2.0
		if a.owner == s and not a.object.is_empty() and Game.drag == a.k and t > .49:
			a.start = s.time - a.duration * .49
			t = .49
		var weight: float = Lib.smooth(Lib.clamp01(minf(t / .43, (1 - t) / .4)))
		if weight > 0:
			if a.redirected and t < .43:
				wrist = a.from
				turn = a.fromTurn
			var target: Transform3D = cabin.poseOf(a.object)
			if not a.object.has("screen"):
				a.aim = target.origin
			var facing: Quaternion = target.basis.get_rotation_quaternion()
			if a.kind == "twist":
				facing *= Quaternion(Vector3.BACK, (t - .4) * 1.3)
			var depth: float = .088 if a.kind == "grip" else .141 if a.kind == "tap" else .119
			wrist = wrist.lerp(a.aim + facing * Vector3(side * .029, .034 if a.kind == "grip" else .003, depth), weight)
			wrist.y += sin(PI * weight) * .045
			turn = turn.slerp(facing, weight)
		# Solve two segments in the shoulder/wrist plane, elbows out and down.
		var along: Vector3 = wrist - shoulder
		# Let the shoulder advance before limiting the hand to the reach envelope.
		var extension: float = clampf(along.length() - .704, 0, .2)
		along = along.normalized()
		var socket: Vector3 = shoulder
		shoulder += along * extension
		var length: float = clampf(shoulder.distance_to(wrist), .119, .704)
		wrist = shoulder + along * length
		var pole: Vector3 = Vector3(.15 * side, -1, .61)
		pole = (pole - along * pole.dot(along)).normalized()
		var joint: Vector3 = shoulder.lerp(wrist, .5) + pole * sqrt(maxf(.001, .355 * .355 - length * length * .25))
		# In the web the upper arm leaves the body here, and its open end shows.
		bone(a.upper, socket, joint)
		bone(a.sleeve, joint, wrist)
		a.wrist = wrist
		a.turn = turn
		cabin.setPose(a.hand, Transform3D(Basis(turn), wrist))
		for j: int in 4:
			var stretch: bool = j == 0 and a.kind != "grip"
			var curl: float = lerpf(.49 if left else .82, .05 if stretch else .83 if a.kind == "grip" else 1.15, weight)
			var length2: float = [.069, .073, .066, .054][j]
			cabin.place(a.fingers[j], Transform3D(Basis(Vector3.RIGHT, -curl), Vector3(side * (j - 1.5) * .022, .003, -.068)))
			cabin.place(a.tips[j], Transform3D(Basis(Vector3.RIGHT, -(lerpf(.96, .05, weight) if stretch else 1.01)), Vector3(0, 0, -length2 * .54)))
	cabin.watchMaterial.set_shader_parameter(&"pose", Projection(cabin.poses[limbs[0].sleeve]))

func drawWatch() -> void:
	var c: Canvas2D = cabin.PanelCanvas.beginCanvas(watch.get_child(0))
	c.fillStyle = "#121c1a"
	c.fillRect(0, 0, 160, 80)
	c.font = "bold 48px monospace"
	c.fillStyle = "#a5ebc3"
	c.textAlign = "center"
	c.fillText(Lib.stamp(minute), 80, 57)
	watch.render_target_update_mode = SubViewport.UPDATE_ONCE
