shader_type spatial;
render_mode cull_disabled, diffuse_lambert, specular_schlick_ggx;
#include "res://src/fx/air.gdshaderinc"
// Radar-absorbent coating: the painted skin, its relief map, a fine grain that tiles in object space and a grazing sheen.
uniform sampler2D map : source_color, filter_linear_mipmap_anisotropic, hint_default_white;
uniform sampler2D relief : filter_linear_mipmap_anisotropic;
uniform sampler2D detail : filter_linear_mipmap, repeat_enable;
uniform vec3 tint : source_color = vec3(1.);
uniform bool mapped = false;
uniform float roughness = .47;
uniform float metallic = .3;
uniform float wear = 1.;
varying vec3 at;
varying vec3 facing;

void vertex() {
	at = VERTEX;
	facing = NORMAL;
}

void fragment() {
	vec3 side = abs(facing);
	bool top = side.y > max(side.x, side.z) * .9;
	vec2 plane = top ? at.xz : side.x > side.z ? at.zy : at.xy;
	vec4 grain = texture(detail, plane * 2.3);
	vec4 broad = texture(detail, plane * vec2(.09, .06) + .31);
	vec3 albedo = tint;
	float rough = roughness + (broad.b - .5) * .24 * wear + (grain.a - .5) * .16;
	vec3 n = NORMAL;
	vec2 bump = (grain.rg * 2. - 1.) * .05;
	vec3 u = top || side.x <= side.z ? vec3(1., 0., 0.) : vec3(0., 0., 1.), v = top ? vec3(0., 0., 1.) : vec3(0., 1., 0.);
	n += (VIEW_MATRIX * MODEL_MATRIX * vec4(u * bump.x + v * bump.y, 0.)).xyz;
	if (mapped) {
		albedo *= texture(map, UV).rgb;
		vec4 cut = texture(relief, UV);
		vec3 px = dFdx(VERTEX), py = dFdy(VERTEX);
		vec2 tx = dFdx(UV), ty = dFdy(UV);
		vec3 a = cross(py, NORMAL), b = cross(NORMAL, px);
		vec3 t = a * tx.x + b * ty.x, s = a * tx.y + b * ty.y;
		float k = inversesqrt(max(max(dot(t, t), dot(s, s)), 1e-20));
		vec2 d = (cut.rg * 255. / 127.5 - 1.) * .9;
		n += (t * d.x + s * d.y) * k;
		rough += (cut.b - .502) * 1.5;
		albedo *= mix(.42, 1., cut.a);
	}
	albedo *= 1. + (broad.b - .5) * .26 * wear;
	NORMAL = normalize(n);
	float graze = pow(1. - clamp(dot(NORMAL, VIEW), 0., 1.), 4.);
	rough = mix(rough, rough * .62, graze);
	albedo *= vec3(.94, .9, .85) * (1. - .28 * fx_wet);
	ALBEDO = albedo;
	ROUGHNESS = clamp(mix(rough, .2 + grain.a * .12, fx_wet * .75), .08, 1.);
	METALLIC = metallic;
	vec3 world = (INV_VIEW_MATRIX * vec4(NORMAL, 0.)).xyz, seen = (INV_VIEW_MATRIX * vec4(reflect(-VIEW, NORMAL), 0.)).xyz;
	// The ambient light is one flat colour: bellies and undersides of the wings get less of it.
	float open = smoothstep(-1., .7, world.y);
	AO = mix(.42, 1., open);
	float gloss = 1. - ROUGHNESS;
	EMISSION = albedo * fx_night(world.y) * mix(.6, 1., open) + fx_mirror(seen) * (.045 + .5 * graze) * gloss * (.5 + gloss) * mix(.5, 1., open);
	SPECULAR = .62 + .25 * fx_wet;
}
