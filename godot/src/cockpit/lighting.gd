extends RefCounted
# Light in the cabin: its own sun with a tight shadow map, the sky, the flood lamp, the glow of the screens and the rain.

const deckColours: Array[Color] = [Color.BLACK, Color(.7529, .8632, 1), Color(.1878, 1, .4125), Color(1, .0666, .0409)]

var cabin: Node3D
var sun: DirectionalLight3D = DirectionalLight3D.new()
var ink: Vector3
var s: FlightState:
	get: return Sim.s

func _init(owner: Node3D) -> void:
	cabin = owner
	sun.name = "cabinSun"
	sun.light_cull_mask = cabin.cabinLayer
	sun.shadow_caster_mask = cabin.cabinLayer
	sun.sky_mode = DirectionalLight3D.SKY_MODE_LIGHT_ONLY
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 1.9
	sun.directional_shadow_fade_start = 1
	sun.directional_shadow_pancake_size = 1
	sun.shadow_bias = .012
	sun.shadow_normal_bias = .6
	sun.shadow_blur = 1.2
	sun.top_level = true
	cabin.add_child(sun)

static func linear(c: Color) -> Vector3:
	c = c.srgb_to_linear()
	return Vector3(c.r, c.g, c.b)

static func plain(c: Color) -> Vector3:
	return Vector3(c.r, c.g, c.b)

func update(dt: float) -> void:
	var night: float = Weather.dark
	var wet: float = Weather.wet
	var lit: bool = s.live and s.light and s.lightMode != 0
	var turn: Basis = cabin.global_basis.orthonormalized()
	var up: Vector3 = Vector3.UP * turn
	var direct: Vector3 = plain(Weather.light) * (Weather.power * .85 / PI)
	sun.visible = cabin.is_visible_in_tree()
	sun.global_basis = Basis.looking_at(-Weather.sunDir, Vector3.UP if absf(Weather.sunDir.y) < .99 else Vector3.RIGHT)
	sun.light_color = Weather.light.linear_to_srgb()
	sun.light_energy = Weather.power * .85 / PI
	sun.shadow_enabled = s.quality > 0
	# The canopy shows sky in level flight and the ground when the aircraft is on its back.
	var mirror: float = .31 - .22 * night
	var sky: Vector3 = linear(Weather.sky) * mirror
	var horizon: Vector3 = linear(Weather.horizon) * mirror
	var ground: Vector3 = (linear(Weather.sea) * .5 + horizon * .22)
	var over: float = .5 + .5 * up.y
	var fill: float = (2.2 - 1.94 * night) / PI
	var ambient: Vector3 = plain(Weather.ambient)
	ambient = ambient.lerp(Vector3.ONE * ambient.dot(Vector3(.2126, .7152, .0722)), .7)
	var open: Vector3 = (ground * 2).lerp(ambient * fill + (sky + horizon) * .5, .35 + .65 * over)
	var m: ShaderMaterial = cabin.cabinMaterial
	m.set_shader_parameter(&"above", open)
	m.set_shader_parameter(&"below", Vector3(.23, .25, .28) * fill * lerpf(1, .4, night) + ground * .3)
	var tint: Vector3 = plain(deckColours[s.lightMode])
	var flood: float = s.floodLevel * (.8 + .45 * night) / PI if lit else 0.0
	m.set_shader_parameter(&"flood", tint * flood)
	var glow: float = s.brightness * Lib.clamp01(s.boot / 2) * (.16 + .84 * night) * .42 if s.live and s.avionics and s.display and s.boot > 0 else 0.0
	m.set_shader_parameter(&"panes", Vector3(0.0 if s.health.bus >= .45 else glow, glow, glow))
	m.set_shader_parameter(&"pane_tint", Vector3(.16, .55, .72))
	m.set_shader_parameter(&"fine", float(s.quality > 0))
	ink = Vector3.ONE * (.85 - .76 * night)
	if lit:
		ink = ink.lerp(tint, .88) * (.25 + .85 * s.panelLevel)
	cabin.inkMaterial.set_shader_parameter(&"ink", ink)
	cabin.screensMaterial.set_shader_parameter(&"ink", ink)
	m.set_shader_parameter(&"pointer", ink)
	for glass: ShaderMaterial in [cabin.plexi, cabin.gaugeGlass, cabin.hud.coat]:
		glass.set_shader_parameter(&"light", open + direct * .35)
	cabin.plexi.set_shader_parameter(&"tint", Vector4(.5, .69, .71, .02 + s.fog))
	cabin.plexi.set_shader_parameter(&"glare", glow * .9 * smoothstep(.2, .8, night))
	var sunward: Vector3 = Weather.sunDir * turn
	RenderingServer.global_shader_parameter_set(&"cabin_frame", Projection(Vector4(up.x, up.y, up.z, 0),
		Vector4(sunward.x, sunward.y, sunward.z, 0), Vector4(cabin.eye.x, cabin.eye.y, cabin.eye.z, 1), Vector4(night, wet, s.quality, fmod(s.time, 4096))))
	RenderingServer.global_shader_parameter_set(&"cabin_sun", direct)
	RenderingServer.global_shader_parameter_set(&"cabin_sky", sky)
	RenderingServer.global_shader_parameter_set(&"cabin_horizon", horizon)
	RenderingServer.global_shader_parameter_set(&"cabin_ground", ground * .5)
	var water: MeshInstance3D = cabin.meshes.canopyWater
	water.visible = wet > 0 and Cfg.value("windshieldDrops")
	if water.visible:
		var speed: float = Lib.clamp01(s.v / 125)
		cabin.drip += Vector2(dt * .037 * sin(s.bank), dt * (.49 * speed - .017 * cos(s.bank)))
		cabin.rain.set_shader_parameter(&"speed", speed)
		cabin.rain.set_shader_parameter(&"drip", cabin.drip)
