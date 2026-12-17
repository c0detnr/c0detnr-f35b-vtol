shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
#include "res://src/fx/puff.gdshaderinc"
// Wisps over the catapult tracks. tracks: x0, z0, x1, z1 on the deck.
uniform vec4 tracks[4];
uniform vec3 wind = vec3(.4, 0., 5.);

void vertex() {
	float i = float(INSTANCE_ID);
	vec3 r = hash3(i + 11.);
	float k = fract(fx_time * (.16 + .08 * r.x) + r.y), lap = floor(fx_time * (.16 + .08 * r.x) + r.y);
	vec4 track = tracks[int(mod(i, 4.))];
	vec2 p = mix(track.xy, track.zw, hash1(i * 3.7 + lap));
	float wide = .5 + 3.4 * k;
	vec3 at = vec3(p.x, .1 + wide * .25 + k * 1.1, p.y) + wind * k * k * 1.6;
	float body = smoothstep(0., .15, k) * pow(1. - k, 1.6) * (.30 + .16 * r.z);
	Sprite o = smoke((VIEW_MATRIX * MODEL_MATRIX * vec4(at, 1.)).xyz, VERTEX.xy, wide, r.z * 6.3 + k, i, vec4(vec3(.82, .85, .87), body), vec3(0.), VIEW_MATRIX);
	PLACE(o)
}

void fragment() {
	vec4 c = puff_colour(FRAGCOORD.xy);
	ALBEDO = c.rgb;
	ALPHA = c.a;
}
