shader_type sky;
render_mode use_half_res_pass;
#include "air.gdshaderinc"

uniform sampler2D noise_map : repeat_enable, filter_linear;
// Bumped a few times a minute. Writing it is what makes the engine refresh the reflections.
uniform float stamp = 0.;

float smooth_noise(vec2 p) {
	vec2 i = floor(p), f = p - i;
	f = f * f * f * (f * (f * 6. - 15.) + 10.);
	return textureLod(noise_map, (i + f + .5) / 512., 0.).r;
}

float fbm(vec2 p, int octaves) {
	float v = 0., a = .51;
	for (int i = 0; i < octaves; i++) {
		v += a * smooth_noise(p);
		p = mat2(vec2(1.63, -1.21), vec2(1.21, 1.63)) * p;
		a *= .5;
	}
	return v;
}

// High cloud: the field of the original, drawn out along the wind.
vec4 high_cloud(vec3 ray, vec3 eye) {
	float dark = sky_state.x, wet = sky_state.y, y = ray.y;
	vec4 veil = vec4(0.);
	if (y > .012) {
		vec2 p = ray.xz / (y + .10) * 1.5 + (eye.xz + world_offset) * .00022 + vec2(.005 * sky_state.w, 1.7);
		int octaves = detail_level > 0. ? 6 : 4;
		float warp = fbm(p * .55 + 9., 3) - .5;
		vec2 q = vec2(p.x * .62 + p.y * .25, p.y * 1.45) + warp * vec2(1.6, 1.1);
		float v = fbm(q, octaves), patches = fbm(p * .33 + 4., 3);
		float m = smoothstep(.50, .80, v * .78 + patches * .42 + .10 * wet - .07);
		float edge = fbm(q + sun_vector.xz * .16 + vec2(.02), 4);
		float light = max(dot(ray, sun_vector), 0.);
		float lit = clamp(.70 + (v - edge) * 2.6, 0., 1.15);
		vec3 c = mix(sky_cloud * vec3(.66, .74, .83), sky_cloud, lit);
		c += sky_tint * (1. - .85 * dark) * (1. - .8 * wet) * (.5 * pow(light, 24.) + .12 * pow(light, 4.)) * (1. - .6 * m);
		veil = vec4(lin(c), m * smoothstep(.012, .16, y) * mix(.80, .95, wet));
	}
	return veil;
}

void sky() {
	float dark = sky_state.x, wet = sky_state.y, y = max(0., EYEDIR.y);
	if (AT_HALF_RES_PASS) {
		vec4 veil = high_cloud(EYEDIR, POSITION);
		COLOR = veil.rgb;
		ALPHA = veil.a;
	} else {
		vec3 c = lin(sky_base(EYEDIR));
		if (!AT_CUBEMAP_PASS) {
			float light = max(dot(EYEDIR, sun_vector), 0.);
			if (dark < .5) {
				c += lin(sky_tint) * smoothstep(.999955, .999975, light) * 26. * (1. - .97 * wet) * (1. - dark);
			} else {
				// The moon: a sunlit ball with darker seas.
				vec3 right = normalize(cross(sun_vector, vec3(0., 1., 0.))), top = cross(right, sun_vector);
				vec2 disc = vec2(dot(EYEDIR, right), dot(EYEDIR, top)) / .0125;
				float r = dot(disc, disc);
				if (light > .9 && r < 1.) {
					vec3 n = vec3(disc, sqrt(1. - r));
					float seas = fbm(disc * 1.7 + 3.1, 4);
					c += vec3(1.5, 1.55, 1.6) * (.45 + .75 * smoothstep(.40, .62, seas)) * smoothstep(-.1, .5, dot(n, normalize(vec3(-.45, .25, .6)))) * smoothstep(1., .9, r) * (1. - .9 * wet);
				}
			}
			if (dark > .16 && y > .01) {
				vec2 stars = EYEDIR.xz / (1. + EYEDIR.y) * 330., id = floor(stars);
				vec2 seed = textureLod(noise_map, (id + .5) / 512., 0.).rg;
				vec2 off = fract(stars) - .5 - (seed.yx - .5) * .5;
				float size = .10 + .10 * seed.y;
				float spark = smoothstep(.978, 1., seed.x), flare = exp(-dot(off, off) / (size * size * .35));
				float twinkle = .8 + .2 * sin(sky_state.w * (3. + 5. * seed.y) + seed.x * 900.);
				vec3 hue = mix(vec3(1., .80, .62), vec3(.72, .84, 1.), fract(seed.y * 7.));
				c += hue * spark * flare * twinkle * 2.2 * dark * smoothstep(.01, .30, y) * (1. - wet);
				// The band of the Milky Way.
				float band = exp(-pow(dot(EYEDIR, normalize(vec3(.62, .38, .55))) * 3.4, 2.));
				c += vec3(.010, .012, .020) * band * (.4 + 1.2 * fbm(stars * .022, 4)) * dark * smoothstep(0., .3, y) * (1. - wet);
			}
		}
#if CURRENT_RENDERER != RENDERER_FORWARD_PLUS
		// The half-size pass has two bits of alpha on Mobile and none on Compatibility.
		vec4 veil = AT_CUBEMAP_PASS ? vec4(0.) : high_cloud(EYEDIR, POSITION);
#else
		vec4 veil = HALF_RES_COLOR;
#endif
		if (AT_CUBEMAP_PASS) veil = vec4(lin(sky_cloud * .9), (.25 + .4 * wet) * smoothstep(0., .3, y));
		c = mix(c, veil.rgb, veil.a);
		COLOR = mix(c, lin(sky_cloud), 1. - exp(-sky_state.z));
	}
}
