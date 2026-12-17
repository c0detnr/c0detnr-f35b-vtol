shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled;
#include "air.gdshaderinc"

const float BOX = 44.;
uniform vec3 drift;
uniform float amount;
varying float fade;

void vertex() {
	vec3 p = mod(VERTEX - drift, BOX) - BOX / 2.;
	vec4 view = VIEW_MATRIX * vec4(CAMERA_POSITION_WORLD + p, 1.);
	fade = (1. - smoothstep(14., 22., length(p))) * smoothstep(1.5, 4., -view.z);
	// Between 1.5 and 7 pixels of a 1080 line picture.
	float size = clamp(46. / max(.01, -view.z), 1.5, 7.) * -view.z / PROJECTION_MATRIX[1][1] / 1080.;
	view.xy += UV * size;
	POSITION = PROJECTION_MATRIX * view;
}

void fragment() {
	ALBEDO = sky_ambient * 2.2 + lin(sky_tint) * .35 * (1. - sky_state.x);
	ALPHA = amount * fade * (1. - smoothstep(.4, 1., length(UV)));
}
