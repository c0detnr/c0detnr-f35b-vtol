#include "scenery.h"

#include <godot_cpp/core/class_db.hpp>

#include <cstring>
#include <map>

namespace astra {
using namespace godot;

namespace {

constexpr int carColors[] = {0xf3f0d9, 0xb7493b, 0x435a72, 0xf0af42, 0xa3a9b2, 0x333842};

enum Kind { LAND, BUILT, WATER, LAVA };

// A mesh surface in the memory layout of RenderingServer, so the main thread only has to upload it.
Dictionary surface(const Chunk &chunk, const std::vector<int32_t> &triangles, Kind kind, std::vector<int32_t> &remap) {
	std::vector<int32_t> used, index;
	index.reserve(triangles.size() * 3);
	for (const int32_t t : triangles)
		for (int k = 0; k < 3; k++) {
			const int32_t v = chunk.index[t + k];
			if (remap[v] < 0) {
				remap[v] = used.size();
				used.push_back(v);
			}
			index.push_back(remap[v]);
		}
	for (const int32_t v : used) remap[v] = -1;
	const size_t count = used.size();
	std::vector<Vector3> normals(count);
	if (kind != LAND)
		for (size_t k = 0; k < index.size(); k += 3) {
			const auto P = [&](int n) {
				const float *p = &chunk.data[used[index[k + n]] * 9];
				return Vector3(p[0], p[1], p[2]);
			};
			const auto n = (P(2) - P(0)).cross(P(1) - P(0));
			for (int e = 0; e < 3; e++) normals[index[k + e]] += n;
		}

	const size_t stride = kind == LAND ? 4 : 12;
	PackedByteArray vertex, attribute, indices;
	vertex.resize(count * 16);
	attribute.resize(count * stride);
	const bool wide = count > 65535;
	indices.resize(index.size() * (wide ? 4 : 2));
	auto *v = vertex.ptrw(), *a = attribute.ptrw(), *x = indices.ptrw();
	AABB box;
	for (size_t k = 0; k < count; k++) {
		const float *p = &chunk.data[used[k] * 9];
		std::memcpy(v + k * 12, p, 12);
		Vector3 normal = normals[k];
		float extra = p[8] / 255;
		if (kind == LAND) {
			const auto &r = chunk.relief[used[k]];
			normal = Vector3(r[0], r[1], r[2]);
			extra = r[3];
		}
		const Vector2 oct = (normal.length_squared() > 0 ? normal.normalized() : Vector3(0, 1, 0)).octahedron_encode();
		const uint16_t packed[] = {uint16_t(std::clamp(oct.x * 65535, 0.f, 65535.f)),
		                           uint16_t(std::clamp(oct.y * 65535, 0.f, 65535.f))};
		std::memcpy(v + count * 12 + k * 4, packed, 4);
		const float color[] = {p[3], p[4], p[5], extra};
		for (int c = 0; c < 4; c++) a[k * stride + c] = uint8_t(std::clamp(color[c] * 255 + .5f, 0.f, 255.f));
		if (kind != LAND) std::memcpy(a + k * stride + 4, p + 6, 8);
		const Vector3 at(p[0], p[1], p[2]);
		if (k)
			box.expand_to(at);
		else
			box.position = at;
	}
	if (wide)
		std::memcpy(x, index.data(), index.size() * 4);
	else
		for (size_t k = 0; k < index.size(); k++) reinterpret_cast<uint16_t *>(x)[k] = index[k];
	// Vertex, normal, colour and index, plus texture coordinates, in surface format version 2.
	const int64_t format = 1 | 2 | 8 | 4096 | (kind == LAND ? 0 : 16) | int64_t(1) << 35;
	Dictionary out;
	out["primitive"] = 3;
	out["format"] = format;
	out["vertex_data"] = vertex;
	out["vertex_count"] = int64_t(count);
	out["attribute_data"] = attribute;
	out["index_data"] = indices;
	out["index_count"] = int64_t(index.size());
	out["aabb"] = box.grow(.5);
	return out;
}

// Rings of twelve cells that double in size, the innermost a full grid of sixteen. Level 0 spans 4 km each way.
std::array<int, 3> ringCell(double x, double z) {
	double half = 4096;
	int ring = 0;
	while (max(std::abs(x), std::abs(z)) >= half && ring < 12) {
		half *= 2;
		ring++;
	}
	return {ring, int(std::floor(x / (half / 2))), int(std::floor(z / (half / 2)))};
}

} // namespace

void AstraScenery::Batch::add(double x, double y, double z, double w, double h, double d, int color, double yaw,
                              double roll, double pitch, double extra) {
	if (count() >= limit) return;
	// Euler order YXZ: yaw, then pitch, then roll.
	const double cy = std::cos(yaw), sy = std::sin(yaw), cx = std::cos(pitch), sx = std::sin(pitch),
	             cz = std::cos(roll), sz = std::sin(roll);
	const double row[] = {
	    w * (cy * cz + sy * sx * sz),  h * (sy * sx * cz - cy * sz), d * sy * cx,  x,
	    w * (cx * sz),                 h * (cx * cz),                -d * sx,      y,
	    w * (cy * sx * sz - sy * cz),  h * (cy * sx * cz + sy * sz), d * cy * cx,  z,
	    ((color >> 16) & 255) / 255.0, ((color >> 8) & 255) / 255.0, (color & 255) / 255.0, extra};
	data.insert(data.end(), std::begin(row), std::end(row));
}

PackedFloat32Array AstraScenery::Batch::pack() const {
	PackedFloat32Array out;
	out.resize(limit * 16);
	std::memcpy(out.ptrw(), data.data(), data.size() * sizeof(float));
	return out;
}

void AstraScenery::box(double px, double py, double pz, double w, double h, double d, int c, double yaw, double roll,
                       double pitch, double extra) {
	boxes.add(px - ox, py, pz - oz, w, h, d, c, yaw, roll, pitch, extra);
}

void AstraScenery::lamp(double px, double py, double pz, double w, double h, double d, int c, double yaw) {
	lamps.add(px - ox, py, pz - oz, w, h, d, c, yaw);
}

void AstraScenery::cityTraffic() {
	auto &g = geo();
	auto &t = *g.nearest(x, z);
	const auto hull = [&](double a, double y, double b, double w, double h, double d, int c) {
		box(t.x + a, y, t.z + b, w, h, d, c);
	};
	const auto light = [&](double a, double y, double b, double w, double h, double d, int c) {
		lamp(t.x + a, y, t.z + b, w, h, d, c);
	};
	if (hypot(t.x - x, t.z - z, y) < 7500) {
		const int count = full ? 142 : 60;
		for (int i = 0; i < count; i++) {
			const bool north = i % 2 == 0;
			const int dir = i % 4 < 2 ? 1 : -1;
			const double lane =
			    (std::floor(g.hash(i, t.salt, 39) * (north ? 24 : 18)) - (north ? 12 : 9)) * 128 + 64 + dir * 4;
			const double length = north ? 2250 : 3040;
			const double along =
			    dir * (std::fmod(time * (16 + i % 7) + length * g.hash(t.salt, i, 54), length) - length / 2);
			const double a = north ? lane : along, b = north ? along : lane;
			const int k = std::floor(lane / 128), v = round(along / 128);
			if (north ? k != -1 && k != -9 && !g.lot(t, k, v) && !g.lot(t, k + 1, v)
			          : k != 6 && k != -5 && !g.lot(t, v, k) && !g.lot(t, v, k + 1))
				continue;
			const double yaw = north ? (dir > 0 ? 0 : PI) : dir * PI / 2;
			cars.add(t.x + a - ox, 12.6, t.z + b - oz, 2, 1.65, 4.7, carColors[i % 6], yaw);
			if (night)
				for (int e : {-1, 1})
					light(a + (north ? 0 : dir * e * 2.4), 13.6, b + (north ? dir * e * 2.4 : 0), 1, .6, 1,
					      e > 0 ? 0xffefc5 : 0xfc4325);
		}
		const double train = 1760 * std::sin(time * .026);
		for (int k = -4; k <= 4; k++) {
			hull(train + k * 24, 15, -1024, 23, 4.6, 5.7, 0xe0e1d6);
			hull(train + k * 24, 15.7, -1024, 22, 1.6, 5.9, 0x305670);
		}
		if (night)
			for (int j = -23; j <= 23; j++)
				for (int sign : {-1, 1}) light(2370 + sign * 37, 13.2, j * 59, 2, 1, 2, 0xa4e6ff);
	}
	if (t.coast) {
		if (night && hypot(x - t.x, z - t.z) < 8500) {
			const auto &p = *g.harbour(t);
			light(p.x - 129, 77, p.z - 20, 2, 2, 2, 0xff4627);
			for (int side : {-1, 1})
				for (int k = -2; k <= 2; k++) {
					light(p.x + side * 41, 26.4, p.z + 20 * k, 1.3, .5, 1.3, 0x6ffff0);
					light(p.x + 20 * k, 26.4, p.z + side * 41, 1.3, .5, 1.3, 0x6ffff0);
				}
		}
		for (int i = 0; i < 4; i++) {
			const double a = -1340 + i * 865, b = 3500 + 1460 * (1 + std::sin(time * .006 + i * 2));
			if (g.height(t.x + a, t.z + b) > -6) continue;
			hull(a, 4, b, 24, 9, 114, 0x283747);
			hull(a, 12, b + 36, 22, 14, 19, 0xe6e2ce);
			for (int k = 0; k < 4; k++) hull(a, 11, b - 37 + 15 * k, 21, 8, 13, k % 2 ? 0x9d5340 : 0x376982);
			if (night)
				for (int e : {-1, 1}) {
					light(a + e * 12, 14, b + 30, 1.2, 1.2, 1.2, e > 0 ? 0x4dff8a : 0xff3b30);
					light(a, 20.5, b + 28 + e * 6, 1.6, 1.6, 1.6, 0xfff1cf);
				}
		}
	}
	// Two civil shuttle circuits. Each approach slows onto the runway,
	// rolls out, accelerates and returns over the east side of the city.
	for (int i = 0; i < 2; i++) {
		const double phase = std::fmod(time / 260 + i * .5, 1);
		const double base = 15.5 + std::pow(5940, 1.26) * .029;
		double a, b, h, yaw = 0;
		if (phase < .5) {
			const double u = phase * 4 - 1;
			a = 2370;
			b = 2600 * u + 4000 * u * u * u;
			h = 15.5 + std::pow(max(0, std::abs(b) - 660), 1.26) * .029;
		} else {
			const double angle = (phase - .5) * 2 * PI;
			a = 2370 + 4100 * sq(std::sin(angle));
			b = 6600 * std::cos(angle) + 3200 * std::sin(2 * angle);
			h = base + 1420 * std::sin(angle);
			yaw = std::atan2(4100 * std::sin(2 * angle), -6600 * std::sin(angle) + 6400 * std::cos(2 * angle));
		}
		const auto part = [&](double dx, double dy, double dz, double w, double h2, double d, int c) {
			box(t.x + a + dx * std::cos(yaw) + dz * std::sin(yaw), h + dy,
			    t.z + b + dz * std::cos(yaw) - dx * std::sin(yaw), w, h2, d, c, yaw);
		};
		part(0, 0, 0, 4, 4.2, 32, 0xf3f4e9);
		part(0, 0, 15, 3.2, 3.5, 5, 0xc5d4db);
		part(0, 0, 0, 34, 1, 5, 0xe4e6ea);
		part(0, 3, -13, 1, 8, 5, 0x216c91);
		part(0, 1, -13, 12, 1, 3, 0xced3d6);
		for (int k : {-1, 1}) part(k * 7, -1.6, 2, 2.6, 2.6, 6, 0x436687);
		if (night) {
			const double px = t.x + a, pz = t.z + b;
			for (int k : {-1, 1})
				lamp(px + k * 17 * std::cos(yaw), h, pz - k * 17 * std::sin(yaw), 1, 1, 1, k > 0 ? 0xff3b30 : 0x4dff8a);
			lamp(px + 17 * std::sin(yaw), h - 1, pz + 17 * std::cos(yaw), 2, 2, 2, 0xfff6e0);
		}
	}
	if (hypot(x - 15360, z - 8704) < 7000)
		for (int i = 0; i < 30; i++) {
			const int dir = i % 2 ? 1 : -1;
			const double px = 15360 + dir * (std::fmod(time * (22 + i % 3) + i * 391, 2400) - 1200),
			             pz = 8704 + dir * (i % 4 < 2 ? 6 : 12);
			if (i % 6)
				cars.add(px - ox, 201.2, pz - oz, 2, 1.7, 4.8, carColors[i % 6], dir * PI / 2);
			else
				box(px, 202.6, pz, 10, 2.8, 2.5, carColors[i % 6]);
			if (night) {
				lamp(px + dir * 2.55, 202.2, pz, .4, .55, 2, 0xffeec1);
				lamp(px - dir * 2.55, 202.2, pz, .4, .55, 2, 0xfc4325);
			}
		}
}

// Motorway traffic, trains and moving parts of the places around the aircraft.
// Positions are functions of time, so nothing is stored.
void AstraScenery::countryTraffic() {
	if (y > 6000) return;
	auto &g = geo();
	const double reach = full ? 4600 : 2800, gap = full ? 170 : 300;
	for (const auto &pointer : g.roads.within(x, z, reach + 7000)) {
		const Path &path = *pointer;
		double best = INF, mid = 0;
		for (size_t k = 0; k < path.x.size(); k++) {
			const double d = sq(path.x[k] - x) + sq(path.z[k] - z);
			if (d < best) {
				best = d;
				mid = path.s[k];
			}
		}
		best = std::sqrt(best);
		if (best < reach) {
			for (int way : {-1, 1}) {
				const double shift = way * time * 31;
				for (double k = std::ceil((mid - reach - shift) / gap); k * gap + shift < mid + reach; k++) {
					const double r = g.hash(k, path.salt, way);
					if (r < .25) continue;
					const double along = k * gap + shift + r * 90;
					if (along < 150 || along > path.length - 150) continue;
					const auto p = g.at(path, along);
					if (hypot(p.x - x, p.z - z) > reach || !path.cut[p.k]) continue;
					// Drive on the right-hand side.
					const double lane = way * (3.7 + 3.7 * (std::fmod(k, 3) < 0 ? std::fmod(k, 3) + 3 : std::fmod(k, 3)));
					const double yaw = std::atan2(p.dx, p.dz) + (way > 0 ? 0 : PI), px = p.x - p.dz * lane,
					             pz = p.z + p.dx * lane, py = p.y + .5;
					const bool truck = r > .8;
					const int color = carColors[(int64_t(k) % 6 + 6) % 6];
					const double length = truck ? 13 : 4.6;
					if (truck)
						box(px, py + 2, pz, 2.6, 3.6, length, color, yaw);
					else
						cars.add(px - ox, py + .05, pz - oz, 2, 1.5, length, color, yaw);
					if (night)
						for (int e : {-1, 1})
							lamp(px + p.dx * e * length * .52, py + 1, pz + p.dz * e * length * .52, 1.5, .5, .4,
							     e == way ? 0xffefc5 : 0xfc4325, yaw);
				}
			}
			if (night && path.road)
				for (double s = std::ceil((mid - reach) / 48) * 48 + 24; s < min(mid + reach, path.length); s += 48) {
					if (s < 0) continue;
					const auto p = g.at(path, s);
					if (path.cut[p.k] && hypot(p.x - x, p.z - z) < reach) lamp(p.x, p.y + 9, p.z, 1, 1, 1, 0xffb15a);
				}
		}
		if (!path.rail || best > 9000) continue;
		for (int way : {-1, 1})
			for (int n = 0; n * 14000 < path.length; n++) {
				const double head =
				    std::fmod(std::fmod(way * time * 58 + n * 14000 + path.salt, path.length) + path.length, path.length);
				const bool freight = (n + path.salt + (way > 0 ? 1 : 0)) % 3 == 0;
				const double lane = 72 + way * 2.3;
				const auto front = g.at(path, head);
				if (hypot(front.x - x, front.z - z) > 9000) continue;
				for (int k = 0; k < (freight ? 16 : 9); k++) {
					const double along = head - way * k * (freight ? 17 : 25);
					if (along < 60 || along > path.length - 60) continue;
					const auto p = g.at(path, along);
					const double yaw = std::atan2(p.dx, p.dz), px = p.x - p.dz * lane, pz = p.z + p.dx * lane,
					             py = p.y + .6;
					if (!path.cut[p.k]) continue;
					const double pitch = -std::atan((g.at(path, along + 10).y - g.at(path, along - 10).y) / 20);
					if (freight) {
						constexpr int load[] = {0x9d5340, 0x376982, 0xb59a3d, 0x5f6d58};
						box(px, py + (k ? 1.9 : 2.2), pz, 3, k ? 2.9 : 3.8, k ? 15 : 17,
						    k ? load[(k * 7 + n) % 4] : 0xc9432f, yaw, 0, pitch);
						box(px, py + .5, pz, 2.5, .7, 16.4, 0x23282c, yaw, 0, pitch);
					} else {
						box(px, py + 2.1, pz, 3, 3.6, 24, 0xeceee8, yaw, 0, pitch);
						box(px, py + 2.6, pz, 3.1, 1.1, 22.5, 0x25455f, yaw, 0, pitch);
						box(px, py + .9, pz, 3.08, .5, 24, 0xc8392f, yaw, 0, pitch);
						if (night && k % 2 == 0) box(px, py + 2.6, pz, 3.2, .7, 21, 0xffdf9a, yaw, 0, pitch, 1);
					}
					if (!k) lamp(px + way * p.dx * 12.4, py + 1.4, pz + way * p.dz * 12.4, 1.8, .5, .4, 0xfff4d0, yaw);
				}
			}
	}
	constexpr double R = 9000;
	for (int i = std::floor((x - R) / g.SITE); i <= (x + R) / g.SITE; i++)
		for (int j = std::floor((z - R) / g.SITE); j <= (z + R) / g.SITE; j++) {
			const auto t = g.site(i, j);
			if (!t) continue;
			for (const auto &[rx, ry, rz, yaw] : t->rotors) {
				const double fx = std::sin(yaw), fz = std::cos(yaw);
				for (int k = 0; k < 3; k++) {
					const double a = time * 1.5 + rx + k * 2 * PI / 3, up = std::cos(a) * 21, out = -std::sin(a) * 21;
					blades.add(rx + fx * 6 + fz * out - ox, ry + 1.5 + up, rz + fz * 6 - fx * out - oz, 2.3, 42, .5,
					           0xf7f8f7, yaw, a, 0, 0);
				}
			}
			if (night)
				for (const auto &[lx, ly, lz, c] : t->lamps)
					if ((c != 0xff3524 && c != 0xff2a1c) || std::fmod(time, 1.6) < .8) lamp(lx, ly + 1, lz, 2.2, 2.2, 2.2, c);
			if (night && t->beam) {
				const auto [bx, by, bz] = *t->beam;
				const double a = time * .9;
				box(bx + std::sin(a) * 70, by + 1, bz + std::cos(a) * 70, .7, .7, 140, 0x6f6a4c, a, 0, 0, .35);
				lamp(bx, by + 1, bz, 3, 3, 3, 0xfff0c0);
			}
		}
}

// Hot-air balloons drift above some temples and villages by day. Small sails cruise on open water.
void AstraScenery::leisure() {
	if (y > 6000) return;
	auto &g = geo();
	constexpr double R = 8000;
	for (int i = std::floor((x - R) / g.SITE); i <= (x + R) / g.SITE; i++)
		for (int j = std::floor((z - R) / g.SITE); j <= (z + R) / g.SITE; j++) {
			const auto t = g.site(i, j);
			if (t && !night && (t->kind == "temple" || (t->kind == "village" && g.hash(i, j, 500) < .22)))
				for (int k = 0; k < 6; k++) {
					const auto r = [&](int n) { return g.hash(i * 8 + k, j, 510 + n); };
					constexpr int color[] = {0xe2483d, 0xf2b233, 0x3f7fc4, 0xf4efe2, 0x5aa469, 0xb65fae};
					const double px = t->x + (r(0) - .5) * 1500 + 90 * std::sin(time * .011 + k),
					             pz = t->z + (r(1) - .5) * 1500 + 90 * std::cos(time * .009 + k * 2),
					             py = t->y + 190 + 260 * r(2) + 25 * std::sin(time * .05 + k * 1.7);
					balloons.add(px - ox, py, pz - oz, 9, 10.5, 9, color[k], 0, 0, 0, k % 2);
					box(px, py - 14, pz, 2.2, 1.6, 2.2, 0x7a5636, .4);
				}
			for (int k = 0; k < 5; k++) {
				const double a = time * (.01 + .006 * g.hash(i, k, 521)) + k * 2,
				             px = (i + g.hash(i, j, 530 + k)) * g.SITE + 260 * std::sin(a),
				             pz = (j + g.hash(j, i, 540 + k)) * g.SITE + 260 * std::cos(a);
				if (hypot(px, pz) < 4200 || hypot(px - x, pz - z) > 7000 || g.raw(px, pz) > -14) continue;
				const double yaw = a + PI / 2;
				sails.add(px - ox, 0, pz - oz, 1, 1, 1, k % 3 ? 0xfdfdfa : 0xd9583f, yaw);
				if (night) lamp(px, 15.5, pz, .7, .7, .7, 0xfff0c0);
			}
		}
}

Dictionary AstraScenery::traffic(const Dictionary &state) {
	x = state.get("x", 0.0), y = state.get("y", 0.0), z = state.get("z", 0.0), time = state.get("time", 0.0);
	ox = state.get("ox", 0.0), oz = state.get("oz", 0.0), night = state.get("night", false);
	full = state.get("full", true);
	const std::pair<const char *, Batch *> batches[] = {{"cars", &cars},         {"boxes", &boxes},   {"lamps", &lamps},
	                                                    {"balloons", &balloons}, {"blades", &blades}, {"sails", &sails}};
	for (const auto &entry : batches) entry.second->data.clear();
	cityTraffic();
	countryTraffic();
	leisure();
	Dictionary out, counts;
	for (const auto &[name, batch] : batches) {
		counts[name] = int64_t(batch->count());
		if (batch->count()) out[name] = batch->pack();
	}
	out["counts"] = counts;
	return out;
}

Dictionary AstraScenery::clouds(const Dictionary &state) const {
	auto &g = geo();
	const double sx = state.get("x", 0.0), sy = state.get("y", 0.0), sz = state.get("z", 0.0);
	const double t = state.get("time", 0.0), wet = state.get("wet", 0.0);
	const double cx = state.get("cx", sx), cy = state.get("cy", sy), cz = state.get("cz", sz);
	const double left = state.get("ox", 0.0), top = state.get("oz", 0.0);
	const int radius = state.get("radius", 4);
	const double wind = t * 9;
	double inside = 0;
	std::vector<Puff> puffs;
	if (hypot(sx + 15360, sz + 22016) < 23000)
		for (int k = 0; k < 28; k++) {
			const double f = std::fmod(double(k) / 28 + t * .023, 1), w = 110 + 238 * f;
			puffs.push_back({-15360 + 1100 * f * f + 65 * std::sin(f * 23), 1110 + 1700 * f, -22016 + 175 * f, w,
			                 w * .82, w * .86, f < .21 ? 0xa77c68 : f < .68 ? 0x635d5d : 0x95999b, k * .37,
			                 2.6 * (1 - f * f) * g.smooth(0, .05, f), 0});
		}
	for (int layer = 0; layer < 2; layer++) {
		const double span = layer ? 8300 : 5100, step = layer ? 5150 : 2050;
		const double ix = round((sx - wind) / span), iz = round(sz / span);
		for (double i = ix - radius; i <= ix + radius; i++)
			for (double j = iz - radius; j <= iz + radius; j++) {
				const auto rand = [&](int k) { return g.hash(i, j, k + layer * 45); };
				if (rand(20) > .53 + .4 * wet) continue;
				const double px = i * span + wind + (rand(21) - .5) * span * .86,
				             pz = j * span + (rand(22) - .5) * span * .84;
				const double py = step + 620 * rand(23) - 420 * wet, w = span * (.14 + .16 * rand(24));
				// The field moves with the aircraft, so its outermost clouds fade in and out.
				const double edge = max(std::abs(px - sx), std::abs(pz - sz)) / ((radius + .05) * span);
				for (int k = -1; k <= 1; k++) {
					const double a = px + w * k, b = pz + rand(27 + k) * 670, height = w * (.25 + rand(31 + k) * .16);
					const double d = hypot((a - sx) / w, (b - sz) / (w * .83), (py - sy) / height);
					inside = max(inside, 1 - g.smooth(.32, 1.17, d));
					puffs.push_back({a, py, b, w, height, w * .83, 0xf9fbff, rand(24) + k * .31,
					                 1 - g.smooth(.72, .95, edge), 0});
				}
			}
	}
	if (sy < 5000) {
		constexpr double R = 7000;
		for (int i = std::floor((sx - R) / g.SITE); i <= (sx + R) / g.SITE; i++)
			for (int j = std::floor((sz - R) / g.SITE); j <= (sz + R) / g.SITE; j++) {
				const auto s = g.site(i, j);
				if (!s) continue;
				const bool factory = s->kind == "factory";
				for (const auto &[px, py, pz] : s->smoke)
					for (int k = 0; k < 6; k++) {
						const double a = std::fmod(std::fmod(t * .07 + double(k) / 6 + px, 1) + 1, 1),
						             w = (factory ? 1 : .35) * (4 + a * 17);
						puffs.push_back({px + a * 95, py + 3 + a * 75 * (factory ? 1 : .5), pz + a * 24, w, w * .8, w,
						                 0xdfe3e4, k * .23, (1 - a) * g.smooth(0, .08, a) * 1.4, 0});
					}
			}
	}
	for (auto &p : puffs) p.far = hypot(p.x - cx, p.y - cy, p.z - cz);
	std::sort(puffs.begin(), puffs.end(), [](const Puff &a, const Puff &b) { return a.far > b.far; });
	const size_t limit = 480;
	if (puffs.size() > limit) puffs.erase(puffs.begin(), puffs.end() - limit);
	PackedFloat32Array buffer;
	buffer.resize(limit * 20);
	float *out = buffer.ptrw();
	std::memset(out, 0, limit * 20 * sizeof(float));
	for (const auto &p : puffs) {
		const double row[] = {p.w, 0, 0, p.x - left, 0, p.h, 0, p.y, 0, 0, p.d, p.z - top,
		                      ((p.color >> 16) & 255) / 255.0, ((p.color >> 8) & 255) / 255.0, (p.color & 255) / 255.0,
		                      p.density, p.seed, 0, 0, 0};
		for (int k = 0; k < 20; k++) out[k] = row[k];
		out += 20;
	}
	Dictionary result;
	result["buffer"] = buffer;
	result["count"] = int64_t(puffs.size());
	result["inside"] = inside;
	return result;
}

Dictionary AstraScenery::build(const Dictionary &request) const {
	const String kind = request.get("kind", "");
	const double cx = request.get("x", 0.0), cz = request.get("z", 0.0);
	const int level = request.get("level", 0), quality = request.get("quality", 0);
	const int i = request.get("i", 0), j = request.get("j", 0);
	const auto chunk =
	    Generator::generate(workerGeography(seed), {kind.utf8().get_data(), cx, cz, level, quality, i, j, true});
	const bool terrain = kind == "terrain";
	const double tile = kind == "city" ? 768 : 3072;
	std::map<std::array<int, 4>, std::vector<int32_t>> cells;
	for (size_t t = 0; t < chunk.index.size(); t += 3) {
		const float *p[3];
		for (int k = 0; k < 3; k++) p[k] = &chunk.data[chunk.index[t + k] * 9];
		const int type = p[0][8];
		const Kind part = type == 5 ? LAND : type == 12 ? WATER : type == 18 ? LAVA : BUILT;
		// Sea bed below the visible shallows is never drawn.
		if (part == LAND && max(p[0][1], p[1][1], p[2][1]) < -18) continue;
		const double x = (double(p[0][0]) + p[1][0] + p[2][0]) / 3, z = (double(p[0][2]) + p[1][2] + p[2][2]) / 3;
		const auto cell =
		    terrain ? ringCell(x, z) : std::array<int, 3>{0, int(std::floor(x / tile)), int(std::floor(z / tile))};
		cells[{part, cell[0], cell[1], cell[2]}].push_back(t);
	}
	std::vector<int32_t> remap(chunk.data.size() / 9, -1);
	Array parts;
	for (const auto &[key, triangles] : cells) {
		auto part = surface(chunk, triangles, Kind(key[0]), remap);
		Dictionary entry;
		entry["kind"] = key[0];
		entry["ring"] = key[1];
		entry["surface"] = part;
		parts.push_back(entry);
	}
	std::map<std::pair<int, int>, std::vector<const Tree *>> groves;
	for (const auto &t : chunk.trees) groves[{int(std::floor(t.x / 1024)), int(std::floor(t.z / 1024))}].push_back(&t);
	auto &g = workerGeography(seed);
	Dictionary trees;
	for (const auto &[key, list] : groves) {
		Batch batch{{}, list.size()};
		for (const Tree *t : list)
			batch.add(t->x - key.first * 1024.0, t->y, t->z - key.second * 1024.0, t->h * .31, t->h, t->h * .31,
			          t->color, g.hash(t->x, t->z, 3) * 6.283, 0, 0, g.hash(t->z, t->x, 5));
		trees[Vector2i(key.first, key.second)] = batch.pack();
	}
	Dictionary out;
	out["parts"] = parts;
	out["trees"] = trees;
	return out;
}

void AstraScenery::_bind_methods() {
	ClassDB::bind_method(D_METHOD("set_seed", "seed"), &AstraScenery::setSeed);
	ClassDB::bind_method(D_METHOD("get_seed"), &AstraScenery::getSeed);
	ADD_PROPERTY(PropertyInfo(Variant::INT, "seed"), "set_seed", "get_seed");
	ClassDB::bind_method(D_METHOD("build", "request"), &AstraScenery::build);
	ClassDB::bind_method(D_METHOD("traffic", "state"), &AstraScenery::traffic);
	ClassDB::bind_method(D_METHOD("clouds", "state"), &AstraScenery::clouds);
}

} // namespace astra
