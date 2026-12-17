shader_type spatial;
// Drawn before everything else: only the nearest surface of the cabin, and nothing of the world behind it, gets shaded.
// The Mobile renderer has no depth pass of its own.
render_mode unshaded, cull_disabled, fog_disabled, shadows_disabled;
#include "cabin.gdshaderinc"

uniform vec4 parts[342];

void vertex() {
	int p = (int(CUSTOM0.x) & 127) * 3;
	vec4 v = vec4(VERTEX, 1.);
	vec3 at = (cabin_view * vec4(dot(parts[p], v), dot(parts[p + 1], v), dot(parts[p + 2], v), 1.)).xyz;
	// A little behind the real surface, so that rounding cannot make the two passes fight.
	VERTEX = IN_SHADOW_PASS ? vec3(0.) : at * 1.0004;
	MODELVIEW_MATRIX = mat4(1.);
}

void fragment() {
	ALBEDO = vec3(0.);
}
