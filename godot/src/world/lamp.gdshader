shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;
#include "air.gdshaderinc"

varying vec4 ink;

// A small glare facing the camera. Far lamps keep the size of a pixel and lose brightness instead.
void vertex() {
	vec3 centre = MODEL_MATRIX[3].xyz;
	float size = max(length(MODEL_MATRIX[0].xyz), max(length(MODEL_MATRIX[1].xyz), length(MODEL_MATRIX[2].xyz)));
	vec3 eye = centre - CAMERA_POSITION_WORLD;
	float d = length(eye), wide = max(size * 1.9, d * .0024);
	vec4 view = VIEW_MATRIX * vec4(centre - eye / d * min(2., d * .3), 1.);
	view.xy += VERTEX.xy * wide;
	VERTEX = view.xyz;
	POSITION = PROJECTION_MATRIX * view;
	float spread = size * 1.9 / wide;
	float power = mix(.35, 1., sky_state.x) * max(spread * spread, .16 * exp(-d / 9000.));
	ink = vec4(lin(COLOR.rgb) * power * (1. - air(eye / d, d).a), 1.);
}

void fragment() {
	float r = length(UV - .5) * 2.;
	float core = smoothstep(.34, .12, r), halo = pow(max(0., 1. - r), 3.);
	ALBEDO = ink.rgb * (core * 6. + halo * .9) + vec3(dot(ink.rgb, vec3(.5))) * core * 2.;
}
