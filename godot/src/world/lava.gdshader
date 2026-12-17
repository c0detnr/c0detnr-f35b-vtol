shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, fog_disabled;
#include "air.gdshaderinc"

uniform sampler2D noise_map : repeat_enable, filter_linear_mipmap_anisotropic;
varying vec3 pos;

void vertex() {
	pos = (MODEL_MATRIX * vec4(VERTEX, 1.)).xyz;
}

void fragment() {
	vec2 lava = UV / 380. + vec2(.022, -.014) * sky_state.w;
	float hot = texture(noise_map, lava * .055).r * .5 + texture(noise_map, lava * .169).g * .3 + texture(noise_map, lava * .6).r * .2;
	// Crust plates with bright seams between them.
	float seam = 1. - smoothstep(0., .13, abs(hot - .5));
	vec3 c = mix(vec3(.055, .012, .008), vec3(2.6, .55, .06), seam * seam) + vec3(3.2, 1.5, .3) * pow(seam, 9.);
	c += vec3(.5, .07, .01) * smoothstep(.5, .72, hot);
	vec3 eye = pos - CAMERA_POSITION_WORLD;
	vec4 fog = air(normalize(eye), length(eye));
	ALBEDO = mix(c, fog.rgb, fog.a);
}
