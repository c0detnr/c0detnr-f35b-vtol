shader_type spatial;
render_mode unshaded, cull_front, depth_draw_never, depth_test_disabled, shadows_disabled, fog_disabled;
#include "air.gdshaderinc"

// Each puff is an ellipsoid with noise carved out of it. A few samples along the chord give it soft volume.
uniform sampler3D cloud_map : repeat_enable, filter_linear;
uniform sampler2D depth_map : hint_depth_texture, filter_nearest, repeat_disable;
uniform int steps = 5;
varying vec3 pos;
varying flat vec3 centre;
varying flat vec3 radii;
varying flat vec4 ink;
varying flat float seed;

void vertex() {
	centre = MODEL_MATRIX[3].xyz;
	radii = vec3(MODEL_MATRIX[0].x, MODEL_MATRIX[1].y, MODEL_MATRIX[2].z) * 1.18;
	ink = COLOR;
	seed = INSTANCE_CUSTOM.x;
	pos = centre + VERTEX * 2. * radii;
	POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(pos, 1.);
}

void fragment() {
	vec3 ray = normalize(pos - CAMERA_POSITION_WORLD);
	vec3 o = (CAMERA_POSITION_WORLD - centre) / radii, v = ray / radii;
	float a = dot(v, v), b = dot(o, v), c = dot(o, o) - 1., q = b * b - a * c;
	if (q <= 0.) discard;
	q = sqrt(q);
	float t0 = max(0., (-b - q) / a), t1 = (-b + q) / a;
	float z = texture(depth_map, SCREEN_UV).r;
	vec4 hit = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2. - 1., z, 1.);
	if (z > 1e-8) t1 = min(t1, length(hit.xyz / hit.w));
	if (t1 <= t0) discard;
	float size = min(radii.x, radii.y), span = (t1 - t0) / float(steps);
	float jitter = .5 + .4 * (fract(52.982 * fract(dot(FRAGCOORD.xy, vec2(.06711, .005837)))) - .5);
	float clear = 1., glow = 0.;
	vec3 scale = vec3(.62) / vec3(radii.x, radii.y * 1.5, radii.z);
	for (int i = 0; i < steps; i++) {
		vec3 p = CAMERA_POSITION_WORLD + ray * (t0 + (float(i) + jitter) * span) - centre;
		vec3 e = p / radii;
		float shell = 1. - dot(e, e);
		vec3 uv = p * scale + seed * vec3(3.1, 5.7, 7.3);
		vec2 carve = texture(cloud_map, uv).rg;
		float fine = texture(cloud_map, uv * 2.7).g;
		// A flat base and a billowing top.
		float body = shell * 1.25 - smoothstep(-.18, -.62, e.y) * .5 - (1. - carve.r) * .95 - (1. - fine) * .34 + .16;
		float dense = clamp(body * 2.6, 0., 1.) * ink.a;
		if (dense > .001) {
			float lost = exp(-dense * span / size * mix(8., 5.2, step(.9, ink.b)));
			// Light falls off with the cloud between the sample and the sun.
			float above = clamp(.52 + .62 * dot(e, sun_vector) + (carve.r - .5) * .75 + e.y * .18, 0., 1.);
			glow += clear * (1. - lost) * above;
			clear *= lost;
		}
	}
	float cover = 1. - clear;
	if (cover < .004) discard;
	glow /= cover;
	float dark = sky_state.x, wet = sky_state.y, toward = max(dot(ray, sun_vector), 0.);
	vec3 shade = lin(mix(sky_horizon, sky_zenith, .42)) * .60 + sky_ambient * .22;
	vec3 sunny = lin(sky_cloud) * 1.0 + lin(sky_tint) * (1. - .9 * dark) * (1. - .8 * wet) * (.12 + .55 * pow(toward, 12.) * (1. - cover * .6));
	vec3 col = mix(shade, sunny, smoothstep(.22, 1.02, glow)) * mix(lin(ink.rgb), vec3(.96), step(.9, ink.b));
	float d = length(centre - CAMERA_POSITION_WORLD);
	vec4 fog = air(ray, max(t0, d - radii.x) * .8);
	ALBEDO = mix(col, fog.rgb, fog.a);
	ALPHA = cover * smoothstep(0., size * .35, t1 - t0) * (1. - smoothstep(.80, 1., fog.a));
}
