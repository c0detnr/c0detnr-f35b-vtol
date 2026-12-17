shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
#include "res://src/fx/air.gdshaderinc"
// Short streaks in a wrapping 26 m volume around the camera.
uniform vec3 travel;
uniform vec3 wind = vec3(0., -.36, 0.);
uniform float clear = 0.; // radius kept dry around the pilot's head
varying float a;

vec3 hash3(float n) { return fract(sin(vec3(n, n + 57.3, n + 113.7) * 12.9898) * vec3(43758.5453, 22578.1459, 19642.3490)); }

void vertex() {
	float tail = VERTEX.y + .5;
	vec3 p = mod(hash3(float(INSTANCE_ID) + 1.) * 26. + travel, 26.) - 13.;
	float r = length(p);
	a = (1. - smoothstep(8., 13., r)) * (.26 + .74 * tail) * smoothstep(clear, clear + .6, r);
	vec3 eye = mat3(VIEW_MATRIX) * (p + wind * tail), axis = mat3(VIEW_MATRIX) * normalize(wind);
	vec3 side = cross(axis, normalize(eye));
	float wide = max(.0045, 1.5 * -eye.z / (abs(PROJECTION_MATRIX[1][1]) * VIEWPORT_SIZE.y));
	VERTEX = eye + normalize(side + vec3(1e-5, 0., 0.)) * VERTEX.x * 2. * wide;
	NORMAL = vec3(0., 0., 1.);
}

void fragment() {
	float body = 1. - abs(UV.x * 2. - 1.);
	ALBEDO = fx_sky * 1.15 + fx_sun_color * .16 + .02;
	ALPHA = a * body * (.15 + .42 * fx_wet);
}
