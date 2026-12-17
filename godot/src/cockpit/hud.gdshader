shader_type spatial;
// Collimated symbology: every point of the glass looks up the direction behind it.
render_mode unshaded, fog_disabled, depth_draw_never, blend_mix;
#include "cabin.gdshaderinc"

uniform mat4 pose;
uniform sampler2D ink : filter_linear, repeat_disable;
uniform sampler2D numerals : filter_linear_mipmap, repeat_disable;
uniform mat3 level;
uniform float centre;
uniform vec2 marker;
uniform float angle;
uniform float power;
varying vec3 spot;
varying vec2 pane;

void vertex() {
	pane = VERTEX.xy * 1620.;
	spot = (pose * vec4(VERTEX, 1.)).xyz;
	VERTEX = spot;
	MODELVIEW_MATRIX = cabin_view;
}

float bar(vec2 p, vec2 a, vec2 b, float w) {
	vec2 q = max(a - p, p - b);
	return max(q.x, q.y) - w;
}

// Distance to the pitch bar of this step.
float ladder(vec2 p, float step5, float thick) {
	float side = abs(p.x), d = bar(vec2(side, p.y), vec2(47., 0.), vec2(step5 == 0. ? 158. : 104., 0.), thick);
	return step5 < 0. ? max(d, mod(side - 47., 21.) - 12.) : d;
}

// Distance to the flight path marker.
float track(vec2 m, float own) {
	float f = abs(length(m) - 13.) - own;
	f = min(f, bar(vec2(abs(m.x), m.y), vec2(14., 0.), vec2(36., 0.), own));
	return min(f, bar(m, vec2(0., 14.), vec2(0., 27.), own));
}

vec4 readout(vec2 uv) {
	return clamp(uv, 0., 1.) == uv ? texture(ink, uv) : vec4(0.);
}

void fragment() {
	// All symbols are an image at infinity: only the direction counts, and the glass is a window that moves in front of it.
	vec3 sight = spot - cabin_frame[2].xyz, world = normalize(level * sight);
	vec2 far = sight.xy / -sight.z * angle, q = far - vec2(0., centre);
	vec2 uv = vec2(.5 + q.x / 768., .5 - q.y / 410.), u = dFdx(uv), v = dFdy(uv);
	vec4 text = vec4(0.);
	for (int i = 0; i < 8; i++) {
		float a = (float(i) + .5) / 8. - .5, b = fract(float(i) * .625 + .0625) - .5;
		text += .125 * readout(uv + a * u + b * v);
	}
	text.rgb = to_linear(text.rgb / max(text.a, .004)) * text.a;
	float height = asin(clamp(world.y, -1., 1.)) * angle, px = max(length(vec2(dFdx(height), dFdy(height))), .001);
	float gap = .0872665 * angle, step5 = floor(height / gap + .5);
	vec2 p = vec2(world.x * angle, height - step5 * gap), m = far - marker;
	float thick = max(step5 == 0. ? 1.7 : 1.1, .62 * px), own = max(1.5, .62 * px);
	float d = ladder(p, step5, thick), f = track(m, own);
	float window = smoothstep(0., 8., min(166. - abs(q.x), min(q.y + 126., 112. - q.y)));
	float core = max(clamp(.5 - d / px, 0., 1.) * window, clamp(.5 - f / px, 0., 1.));
	float rim = max(clamp(.5 - (d - 2.) / px, 0., 1.) * window, clamp(.5 - (f - 2.) / px, 0., 1.)) * .6;
	vec4 lines = vec4(vec3(.242, 1., .418) * core, max(core, rim));
	vec2 c = vec2(p.x - 134., p.y) / vec2(64., 32.);
	vec2 gx = vec2(dFdx(p.x), -dFdx(height)) / vec2(512., 160.), gy = vec2(dFdy(p.x), -dFdy(height)) / vec2(512., 160.);
	if (step5 != 0. && abs(step5) < 18.5 && abs(c.x) < .5 && abs(c.y) < .5) {
		float i = step5 + 18.;
		// Explicit gradients: the cell index jumps between neighbouring pixels.
		vec4 t = textureGrad(numerals, vec2((mod(i, 8.) + .5 + c.x) / 8., (floor(i / 8.) + .5 - c.y) / 5.), gx, gy);
		lines += vec4(to_linear(t.rgb) * t.a, t.a) * window * (1. - lines.a);
	}
	vec4 image = text + lines * (1. - text.a);
	// The back of the glass mirrors a second, faint image, and the bright strokes have a thin halo.
	vec2 twin = vec2(0., 5.5) + cabin_frame[2].xy * 45.;
	float ghost = readout(uv + vec2(twin.x / 768., -twin.y / 410.)).g;
	ghost = max(ghost * ghost, max(clamp(.5 - ladder(p + twin, step5, thick) / px, 0., 1.) * window, clamp(.5 - track(m + twin, own) / px, 0., 1.)));
	float halo = .22 * max(exp(-max(d, 0.) * .3) * window, exp(-max(f, 0.) * .3));
	for (int i = 0; i < 4; i++) {
		float near = readout(uv + vec2(i < 2 ? -4.5 : 4.5, (i & 1) == 0 ? -4.5 : 4.5) / vec2(768., 410.)).g;
		halo += .055 * near * near;
	}
	float light = min(.07 * ghost + halo, .3) * (1. - image.a);
	image += vec4(.242, 1., .418, 1.) * light;
	// The edge of the glass cuts the image off.
	image *= smoothstep(0., 12., min(406. - abs(pane.x), min(pane.y + 231., 223. - pane.y)));
	if (image.a < .004) discard;
	// Any brighter and the film curve washes the green out to white.
	ALBEDO = SHOWN(screen_colour(image.rgb / image.a * vec3(.65, .8, .65)));
	float a = image.a * power, shade = 1. - max(max(image.r, image.g), image.b) / image.a;
	// Blended in linear light, the dark boxes and outlines would let too much of the sky through.
	ALPHA = OUTPUT_IS_SRGB ? a : mix(a, 1. - pow(1. - a, 2.2), clamp(shade, 0., 1.));
}
