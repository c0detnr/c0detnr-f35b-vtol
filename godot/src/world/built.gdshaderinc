#include "water.gdshaderinc"

uniform sampler2D noise_map : repeat_enable, filter_linear_mipmap_anisotropic;
varying vec3 pos;
varying vec2 at;
varying flat float style;
varying flat float variant;
varying flat vec4 room; // Free, seed of the building, width of the wall, height of the roof.

float box_mark(vec2 p, vec2 b) {
	return 1. - step(0., max(abs(p.x) - b.x, abs(p.y) - b.y));
}

// The same marks with edges as wide as a pixel, so thin paint fades out instead of crawling.
float stripe(float x, float half_width, float w) {
	return smoothstep(half_width + w, half_width - w * .5, abs(x)) * min(1., half_width * 2.4 / w);
}

void vertex() {
	at = UV;
	style = floor(COLOR.a * 255. + .5);
	variant = 3.;
	room = vec4(0., .37, 0., 1000.);
	if (style >= 32.) {
		// See Generator::face.
		variant = mod(style, 16.);
		style = style >= 48. ? 6. : 1.;
		vec2 code = floor(UV / vec2(256., 512.));
		vec3 ink = floor(COLOR.rgb * 255. + .5);
		room = vec4(0., fract(dot(ink, vec3(.1731, .3719, .5923))), code.x * .5, code.y);
		at = vec2(UV.x - code.x * 256. - 128., UV.y - code.y * 512. - 480. + code.y);
	}
	vec4 world = MODEL_MATRIX * vec4(VERTEX, 1.);
	// Supports end at the water line.
	world.y = max(world.y, 0.);
	pos = world.xyz;
	POSITION = PROJECTION_MATRIX * VIEW_MATRIX * world;
	// Separate markings from underlying pavement even at grazing angles.
	float k = style;
	float lift = k == 7. ? 1. : k == 3. || k == 13. ? 2. : k == 4. || k == 11. || k == 12. ? 3. : k >= 8. && k <= 10. ? 4. : k == 17. ? 3. : 0.;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	POSITION.z -= lift * .0000003 * POSITION.w;
#else
	POSITION.z *= 1. + lift * .0006;
#endif
	VERTEX = (VIEW_MATRIX * world).xyz;
	NORMAL = normalize(mat3(VIEW_MATRIX) * NORMAL);
}

