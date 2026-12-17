extends Node3D
# Sun, sky, ambient light, air and image settings for the whole scene. Also the shared shader values.

const skyStep: float = 2.0

var environment: Environment = Environment.new()
var sun: DirectionalLight3D = DirectionalLight3D.new()
var skyMaterial: ShaderMaterial = ShaderMaterial.new()
var haze: float = 0.0
var reach: float = 46000.0
var _skyKey: String = ""
var _skyTime: float = -INF
var _quality: Vector2i = Vector2i(-1, -1)

func _ready() -> void:
	skyMaterial.shader = preload("sky.gdshader")
	skyMaterial.set_shader_parameter(&"noise_map", preload("res://assets/textures/noise.png"))
	var sky: Sky = Sky.new()
	sky.sky_material = skyMaterial
	sky.radiance_size = Sky.RADIANCE_SIZE_64
	sky.process_mode = Sky.PROCESS_MODE_INCREMENTAL
	environment.background_mode = Environment.BG_SKY
	environment.sky = sky
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_sky_contribution = 0
	environment.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	environment.tonemap_mode = Environment.TONE_MAPPER_ACES
	environment.tonemap_exposure = .8
	environment.tonemap_white = 1
	environment.glow_normalized = false
	environment.glow_blend_mode = Environment.GLOW_BLEND_MODE_SCREEN
	environment.glow_intensity = .55
	environment.glow_strength = .9
	environment.glow_bloom = 0
	environment.glow_hdr_threshold = 1.15
	environment.glow_hdr_scale = 1.2
	environment.glow_hdr_luminance_cap = 9
	for level: int in 7:
		environment.set_glow_level(level, [0, .6, 1.0, .7, .35, 0, 0][level])
	environment.fog_enabled = true
	environment.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	environment.fog_sky_affect = 0
	var holder: WorldEnvironment = WorldEnvironment.new()
	holder.environment = environment
	add_child(holder)
	sun.light_angular_distance = 0
	sun.shadow_bias = .04
	sun.shadow_normal_bias = 1.4
	sun.directional_shadow_fade_start = .85
	sun.sky_mode = DirectionalLight3D.SKY_MODE_LIGHT_ONLY
	add_child(sun)
	update(0)

func _applyQuality() -> void:
	var quality: int = Sim.s.quality
	var next: Vector2i = Vector2i(quality, int(Perf.shadows))
	if next == _quality:
		return
	_quality = next
	var view: Viewport = get_viewport()
	# Multisampling costs over 5 ms a frame on a shared-memory GPU, so only HIGH pays for it.
	view.msaa_3d = Viewport.MSAA_2X if quality == 2 else Viewport.MSAA_DISABLED
	view.screen_space_aa = [Viewport.SCREEN_SPACE_AA_FXAA, Viewport.SCREEN_SPACE_AA_SMAA, Viewport.SCREEN_SPACE_AA_FXAA][quality]
	environment.glow_enabled = quality > 0
	sun.shadow_enabled = Perf.shadows
	RenderingServer.directional_shadow_atlas_set_size(4096 if quality == 2 else 2048, true)
	RenderingServer.directional_soft_shadow_filter_set_quality(
		RenderingServer.SHADOW_QUALITY_SOFT_LOW if quality == 2 else RenderingServer.SHADOW_QUALITY_SOFT_VERY_LOW)
	# The first split is for the aircraft itself, the others for the ship, the streets and the hills.
	if quality == 2:
		sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
		sun.directional_shadow_max_distance = 3600
		sun.directional_shadow_split_1 = .011
		sun.directional_shadow_split_2 = .075
		sun.directional_shadow_split_3 = .32
	else:
		sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
		sun.directional_shadow_max_distance = 1500
		sun.directional_shadow_split_1 = .03
	sun.directional_shadow_blend_splits = false

func _vector(c: Color) -> Vector3:
	return Vector3(c.r, c.g, c.b)

func update(_dt: float) -> void:
	_applyQuality()
	var dark: float = Weather.dark
	var wet: float = Weather.wet
	var ambient: Color = Weather.ambient * (Weather.fill / PI * .98 * lerpf(1, .40, dark) * (1 - .15 * wet))
	# A low sun leaves the ground to the light of the blue sky above it.
	var low: float = (1 - smoothstep(.1, .6, Weather.sunDir.y)) * (1 - dark)
	ambient = ambient.lerp(Weather.sky.srgb_to_linear() * 1.9, .45 * low) * (1 + .7 * low)
	environment.tonemap_exposure = lerpf(.8, 1.35, dark)
	RenderingServer.global_shader_parameter_set(&"sun_vector", Weather.sunDir)
	RenderingServer.global_shader_parameter_set(&"sky_tint", _vector(Weather.tint))
	RenderingServer.global_shader_parameter_set(&"sky_zenith", _vector(Weather.sky))
	RenderingServer.global_shader_parameter_set(&"sky_horizon", _vector(Weather.horizon))
	RenderingServer.global_shader_parameter_set(&"sky_cloud", _vector(Weather.cloud))
	RenderingServer.global_shader_parameter_set(&"sky_sea", _vector(Weather.sea))
	RenderingServer.global_shader_parameter_set(&"sky_ambient", _vector(ambient))
	RenderingServer.global_shader_parameter_set(&"sky_state", Vector4(dark, wet, haze, fmod(Sim.s.time, 65536)))
	RenderingServer.global_shader_parameter_set(&"air_reach", reach)
	RenderingServer.global_shader_parameter_set(&"detail_level", float(Sim.s.quality) if Perf.shaderBudget < 3 else 0.0)
	var up: Vector3 = Vector3.UP if absf(Weather.sunDir.y) < .99 else Vector3.RIGHT
	sun.basis = Basis.looking_at(-Weather.sunDir, up)
	sun.light_color = Weather.light.linear_to_srgb()
	sun.light_energy = Weather.power / PI * 1.28 * lerpf(1, .16, dark)
	environment.ambient_light_color = ambient.linear_to_srgb()
	environment.ambient_light_energy = 1
	environment.fog_light_color = Weather.horizon
	environment.fog_density = 1.9 / reach + haze * .001
	var key: String = "%.2f/%.2f/%.2f/%.2f/%.2f" % [Weather.hour if Weather.mode == "AUTO" else 0.0, dark, wet, Weather.sunDir.y, Weather.sunDir.x]
	if key != _skyKey and absf(Sim.s.time - _skyTime) > skyStep or _skyTime == -INF:
		_skyKey = key
		_skyTime = Sim.s.time
		skyMaterial.set_shader_parameter(&"stamp", Sim.s.time)
