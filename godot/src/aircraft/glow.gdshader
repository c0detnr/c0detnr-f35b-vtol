shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, shadows_disabled;
#include "res://src/fx/air.gdshaderinc"
// Hot turbine face behind the nozzle. heat and tone come from the engine, see airframe.gd and effects.gd.
uniform vec3 tone = vec3(1., .3185, .0648);
uniform float heat = 0.;
varying vec3 at;

void vertex() { at = VERTEX; }

void fragment() {
	float r = length(at.xy);
	float swirl = .86 + .14 * sin(atan(at.y, at.x) * 18. + r * 14.) * sin(r * 40. - fx_time * 23.);
	ALBEDO = tone * (1. + 2.6 * heat * heat) * swirl * mix(1.15, .3, smoothstep(.08, .46, r));
	ALPHA = clamp(heat, 0., 1.);
}
