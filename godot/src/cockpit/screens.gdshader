shader_type spatial;
// Gauge faces, annunciators, side deck readouts and the wrist watch.
render_mode unshaded, fog_disabled;
#include "cabin.gdshaderinc"

uniform mat4 pose = mat4(1.);
uniform sampler2D faces : filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D alerts : filter_linear, repeat_disable;
uniform sampler2D readout : filter_linear, repeat_disable;
uniform sampler2D watch : filter_linear, repeat_disable;
uniform vec3 ink;
uniform bool wrist = false;
varying flat int id;

void vertex() {
	id = wrist ? 3 : int(CUSTOM0.x) >> 7 & 127;
	VERTEX = (pose * vec4(VERTEX, 1.)).xyz;
	MODELVIEW_MATRIX = cabin_view;
}

// The canvases have no mipmaps: eight samples over the pixel.
vec3 canvas(sampler2D t, vec2 uv) {
	vec2 u = dFdx(uv), v = dFdy(uv);
	vec3 c = vec3(0.);
	for (int i = 0; i < 8; i++) {
		float a = (float(i) + .5) / 8. - .5, b = fract(float(i) * .625 + .0625) - .5;
		c += texture(t, uv + a * u + b * v).rgb;
	}
	return to_linear(c * .125);
}

void fragment() {
	vec3 lit = id == 0 ? to_linear(texture(faces, UV, -.5).rgb) * ink : id == 1 ? canvas(alerts, UV) * 1.15 : id == 2 ? canvas(readout, UV) : canvas(watch, UV) * .8;
	ALBEDO = SHOWN(id == 0 ? lit : screen_colour(lit));
}
