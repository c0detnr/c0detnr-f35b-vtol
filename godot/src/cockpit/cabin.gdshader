shader_type spatial;
// Every solid thing in the cabin, in one draw: the part number in the vertex picks its transform.
render_mode cull_disabled, ambient_light_disabled, fog_disabled, diffuse_lambert, specular_schlick_ggx;
#include "cabin.gdshaderinc"

uniform vec4 parts[342]; // Three rows per part
uniform vec4 lamps[100];
uniform vec4 glow[114]; // Linear light of a control that is on, hovered or pressed, by part
uniform sampler2D occlusion : filter_linear_mipmap, repeat_disable;
uniform sampler2DArray detail : filter_linear_mipmap_anisotropic, repeat_enable;
uniform vec3 above; // Sky light through the canopy
uniform vec3 below;
uniform vec3 flood;
uniform vec3 panes; // Strength of each display
uniform vec3 pane_tint;
uniform vec3 pointer; // Needles
uniform mat4 screen; // Centre and axes of the display in pilot space
uniform float fine = 1.;

varying vec3 spot;
varying flat int id;
varying flat vec3 lit;
varying flat vec2 gloss;

void vertex() {
	int bits = int(CUSTOM0.x), p = (bits & 127) * 3;
	vec4 a = parts[p], b = parts[p + 1], c = parts[p + 2], v = vec4(VERTEX, 1.);
	spot = vec3(dot(a, v), dot(b, v), dot(c, v));
	vec3 n = NORMAL / (a.xyz * a.xyz + b.xyz * b.xyz + c.xyz * c.xyz);
	VERTEX = spot;
	NORMAL = normalize(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)));
	id = bits >> 7 & 127;
	lit = id >= 64 ? glow[p / 3].rgb : vec3(0.);
	id = id & 63;
	gloss = vec2(float(bits >> 14 & 31), float(bits >> 19)) / 31.;
	COLOR.rgb = to_linear(COLOR.rgb);
	if (!IN_SHADOW_PASS) MODELVIEW_MATRIX = cabin_view;
}

float point(vec3 at, vec3 n, float range) {
	vec3 l = at - spot;
	float d = dot(l, l), w = clamp(1. - d * d / (range * range * range * range), 0., 1.);
	return max(dot(n, l) / sqrt(d), 0.) * w * w / max(d, .0004);
}

void fragment() {
	if (id >= 20 || id == 10) {
		ALBEDO = vec3(0.);
		SPECULAR = 0.;
		EMISSION = SHOWN(id == 10 ? pointer : lamps[id - 20].rgb);
	} else {
		vec2 baked = texture(occlusion, UV2).ra; // Root of the openness, nearness of a convex edge
		float open = baked.x, metal = gloss.y;
		vec3 colour = COLOR.rgb;
		float rough = gloss.x;
		vec3 N = NORMAL;
		if (id < 5 && fine > 0.) {
			const vec3 size[5] = {vec3(7., .30, .16), vec3(11., .5, .2), vec3(17., .8, .2), vec3(21., 1.1, .1), vec3(8., .34, .3)};
			vec2 uv = UV * size[id].x;
			vec4 t = texture(detail, vec3(uv, float(id)));
			// Tangents from the screen derivatives: the meshes carry none.
			vec3 px = dFdx(VERTEX), py = dFdy(VERTEX);
			vec2 ux = dFdx(uv), uy = dFdy(uv);
			vec3 qx = cross(py, N), qy = cross(N, px);
			vec3 T = qx * ux.x + qy * uy.x, B = qx * ux.y + qy * uy.y;
			float unit = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
			vec2 slope = (t.rg - .5) * 2. * size[id].y;
			N = normalize(N - unit * (T * slope.x + B * slope.y));
			rough = clamp(rough + (t.b - .5) * size[id].z * 2., .08, 1.);
			// Worn, slightly paler paint.
			colour *= .86 + .34 * t.a;
			// Hands and boots rub the edges: paint down to the metal, plastic only shiny.
			if (id != 3) {
				float soft = .05 + fwidth(baked.y);
				float worn = smoothstep(.93 - soft, .93 + soft, baked.y + (t.a - .42) * .55) * smoothstep(.2, .55, open);
				if (id == 0) {
					colour = mix(colour, vec3(.21, .225, .235), worn * .8);
					metal = mix(metal, .7, worn);
				} else colour *= 1. + .55 * worn;
				rough = mix(rough, .36, worn * .7);
			}
			NORMAL = N;
		}
		vec3 n = N * mat3(cabin_view), eye = cabin_frame[2].xyz, look = normalize(spot - eye);
		vec3 light = mix(below, above, n.y * .5 + .5) * (.2 + .98 * open);
		light += flood * point(vec3(0., .18, -.12), n, 1.88) * (.45 + .55 * open);
		if (panes.x + panes.y + panes.z > 0.) {
			vec3 to = screen[3].xyz - spot, face = screen[2].xyz;
			for (int i = 0; i < 3; i++) {
				vec3 l = to + screen[0].xyz * (float(i) - 1.) * .2577;
				float d = dot(l, l);
				light += pane_tint * panes[i] * max(dot(n, l), 0.) * max(-dot(face, l), 0.) / (d * d + .004) * .0732;
			}
		}
		float facing = clamp(-dot(look, n), 0., 1.);
		vec3 f0 = mix(vec3(.04), colour, metal);
		// Karis: the environment part of the split sum without a table.
		vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
		float a = min(r.x * r.x, exp2(-9.28 * facing)) * r.x + r.y;
		vec2 ab = vec2(-1.04, 1.04) * a + r.zw;
		vec3 mirror = cabin_mirror(reflect(look, n), rough) * (.08 + .92 * open);
		// The blue of the sky would turn the grey paint navy.
		mirror = mix(vec3(dot(mirror, vec3(.2126, .7152, .0722))), mirror, .4);
		METALLIC = metal;
		ROUGHNESS = rough;
		SPECULAR = .5;
		// Where no light can enter, the coarse shadow map would leak.
		AO = 1.;
		vec3 seen = colour * (1. - metal) * light + (f0 * ab.x + ab.y) * mirror;
		// The film curve crushes the shade that the dark paint of a cabin lives in.
		seen = lit + seen * (1. + 2.4 / (1. + 30. * dot(seen, vec3(.2126, .7152, .0722))));
		EMISSION = SHOWN(seen);
		if (OUTPUT_IS_SRGB) {
			// Compatibility adds the sun in a second pass, sRGB on sRGB, which would burn out everything it shines on.
			vec3 direct = max(colour * cabin_sun * max(dot(n, cabin_frame[1].xyz), 0.), vec3(1e-4)), base = max(seen, vec3(0.));
			colour *= pow(pow(base + direct, vec3(1. / 2.4)) - pow(base, vec3(1. / 2.4)), vec3(2.4)) / direct;
		}
		ALBEDO = SHOWN(colour);
	}
}
