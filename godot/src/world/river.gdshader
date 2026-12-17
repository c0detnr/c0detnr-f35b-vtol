shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, ambient_light_disabled, fog_disabled;
#include "water.gdshaderinc"

uniform sampler2D noise_map : repeat_enable, filter_linear_mipmap_anisotropic;
varying vec3 pos;

void vertex() {
	pos = (MODEL_MATRIX * vec4(VERTEX, 1.)).xyz;
	POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(pos, 1.);
#if CURRENT_RENDERER != RENDERER_COMPATIBILITY
	POSITION.z *= 1.0018;
#endif
}

void fragment() {
	vec3 eye = pos - CAMERA_POSITION_WORLD;
	float d = length(eye);
	vec3 ray = eye / d;
	vec4 fog = air(ray, d);
	vec3 c;
	if (COLOR.r > .7) {
		float crack = texture(noise_map, UV / 700.).r;
		c = lin(COLOR.rgb * (.86 + .2 * smoothstep(.44, .56, crack))) * (sky_ambient + lin(sky_tint) * max(0., sun_vector.y) * (1. - .97 * sky_state.x));
		c = mix(c, lin(sky_base(normalize(vec3(ray.x, .25 - ray.y, ray.z)))), .18);
	} else {
		// Flow follows the texture, the mirror uses the world.
		vec2 flow = vec2(UV.x * .02, UV.y * .006 - sky_state.w * .05);
		float streak = texture(noise_map, flow * .5).r + texture(noise_map, flow * 1.7 + .3).g - 1.;
		c = water(pos.xz, ray, d, 9. + streak * 4., lin(vec3(.28, .31, .22)) * sky_ambient * 1.6, .34, 1.);
	}
	ALBEDO = mix(c, fog.rgb, fog.a);
}
