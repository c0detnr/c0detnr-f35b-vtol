shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled;
#include "air.gdshaderinc"

void fragment() {
	float wobble = .13 * UV.y * sin(28. * UV.y - sky_state.w * 8.);
	float d = abs(UV.x * 2. - 1. + wobble);
	ALBEDO = sky_ambient * 2. + lin(sky_tint) * .45 * (1. - .95 * sky_state.x);
	ALPHA = UV2.x * (.47 * exp(-19. * d * d) + .29 * (1. - smoothstep(.1, .95, d)));
}
