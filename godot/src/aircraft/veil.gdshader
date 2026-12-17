shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
#include "res://src/fx/air.gdshaderinc"
// Vapour over the wings under load.
uniform sampler2D foam : filter_linear_mipmap, repeat_enable;
uniform float strength = 0.;

void fragment() {
	float flow = texture(foam, vec2(UV.x * .8, UV.y * .45 - fx_time * 1.9)).b, torn = texture(foam, vec2(UV.x * 1.7, UV.y - fx_time * 3.1)).b;
	float shape = smoothstep(0., .22, UV.y) * smoothstep(1., .45, UV.y) * smoothstep(0., .25, UV.x) * smoothstep(1., .6, UV.x);
	ALBEDO = fx_sky * .95 + fx_sun_color * .62;
	ALPHA = clamp(strength * shape * smoothstep(.32, .95, flow * .7 + torn * .5 + strength * .28), 0., 1.);
}
