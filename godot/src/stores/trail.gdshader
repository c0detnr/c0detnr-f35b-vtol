shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
#include "res://src/fx/puff.gdshaderinc"
// One clip of the store pool, from src/stores/effects.js: the node stands at the launch point with the launch attitude.
// The first `glows` instances are light, drawn over the smoke that precedes them.
const vec3 AMBER = vec3(1., .262, .034), PALE = vec3(1., .79, .47), WHITE = vec3(1., .96, .83);
uniform int id = 0;
uniform float t = 0.;
uniform float alpha = 0.;
uniform float side = 1.;
uniform vec3 drift;
uniform vec3 down;
uniform vec3 colour = vec3(1.);
uniform float flash = .3;
uniform float smokes = 0.;
uniform int total = 0;
uniform float hit = 1e9; // clip time at which the store met the ground

float ease(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }

vec3 path(float at, float age) {
	if (id == 1) return vec3(0., .35 * at, -201. * at);
	if (id == 2) return vec3(side * 1.7 * at, -.38 * min(1., at * 4.) + 4. * at * at, -at * (9. + 44. * at));
	if (id == 5) return vec3(side * 1.95 * at, -.39 * min(1., at * 5.) + 4.5 * at * at, -at * (14. + 18. * at));
	bool fast = id == 3;
	return vec3(side * (fast ? 1.2 : 1.85) * age, -(fast ? .36 : .55) * ease(at / .22) + age * age * 1.7,
		-at * (fast ? 8. : 5.) - age * age * (fast ? 89. : 53.));
}

vec3 flare_path(float pair, float k) {
	float spread = 1. - exp(-1.8 * k);
	return vec3(side * 1.34, .035, 0.) + drift * pair * .08 + vec3(side * (4.6 + pair * 2.65) * spread, (3.7 - 3. * pair) * spread, 13. * k + pair * 2. * spread)
		+ drift * (1. - exp(-2.35 * k)) / 2.35 + down * k * k * 2.68;
}

