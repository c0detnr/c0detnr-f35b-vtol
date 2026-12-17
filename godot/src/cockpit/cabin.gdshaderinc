// Everything in the cabin is placed in pilot space: the origin is the normal eye point and stays there, so vertices reach
// the camera without the large world coordinates, whose rounding would make the panels tremble at speed.
global uniform mat4 cabin_view; // Cabin to camera
global uniform mat4 cabin_frame; // Columns: world up, sun direction, eye, (darkness, wetness, quality, time), all in pilot space
global uniform vec3 cabin_sun; // Sunlight, linear, already divided by pi
global uniform vec3 cabin_sky; // Reflected sky, linear
global uniform vec3 cabin_horizon;
global uniform vec3 cabin_ground;

vec3 to_linear(vec3 c) {
	return mix(pow((c + .055) / 1.055, vec3(2.4)), c / 12.92, lessThan(c, vec3(.04045)));
}

vec3 to_srgb(vec3 c) {
	return mix(1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, c * 12.92, lessThan(c, vec3(.0031308)));
}

// Compatibility, the renderer of the browser, takes ALBEDO and EMISSION as sRGB. These shaders calculate in linear light.
#define SHOWN(c) (OUTPUT_IS_SRGB ? to_srgb(c) : (c))

// What a glossy surface mirrors: the sky through the canopy, or the dim cabin below the rails.
vec3 cabin_mirror(vec3 ray, float rough) {
	float h = dot(ray, cabin_frame[0].xyz), w = .03 + rough * .8;
	vec3 sky = mix(cabin_horizon, cabin_sky, 1. - exp(-3.6 * max(h, 0.)));
	return mix(cabin_ground, sky, smoothstep(-w, w, h)) * smoothstep(-.28 - w, .2 + w, ray.y);
}

// Displays and lamps emit the colours of their canvases, dimmer in the dark so that they stay readable next to their glow.
vec3 screen_colour(vec3 c) {
	return c * (1. - .38 * cabin_frame[3].x);
}
