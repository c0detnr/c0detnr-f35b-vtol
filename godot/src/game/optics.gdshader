shader_type canvas_item;
render_mode unshaded, blend_disabled;

uniform float mode = 0.0;
uniform float frame = 0.0;
uniform float gain = 1.0;
uniform float contrast = 1.0;
uniform float dim = 1.0;

void fragment() {
	vec3 col = sqrt(max(vec3(0.0), texture(TEXTURE, UV).rgb));
	float l = dot(col, vec3(.2126, .7152, .0722));
	if (mode > .5 && mode < 1.5) {
		col = vec3(.42, 1.0, .62) * pow(l, .56) * 1.22;
	}
	if (mode > 1.5) {
		float mono = smoothstep(.055, .92, l);
		col = vec3(.05 + .9 * (mode > 2.5 ? 1.0 - mono : mono));
	}
	vec2 p = UV - .5;
	vec3 seed = fract(vec3(FRAGCOORD.xyx) * .1031 + fract(frame * .179));
	seed += dot(seed, seed.yzx + 33.33);
	float grain = fract((seed.x + seed.y) * seed.z) - .5;
	col = ((col - .5) * contrast + .5) * gain * (1.0 - .37 * dot(p, p));
	col += grain * (mode == 1.0 ? .065 : .036);
	COLOR = vec4(clamp(col * dim, 0.0, 1.0), 1.0);
}
