#include "res://src/fx/air.gdshaderinc"
// Sprites placed by the vertex shader. Everything is premultiplied: smoke covers, light only adds (alpha 0).
// A user shader calls smoke(), dot_light() or streak() once per instance, or skip().
uniform sampler2D puffs : filter_linear_mipmap, hint_default_white;
varying flat vec4 tone;
varying flat vec4 look;   // x sprite, y 0 smoke 1 dot 2 streak 3 ring, zw spin
varying flat vec4 ember;  // rgb inner fire, a forward scatter towards the sun
varying flat vec3 sunEye;
varying vec2 corner;

float hash1(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
vec3 hash3(float n) { return fract(sin(vec3(n, n + 57.3, n + 113.7) * 12.9898) * vec3(43758.5453, 22578.1459, 19642.3490)); }

struct Sprite { vec3 eye; vec4 tone; vec4 look; vec4 ember; vec3 sun; vec2 corner; };
#define PLACE(o) VERTEX = o.eye; NORMAL = vec3(0., 0., 1.); tone = o.tone; look = o.look; ember = o.ember; sunEye = o.sun; corner = o.corner;

Sprite sprite(vec3 eye, vec2 c, float kind, vec4 colour) {
	return Sprite(eye, colour, vec4(0., kind, 1., 0.), vec4(0.), vec3(0., 1., 0.), c * 2.);
}

Sprite skip() {
	return Sprite(vec3(0., 0., 10.), vec4(0.), vec4(0.), vec4(0.), vec3(0., 1., 0.), vec2(0.));
}

// Centres are in view space. Local names must not repeat a uniform of the including shader.
Sprite smoke(vec3 eye, vec2 c, float diameter, float spin, float id, vec4 colour, vec3 fire, mat4 view) {
	Sprite o = sprite(eye, c, 0., colour);
	o.look = vec4(mod(id, 4.), 0., cos(spin), sin(spin));
	o.sun = normalize((view * vec4(fx_sun, 0.)).xyz);
	o.tone.a *= smoothstep(.3, 1.6 + diameter * .3, -eye.z);
	o.ember = vec4(fire, pow(clamp(dot(normalize(eye), o.sun), 0., 1.), 6.));
	o.eye.xy += mat2(vec2(o.look.z, o.look.w), vec2(-o.look.w, o.look.z)) * c * diameter;
	return o;
}

Sprite dot_light(vec3 eye, vec2 c, float diameter, vec3 colour, float strength) {
	Sprite o = sprite(eye, c, 1., vec4(colour * strength, 0.));
	o.eye += vec3(c * diameter, 0.) + normalize(-eye) * min(diameter * .25, -eye.z * .3);
	return o;
}

// Half lengths, like the stretched spheres of the original.
Sprite streak(vec3 eye, vec3 axis, vec2 c, float along, float width, vec3 colour, float strength, float pixel) {
	Sprite o = sprite(eye, c, 2., vec4(colour * strength, 0.));
	vec3 across = cross(axis, normalize(eye));
	float l = length(across);
	across = l > .001 ? across / l : vec3(1., 0., 0.);
	float least = -eye.z * pixel, fat = max(width * 2.6, least);
	o.tone.rgb *= min(1., width * 2.6 / least + .25);
	o.eye += axis * (c.y * 2. * along) + across * (c.x * 2. * fat);
	return o;
}

vec4 puff_colour(vec2 pixel) {
	if (look.y < .5) {
		vec2 uv = (corner * .5 + .5) * .5 + vec2(mod(look.x, 2.), floor(look.x * .5)) * .5;
		vec4 puff = texture(puffs, uv);
		vec2 n2 = puff.rg * 2. - 1.;
		n2.y = -n2.y;
		vec3 n = vec3(mat2(vec2(look.z, look.w), vec2(-look.w, look.z)) * n2, 0.);
		n.z = sqrt(max(.05, 1. - dot(n2, n2)));
		float a = clamp(puff.a * tone.a, 0., 1.);
		float lit = clamp(dot(n, sunEye) * .62 + .42, 0., 1.);
		vec3 c = tone.rgb * (fx_sky * (.82 + .18 * n.y) + fx_sun_color * (lit * .78 + ember.a * (1. - puff.b) * 1.3));
		// The mobile renderer keeps 10 bits: without the grain, thin smoke at night rounds to coloured bands.
		float grain = fract(52.98 * fract(dot(pixel + look.zw * 91., vec2(.0671, .00584)))) - .5;
		return vec4(max(vec3(0.), c * a + ember.rgb * puff.b * puff.b * a + grain * .002 * step(.002, a)), a);
	}
	if (look.y < 1.5) {
		float a = max(0., 1. - dot(corner, corner));
		return vec4(tone.rgb * a * a, 0.);
	}
	if (look.y < 2.5) {
		float a = max(0., 1. - corner.x * corner.x), e = max(0., 1. - corner.y * corner.y);
		return vec4(tone.rgb * a * a * a * sqrt(e), 0.);
	}
	float r = length(corner);
	float band = smoothstep(.62, .93, r) * smoothstep(1., .95, r);
	return vec4(tone.rgb * band * tone.a, band * tone.a * .35);
}
