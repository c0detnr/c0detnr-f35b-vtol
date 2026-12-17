#include "air.gdshaderinc"

uniform sampler2D sea_map : repeat_enable, filter_linear_mipmap_anisotropic, hint_default_black;
uniform vec4 wash = vec4(0.); // Centre and strength of the hover wash.

// Every tiling divides the 1024 m step of the floating origin.
vec3 sea_layer(vec2 p, mat2 turn, float size, vec2 drift, out float fold) {
	vec4 a = texture(sea_map, turn * p / 1024. + drift * sky_state.w);
	fold = a.a;
	return vec3((a.rg * 2. - 1.) * turn / size, a.b - .5);
}

// Light leaving the water surface at p, seen along ray. depth is the distance to the bed below.
vec3 water(vec2 p, vec3 ray, float dist, float depth, vec3 bed, float calm, float shadow) {
	float dark = sky_state.x, wet = sky_state.y;
	float f1, f2, f3 = .5, f4 = .5;
	vec3 a = sea_layer(p, mat2(vec2(4., 0.), vec2(0., 4.)), 4., vec2(-.0042, -.0031), f1);
	vec3 b = sea_layer(p, mat2(vec2(9., 5.), vec2(-5., 9.)), 10.3, vec2(.0051, -.0105), f2);
	float pixel = dist * .0011;
	vec2 slope = a.xy * .95 + b.xy * .75;
	float height = a.z + .6 * b.z;
	if (dist < 2600.) {
		vec3 c = sea_layer(p, mat2(vec2(23., -17.), vec2(17., 23.)), 28.6, vec2(-.031, .022), f3);
		float near = 1. - smoothstep(1500., 2600., dist);
		slope += c.xy * .72 * near;
		height += .25 * c.z * near;
	}
	if (dist < 420. && detail_level > 0.) {
		vec3 e = sea_layer(p, mat2(vec2(71., 39.), vec2(-39., 71.)), 81., vec2(.06, -.09), f4);
		slope += e.xy * .6 * (1. - smoothstep(220., 420., dist));
	}
	// Gusts roughen some areas and leave others smoother, which breaks the tiling from high up.
	vec2 wide = (p + mod(world_offset, 16384.)) / 16384.;
	float gust = texture(sea_map, wide * 3. + sky_state.w * .00004).b * .6 + texture(sea_map, wide.yx * 11. - sky_state.w * .0001).b * .4;
	float strength = (.28 + .54 * smoothstep(.36, .64, gust) + .5 * wet) * calm;
	slope *= strength;
	// Waves smaller than a pixel tilt the mirror instead of drawing lines.
	float lost = smoothstep(.2, 12., pixel);
	vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
	float facing = clamp(dot(-ray, n), 0., 1.);
	float flat_facing = clamp(-ray.y, 0., 1.);
	facing = max(facing, mix(0., .13 + .5 * flat_facing, lost));
	float fresnel = .02 + .98 * pow(1. - facing, 5.) * mix(1., .62, lost);
	vec3 r = reflect(ray, n);
	// Towards the horizon a low sun leaves warm light on the water.
	float low = (1. - smoothstep(.10, .45, sun_vector.y)) * (1. - dark);
	r.y = abs(r.y) + mix(.10, .02, low) + .14 * lost * (1. - low);
	r = normalize(r);
	vec3 mirror = sky_base(r);
	mirror = mix(mirror, sky_cloud, .14 * smoothstep(.02, .5, r.y));
	vec3 scatter = lin(sky_sea) * vec3(1.3, 1.12, .86) * (.26 + .34 * smoothstep(-.12, .22, height) + .22 * gust);
	vec3 clear = exp(-depth * vec3(.34, .095, .075));
	vec3 shallow = lin(vec3(.10, .52, .56)) * (1. - .93 * dark) * (1. - .72 * low) * (1. - exp(-depth * .35)) * sky_ambient.b * 2.2;
	float deep = smoothstep(7., 17.5, depth);
	vec3 body = mix(mix(scatter, shallow, exp(-depth * .10)) + bed * clear, scatter, deep);
	vec3 c = mix(body, lin(mirror), fresnel);
	// Sun glitter: a Beckmann lobe that widens as the waves shrink below a pixel.
	vec3 h = normalize(sun_vector - ray);
	float nh = max(dot(n, h), .001), m = mix(.012, .034, lost) * (1. + wet);
	float lobe = exp((nh * nh - 1.) / (m * nh * nh)) / (m * nh * nh * nh * nh);
	float spark = pow(1. - max(dot(h, -ray), 0.), 5.) * .98 + .02;
	c += lin(sky_tint) * min(lobe * spark * .22, 14.) * (1. - .965 * dark) * (1. - .8 * wet) * shadow * smoothstep(-.02, .06, sun_vector.y);
	// Whitecaps on the steepest folds in the gusts, and surf where the bed rises.
	float crest = (f1 - .5) * .9 + (f2 - .5) * .8 + (f3 - .5) * .65;
	float foam = smoothstep(mix(.36, .24, wet), .56, crest * (.5 + .8 * gust) + .12 * (gust - .5)) * calm * (1. - smoothstep(1800., 6000., dist)) * .7;
	float beat = .5 + .5 * sin(sky_state.w * .9 + depth * 2.6 + (f2 + f1) * 7.);
	float surf = (1. - smoothstep(.0, .55 + .8 * f2, depth)) + .55 * beat * smoothstep(3.4, .4, depth) * smoothstep(.40, .62, f3 * .5 + f2 * .5);
	foam = max(foam, clamp(surf, 0., 1.) * smoothstep(.30, .56, f3 * .6 + f4 * .4 + .12) * (1. - smoothstep(2500., 9000., dist) * .6));
	if (wash.w > .001) {
		float d = length(p - wash.xy), ring = abs(d - 7. + (f3 - .5) * 9. + sin(d * 1.7 - 5. * sky_state.w) * .48);
		foam = max(foam, wash.w * exp(-ring * .3) * smoothstep(.25, .7, f4 + .25));
	}
	vec3 white = (sky_ambient * 1.5 + lin(sky_tint) * max(0., sun_vector.y) * (1. - .97 * dark) * shadow) * .72;
	return mix(c, white, clamp(foam, 0., .92));
}
