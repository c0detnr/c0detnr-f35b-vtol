shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled;
#include "air.gdshaderinc"

uniform float strength = 0.;

void fragment() {
	float a = UV.x * TAU, rim = 1. - abs(dot(normalize(NORMAL), VIEW)), time = sky_state.w;
	float u = UV.y + .04 * sin(a * 9. + time * 13.) + .023 * cos(a * 21. - time * 19.);
	float band = smoothstep(.03, .26, u) * (1. - smoothstep(.31, .94, u));
	ALBEDO = sky_ambient * 2. + lin(sky_tint) * .45 * (1. - .95 * sky_state.x);
	ALPHA = strength * clamp(band * (.35 + .48 * rim + .1 * sin(a * 37. + UV.y * 5.)), 0., 1.);
}
