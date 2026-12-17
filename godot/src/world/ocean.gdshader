shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, ambient_light_disabled, fog_disabled;
#include "water.gdshaderinc"

// A disc under the camera, drawn at the far plane so that the sea bed and the shallows of the landscape cover it.
void vertex() {
	POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(VERTEX.x + CAMERA_POSITION_WORLD.x, 0., VERTEX.z + CAMERA_POSITION_WORLD.z, 1.);
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	POSITION.z = -POSITION.w * .9999999;
#elif CURRENT_RENDERER == RENDERER_MOBILE
	POSITION.z = POSITION.w * 1.2e-7; // Its depth buffer has 24 bits.
#else
	POSITION.z = POSITION.w * 1e-9;
#endif
}

void fragment() {
	vec4 view = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2. - 1., .5, 1.);
	vec3 ray = mat3(INV_VIEW_MATRIX) * normalize(view.xyz / view.w);
	ray.y = min(ray.y, -.00001);
	float dist = max(.08, CAMERA_POSITION_WORLD.y) / -ray.y;
	vec4 fog = air(ray, dist);
	ALBEDO = fog.rgb;
	if (fog.a < .996)
		ALBEDO = mix(water(CAMERA_POSITION_WORLD.xz + ray.xz * dist, ray, dist, 60., vec3(0.), 1., 1.), fog.rgb, fog.a);
}
