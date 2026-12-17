// Sky, haze and light shared by every outdoor shader. Palette colours are in display space, as in the original.
global uniform vec2 world_offset;
global uniform vec3 sun_vector;
global uniform vec3 sky_tint;
global uniform vec3 sky_zenith;
global uniform vec3 sky_horizon;
global uniform vec3 sky_cloud;
global uniform vec3 sky_sea;
global uniform vec3 sky_ambient; // Linear light from the whole sky.
global uniform vec4 sky_state; // Darkness, rain, haze inside clouds, clock.
global uniform float air_reach; // Distance at which the air hides everything.
global uniform float detail_level; // 0 low, 1 medium, 2 high.

vec3 lin(vec3 c) {
	return c * (c * (c * .305306011 + .682171111) + .012522878);
}

// Display-space sky without clouds. The power terms are the glow around the sun or the moon.
vec3 sky_base(vec3 ray) {
	float light = max(dot(ray, sun_vector), 0.);
	vec3 c = mix(sky_horizon, sky_zenith, 1. - exp(-4.8 * max(0., ray.y)));
	return c + sky_tint * (1. - .76 * sky_state.y) * ((.30 - .27 * sky_state.x) * pow(light, 10.) + (.5 - .4 * sky_state.x) * pow(light, 120.));
}

// Colour and amount of the air between the camera and a point.
vec4 air(vec3 ray, float dist) {
	float x = dist / air_reach;
	float mist = smoothstep(.015, 1., x);
	float amount = 1. - (1. - mist) * exp(-1.3 * x - sky_state.z);
	vec3 c = sky_base(normalize(vec3(ray.x, .015, ray.z)));
	// Short distances scatter mostly blue light, long ones reach the colour of the horizon.
	c = mix(c * mix(vec3(1.), vec3(.74, .88, 1.04), 1. - sky_state.y), c, smoothstep(.1, .75, amount));
	return vec4(lin(mix(c, sky_cloud, min(1., sky_state.z))), amount);
}

vec3 ambient(vec3 n) {
	return sky_ambient * mix(vec3(.72, .70, .66), vec3(1.), n.y * .5 + .5);
}
