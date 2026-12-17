shader_type spatial;
render_mode cull_disabled, diffuse_lambert, specular_schlick_ggx;
#include "res://src/fx/air.gdshaderinc"
// Ship paint on vertex colours: plating seams, salt and rust runs, wet sheen.
uniform sampler2D detail : filter_linear_mipmap, repeat_enable;
uniform float plates = 1.;
uniform float sea = -17.; // local height of the water
varying vec3 at;
varying vec3 facing;

void vertex() {
	at = VERTEX;
	facing = NORMAL;
	COLOR.rgb = mix(pow((COLOR.rgb + .055) / 1.055, vec3(2.4)), COLOR.rgb / 12.92, vec3(lessThan(COLOR.rgb, vec3(.04045))));
}

void fragment() {
	vec3 side = abs(facing), c = COLOR.rgb;
	float upright = 1. - smoothstep(.5, .8, side.y);
	vec2 wall = vec2(side.x > side.z ? at.z : at.x, at.y);
	vec2 plane = mix(at.xz, wall, step(.5, upright));
	vec4 grain = texture(detail, plane * .8), broad = texture(detail, plane * .045);
	float far = -VERTEX.z, rough = .62 + (grain.a - .5) * .2;
	vec2 slope = (grain.rg * 2. - 1.) * .05;
	if (plates > 0.) {
		vec2 cell = plane / vec2(6.1, 2.44);
		cell.x += .5 * step(.5, fract(cell.y * .5));
		vec2 w = fwidth(cell), edge = abs(fract(cell) - .5), seam = smoothstep(.5 - .012 - w, vec2(.5), edge) * (1. - smoothstep(.1, .4, max(w.x, w.y)));
		float runs = texture(detail, vec2(wall.x * .11, wall.y * .012)).b * texture(detail, vec2(wall.x * .37, wall.y * .02) + .3).a;
		float tide = smoothstep(9., 0., at.y - sea) * upright;
		c *= 1. - .2 * max(seam.x, seam.y) * upright - (broad.b - .5) * .16;
		c = mix(c, vec3(.115, .055, .03), upright * smoothstep(.34, .56, runs + tide * .16) * .38 * step(.02, dot(c, vec3(.33))));
		slope += (seam * sign(fract(cell) - .5)) * .12 * upright;
	}
	vec3 u = side.y > .5 ? vec3(1., 0., 0.) : side.x > side.z ? vec3(0., 0., 1.) : vec3(1., 0., 0.), v = side.y > .5 ? vec3(0., 0., 1.) : vec3(0., 1., 0.);
	NORMAL = normalize(NORMAL + (VIEW_MATRIX * MODEL_MATRIX * vec4(u * slope.x + v * slope.y, 0.)).xyz);
	c *= 1. - .3 * fx_wet;
	ALBEDO = c;
	EMISSION = c * fx_night((INV_VIEW_MATRIX * vec4(NORMAL, 0.)).y);
	ROUGHNESS = mix(rough, .2 + grain.a * .15, min(1., fx_wet * 1.4));
	METALLIC = .1;
	SPECULAR = .45;
}
