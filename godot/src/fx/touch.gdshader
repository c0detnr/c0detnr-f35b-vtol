shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
#include "res://src/fx/puff.gdshaderinc"
// Touchdown: tyre smoke at the three wheels, or a spray of sparks when metal meets the deck.
const int PUFFS = 48;
uniform float age = 0.;
uniform float strength = 1.;
uniform float sparks = 0.;
uniform vec3 wheels[3];
uniform vec3 run; // ground speed at contact
uniform float seed = 0.;

void vertex() {
	float i = float(INSTANCE_ID), one = mod(i, 3.);
	vec3 r = hash3(i + seed), q = hash3(i * 2.3 + seed + 31.);
	mat4 mv = VIEW_MATRIX * MODEL_MATRIX;
	float pixel = 1.6 / (abs(PROJECTION_MATRIX[1][1]) * VIEWPORT_SIZE.y);
	vec3 from = wheels[int(one)];
	Sprite o = skip();
	if (INSTANCE_ID < PUFFS) {
		float delay = r.x * .22, k = (age - delay) / (1.1 + r.y * 1.3);
		if (k > 0. && k < 1.) {
			float t = age - delay;
			vec3 p = from + run * (delay + (1. - exp(-2.6 * t)) / 2.6 * .55) + vec3((q.x - .5) * 2.2 * t, .15 + .75 * t * (.4 + q.y), (q.z - .5) * 2.2 * t);
			float body = min(1., k * 12.) * (1. - k) * (1. - k) * strength * (one < .5 ? .5 : 1.);
			float wide = .35 + 2.1 * sqrt(k);
			vec3 eye = (mv * vec4(p, 1.)).xyz;
			float near = 1. - min(.4, wide * .55 / length(eye));
			o = smoke(eye * near, VERTEX.xy, wide * near, r.z * 6.3 + t * (q.x - .5) * 2., i, vec4(vec3(.66, .67, .69), body * .6), vec3(0.), VIEW_MATRIX);
		}
	} else if (sparks > 0.) {
		float delay = r.x * .7, span = .35 + r.y * .6, t = age - delay, k = t / span;
		if (k > 0. && k < 1.) {
			vec3 v = run * (.25 + .5 * q.x) + vec3((r.z - .5) * 8., 1.5 + 5. * q.y, (q.z - .5) * 6.);
			vec3 p = from + run * delay + v * t - vec3(0., 4.9 * t * t, 0.);
			vec3 e = mat3(mv) * (v - vec3(0., 9.81 * t, 0.));
			float l = length(e);
			if (p.y > 0.) o = streak((mv * vec4(p, 1.)).xyz, e / max(l, .01), VERTEX.xy, .02 + l * .012, .012, mix(vec3(1., .82, .5), vec3(1., .2, .03), k), (1. - k) * 9. * sparks, pixel);
		}
	}
	PLACE(o)
}

void fragment() {
	vec4 c = puff_colour(FRAGCOORD.xy);
	ALBEDO = c.rgb;
	ALPHA = c.a;
}
