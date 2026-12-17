shader_type spatial;
// Standing beads and running drops on the canopy. They bend the picture behind them.
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never;
#include "cabin.gdshaderinc"

uniform mat4 pose;
uniform float speed;
uniform vec2 drip;
uniform sampler2D background : hint_screen_texture, filter_linear, repeat_disable;
varying vec3 pane;

void vertex() {
	pane = VERTEX;
	VERTEX = (pose * vec4(VERTEX, 1.)).xyz;
	MODELVIEW_MATRIX = cabin_view;
}

vec3 hash(vec2 id) {
	vec3 r = fract(id.xyx * vec3(.1031, .1030, .0973));
	r += dot(r, r.yzx + 33.33);
	return fract((r.xxy + r.yxx) * r.zyx);
}

vec3 bead(vec2 p, float motion) {
	vec3 r = hash(floor(p));
	vec2 q = fract(p) - .5 - (r.xy - .5) * .52;
	q.x += motion * .037 * sin(cabin_frame[3].w * 1.7 + r.y * 31.);
	q.y *= 1. - motion * .25;
	float radius = mix(.052, .171, r.z * r.z) * (1. - speed * .28), d = length(q) / radius;
	float fade = smoothstep(.14, .43, r.x) * smoothstep(.0, .14, cabin_frame[3].y);
	return vec3(q / radius, 1.) * fade * (1. - smoothstep(.78, 1.06, d));
}

// A drop that runs back along the canopy and leaves a thinning trail.
vec3 streak(vec2 p) {
	p.y -= drip.y * 9.;
	float lane = floor(p.x);
	vec3 r = hash(vec2(lane, 17.));
	p.y = p.y * .22 + r.x * 7.;
	vec3 s = hash(vec2(lane, floor(p.y)));
	float y = fract(p.y), x = fract(p.x) - .5 - (s.x - .5) * .5 - .05 * sin(p.y * 21. + r.y * 9.);
	float width = mix(.05, .13, s.y), head = smoothstep(.0, .05, y) * (1. - smoothstep(.05, .85, y));
	float on = step(.62 - .3 * cabin_frame[3].y, s.z) * smoothstep(.12, .5, speed);
	return vec3(x / width, (y - .06) * 3., 1.) * on * head * (1. - smoothstep(.6, 1., abs(x) / width));
}

void fragment() {
	float wet = cabin_frame[3].y, dark = cabin_frame[3].x;
	vec2 uv = vec2(atan(pane.x, max(.025, pane.y - .065)) * .73, pane.z);
	vec3 small = bead(uv * 58., 0.), large = bead((uv - drip) * vec2(24., 24. / (1. + speed * 2.)), 1.), run = streak(uv * vec2(30., 9.));
	vec3 drop = large.z > small.z ? large : small;
	if (run.z > drop.z) drop = run;
	vec2 grad = vec2(dFdx(drop.z), -dFdy(drop.z));
	if (drop.z < .005) discard;
	vec2 normal = normalize(grad + vec2(.00001)) * .35 + drop.xy;
	vec3 color = texture(background, clamp(SCREEN_UV + normal * vec2(.014, -.014), vec2(.001), vec2(.999))).rgb;
	if (OUTPUT_IS_SRGB) color = to_linear(color);
	float rim = length(normal), glint = pow(max(0., dot(normal, vec2(-.45, .89))), 4.);
	ALBEDO = SHOWN(color * (.79 - .36 * min(rim, 1.2)) + (cabin_horizon * 1.6 + cabin_sun * .25) * (glint * .95 + .05 + rim * .2) * (1. - dark * .45));
	ALPHA = drop.z * min(1., wet * 1.62);
}
