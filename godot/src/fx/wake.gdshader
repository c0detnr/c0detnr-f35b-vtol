shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, shadows_disabled;
#include "res://src/fx/air.gdshaderinc"
// Foam around a ship that makes way towards -Z: bow wave, hull wash and the turbulent wake. Drawn on a flat sheet just above the sea.
uniform sampler2D foam : filter_linear_mipmap_anisotropic, repeat_enable;
uniform float bow = -166.;
uniform float stern = 160.;
uniform float beam = 19.;
varying vec3 at;

void vertex() {
	at = VERTEX;
	VERTEX = (inverse(MODEL_MATRIX) * vec4(mix((MODEL_MATRIX * vec4(VERTEX, 1.)).xyz, CAMERA_POSITION_WORLD, .0006), 1.)).xyz;
}

void fragment() {
	float z = at.z, x = abs(at.x), l = stern - bow;
	float half_beam = beam * smoothstep(bow - 2., bow + l * .36, z) * (1. - .12 * smoothstep(stern - 40., stern, z));
	float along = z - bow, aft = max(0., z - stern);
	float off = x - half_beam;
	vec2 flow = vec2(at.x, z - fx_time * 7.5);
	vec4 big = texture(foam, flow * .021), small = texture(foam, flow * .083 + big.b * .12);
	float ragged = (big.b - .5) * 2.;
	// Bow wave: a crest that leaves the stem at a constant angle and breaks up.
	float crest = along * .34 + 1.5;
	float wave = exp(-pow((x - crest - ragged * 2.) / (1.4 + along * .022), 2.)) * smoothstep(-6., 4., along) * exp(-along * .011);
	float inner = smoothstep(crest, crest * .35, x) * step(0., off) * exp(-along * .018) * .7 * smoothstep(-2., 6., along);
	// Wash along the side.
	float skirt = smoothstep(5.5 + ragged * 3., 0., off) * step(-.5, off) * smoothstep(0., 30., along) * (1. - smoothstep(stern - 4., stern + 30., z)) * .62;
	// Wake: two bright edges and a slowly closing churned band.
	float wide = beam * .92 + aft * .055, inside = smoothstep(wide * 1.12, wide * .7, x + ragged * 4.);
	float churn = step(.001, aft) * inside * (exp(-aft * .012) * .95 + exp(-aft * .0026) * .4);
	float rails = step(.001, aft) * exp(-pow((x - wide * .86) / (2.2 + aft * .012), 2.)) * exp(-aft * .0035) * .55;
	float cover = wave + max(inner, skirt) + churn + rails;
	float web = small.r * .75 + big.r * .5 + small.g * .18;
	float a = smoothstep(.18, .95, cover * (.35 + web * 1.15)) * step(0., off + step(stern, z) * 100.);
	a *= smoothstep(150., 110., x) * smoothstep(1180., 700., z);
	ALBEDO = (fx_sky * .92 + fx_sun_color * max(.12, fx_sun.y) * .95) * mix(vec3(.55, .78, .82), vec3(.96), smoothstep(.25, .9, a));
	ALPHA = a * .88;
}