void vertex() {
	vec2 c = VERTEX.xy;
	float i = float(INSTANCE_ID);
	mat4 mv = VIEW_MATRIX * MODEL_MATRIX;
	mat3 turn = mat3(mv);
	float pixel = 1.6 / (abs(PROJECTION_MATRIX[1][1]) * VIEWPORT_SIZE.y);
	vec3 base = drift * t;
	float tail = id == 2 ? 1.91 : id == 3 ? 1.43 : id == 6 ? 1.76 : 1.1;
	float wait = id == 3 ? .073 : id == 6 ? .12 : 0.;
	float age = t - wait;
	Sprite o = skip();
	if (INSTANCE_ID < total) {
		if (i < smokes) {
			float n = smokes, f = i / n;
			vec3 r = hash3(i + 3.);
			if (id == 1) {
				o = smoke((mv * vec4(vec3(-.07 * i + (r.x - .5) * .1, .15 * i + t * .78, .07 + i * .2 + t * 2.) + base, 1.)).xyz, c, .22 + t * 2.4, r.z * 6.3 + t, i, vec4(vec3(.72, .74, .76), .3 * alpha), PALE * 2. * exp(-t * 26.), VIEW_MATRIX);
			} else if (id == 7) {
				float one = floor(i / (n / 6.)), j = mod(i, n / 6.) / (n / 6.), pair = floor(one * .5), a = t - .08 * pair;
				if (a >= 0. && a <= 2.48) {
					float s = mod(one, 2.) < .5 ? -1. : 1., fade = min(1., (2.48 - a) * 1.12), k = a - j * min(.87, a);
					vec3 p = flare_path(pair, k);
					p.x += (s * side - 1.) * (p.x - drift.x * (pair * .08 + (1. - exp(-2.35 * k)) / 2.35) - down.x * k * k * 2.68);
					o = smoke((mv * vec4(p + (r - .5) * .5 * j, 1.)).xyz, c, .36 + j * 1.9, r.z * 6.3 + t * (r.x - .5), i, vec4(vec3(.8, .82, .84), fade * (1. - j) * .34), AMBER * 3. * exp(-j * 9.) * fade, VIEW_MATRIX);
				}
			} else if (age > 0.) {
				// Puffs sit on the earlier part of the path, so the trail bends with the motor's climb.
				float span = min(age, id == 3 ? .95 : id == 6 ? 1.2 : 1.3), back = f * span + r.y * span / n, then = t - back;
				float w = f * (id == 2 ? .42 : .34);
				vec3 p = path(then, max(0., age - back)) + vec3(sin(i * 2.4) * w, cos(i * 1.72) * w, tail) + drift * (t - back * back * .38);
				if (then > 0. && then < hit) {
					float body = alpha * (1. - f) * (1. - f * .3) * .37 * min(1., age * 7.);
					o = smoke((mv * vec4(p, 1.)).xyz, c, (id == 3 ? .5 : .74) + pow(f, .7) * 3.1 + age * .5, r.z * 6.3 + (r.x - .5) * back * 3., i,
						vec4(vec3(.86, .87, .88), body), (colour * 3.4 + PALE * 1.4) * exp(-back * 34.), VIEW_MATRIX);
				}
			}
		} else {
			int g = INSTANCE_ID - int(smokes);
			vec3 p = path(t, max(0., age)) + base, axis = turn * vec3(0., 0., 1.);
			float burst = step(t, hit) * pow(clamp(1. - (id == 3 || id == 6 ? age : t) / flash, 0., 1.), 2.);
			if (id == 7) {
				int one = g / 8, j = g - one * 8;
				float pair = float(one / 2), s = one % 2 == 1 ? 1. : -1., a = t - .08 * pair;
				if (a >= 0. && a <= 2.48) {
					float fade = min(1., (2.48 - a) * 1.12), f = float(max(0, j - 2)) / 24., k = a - f * min(.87, a), near = a - max(0., f - 1. / 24.) * min(.87, a);
					vec3 mirror = vec3(s * side, 1., 1.), slide = drift * (pair * .08 + (1. - exp(-2.35 * k)) / 2.35) + down * k * k * 2.68;
					vec3 q = (flare_path(pair, k) - slide) * mirror + slide;
					float twinkle = .86 + .14 * sin(t * 91. + float(one) * 2.1);
					if (j == 0) o = dot_light((mv * vec4(q, 1.)).xyz, c, 4.2 * fade, AMBER, .7 * fade * twinkle);
					else if (j == 1) o = dot_light((mv * vec4(q, 1.)).xyz, c, 1.1 * fade, PALE, 3.4 * fade * twinkle);
					else if (j == 2) o = dot_light((mv * vec4(q, 1.)).xyz, c, .5 * fade, WHITE, 9. * fade);
					else {
						vec3 slide2 = drift * (pair * .08 + (1. - exp(-2.35 * near)) / 2.35) + down * near * near * 2.68;
						vec3 q2 = (flare_path(pair, near) - slide2) * mirror + slide2, d = turn * (q - q2);
						float l = length(d);
						if (l > .001) o = streak((mv * vec4((q + q2) * .5, 1.)).xyz, d / l, c, l * .67, .05 * (1. - f), AMBER, fade * (1. - f) * 2.6 * (1. - float(j - 2) / 6.), pixel);
					}
				}
			} else if (g == 0) {
				vec3 at = id == 3 || id == 6 ? p + vec3(0., 0., tail) : base;
				if (age >= 0.) o = dot_light((mv * vec4(at, 1.)).xyz, c, 2.4, colour, burst * 2.4);
			} else if (id == 1) {
				float kick = clamp(1. - t / .058, 0., 1.);
				vec3 muzzle = (mv * vec4(base + vec3(0., 0., -.23), 1.)).xyz;
				if (g == 1) o = dot_light(muzzle, c, .95, colour, kick * 3.);
				if (g == 2) o = streak(muzzle, axis, c, .34, .07, WHITE, kick * 7., pixel);
				if (g == 3) o = streak((mv * vec4(p, 1.)).xyz, axis, c, 1.34, .021, PALE, alpha * 8., pixel);
				if (g == 4) o = streak((mv * vec4(p, 1.)).xyz, axis, c, 2.4, .05, colour, alpha * 1.6, pixel);
			} else if (age >= 0. && id != 5) {
				float fire = min(1., age / .035) * alpha * step(t, hit), span = (id == 3 ? 1.56 : id == 6 ? 2.1 : 1.8) * (.92 + .08 * sin(t * 104.)) * fire;
				vec3 nozzle = (mv * vec4(p + vec3(0., 0., tail), 1.)).xyz;
				if (g == 1) o = dot_light(nozzle, c, 4.2, colour, fire * .8);
				if (g == 2) o = dot_light(nozzle, c, .8, WHITE, fire * 5.);
				if (g == 3) o = streak(nozzle + axis * span, axis, c, span * 1.15, .15, mix(AMBER, colour, .5), fire * 3., pixel);
				if (g == 4) o = streak(nozzle + axis * span * .54, axis, c, span * .6, .07, WHITE, fire * 9., pixel);
			} else if (id == 5 && t < .36) {
				vec3 nozzle = (mv * vec4(p + vec3(0., 0., tail), 1.)).xyz;
				float fire = min(1., t / .03);
				if (g == 1) o = dot_light(nozzle, c, 2., colour, fire * .9);
				if (g == 2) o = dot_light(nozzle, c, .5, WHITE, fire * 4.);
				if (g == 3) o = streak(nozzle + axis * min(t * 4., 1.6), axis, c, min(t * 4., 1.6), .07, colour, fire * 3., pixel);
			}
		}
	}
	PLACE(o)
}

void fragment() {
	vec4 c = puff_colour(FRAGCOORD.xy);
	ALBEDO = c.rgb;
	ALPHA = c.a;
}
