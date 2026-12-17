shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
#include "res://src/fx/puff.gdshaderinc"
// Layered explosion at the node's origin: burning smoke, trailing fragments, sparks, shock ring, flash.
const int BODY = 34, TRAILS = 24, SPARKS = 34;
uniform float age = 0.;
uniform float size = 1.;
uniform float life = 3.;
uniform float ground = 0.; // 1 = half sphere with dirt
uniform float seed = 0.;
uniform float column = 0.; // 1 = the long smoke of a wreck
uniform vec3 dirt = vec3(.4, .34, .27);
uniform vec3 drift;
uniform vec3 hot : source_color = vec3(1., .55, .2);

vec3 shoot(vec3 r) {
	float a = r.x * 6.2832, y = mix(r.y * 2. - 1., .25 + r.y * .75, ground);
	float w = sqrt(max(0., 1. - y * y));
	return vec3(cos(a) * w, y, sin(a) * w);
}

void vertex() {
	vec2 c = VERTEX.xy;
	float i = float(INSTANCE_ID);
	mat4 mv = VIEW_MATRIX * MODEL_MATRIX;
	float pixel = 1.6 / (abs(PROJECTION_MATRIX[1][1]) * VIEWPORT_SIZE.y), u = age / life;
	vec3 r = hash3(i * 1.7 + seed), q = hash3(i * 3.1 + seed + 40.);
	vec3 slide = drift * (1. - exp(-.35 * age)) / .35;
	Sprite o = skip();
	if (u >= 1.) { }
	else if (column > .5) {
		// Puffs leave the fire one after the other and rise with the wind.
		float all = float(BODY + TRAILS + SPARKS), span = 13., born = i / all * span, k = fract((age - born) / span);
		if (age > born && INSTANCE_ID < int(all)) {
			float t = k * span, rise = 1. - exp(-.16 * t);
			vec3 p = vec3((r.x - .5) * size * (1. + t * .16) + t * t * .07, rise * 46. * (.8 + .3 * r.y), (r.z - .5) * size * (1. + t * .16) + t * .9);
			float flame = exp(-t * 2.2);
			o = smoke((mv * vec4(p, 1.)).xyz, c, size * (.75 + t * .42), r.x * 6.3 + (q.x - .5) * t * .5, i,
				vec4(mix(vec3(.045, .042, .04), vec3(.2, .2, .2), k), min(1., t * 3.) * min(1., 1.6 * (1. - k)) * (1. - u)),
				mix(vec3(1., .2, .03), vec3(1., .62, .24), flame) * flame * 7., VIEW_MATRIX);
		}
	}
	else if (INSTANCE_ID < BODY) {
		float reach = (1. - exp(-age * 5.5)) * (.45 + .75 * r.z);
		vec3 p = shoot(r) * reach * size * 2.1 + slide + vec3(0., age * (.5 + q.x) * size * .5, 0.);
		float wide = size * (.5 + 2.1 * (1. - exp(-age * 3.2)) * (.6 + .7 * q.y) + age * .35);
		float burning = exp(-age * (4.6 + 5. * q.z) * mix(1., .7, ground));
		wide *= 1. + .35 * ground;
		float fade = min(1., age * 30.) * pow(1. - u, 1.6);
		vec3 soot = mix(mix(vec3(.16, .15, .145) * (1. - .6 * ground), vec3(.42, .41, .4) * (1. - .5 * ground), min(1., u * 1.8 + q.x * .25)), dirt, ground * step(.55, q.y));
		o = smoke((mv * vec4(p, 1.)).xyz, c, wide, r.x * 6.3 + (q.x - .5) * age * 1.4, i, vec4(soot, min(1., fade * mix(.8, 2.2, ground))),
			mix(vec3(1., .16, .02), vec3(1., .72, .34), burning) * burning * 9., VIEW_MATRIX);
	} else if (INSTANCE_ID < BODY + TRAILS) {
		float k = floor((i - float(BODY)) / 6.), f = mod(i - float(BODY), 6.) / 6.;
		vec3 w = hash3(k * 5.3 + seed + 9.);
		float then = age * (1. - f * .62);
		vec3 p = shoot(w) * (1. - exp(-2.1 * then)) * size * 5.4 + slide - vec3(0., 4.4 * then * then, 0.) * (.5 + .5 * ground);
		o = smoke((mv * vec4(p, 1.)).xyz, c, size * (.16 + f * .8 + age * .25), r.x * 6.3 + age, i, vec4(vec3(.4, .39, .38), (1. - f * .8) * pow(1. - u, 2.) * .5 * min(1., age * 12.)),
			vec3(1., .5, .16) * exp(-f * 8. - age * 2.2) * 7., VIEW_MATRIX);
	} else if (INSTANCE_ID < BODY + TRAILS + SPARKS) {
		float span = .5 + q.x * 1.1, k = age / span;
		if (k < 1.) {
			vec3 d = shoot(r) * (9. + 24. * r.z) * sqrt(size);
			vec3 v = d * exp(-1.9 * age) - vec3(0., 9.81 * age, 0.);
			vec3 p = d * (1. - exp(-1.9 * age)) / 1.9 - vec3(0., 4.9 * age * age, 0.) + slide, e = mat3(mv) * v;
			float l = length(e);
			o = streak((mv * vec4(p, 1.)).xyz, e / max(l, .001), c, max(.04, l * .016), .022 * sqrt(size), mix(vec3(1., .85, .6), vec3(1., .26, .05), k), (1. - k) * 9., pixel);
		}
	} else if (INSTANCE_ID == BODY + TRAILS + SPARKS) {
		vec3 eye = (mv * vec4(slide, 1.)).xyz;
		float k = clamp(age * 3.4, 0., 1.);
		if (k < 1.) {
			o = sprite(eye, c, 3., vec4(vec3(.75, .84, .95) * .5, (1. - k) * .55));
			o.eye.xy += c * size * (1. + 13. * sqrt(k));
		}
	} else if (INSTANCE_ID == BODY + TRAILS + SPARKS + 1) {
		o = dot_light((mv * vec4(slide, 1.)).xyz, c, size * 9., hot, exp(-age * 9.) * 2.2);
	} else if (INSTANCE_ID == BODY + TRAILS + SPARKS + 2) {
		o = dot_light((mv * vec4(slide, 1.)).xyz, c, size * 3.4, vec3(1., .93, .8), exp(-age * 20.) * 22.);
	}
	PLACE(o)
}

void fragment() {
	vec4 c = puff_colour(FRAGCOORD.xy);
	ALBEDO = c.rgb;
	ALPHA = c.a;
}
