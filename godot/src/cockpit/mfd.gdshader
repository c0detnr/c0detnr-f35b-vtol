shader_type spatial;
// Two layers under one cover glass: text in front, graphics further behind.
render_mode unshaded, fog_disabled;
#include "cabin.gdshaderinc"

const vec2 size = vec2(.773, .284);
uniform mat4 pose;
uniform sampler2D front : filter_linear, repeat_disable;
uniform sampler2D deep : filter_linear, repeat_disable;
uniform sampler2D film : filter_linear, repeat_disable;
uniform vec3 tone = vec3(1.);
uniform vec3 power = vec3(1.);
uniform vec3 filming = vec3(0.);
uniform vec2 lean[3];
uniform float spread;
uniform vec3 eye;
uniform float day;
varying vec2 spot;

void vertex() {
	spot = VERTEX.xy;
	VERTEX = (pose * vec4(VERTEX, 1.)).xyz;
	NORMAL = mat3(pose) * NORMAL;
	MODELVIEW_MATRIX = cabin_view;
}

void fragment() {
	// Down is positive in UV, up in the layer offsets.
	vec2 uv = UV;
	float pane = clamp(floor(uv.x * 3.), 0., 2.);
	int i = int(pane);
	vec2 slide = lean[i] + spread * (spot - vec2((pane - 1.) * size.x / 3., 0.));
	vec2 below = uv + slide * vec2(1., -1.) / size, u = dFdx(uv), v = dFdy(uv);
	below = clamp(below, vec2((pane + .014) / 3., .006), vec2((pane + .986) / 3., .994));
	vec4 text = vec4(0.);
	vec3 scene = vec3(0.);
	for (int k = 0; k < 4; k++) {
		vec2 o = k == 0 ? vec2(.125, .375) : k == 1 ? vec2(-.375, .125) : k == 2 ? vec2(.375, -.125) : vec2(-.125, -.375);
		vec2 d = o.x * u + o.y * v;
		text += .25 * texture(front, uv + d);
		scene += .25 * texture(deep, below + d).rgb;
	}
	scene = to_linear(scene);
	vec2 rim = vec2(min(fract(uv.x * 3.), 1. - fract(uv.x * 3.)), min(uv.y, 1. - uv.y));
	scene *= .35 + .65 * smoothstep(0., .07, min(rim.x, rim.y));
	// The canvas holds colour times coverage.
	vec3 col = to_linear(text.rgb / max(text.a, .004)) * text.a + scene * (1. - text.a);
	if (filming[i] > 0.) {
		// The camera picture, 480 x 312 canvas pixels at (16, 108).
		vec2 f = (vec2(fract(uv.x * 3.) * 512., uv.y * 568.) - vec2(16., 108.)) / vec2(480., 312.);
		if (f.x > 0. && f.y > 0. && f.x < 1. && f.y < 1.) col = to_linear(texture(film, f).rgb);
	}
	col *= tone * power[i];
	float band = spot.x + .55 * spot.y - 1.5 * eye.x + .5 * eye.y;
	float sheen = .5 * smoothstep(.1, .16, band) * (1. - smoothstep(.2, .31, band)) + .35 * smoothstep(-.3, -.27, band) * (1. - smoothstep(-.25, -.2, band));
	sheen += .4 * smoothstep(-.02, .2, spot.y - .5 * (eye.y - .21));
	// Sunlight on the cover glass: a soft gleam around its mirror image.
	vec3 n = normalize(mat3(pose)[2]), at = (pose * vec4(spot, 0., 1.)).xyz, look = normalize(at - cabin_frame[2].xyz);
	vec3 bounce = reflect(look, n);
	float gleam = pow(max(dot(bounce, cabin_frame[1].xyz), 0.), 60.);
	ALBEDO = SHOWN(screen_colour(col) + vec3(.62, .82, 1.) * sheen * .02 * day + cabin_sun * gleam * .05);
}
