shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_back, shadows_disabled, fog_disabled;
#include "res://src/fx/air.gdshaderinc"
// Afterburner, marched through a tapered hull around the jet axis (+Y), so it holds from the side, from behind and in the
// chase view. Plume, hot core and Mach diamonds are analytic; nothing is sampled.
const int STEPS = 14;
const float HALF = 4.6; // half length of the hull
const float WIDE = .64;
uniform float amount = 0.;
varying vec3 at;
varying vec3 ray;

void vertex() {
	at = VERTEX;
	ray = VERTEX - (inverse(MODEL_MATRIX) * vec4(CAMERA_POSITION_WORLD, 1.)).xyz;
}

void fragment() {
	vec3 d = normalize(ray);
	float a = max(dot(d.xz, d.xz), 1e-5), b = dot(at.xz, d.xz), c = dot(at.xz, at.xz) - WIDE * WIDE;
	float out_side = (-b + sqrt(max(0., b * b - a * c))) / a;
	float out_end = ((d.y > 0. ? HALF : -HALF) - at.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
	float ds = max(0., min(out_side, out_end)) / float(STEPS);
	float reach = (3.2 + 4.8 * amount) * (1. + .02 * sin(fx_time * 29.) + .012 * sin(fx_time * 47.));
	vec2 bend = vec2(.05 * sin(fx_time * 17.), .06 * cos(fx_time * 21.));
	vec3 sum = vec3(0.);
	for (int i = 0; i < STEPS; i++) {
		vec3 p = at + d * ((float(i) + .5) * ds);
		float z = p.y + HALF, u = z / reach;
		if (u >= 1.) continue;
		vec2 q = p.xz - bend * u * u;
		float r = length(q), thin = 1. - u;
		float cell = .98 - .34 * u, f = (fract(z / cell + .12) - .5) * cell; // distance to the nearest disc
		float swell = cos(f / cell * 6.28318);
		float lick = sin(q.x * 19. + z * 5. - fx_time * 43.) * sin(q.y * 17. - z * 4. + fx_time * 37.);
		float wide = .5 * pow(thin, .72) * (1. - .09 * swell * thin + .12 * lick * u);
		float x = r / max(wide, .01), body = max(0., 1. - x * x);
		vec3 cool = mix(vec3(.04, .30, 1.), vec3(.24, .12, 1.), smoothstep(.1, .8, u));
		sum += cool * body * body * (5.6 * thin + .7) * ds;
		sum += vec3(1., .36, .09) * body * x * x * smoothstep(.04, .3, u) * thin * 3.4 * ds; // burnt fuel in the shear layer
		float rc = .2 * pow(thin, .8) * (1. - .3 * swell) + .012;
		sum += mix(vec3(1., .80, .62), vec3(.36, .58, 1.), min(1., u * 2.6)) * exp(-r * r / (rc * rc)) * thin * thin * 5. * ds;
		// The disc is widened to the step, or a view along the axis would skip some of them.
		float w = sqrt(.0121 + d.y * d.y * ds * ds * .5), rd = .24 * thin * (1. - min(.8, abs(f) * 1.7));
		sum += vec3(1., .9, .78) * exp(-f * f / (w * w)) * (.11 / w) * exp(-r * r / (rd * rd)) * exp(-u * 3.) * 15. * ds;
	}
	sum *= amount * (1. + .5 * fx_dark) * (.95 + .05 * sin(fx_time * 42.));
	// Compressed by its strongest channel, so the colour survives the long path seen from behind.
	ALBEDO = sum * 2. / (2. + max(sum.r, max(sum.g, sum.b)));
}
