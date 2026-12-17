// Short names for the shared sky values that src/world/environment.gd sets every frame.
global uniform vec4 sky_state; // dark, wet, haze, time
global uniform vec3 sun_vector;
global uniform vec3 sky_tint;
global uniform vec3 sky_ambient;
global uniform vec3 sky_zenith;
global uniform vec3 sky_horizon;
global uniform vec3 sky_sea;
#define fx_dark sky_state.x
#define fx_wet sky_state.y
#define fx_time sky_state.w
#define fx_sun sun_vector
#define fx_sky (sky_ambient * 1.35)
// Moonlit sky and deck floodlights. The scene ambient alone leaves ships and aircraft black at night.
#define fx_night(up) (sky_ambient * sky_state.x * (3.2 + 2. * (up)))
// What a surface mirrors: the sky gradient above the horizon, dim ground or sea below it. The renderer itself has no reflections here.
vec3 fx_mirror(vec3 dir) {
	vec3 high = mix(sky_horizon, sky_zenith, 1. - exp(-4.8 * max(0., dir.y)));
	return pow(mix(sky_sea * .55, high, smoothstep(-.12, .10, dir.y)), vec3(2.2)) * (1. - .55 * sky_state.x);
}
#define fx_sun_color (pow(sky_tint, vec3(2.2)) * 1.15 * (1. - .93 * sky_state.x) * (1. - .6 * sky_state.y))
