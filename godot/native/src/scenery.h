#pragma once

#include "generator.h"

#include <godot_cpp/classes/ref_counted.hpp>
#include <godot_cpp/variant/packed_float32_array.hpp>

namespace astra {

// Each thread keeps its own caches, defined in extension.cpp.
Geography &simulationGeography(int32_t seed);
Geography &workerGeography(int32_t seed);

// Feeds the renderer: chunks split into cullable parts, and instance buffers for everything that moves.
class AstraScenery : public godot::RefCounted {
	GDCLASS(AstraScenery, godot::RefCounted);

	struct Batch {
		std::vector<float> data;
		size_t limit;
		void add(double x, double y, double z, double w, double h, double d, int color, double yaw = 0,
		         double roll = 0, double pitch = 0, double extra = 1);
		size_t count() const { return data.size() / 16; }
		godot::PackedFloat32Array pack() const;
	};
	struct Puff {
		double x, y, z, w, h, d;
		int color;
		double seed, density, far;
	};

	int32_t seed = 3517;
	double ox = 0, oz = 0, x = 0, y = 0, z = 0, time = 0;
	bool night = false, full = true;
	Batch cars{{}, 1400}, boxes{{}, 1400}, lamps{{}, 2400}, balloons{{}, 60}, blades{{}, 240}, sails{{}, 80};

	Geography &geo() const { return simulationGeography(seed); }
	void box(double px, double py, double pz, double w, double h, double d, int c, double yaw = 0, double roll = 0,
	         double pitch = 0, double extra = 0);
	void lamp(double px, double py, double pz, double w, double h, double d, int c, double yaw = 0);
	void cityTraffic();
	void countryTraffic();
	void leisure();

  protected:
	static void _bind_methods();

  public:
	void setSeed(int32_t value) { seed = value; }
	int32_t getSeed() const { return seed; }
	godot::Dictionary build(const godot::Dictionary &request) const;
	godot::Dictionary traffic(const godot::Dictionary &state);
	godot::Dictionary clouds(const godot::Dictionary &state) const;
};

} // namespace astra
