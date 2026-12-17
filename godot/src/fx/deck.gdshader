shader_type spatial;
render_mode diffuse_lambert, specular_schlick_ggx;
#include "res://src/fx/air.gdshaderinc"
// Flight deck: the painted deck with non-skid grain, worn and oily patches, and standing water in rain.
uniform sampler2D map : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D detail : filter_linear_mipmap, repeat_enable;
varying vec3 at;

// Floodlights on the island and the light towers: centre x z, radius, strength.
const vec4 FLOOD[6] = { vec4(8., 86., 21., 1.), vec4(13., 46., 17., .8), vec4(-19., 112., 19., .6), vec4(9., 4., 20., .7), vec4(-6., -58., 22., .5), vec4(6., 138., 18., .6) };

void vertex() { at = VERTEX; }

vec2 ring(vec2 p, float k) {
	vec2 id = floor(p), q = fract(p) - .5;
	float r = fract(sin(dot(id, vec2(12.9898, 78.233)) + k) * 43758.5453);
	float t = fract(fx_time * 1.3 + r), d = length(q + (vec2(r, fract(r * 7.1)) - .5) * .4);
	return q / max(d, .01) * sin((d - t * .5) * 60.) * smoothstep(.07, 0., abs(d - t * .5)) * (1. - t);
}

void fragment() {
	float far = -VERTEX.z;
	vec4 grain = texture(detail, at.xz * 1.35), mid = texture(detail, at.xz * .21 + .4), broad = texture(detail, at.xz * .021);
	vec3 paint = texture(map, UV).rgb;
	float near = smoothstep(60., 4., far);
	float painted = smoothstep(.12, .4, dot(paint, vec3(.33)));
	paint *= 1. + (grain.a - .5) * .5 * near + (mid.b - .5) * .16;
	paint = mix(paint, vec3(.36, .33, .29) * dot(paint, vec3(.5)), painted * smoothstep(.62, .8, mid.b) * .55);
	vec2 slope = (grain.rg * 2. - 1.) * .34 * near + (mid.rg * 2. - 1.) * .05;
	float rough = .86 - .12 * broad.b - .1 * painted + (grain.a - .5) * .2 * near;
	float water = smoothstep(.1, .55, fx_wet * 1.5 + (broad.b - .5) * 1.3 + (mid.b - .5) * .5 - .25) * step(.001, fx_wet);
	float damp = min(1., fx_wet * 3.);
	slope *= 1. - water * .86;
	if (water > .02 && far < 45.) slope += (ring(at.xz * 3.1, 0.) + ring(at.xz * 4.7 + 9., 3.)) * .12 * water * smoothstep(45., 12., far);
	NORMAL = normalize(NORMAL + (VIEW_MATRIX * MODEL_MATRIX * vec4(slope.x, 0., slope.y, 0.)).xyz);
	paint *= mix(1., .58, damp);
	ALBEDO = paint;
	EMISSION = paint * fx_night(1.);
	if (fx_dark > .05 && far < 900.) {
		float pool = 0., sheen = 0.;
		vec3 eye = (inverse(MODEL_MATRIX) * vec4(CAMERA_POSITION_WORLD, 1.)).xyz - at, n = (INV_VIEW_MATRIX * vec4(NORMAL, 0.)).xyz;
		vec3 seen = reflect(-normalize(eye), n);
		for (int i = 0; i < 6; i++) {
			vec2 d = at.xz - FLOOD[i].xy;
			float k = dot(d, d) / (FLOOD[i].z * FLOOD[i].z);
			pool += exp(-k * 1.7) * FLOOD[i].w;
			if (damp < .01) continue; // only a wet deck mirrors the lamps
			vec3 lamp = vec3(FLOOD[i].x + 16., 19., FLOOD[i].y) - at;
			sheen += pow(max(0., dot(seen, normalize(lamp))), mix(14., 90., water)) * FLOOD[i].w / (1. + dot(lamp, lamp) * .0012);
		}
		EMISSION += fx_dark * vec3(1., .74, .45) * (paint * pool * 1.5 + sheen * .42 * damp * (.35 + .65 * water));
	}
	ROUGHNESS = clamp(mix(mix(rough, .42, damp), .06, water), .05, 1.);
	METALLIC = .02;
	SPECULAR = mix(.38, .5, damp);
}
