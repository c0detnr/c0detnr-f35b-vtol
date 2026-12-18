extends "res://tests/parity_test.gd"
# The cabin against the web version's VX35: golden/cockpit.json comes from tools/golden_cockpit.cjs.
# Then every control through real mouse events in the main scene, against the same clicks in golden/parity.json.

var worst: Dictionary[String, float] = {}
var cabin: Node3D
var trackSeen: int = 0

func near(group: String, message: String, got: float, want: float, limit: float) -> void:
	worst[group] = maxf(worst.get(group, 0.0), absf(got - want))
	check(absf(got - want) <= limit, "%s: %s is %f, not %f" % [group, message, got, want])

# Column by column, three numbers each.
func matches(group: String, message: String, t: Transform3D, want: Array, limit: float) -> void:
	var off: float = 0
	for i: int in want.size():
		var column: Vector3 = t.origin if i >= 9 else t.basis[i / 3]
		off = maxf(off, absf(column[i % 3] - want[i]))
	worst[group] = maxf(worst.get(group, 0.0), off)
	check(off <= limit, "%s: %s is off by %f" % [group, message, off])

func apply(values: Dictionary) -> void:
	for k: String in values:
		var v: Variant = values[k]
		if v is Array:
			(s.get(k) as Array).assign(v)
		else:
			s.set(k, v)

func settle(values: Dictionary) -> void:
	apply(values)
	for i: int in 20:
		cabin.update(5)

func vec(v: Array) -> Vector3:
	return Vector3(v[0], v[1], v[2])

func checkParts(group: String, parts: Dictionary) -> void:
	for key: String in parts:
		check(cabin.index.has(key), group + ": no part " + key)
		if key.ends_with("_upper"):
			# Unlike the web, a far reach does not pull the upper arm off the body. The elbow is the same.
			var arm: Transform3D = cabin.poses[cabin.index[key]]
			var shoulder: Vector3 = cabin.poses[cabin.index.crew_chest] * Vector3(.236 if key.contains("_R_") else -.236, .193, 0)
			near(group, key + " elbow", (arm.origin + arm.basis.y).distance_to(vec(parts[key].slice(9)) + vec(parts[key].slice(3, 6))), 0, .0002)
			near(group, key + " shoulder", arm.origin.distance_to(shoulder), 0, .0002)
		elif cabin.index.has(key):
			matches(group, key, cabin.poses[cabin.index[key]], parts[key], .0002)

func checkColour(message: String, got: Vector4, hex: float) -> void:
	var want: Color = Color.hex((int(hex) << 8) | 255).srgb_to_linear()
	check(absf(got.x - want.r) + absf(got.y - want.g) + absf(got.z - want.b) < .001, "%s is %s, not %s" % [message, got, want])

func run() -> void:
	await process_frame
	await setup()
	cabin = game.cockpit
	againstWeb()
	click_cases()
	covers()
	wheel_cases()
	close_looks()
	cold_start()
	await main.stopAudio()
	main.queue_free()
	await process_frame
	print("largest differences: ", worst)
	print("cockpit_test: %d checks, %d failures" % [checks, failures])
	quit(1 if failures else 0)

