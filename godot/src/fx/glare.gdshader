shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
#include "res://src/fx/air.gdshaderinc"
// A lamp seen from afar: a core of fixed angular size with a soft halo. Instance colour = light, alpha = strength.
uniform float size = 1.;
uniform float least = 3.; // smallest diameter in pixels
uniform float day = .22;
uniform bool signal_lamp = false;
varying flat vec4 light;

void vertex() {
	float scale = length(MODEL_MATRIX[0].xyz);
	vec3 eye = (MODELVIEW_MATRIX * vec4(0., 0., 0., 1.)).xyz;
	float far = max(.3, length(eye));
	float pixel = 2. * far / (abs(PROJECTION_MATRIX[1][1]) * VIEWPORT_SIZE.y);
	float wide = max(scale * size * (.35 + .65 * fx_dark) * (1. + fx_wet * .6), least * pixel * step(.001, scale));
	eye *= 1. - min(.35, .5 / far) ;
	POSITION = PROJECTION_MATRIX * vec4(eye + vec3(VERTEX.xy * wide, 0.), 1.);
	light = vec4(COLOR.rgb, COLOR.a * mix(day, 1., fx_dark));
}

void fragment() {
	float r = length(UV * 2. - 1.);
	float halo = max(0., 1. - r);
	// A small coloured core with a hot centre, and a halo that fades to nothing.
	float core = smoothstep(.2, .07, r);
	if (signal_lamp) {
		// Approach lights must keep their red or white signal even at the centre.
		core = 1. - smoothstep(.19, .37, r);
		ALBEDO = light.rgb * (halo * halo * .65 + core * 2.) * light.a;
	} else {
		ALBEDO = (light.rgb * (halo * halo * halo * .42 + core * 1.5) + vec3(smoothstep(.1, 0., r) * .9)) * light.a;
	}
}
