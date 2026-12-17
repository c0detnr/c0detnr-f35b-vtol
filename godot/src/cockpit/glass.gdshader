shader_type spatial;
// Canopy, gauge covers and the HUD combiner: tint, mirror image of the sky and dirt that only the sun reveals.
render_mode unshaded, fog_disabled, cull_disabled, depth_draw_never, blend_premul_alpha;
#include "cabin.gdshaderinc"

uniform mat4 pose = mat4(1.);
uniform vec4 tint = vec4(.5, .69, .71, .05);
uniform vec3 light;
uniform sampler2DArray detail : filter_linear_mipmap, repeat_enable;
uniform sampler2D sheen : filter_linear_mipmap, repeat_disable;
uniform sampler2D front : filter_linear, repeat_disable;
uniform sampler2D deep : filter_linear, repeat_disable;
uniform vec2 slide;
uniform float coated = 0.;
uniform float wear = 0.;
uniform mat4 screen;
uniform float glare = 0.; // Displays mirrored in the canopy at night
varying vec3 spot;
varying vec3 local;

void vertex() {
	local = VERTEX;
	spot = (pose * vec4(VERTEX, 1.)).xyz;
	VERTEX = spot;
	NORMAL = mat3(pose) * NORMAL;
	MODELVIEW_MATRIX = cabin_view;
}

void fragment() {
	vec3 n = normalize(NORMAL * mat3(cabin_view)), look = normalize(spot - cabin_frame[2].xyz), sun = cabin_frame[1].xyz;
	n = faceforward(n, look, n);
	float fresnel = .04 + .96 * pow(1. - abs(dot(n, look)), 5.);
	vec3 bounce = reflect(look, n);
	vec3 glow = cabin_mirror(bounce, .05) * fresnel;
	vec4 film = vec4(light * tint.rgb * tint.a, tint.a);
	if (coated > 0.) {
		vec4 t = texture(sheen, vec2(.5, .5) + vec2(local.x / .502, -local.y / .281) + slide * vec2(1., -1.));
		film = vec4(light * to_linear(t.rgb) * t.a, t.a) * coated;
	}
	if (wear > 0.) {
		// Unrolled canopy. Fine marks light up towards the sun, smudges in a wider cone.
		vec2 uv = vec2(atan(local.x, max(.025, local.y - .065)) * .73, local.z);
		float toward = max(dot(look, sun), 0.);
		float marks = texture(detail, vec3(uv * 2.3, 4.)).a + texture(detail, vec3(uv.yx * 1.7 + .3, 0.)).a;
		float smear = texture(detail, vec3(uv * .9, 2.)).b;
		float halo = pow(toward, 9.) * .05 + pow(toward, 90.) * .32;
		glow += cabin_sun * halo * wear * (max(marks - .62, 0.) * 1.6 + smoothstep(.45, .75, smear) * .35);
	}
	glow += cabin_sun * pow(max(dot(bounce, sun), 0.), 900.) * 2.5;
	if (glare > 0.) {
		vec3 c = screen[3].xyz, z = screen[2].xyz;
		float t = dot(c - spot, z) / min(dot(bounce, z), -.0001);
		vec3 hit = spot + bounce * t - c;
		vec2 at = vec2(dot(hit, screen[0].xyz), dot(hit, screen[1].xyz)) / vec2(.773, .284);
		float inside = smoothstep(.5, .46, abs(at.x)) * smoothstep(.5, .4, abs(at.y));
		if (t > 0. && inside > 0.) {
			vec2 uv = vec2(.5 + at.x, .5 - at.y);
			vec3 image = vec3(0.);
			for (int i = 0; i < 4; i++) {
				vec2 o = uv + vec2(float(i & 1) - .5, float(i >> 1) - .5) * vec2(.004, .009);
				vec4 a = texture(front, o);
				image += a.rgb * a.rgb + texture(deep, o).rgb * texture(deep, o).rgb * (1. - a.a);
			}
			glow += image * .25 * inside * fresnel * glare;
		}
	}
	// Compatibility also blends in sRGB: only the film keeps its colour then, the added light stays as it is.
	if (OUTPUT_IS_SRGB) film.rgb = to_srgb(film.rgb / max(film.a, .001)) * film.a;
	ALBEDO = film.rgb + glow;
	ALPHA = film.a;
}
