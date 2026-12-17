shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
#include "res://src/fx/puff.gdshaderinc"
// Ground sheet blown outwards by the hovering jet. The node stands on the surface under the aircraft. Half of the sprites
// roll along the ground, the rest are droplets or grit.
uniform float power = 0.;
uniform float height = 0.;
uniform vec4 colour = vec4(.6, .5, .35, .5);
uniform float drops = 0.;
uniform float lift = 1.;

void vertex() {
	float i = float(INSTANCE_ID);
	vec3 r = hash3(i + 2.);
	mat4 mv = VIEW_MATRIX * MODEL_MATRIX;
	float pixel = 1.6 / (abs(PROJECTION_MATRIX[1][1]) * VIEWPORT_SIZE.y);
	float a = i * 2.39996 + fx_time * .18, k = fract(fx_time * (.72 + .16 * sin(i)) * .8 + i * .61803);
	vec3 out_dir = vec3(sin(a), 0., cos(a));
	Sprite o;
	if (r.x < drops) {
		float span = 2.6 + r.y * 8.4 + height * .12, up = (1. + 5. * r.z) * power * lift;
		vec3 p = out_dir * (1.4 + k * span) + vec3(0., up * k - 5. * k * k * lift * power, 0.);
		vec3 v = out_dir * span + vec3(0., up - 10. * k * lift * power, 0.);
		vec3 e = mat3(mv) * v;
		o = streak((mv * vec4(p, 1.)).xyz, normalize(e), VERTEX.xy, .05 + .12 * r.y, .012, colour.rgb * (fx_sky + fx_sun_color), power * .5 * (1. - k) * step(0., p.y), pixel);
	} else {
		float run = 1. - exp(-2.1 * k), radius = 1.7 + run * (7.6 + sin(i * 4.1) * 3.1) + height * .12;
		float roll = k * k * (1.1 + 2.2 * r.y) * lift * power;
		float wide = mix(.8, 3.3, run) * (.75 + .5 * r.z);
		vec3 p = out_dir * radius + vec3(0., wide * .16 + roll, 0.);
		float body = smoothstep(0., .12, k) * pow(1. - k, 1.4) * power;
		vec3 eye = (mv * vec4(p, 1.)).xyz;
		float near = 1. - min(.4, wide * .55 / length(eye)); // towards the camera, or the ground cuts the sprites
		o = smoke(eye * near, VERTEX.xy, wide * near, r.z * 6.3 + fx_time * (r.x - .5) * 1.5, i, vec4(colour.rgb, colour.a * body), vec3(0.), VIEW_MATRIX);
	}
	PLACE(o)
}

void fragment() {
	vec4 c = puff_colour(FRAGCOORD.xy);
	ALBEDO = c.rgb;
	ALPHA = c.a;
}