func againstWeb() -> void:
	var golden: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://tests/golden/cockpit.json"))
	reset("deck")
	# The camera of the scene would decide where the pilot's eye is.
	game.camera.current = false
	var wanted: Array = golden.clickable
	var own: Array = cabin.clickable.filter(func(o: Dictionary) -> bool: return not o.has("focusOnly"))
	check(own.size() == wanted.size(), "%d click targets, not %d" % [own.size(), wanted.size()])
	for row: Dictionary in wanted:
		check(own.any(func(o: Dictionary) -> bool:
			return o.has("screen") if row.k == null else o.k == row.k and o.label == row.label and cabin.poseOf(o).origin.distance_to(vec(row.at.slice(9))) < .1),
			"no click target like %s %s" % [row.k, row.label])

	for i: int in golden.states.size():
		var row: Dictionary = golden.states[i]
		settle(row.state)
		checkParts("state %d" % i, row.parts)
		for key: String in row.glow:
			# Unlike the web, this key also shows that its page is open.
			if key == "Key_stores": continue
			checkColour("glow of %s in state %d" % [key, i], cabin.deck.glows[cabin.index[key]], row.glow[key])
		for j: int in cabin.deck.lampNames.size():
			var key: String = cabin.deck.lampNames[j]
			if key == "gear":
				checkColour("gear lamp in state %d" % i, cabin.deck.lamps[j], row.gearLamp)
			else:
				# The web lights every lamp with the power. Here a lamp also tells whether its switch is on.
				var on: bool = row.lamps == 1 or row.state.live and (key in ["logo", "near"] or cabin.deck.active(key))
				near("lamps", "%s in state %d" % [key, i], cabin.deck.lamps[j].y / cabin.deck.greenLamp.g, row.lamps if on else .045, .0001)

	# Here a key goes down when the finger arrives, and the hand with it. In the web it goes down at once.
	var travel: Dictionary = {}
	for o: RefCounted in cabin.deck.controls:
		if o.push:
			travel[o] = o.moves.duplicate()
			o.moves.clear()
	for i: int in golden.presses.size():
		var row: Dictionary = golden.presses[i]
		apply(golden.states[0].state)
		settle({"time": 200 + i * 9, "live": true, "bat": true, "bus": true, "avionics": true, "display": true})
		cabin.panel.renderPanels()
		var begin: float = s.time
		cabin.crewRig.reach(row.k)
		for arm: Dictionary in row.arms:
			s.time = begin + arm.dt
			cabin.update(.1)
			checkParts("press " + row.k, arm.crew)

	for o: RefCounted in travel:
		o.moves.assign(travel[o])

	for i: int in golden.optics.size():
		var row: Dictionary = golden.optics[i]
		apply(row.state)
		var q: Array = row.orientation
		s.orientation = Quaternion(q[0], q[1], q[2], q[3])
		s.velocity = vec(row.velocity)
		game.eye = vec(row.eye)
		cabin.update(0)
		var canvas: Node = cabin.hud.canvas
		near("HUD", "angle %d" % i, canvas.angle, row.angle, .001)
		near("HUD", "power %d" % i, canvas.power, row.power, .0001)
		matches("HUD", "frame %d" % i, cabin.poses[cabin.index.HUD], row.frame, .0001)
		matches("HUD level", str(i), Transform3D(canvas.level, Vector3.ZERO), row.level, .0001)
		hudDirections(canvas, i)
	check(trackSeen > 3, "only %d flight paths in view" % trackSeen)
	displayDepth()

	settle(golden.pickState)
	cabin.panel.renderPanels()
	var rays: int = 0
	var missed: int = 0
	for row: Dictionary in golden.picks:
		var q: Array = row.quaternion
		game.eye = vec(row.eye)
		cabin.update(0)
		var head: Transform3D = cabin.global_transform * Transform3D(Basis(Quaternion(q[0], q[1], q[2], q[3])), vec(row.eye))
		var up: float = tan(deg_to_rad(row.fov) / 2)
		for i: int in row.hits.size():
			var x: float = ((i % 46 + .5) / 46 * 2 - 1) * up * 16 / 9
			var y: float = (1 - (i / 46 + .5) / 26 * 2) * up
			var hit: Dictionary = cabin.pick(head.origin, (head.basis * Vector3(x, y, -1)).normalized())
			var k: String = hit.get("k", "")
			# game.pick3D() is what keeps a covered key out of reach.
			if k == "refuel": k = ""
			var want: PackedStringArray = (row.hits[i] as String).split("|")
			# Ships are drawn on the deep layer, which the flat display of the web does not have.
			if k.begins_with("ship:") or want[0].begins_with("ship:"): continue
			rays += 1
			var good: bool = k == want[0] and hit.get("panel", -1) == (int(want[1]) if want.size() > 1 else -1)
			if good and want.size() > 2: good = absf(hit.ratio - float(want[2])) < .01
			if not good:
				missed += 1
				printerr("pick, view %d, %d %d: %s %s, not %s" % [row.view, i % 46, i / 46, k, hit.get("ratio", ""), row.hits[i]])
	check(missed == 0, "%d of %d rays hit something else" % [missed, rays])
	game.eye = Vector3.ZERO
	game.camera.current = true

