shader_type spatial;
render_mode cull_disabled, specular_disabled, ambient_light_disabled;
#include "air.gdshaderinc"

// Vehicles, trains, ships, sails and balloons. The mesh colour darkens glass and tyres,
// the instance colour is the paint. Alpha is light that the part gives off.
uniform bool belted = false;
varying vec3 pos;
varying vec3 paint;
varying float lamp;

void vertex() {
	paint = COLOR.rgb;
	lamp = COLOR.a;
	if (belted) {
		lamp = 0.;
		float gore = floor(fract(atan(VERTEX.z, VERTEX.x) / TAU) * 12.);
		if (mod(gore, 2.) > .5) paint *= .86;
		if (abs(VERTEX.y + .02) < .15) paint = COLOR.a > .5 ? vec3(.97, .95, .91) : vec3(.18, .29, .43);
	}
	pos = (MODEL_MATRIX * vec4(VERTEX, 1.)).xyz;
}

void fragment() {
	vec3 eye = pos - CAMERA_POSITION_WORLD;
	float d = length(eye);
	FOG = air(eye / d, d);
	vec3 n = normalize(mat3(INV_VIEW_MATRIX) * NORMAL);
	vec3 c = lin(paint) * (1. - .2 * sky_state.y);
	ALBEDO = c;
	EMISSION = c * ambient(n) + c * lamp * 2.5;
	float gloss = pow(1. - abs(dot(n, eye / d)), 4.);
	EMISSION += lin(sky_horizon) * gloss * .25;
	ROUGHNESS = 1.;
}

void light() {
	DIFFUSE_LIGHT += clamp(dot(NORMAL, LIGHT), 0., 1.) * ATTENUATION * LIGHT_COLOR / PI;
}
