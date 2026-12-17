shader_type spatial;
render_mode cull_disabled, specular_disabled, ambient_light_disabled;
#include "water.gdshaderinc"

uniform sampler2D noise_map : repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2DArray ground_map : repeat_enable, filter_linear_mipmap_anisotropic;
varying vec3 pos;
varying vec3 up;
varying flat float sunlit;

const float GRASS = 0., ROCK = 1., SAND = 2., SNOW = 3., FOREST = 4.;

void vertex() {
	pos = (MODEL_MATRIX * vec4(VERTEX, 1.)).xyz;
	up = NORMAL;
}

void fragment() {
	vec3 eye = pos - CAMERA_POSITION_WORLD;
	float d = length(eye);
	vec3 ray = eye / d, n = normalize(up);
	vec4 fog = air(ray, d);
	FOG = fog;
	sunlit = 1.;
	vec2 land = pos.xz + mod(world_offset, 65536.);
	vec2 slope_noise = texture(noise_map, land / 2048.).rg;
	float rough = slope_noise.r * .55 + texture(noise_map, land / 256.).g * .45;
	vec3 base = COLOR.rgb, c = base;
	float slope = 1. - n.y, frost = smoothstep(.63, .72, base.b);
	float flat_land = smoothstep(14., 58., pos.y) * (1. - smoothstep(340., 675., pos.y));
	float woods = smoothstep(.46, .60, COLOR.a + (rough - .5) * .16) * (1. - frost) * smoothstep(4., 10., pos.y) * (1. - smoothstep(1000., 1380., pos.y + 300. * (rough - .5)))
		* (1. - smoothstep(.40, .47, base.g)) * (1. - smoothstep(.40, .5, base.r));
	// Stable field boundaries in absolute space. Each valley shares a planting
	// direction, while adjacent parcels use different widths.
	float farm = (1. - smoothstep(.006, .04, slope)) * flat_land * smoothstep(.42, .56, base.g) * (1. - frost) * (1. - woods);
	float furrow = 0.;
	if (farm > .001) {
		vec2 q = mat2(vec2(4., -1.), vec2(1., 4.)) * land / 1024.;
		q += .38 * sin(land.yx * .001533981) + .11 * sin(land * .006135923);
		vec2 big = floor(q * .5);
		vec2 rnd = textureLod(noise_map, (mod(big, 128.) + .5) / 512., 0.).rg;
		vec2 lots = fract(q * .5);
		if (rnd.x > .5) lots = lots.yx;
		vec2 parcel = lots * vec2(2. + floor(4. * rnd.y), 1. + step(.67, rnd.x));
		float id = fract(dot(floor(parcel), vec2(.528, .173)) + rnd.x * 7.);
		vec2 margin = abs(fract(parcel) - .5);
		vec3 crop = mix(vec3(.25, .34, .17), vec3(.74, .62, .36), id);
		crop = mix(crop, vec3(.45, .50, .27), .18 + .21 * rnd.y);
		crop *= 1. - .34 * smoothstep(.467, .5, max(margin.x, margin.y)) * (1. - smoothstep(3600., 12500., d));
		furrow = cos(lots.y * 340.) * (1. - smoothstep(250., 1300., d));
		crop *= 1. + .05 * furrow;
		c = mix(c, crop, .84 * farm);
	}
	c *= 1. + (rough - .5) * mix(.40, .07, frost) * (1. - .6 * smoothstep(5500., 26000., d));
	float stony = smoothstep(mix(.036, .2, frost), mix(.21, .42, frost), slope + (rough - .5) * .05);
	vec3 stone = mix(vec3(.32, .322, .298), vec3(.60, .535, .45), rough);
	stone *= .94 + .06 * sin(pos.y * .21 + rough * 5.);
	c = mix(c, stone, stony * .86);
	float beach = 1. - smoothstep(1., 9. + 5. * rough, pos.y);
	c = mix(c, mix(vec3(.8, .716, .55), vec3(.79, .85, .89), frost), beach);

	// The red strait and the volcano. Their layers follow a warped height, so no band runs straight.
	vec2 gorge = abs(land + (world_offset - mod(world_offset, 65536.)) - vec2(15360., 8704.));
	float red = (1. - smoothstep(3200., 4608., gorge.x)) * (1. - smoothstep(6300., 7936., gorge.y)) * smoothstep(1., 32., pos.y);
	float basalt = (1. - smoothstep(4790., 6050., length(pos.xz + world_offset + vec2(15360., 22016.)))) * smoothstep(1., 26., pos.y);
	if (red + basalt > .001) {
		float bend = pos.y + 46. * (texture(noise_map, land / 131072.).r - .5) + 5. * (rough - .5);
		float layers = .7 * sin(bend * .041) + .4 * sin(bend * .31 + 1.3) + 2.6 * (textureLod(noise_map, vec2(bend / 4096., .31), 0.).r - .5) + 1.5 * (textureLod(noise_map, vec2(bend / 1100., .77), 0.).g - .5);
		vec3 sandstone = mix(vec3(.45, .20, .13), vec3(.88, .62, .40), clamp(rough * .38 + .28 + layers * .24, 0., 1.));
		c = mix(c, mix(sandstone, sandstone * vec3(.86, .9, .92), smoothstep(.6, .95, n.y)), red);
		c = mix(c, mix(vec3(.13, .112, .118), vec3(.36, .315, .29), clamp(rough + .10 * layers, 0., 1.)), basalt);
		stony = max(stony, max(red, basalt) * .92);
		woods *= 1. - max(red, basalt);
		frost *= 1. - max(red, basalt);
	}
	if (abs(pos.y - 12.) < .03) c = mix(mix(vec3(.34, .43, .306), c, .35), c, frost);

	// Close detail. One flat layer for the ground, one projected on the side for cliffs. All tilings divide 1024 m.
	float cover = 1. - smoothstep(4000., 14000., d);
	float gloom = 1.;
	if (cover > .01) {
		float sandy = max(beach, smoothstep(.70, .80, base.r) * (1. - frost) * (1. - farm));
		float pick = frost > .5 ? SNOW : woods > .5 ? FOREST : sandy > .5 ? SAND : GRASS;
		float tile = pick == FOREST ? 128. : 32.;
		vec4 near = texture(ground_map, vec3(pos.xz / tile, pick));
		vec4 wide = texture(ground_map, vec3(mat2(vec2(3., 4.), vec2(-4., 3.)) * pos.xz / (pick == FOREST ? 1024. : 1280. * .8), pick == FOREST ? GRASS : pick));
		vec2 bump = (near.rg - .5) * 2.;
		float tone = near.b - .5 + (wide.b - .5) * .9;
		// Even snow would show the repetition of both layers from afar.
		if (pick == SNOW) tone = ((near.b - .5) * (1. - smoothstep(300., 1400., d)) + (wide.b - .5) * .6 * (1. - smoothstep(900., 4200., d))) + (rough - .5) * .35;
		float weight = pick == FOREST ? 1. : pick == SNOW ? .5 : .85;
		if (pick == FOREST) {
			tone = (near.b - .40) * 1.5 + (wide.b - .5) * .5;
			c *= vec3(.98, .88, .62) + vec3(.34, .18, .02) * near.a;
			bump *= 1.25;
		} else if (pick == GRASS) {
			tone *= .62;
			c = mix(c * vec3(.97, 1.02, .93), c * vec3(1.10, 1.0, .80), clamp((wide.a - .4) * 1.2, 0., 1.) * (1. - .7 * farm));
		}
		if (stony > .02) {
			vec3 side = abs(n);
			vec2 uv = side.x > side.z ? pos.zy : pos.xy;
			uv = mix(uv, pos.xz, step(.80, n.y));
			vec4 crag = texture(ground_map, vec3(uv / 64., ROCK));
			vec4 big = texture(ground_map, vec3(uv.yx / 256., ROCK));
			float grip = smoothstep(.1, .75, stony + (crag.b - .4) * .4);
			tone = mix(tone, (crag.b - .42) * .95 + (big.b - .42) * 1.15, grip);
			bump = mix(bump, (crag.rg - .5) * 1.3 + (big.gr - .5) * 1.5, grip);
			weight = mix(weight, 1.05, grip);
		}
		c *= 1. + tone * weight * cover * 1.15;
		gloom = clamp(1. + tone * weight * cover * .7, .35, 1.15);
		vec3 side_x = normalize(vec3(n.y, -n.x, 0.)), side_z = normalize(vec3(0., -n.z, n.y));
		float bumpy = (1. - smoothstep(900., 6000., d)) * weight;
		n = normalize(n + (side_x * bump.x + side_z * bump.y) * bumpy * .75);
	}
	c = lin(max(c, vec3(0.))) * (1. - .30 * sky_state.y) * mix(vec3(1.), vec3(.76, .80, .86), frost);
	vec3 glow = c * ambient(n) * gloom;
	if (pos.y < .6) {
		// The view ray meets the surface before the bed. Depth is measured below that point.
		vec2 top = pos.xz;
		float far = d;
		if (ray.y < -.001 && pos.y < 0.) {
			far = min(d, CAMERA_POSITION_WORLD.y / -ray.y);
			top = CAMERA_POSITION_WORLD.xz + ray.xz * far;
		}
		float lap = .22 * sin(sky_state.w * .8 + rough * 9.) + .16 * (rough - .5);
		// Moving the depth lines sideways by up to a cell hides the triangles of the sea bed.
		float depth = max(0., -pos.y + lap);
		vec3 tilt = normalize(up);
		float shift = 2.2 * (textureLod(noise_map, top / 4096., 2.).r - .5) + 1.6 * (textureLod(noise_map, top / 1024., 2.).g - .5);
		depth = max(depth * .5, depth + smoothstep(1.5, 7., depth) * shift * (3. + 130. * length(tilt.xz) / tilt.y));
		vec3 bed = lin(vec3(.74, .68, .52)) * (sky_ambient + lin(sky_tint) * max(0., sun_vector.y) * (1. - .97 * sky_state.x)) * .7;
		vec3 sea = water(top, ray, far, depth, bed, smoothstep(0., 7., depth) * .75 + .25, 1.);
		float under = smoothstep(.0, .12, depth);
		glow = mix(glow * mix(1., .62, smoothstep(.6, .0, pos.y)), sea, under);
		c *= (1. - under) * mix(1., .62, smoothstep(.6, .0, pos.y));
	}
	ALBEDO = c;
	EMISSION = glow;
	NORMAL = normalize(mat3(VIEW_MATRIX) * n);
	ROUGHNESS = 1.;
}

void light() {
	DIFFUSE_LIGHT += clamp(dot(NORMAL, LIGHT), 0., 1.) * ATTENUATION * LIGHT_COLOR / PI;
}
