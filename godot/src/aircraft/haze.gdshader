shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
#include "res://src/fx/air.gdshaderinc"
// Refraction by the hot plume, on one quad that covers the plume from the nozzle to its tail. Ripples from airframe.js hotMat.
uniform sampler2D screen : hint_screen_texture, repeat_disable, filter_linear;
uniform float amount = 0.;
uniform float reach = 3.;
varying vec2 st;
varying flat float aspect;

void vertex() {
	mat4 mv = VIEW_MATRIX * MODEL_MATRIX;
	vec3 a = (mv * vec4(0., 0., 0., 1.)).xyz, b = (mv * vec4(0., 0., reach, 1.)).xyz, mid = (a + b) * .5;
	vec2 along = b.xy - a.xy;
	float l = length(along);
	vec2 d = l > .01 ? along / l : vec2(0., 1.);
	float wide = .95 + reach * .12;
	aspect = (l * .5 + wide) / wide;
	st = VERTEX.xy * 2.;
	VERTEX = mid + vec3(d * st.y * (l * .5 + wide) + vec2(-d.y, d.x) * st.x * wide, .4);
	NORMAL = vec3(0., 0., 1.);
}

void fragment() {
	vec2 q = vec2(st.x, st.y * aspect);
	float d = length(vec2(q.x, max(0., abs(q.y) - (aspect - 1.))));
	float m = (1. - smoothstep(.2, 1., d)) * (1. - .55 * smoothstep(-.2, 1., st.y));
	float advect = q.y * 17. - fx_time * 11.;
	vec2 ripple = vec2(sin(advect + 2.3 * sin(st.x * 14. + fx_time * 3.)), cos(13. * st.x - 7. * fx_time + sin(advect * .58)));
	ripple += .46 * vec2(cos(advect * 2.7 + st.x * 19.), sin(advect * 2.1 - st.x * 22.));
	float near = clamp(9. / max(1., -VERTEX.z), .12, 1.4);
	ALBEDO = texture(screen, SCREEN_UV + ripple * .0009 * amount * near * m).rgb;
	ALPHA = min(1., m * 2.2) * min(1., amount * 1.6);
}