# What the shader shows in the direction `far / angle` from the eye, wherever the eye is.
func hudDirections(canvas: Node, i: int) -> void:
	var path: Vector3 = s.orientation.inverse() * s.velocity
	var want: Vector2 = Vector2(path.x, path.y) / maxf(1, -path.z) * canvas.angle
	if -path.z > 35 and absf(want.x) < 127 and want.y - canvas.centre > -122 and want.y - canvas.centre < 88:
		near("HUD directions", "flight path %d" % i, canvas.marker.distance_to(want), 0, .01)
		trackSeen += 1
	for dir: Vector3 in [Vector3(0, 0, -1), Vector3(.2, .1, -1), Vector3(-.2, -.1, -1)]:
		near("HUD directions", "horizon %d" % i, (canvas.level * dir.normalized()).y, (s.orientation * dir.normalized()).y, .00001)
	# The digits of speed and altitude stay on the glass while the head moves up to 3 cm.
	var scale: float = s.hudSize / 100.0
	for side: float in [-1, 1]:
		for move: Vector2 in [Vector2(.03, 0), Vector2(-.03, 0), Vector2(0, .03), Vector2(0, -.03)]:
			var at: Vector2 = Vector2(side * 335, canvas.centre) / canvas.angle * canvas.depth + move
			check(absf(at.x) < .251 * scale and absf(at.y - canvas.rootHeight) < .1 * scale, "the digits leave the glass at size %d" % s.hudSize)

# The web display is flat, so the geometry itself is the reference: a layer mfdDepth behind the glass, lined up at the rest eye.
func displayDepth() -> void:
	var panel: Node = cabin.panel
	var rest: Vector3 = cabin.screenPlane.transform.affine_inverse() * Vector3.ZERO
	for move: Vector3 in [Vector3.ZERO, Vector3(.02, 0, 0), Vector3(0, -.02, 0), Vector3(-.015, .01, .02)]:
		panel.updateDisplays(rest + move, rest, 0)
		for i: int in 3:
			for at: Vector2 in [Vector2(60, 500), Vector2(256, 284), Vector2(470, 90)]:
				var spot: Vector3 = Vector3(((i * 512 + at.x) / 1536 - .5) * .773, (.5 - at.y / 568) * .284, 0)
				var seen: Vector3 = spot + (spot - rest - move) * panel.mfdDepth / (rest + move).z
				var lined: Vector3 = spot + (spot - rest) * panel.mfdDepth / rest.z
				var want: Vector2 = at + Vector2(seen.x - lined.x, lined.y - seen.y) * 1536 / .773
				near("display depth", "pane %d at %s" % [i, move], panel.deepPixel(i, at.x, at.y).distance_to(want), 0, 1)

# A point on the screen where the pointer is over this very target, not over its twin with the same command.
func point_of(entry: Dictionary, views: Array = [1, 2, 3, 4, 8, 9, 0]) -> Vector2:
	for view: int in views:
		if view >= 0:
			game.viewPreset(view)
			game.lastView = -1
		game.render3d(1)
		var at: Vector2 = game.camera.unproject_position(cabin.to_global(cabin.poseOf(entry).origin))
		for r: int in 5:
			for dir: Vector2 in [Vector2.ZERO, Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT,
					Vector2(-1, -1), Vector2(-1, 1), Vector2(1, -1), Vector2.ONE]:
				var p: Vector2 = at + dir * r * 4
				if root.get_visible_rect().has_point(p) and is_same(game.pick(p.x, p.y).get("object"), entry):
					return p
	return Vector2.INF

func controls() -> Array:
	return cabin.clickable.filter(func(o: Dictionary) -> bool: return o.k != "" if o.has("k") else false)

func click_cases() -> void:
	var rows: Dictionary = {}
	for row: Dictionary in golden.physical:
		rows[row.k] = row
	var parts: Dictionary = {}
	for o: RefCounted in cabin.deck.controls:
		parts[o.k] = parts.get(o.k, []) + [o]
	for entry: Dictionary in controls():
		var k: String = entry.k
		check(rows.has(k), "the web has a click for " + k)
		if not rows.has(k):
			continue
		var row: Dictionary = rows[k]
		reset(row.start, "controls")
		var at: Vector2 = point_of(entry)
		check(at.is_finite(), "the pointer reaches %s (%s)" % [k, entry.label])
		if not at.is_finite():
			continue
		mouse_motion(at, Vector2.ZERO, 0 as MouseButtonMask)
		game.overlay.draw()
		check(game.overlay.hovered == k, k + " has hover feedback")
		click(at, k)
		expect(controlState(row), "click on " + k)
		expect_sound(row.sounds, "click on " + k)
		# What moves has arrived where the new state wants it.
		s.time += 2
		game.pressEnd = 0
		for i: int in 20:
			cabin.update(1)
		for o: RefCounted in parts.get(k, []):
			if not o.push and not o.moves.is_empty():
				check(absf(o.share - cabin.deck.shareOf(k)) < .001, "%s stands at %f, not %f" % [k, o.share, cabin.deck.shareOf(k)])
		for row2: Dictionary in golden.physical:
			if row2.k == k:
				row2.clicked = true
	for row: Dictionary in golden.physical:
		check(row.has("clicked"), "no click target for " + row.k)

