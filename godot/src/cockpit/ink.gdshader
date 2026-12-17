shader_type spatial;
// Engraved and printed text. Backlit, so it does not react to the sun.
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never;
#include "cabin.gdshaderinc"

uniform vec4 parts[342];
uniform sampler2D atlas : filter_linear_mipmap_anisotropic, repeat_disable;
uniform vec3 ink;

void vertex() {
	int p = (int(CUSTOM0.x) & 127) * 3;
	vec4 v = vec4(VERTEX, 1.);
	VERTEX = vec3(dot(parts[p], v), dot(parts[p + 1], v), dot(parts[p + 2], v));
	MODELVIEW_MATRIX = cabin_view;
}

void fragment() {
	vec4 t = texture(atlas, UV, -.6);
	ALBEDO = SHOWN(to_linear(t.rgb) * ink);
	// The small prints keep their weight when the mipmaps thin them out.
	ALPHA = clamp(t.a * 1.25, 0., 1.);
}
