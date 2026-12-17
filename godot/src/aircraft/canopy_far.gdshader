shader_type spatial;
render_mode blend_premul_alpha, cull_front, depth_draw_never, diffuse_lambert, specular_schlick_ggx;
#include "res://src/fx/air.gdshaderinc"
// Black tinted glass. The same shader with cull_front draws the far side first, so the two walls never swap.
uniform sampler2D detail : filter_linear_mipmap, repeat_enable;
uniform float absorb = .4;
varying vec3 at;

void vertex() { at = VERTEX; }

void fragment() {
	float face = clamp(abs(dot(normalize(NORMAL), VIEW)), 0., 1.);
	float edge = pow(1. - face, 3.);
	vec4 beads = texture(detail, at.xz * 3.);
	NORMAL = normalize(NORMAL + vec3((beads.rg - .5) * (.004 + .09 * fx_wet), 0.));
	ALBEDO = mix(vec3(.045, .048, .052), vec3(.55, .58, .62), edge);
	METALLIC = 1.;
	ROUGHNESS = mix(.045, .13, fx_wet);
	ALPHA = mix(absorb, .95, edge);
}