func covers() -> void:
	for row: Array in [["full", "guardMax"], ["refuel", "guardFuel"]]:
		reset("deck")
		s.fuel = 40
		var key: Dictionary = cabin.find(row[0])
		check(not point_of(key).is_finite(), "the closed cover protects " + row[0])
		var at: Vector2 = point_of(cabin.find(row[1]))
		check(at.is_finite(), "the pointer reaches the cover " + row[1])
		click(at)
		check(s.get(row[1]), "a click opens " + row[1])
		for i: int in 20:
			cabin.update(1)
		check(point_of(key).is_finite(), "the open cover frees " + row[0])
		at = point_of(cabin.find(row[1]))
		click(at)
		check(not s.get(row[1]), "a click closes " + row[1])

func wheel_cases() -> void:
	for k: String in ["mapScale", "lightMode", "panelLevel", "floodLevel", "hudBright", "brightness", "volume", "vectorDial", "flap", "throttle"]:
		reset("road")
		# Leave room for three downward wheel steps on the initially dark dial.
		s.floodLevel = 0.5
		s.vtol = true
		s.vectorGoal = 45
		s.flap = 1
		var at: Vector2 = point_of(cabin.find(k))
		check(at.is_finite(), "the pointer reaches the dial " + k)
		var before: float = cabin.deck.shareOf(k)
		for button: MouseButton in [MOUSE_BUTTON_WHEEL_DOWN, MOUSE_BUTTON_WHEEL_UP]:
			for i: int in 3:
				mouse_button(at, button, true)
			var now: float = cabin.deck.shareOf(k)
			check(absf(now - before) > .001, "wheel %d turns %s" % [button, k])
			before = now

# A middle click shows the panel of a control up close, with the control on the screen and within reach.
func close_looks() -> void:
	for entry: Dictionary in controls():
		reset("road", "controls")
		var at: Vector2 = point_of(entry)
		if not at.is_finite():
			continue
		mouse_button(at, MOUSE_BUTTON_MIDDLE, true)
		mouse_button(at, MOUSE_BUTTON_MIDDLE, false)
		check(game.reading != null, "a middle click on %s takes a closer look" % entry.k)
		check(point_of(entry, [-1]).is_finite(), "%s is within reach up close" % entry.k)
		check(game.focusEye.y > -.5 or game.focusEye.z < -.2, "the closer look at %s is not from inside the seat" % entry.k)
		game.closeFocus()

# From a dark aircraft to a running engine, with nothing but clicks on the cockpit.
func cold_start() -> void:
	reset("deck")
	check(not s.engine and not s.bat and s.open, "a cold aircraft")
	var clicked: Array[String] = []
	for i: int in 2400:
		var k: String = sim.step()[0]
		if k != "":
			if clicked.has(k):
				check(false, "the guide asks for %s again" % k)
				break
			clicked.append(k)
			var at: Vector2 = point_of(cabin.find(k))
			check(at.is_finite(), "the pointer reaches " + k)
			click(at)
			check(not s.get(k) if k in ["open", "brake"] else s.get(k), "a click moves " + k)
			if k == "brake":
				break
		main.advanceClock(.05)
		cabin.update(.05)
	print("cold start: ", ", ".join(clicked), " in %.0f s" % s.time)
	check(clicked.size() == 8 and s.engine and s.rpm >= .97, "the engine runs after " + ", ".join(clicked))
	check(sim.engineSpeed() > .5 and absf(cabin.deck.needles[3].angle + 2.3 + 4.825 * sim.engineSpeed()) < .1, "the RPM needle shows it")
