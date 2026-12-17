shader_type spatial;
render_mode cull_disabled, specular_disabled, ambient_light_disabled;
instance uniform float fade = 1.;
#define FADING
#include "built.gdshaderinc"