#ifdef DEPTH_ONLY
// Towers hide towers. Their depth comes first, so the costly walls are shaded once per pixel.
void fragment() {
	ALBEDO = vec3(0.);
}
#else
void fragment() {
#ifdef FADING
	// Complementary coverage keeps the old skyline until the next level is ready.
	float mask = fract(52.982 * fract(dot(FRAGCOORD.xy, vec2(.06711, .005837))));
	if (fade >= 0. ? mask >= fade : mask < 1. + fade) discard;
#endif
	vec3 eye = pos - CAMERA_POSITION_WORLD;
	float d = length(eye), k = style, dark = sky_state.x;
	vec3 ray = eye / d;
	FOG = air(ray, d);
	vec3 n = normalize(mat3(INV_VIEW_MATRIX) * NORMAL);
	if (dot(n, ray) > 0.) n = -n;
	vec2 p = at, aq = abs(at);
	vec2 foot = max(fwidth(at), vec2(.0001));
	float blur = max(foot.x, foot.y);
	vec3 c = COLOR.rgb, glow = vec3(0.);
	float lift = 1.;
	if (k == 1. || k == 6.) {
		// Windows. The variant picks the size of the bays, the kind of wall and the glass.
		bool glassy = k == 6.;
		float seed = room.y, s1 = fract(variant * .4375 + .1), s2 = fract(variant * .3125 + seed * .3), s3 = fract(variant * .6875 + .35);
		bool curtain = glassy && variant < 10., ribbon = !curtain && s1 > .55;
		vec2 size = curtain ? vec2(mix(1.7, 3.6, s1), mix(3.7, 4.4, s2)) : vec2(mix(2.7, 4.6, s2), mix(3.2, 3.9, s3));
		// Whole bays fit the wall, so no window is cut at a corner.
		if (room.z > 0.) size.x = room.z / max(1., round(room.z / size.x));
		vec2 b = curtain ? (s3 > .5 ? vec2(.475, .42) : vec2(.455, .488)) : ribbon ? vec2(.49, .24) : vec2(mix(.24, .36, s3), mix(.27, .37, s2));
		float over = p.y - room.w; // Below the roof this is negative.
		bool street = p.y < 4.6 && room.w < 900.;
		if (street) { size = vec2(size.x * 2., 5.4); b = vec2(.455, .37); }
		vec2 win = vec2(p.x + room.z * .5, p.y) / size, tile = fract(win) - .5, w = foot / size, id = floor(win);
		// Coverage of a pane by its own pixel, then its average once the panes are smaller than pixels.
		vec2 clear = 1. - smoothstep(vec2(.30), vec2(.95), w);
		float sharp = min(clear.x, clear.y);
		vec2 edge = clamp((b - abs(tile)) / max(w, vec2(.0001)) + .5, vec2(0.), vec2(1.));
		edge = mix(2. * b, edge, clear);
		float pane = edge.x * edge.y * step(over, -1.3);
		float side = floor(dot(round(n.xz), vec2(1., 2.)) + 3.);
		vec4 dice = fract(sin(vec4(dot(id, vec2(17.23, 63.72)), dot(id, vec2(39.34, 11.13)), id.y * 12.98, dot(id, vec2(7.1, 91.7))) + seed * 97. + side * 5.3) * vec4(734.87, 437.58, 291.3, 913.7));

		float lean = (dice.y - .5) * .035 * sharp;
		vec3 r = reflect(ray, normalize(n + vec3(lean, lean * .6, -lean)));
		vec3 high = vec3(r.x, abs(r.y) + .03, r.z);
		vec3 sky = sky_base(normalize(high));
		float puff = texture(noise_map, r.xz / (abs(r.y) + .25) * .06 + pos.xz * .00003).r;
		sky = mix(sky, sky_cloud, .65 * smoothstep(.48, .66, puff) * smoothstep(0., .2, r.y));
		// Below the horizon the glass shows the streets and the buildings opposite.
		sky = mix(sky, mix(sky_horizon, vec3(.29, .37, .45), .66) * (1. - .75 * dark), smoothstep(.06, -.10, r.y + (dice.x - .5) * .03 * sharp));
		float fresnel = .05 + .95 * pow(1. - abs(dot(ray, n)), 5.);
		if (curtain) fresnel = mix(.42, 1., fresnel);

		// Walls: streaks and stains, slab lines between the floors, a dark plinth.
		vec3 wall = c;
		if (curtain) wall = mix(c * .75, vec3(.74, .76, .77), step(.4, s2) * .8);
		float stain = texture(noise_map, vec2((pos.x + pos.z) / 24., pos.y / 160.)).r;
		wall *= .86 + .26 * stain;
		wall *= 1. - .16 * sharp * smoothstep(.40, .47, abs(tile.y)) * (curtain ? 0. : 1.);
		if (over > -1.3) wall *= .92;
		// A frame and its shade above the glass make the windows look set back.
		float reveal = edge.x * smoothstep(b.y - .16, b.y, tile.y) * edge.y * sharp * (curtain ? .25 : .6);
		float blind = step(.72, dice.w) * sharp * (curtain ? .25 : .55);
		vec3 tint = curtain ? mix(c, vec3(.16, .20, .23), .62) : vec3(.10, .13, .15);
		vec3 glass = mix(tint * .62, vec3(.62, .60, .55), blind * step(tile.y, b.y) * step(.2 - dice.x * .8, tile.y));
		if (street) glass *= .6;
		c = mix(wall, glass * (1. - reveal), pane);
		vec3 gleam = lin(sky) * mix(vec3(1.), lin(min(c * 1.9 + .25, vec3(1.))), curtain ? .45 : 0.);
		glow = gleam * fresnel * pane * (1. - reveal) * (1. - .3 * blind);
		if (dark < .9) glow += lin(sky_tint) * pow(max(dot(r, sun_vector), 0.), 900.) * 5. * pane * fresnel * (1. - .95 * dark) * (1. - sky_state.y) * sharp;

		// About a quarter of the rooms are lit. Busy and empty floors, warm homes and cool offices, dim and bright rooms.
		if (dark > .02) {
		float busy = glassy ? .10 + .42 * dice.z * dice.z : .14 + .24 * dice.z;
		if (street) busy = .62;
		float on = smoothstep(1. - busy, 1.02 - busy, dice.x), power = .16 + .84 * dice.y * dice.y;
		float cool = glassy ? step(.45, fract(dice.y * 7. + seed)) : step(.86, fract(dice.y * 7.));
		vec3 bulb = mix(mix(vec3(1., .60, .27), vec3(1., .80, .52), dice.w), vec3(.80, .91, 1.), cool * .85);
		float room_light = on * power * (.55 + .9 * smoothstep(-b.y, b.y, tile.y)) * (1. - .55 * blind);
		vec3 night = mix(lin(vec3(1., .78, .52)) * .045, lin(bulb) * room_light * .62, sharp);
		glow += night * pane * dark;
		// Shop fronts and street lamps wash the first floors.
		if (room.w < 900.) glow += lin(vec3(1., .66, .34)) * c * .20 * exp(-max(p.y, 0.) * .16) * dark;
		}
		if (room.w < 900.) lift = mix(.55, 1., smoothstep(-1., 13., p.y));
		else lift = mix(.72, 1., smoothstep(12., 18., pos.y));
	} else if (k == 2.) {
		float ring = length(p), w = blur;
		float h = max(box_mark(aq - vec2(7., 0.), vec2(1.65, 11.)), box_mark(p, vec2(8., 1.6)));
		c = mix(c, vec3(.93, .80, .30), max(h, stripe(ring - 25., 1.3, w)));
		glow = vec3(.02, .9, .45) * stripe(ring - 28., 1., w) * dark * 1.6;
	} else if (k == 3. || k == 4.) {
		if (k == 4.) { p = p.yx; foot = foot.yx; }
		float fine = 1. - smoothstep(700., 2200., d);
		c *= .92 + .16 * texture(noise_map, pos.xz / 64.).r;
		c += vec3(.5) * stripe(p.x, .16, foot.x) * step(.42, fract(p.y / 13.)) * fine;
		float pool = exp(-.016 * pow(mod(p.y, 34.) - 17., 2.) - .03 * pow(abs(p.x) - 5., 2.));
		glow = lin(vec3(1., .70, .42)) * mix(.055, .008 + .20 * pool, fine) * dark;
		glow += lin(vec3(1., .72, .42)) * 5. * dark * fine * box_mark(vec2(abs(p.x) - 8., mod(p.y, 34.) - 17.), vec2(.4, .5));
	} else if (k == 7. || k == 0. || k == 13.) {
		float grit = texture(noise_map, (abs(n.y) > .6 ? pos.xz : vec2(pos.x + pos.z, pos.y)) / 48.).r;
		c *= 1. + (grit - .5) * .22 * (1. - smoothstep(600., 3000., d));
		if (k == 13.) c *= .86 + .18 * smoothstep(.55, .95, abs(p.x) * .9);
	} else if (k == 8.) {
		float w = foot.x;
		float marks = max(stripe(aq.x - 35., .6, w) * step(aq.y, 1370.), stripe(p.x, .5, w) * step(.47, fract(aq.y / 60.)));
		// Read 36 from the south and 18 from the north. Rotate both axes at the far end.
		if (abs(aq.y - 1220.) < 26. && aq.x < 18.) {
			vec2 q = vec2(p.x * sign(p.y), aq.y - 1220.);
			float x = abs(q.x) - 8.;
			float bars = box_mark(vec2(x, abs(q.y) - 16.), vec2(6., 2.));
			bars = max(bars, box_mark(vec2(x, q.y), vec2(6., 2.)));
			if (q.x < 0.) {
				marks = p.y > 0. ? max(bars, box_mark(vec2(x + 4., q.y), vec2(2., 18.)))
					: box_mark(vec2(x, q.y), vec2(2., 18.));
			} else {
				float sides = box_mark(vec2(abs(x) - 4., q.y), vec2(2., 16.));
				if (p.y > 0. && x > 0. && q.y < 0.) sides = 0.;
				marks = max(bars, sides);
			}
		}
		if (aq.y > 1280. && aq.y < 1340. && aq.x < 30.) marks = step(.4, fract(aq.x / 5.));
		if (aq.y > 985. && aq.y < 1030.) marks = max(marks, box_mark(vec2(aq.x - 10., 0.), vec2(3.5, 1.)));
		// Tyre marks darken both touchdown zones.
		float rubber = exp(-pow((aq.y - 980.) / 210., 2.)) * exp(-pow((aq.x - 5.) / 5.5, 2.));
		c *= (1. - .42 * rubber) * (.9 + .2 * texture(noise_map, pos.xz / 32.).r);
		c = mix(c, vec3(.90), marks);
		glow = vec3(.35, .68, 1.) * 5. * box_mark(vec2(aq.x - 36., mod(p.y, 22.) - 11.), vec2(.6, .8)) * dark;
	} else if (k == 9.) {
		float near = 1. - smoothstep(250., 900., d);
		c *= mix(.9, .72 + .4 * step(.5, fract(p.x / 1.4)), near);
		c += vec3(.32) * stripe(abs(abs(p.y) - 2.3) - .75, .08, foot.y);
	} else if (k == 10.) {
		// Motorway: median, three lanes each way, shoulders, lamps on the median.
		float q = aq.x, w = foot.x, fine = 1. - smoothstep(1200., 3600., d);
		float marks = max(stripe(q - 1.9, .14, w), stripe(q - 12.9, .14, w));
		marks = max(marks, (stripe(q - 5.5, .12, w) + stripe(q - 9.2, .12, w)) * step(.6, fract(p.y / 16.)));
		c *= .90 + .18 * texture(noise_map, pos.xz / 64.).r - .05 * exp(-pow((mod(q - 1.9, 3.7) - 1.85) * 1.1, 2.));
		c += marks * .42 * fine;
		c = mix(c, vec3(.50, .51, .48), 1. - step(.9, q));
		float pool = exp(-.0065 * pow(mod(p.y, 48.) - 24., 2.) - .006 * q * q);
		glow = lin(vec3(1., .66, .32)) * mix(.16, .02 + .42 * pool, fine) * dark;
	} else if (k == 11.) {
		c += .34 * stripe(p.x, .14, foot.x) * step(.5, fract(p.y / 12.)) * (1. - smoothstep(500., 1500., d));
		glow = lin(vec3(1., .62, .28)) * .03 * dark;
	} else if (k == 15.) {
		c *= .90 + .10 * step(.12, fract((p.x + p.y * 0.) / 1.2)) * (1. - smoothstep(200., 700., d));
		float door = box_mark(vec2(mod(p.x, 14.) - 7., p.y + 1.), vec2(4.2, 4.5));
		c = mix(c, vec3(.22, .29, .32), door * .8);
		glow = lin(vec3(1., .78, .42)) * door * step(2.5, p.y) * dark * 1.4;
		lift = mix(.72, 1., smoothstep(12., 18., pos.y));
	} else if (k == 16.) {
		c *= .79 + .21 * step(.065, fract(p.x / 3.5));
		c *= .73 + .27 * step(.09, fract(p.y / 4.));
	} else if (k == 17.) {
		glow = lin(c) * mix(.6, 7., dark);
	} else if (k == 14.) {
		c = mix(c, vec3(.75, .8, .86), .6 * (1. - step(.06, min(fract(p.x / 3.5), fract(p.y / 3.5)))) * (1. - smoothstep(300., 900., d)));
		glow = lin(sky_base(normalize(vec3(reflect(ray, n).x, abs(reflect(ray, n).y) + .05, reflect(ray, n).z)))) * .22;
	}
	c = lin(max(c, vec3(0.))) * (1. - .30 * sky_state.y);
	ALBEDO = c;
	// Light from the ground and from other walls reaches the shaded sides.
	EMISSION = c * ambient(n) * lift * mix(1.35, 1., abs(n.y)) + glow;
	NORMAL = normalize(mat3(VIEW_MATRIX) * n);
	ROUGHNESS = 1.;
}

void light() {
	DIFFUSE_LIGHT += clamp(dot(NORMAL, LIGHT), 0., 1.) * ATTENUATION * LIGHT_COLOR / PI;
}
#endif
