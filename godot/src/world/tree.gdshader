shader_type spatial;
render_mode cull_disabled, specular_disabled, ambient_light_disabled;
#include "air.gdshaderinc"

uniform float range_end = 4600.;
varying vec3 pos;
varying vec4 ink;
varying float deep;

// The mesh is a stack of rings. UV.y is the height, UV.x picks the profile bend, and alpha picks the species.
void vertex() {
	vec3 root = MODEL_MATRIX[3].xyz;
	float d = length(root - CAMERA_POSITION_WORLD);
	float h = VERTEX.y, kind = COLOR.a, r = length(VERTEX.xz);
	bool pine = kind < .58 || COLOR.b > .5;
	// Pines are ragged cones. The others carry a round crown on a trunk.
	float ragged = mix(1., .62, UV.x) * (1. - h * .97);
	float round_crown = sqrt(max(0., 1. - pow((h - .62) / .39, 2.))) * 1.22;
	float wide = pine ? ragged : max(round_crown * mix(1., .86, UV.x), .10 * step(h, .3));
	VERTEX.xz *= wide / max(r, .001) * step(.001, r);
	float a = atan(VERTEX.z, VERTEX.x);
	VERTEX.xz *= 1. + .16 * sin(a * 3. + kind * 40. + h * 9.);
	VERTEX *= 1. - smoothstep(range_end * .86, range_end, d);
	deep = pine ? mix(.50, 1.12, h) : mix(.42, 1.12, smoothstep(.2, .95, h));
	NORMAL = normalize(vec3(VERTEX.x * 1.4, pine ? .30 : (h - .58) * 1.3, VERTEX.z * 1.4) + vec3(0., .12, 0.));
	ink = vec4(COLOR.rgb * mix(.84, 1.2, fract(kind * 7.3)), 1.);
	if (!pine && COLOR.b < .4) ink.rgb *= vec3(1.25, 1.12, .78);
	pos = (MODEL_MATRIX * vec4(VERTEX, 1.)).xyz;
}

void fragment() {
	vec3 eye = pos - CAMERA_POSITION_WORLD;
	float d = length(eye);
	FOG = air(eye / d, d);
	vec3 n = normalize(mat3(INV_VIEW_MATRIX) * NORMAL);
	if (!FRONT_FACING) NORMAL = -NORMAL;
	vec3 c = lin(ink.rgb) * deep * (1. - .25 * sky_state.y);
	ALBEDO = c;
	EMISSION = c * ambient(n);
	ROUGHNESS = 1.;
}

void light() {
	// Leaves pass some light, so the shaded side is never flat black.
	DIFFUSE_LIGHT += clamp(dot(NORMAL, LIGHT) * .8 + .2, 0., 1.) * ATTENUATION * LIGHT_COLOR / PI;
}
