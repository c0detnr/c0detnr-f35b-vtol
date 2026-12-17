shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, shadows_disabled;
// Rubber left by a touchdown.
uniform sampler2D detail : filter_linear_mipmap, repeat_enable;
varying flat float strength;

void vertex() { strength = COLOR.a; }

void fragment() {
	float tread = smoothstep(0., .2, UV.x) * smoothstep(1., .8, UV.x) * (.72 + .28 * smoothstep(.05, .12, abs(UV.x - .5)));
	float worn = texture(detail, vec2(UV.x * .2, UV.y * .9)).a;
	ALBEDO = vec3(.012);
	ALPHA = strength * tread * smoothstep(0., .08, UV.y) * smoothstep(1., .5, UV.y) * (.45 + .75 * worn);
}
