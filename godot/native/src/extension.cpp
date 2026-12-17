#include "scenery.h"

#include <godot_cpp/classes/mesh.hpp>
#include <godot_cpp/classes/ref.hpp>
#include <godot_cpp/classes/ref_counted.hpp>
#include <godot_cpp/core/class_db.hpp>
#include <godot_cpp/godot.hpp>
#include <godot_cpp/variant/utility_functions.hpp>

#include <atomic>
#include <cstring>

namespace astra {
using namespace godot;

namespace {

template <class... T> Dictionary dict(const T &...fields) {
	const Variant entries[] = {fields...};
	Dictionary out;
	for (size_t i = 0; i < sizeof...(T); i += 2) out[entries[i]] = entries[i + 1];
	return out;
}

struct GeographyCache {
	int32_t seed = 0;
	std::shared_ptr<Geography> world;

	Geography &get(int32_t next) {
		if (!world || seed != next) {
			world = std::make_shared<Geography>(next);
			seed = next;
		}
		return *world;
	}
};

GeographyCache &simulation() {
	thread_local GeographyCache cache;
	return cache;
}

GeographyCache &generation() {
	thread_local GeographyCache cache;
	return cache;
}

template <class T> Array array(const T &values) {
	Array result;
	result.resize(values.size());
	int64_t i = 0;
	for (typename T::value_type v : values) result[i++] = v;
	return result;
}

Array solidArray(const std::vector<Solid> &solids, bool harbour = false) {
	Array result;
	for (const auto &b : solids) {
		auto d = dict("x", b.x, "z", b.z, "y", b.y, "w", b.w, "h", b.h, "d", b.d, "c", b.c);
		if (!harbour) d["turn"] = b.turn;
		if (b.roof >= 0) d["roof"] = b.roof;
		if (b.type >= 0) d["type"] = b.type;
		if (b.kind >= 0) d["kind"] = b.kind;
		if (b.lift || b.liftSpecified) d["lift"] = b.lift;
		if (b.gable) d["gable"] = b.gable;
		if (b.round) d["round"] = b.round;
		if (harbour) d["detail"] = b.detail;
		if (b.pad) d["pad"] = true;
		result.push_back(d);
	}
	return result;
}

Dictionary cityDict(const City &t) {
	return dict("x", t.x, "z", t.z, "i", t.i, "j", t.j, "key", String(t.key.c_str()), "home", t.home, "plan", t.plan,
	            "coast", t.coast, "name", String::utf8(t.name.c_str()), "salt", t.salt, "dry", t.dry);
}

Dictionary lotDict(const Lot &b) {
	return dict("x", b.x, "z", b.z, "w", b.w, "d", b.d, "h", b.h, "pad", b.pad, "a", b.a, "r", b.r, "split", b.split,
	            "industry", b.industry);
}

Dictionary contactDict(const Contact &c) {
	auto d = dict("y", c.y, "reason", String(c.reason.c_str()));
	if (!c.name.empty()) d["name"] = String::utf8(c.name.c_str());
	if (c.landable) d["landable"] = *c.landable;
	if (c.pad) d["pad"] = *c.pad;
	return d;
}

Dictionary pathDict(const Path &p) {
	Array spans;
	for (const auto &v : p.spans) spans.push_back(dict("from", v.from, "bay", v.bay, "to", v.to));
	auto d = dict("x", array(p.x), "z", array(p.z), "s", array(p.s), "y", array(p.y), "w", array(p.w), "bed",
	              array(p.bed), "length", p.length, "shoulder", p.shoulder, "fill", array(p.fill), "cut", array(p.cut),
	              "id", String(p.id.c_str()));
	if (p.road) {
		d["road"] = true;
		d["rail"] = p.rail;
		d["salt"] = p.salt;
		d["spans"] = spans;
	}
	return d;
}

std::optional<Path> pathFromDict(const Dictionary &d) {
	Path p;
	const Array x = d.get("x", Array());
	const int64_t n = x.size();
	if (n < 2) return {};
	for (const auto &entry : std::array<std::pair<const char *, std::vector<double> *>, 6>{
	         {{"x", &p.x}, {"z", &p.z}, {"s", &p.s}, {"y", &p.y}, {"w", &p.w}, {"bed", &p.bed}}}) {
		const Array a = d.get(entry.first, Array());
		if (a.size() != n) return {};
		entry.second->reserve(n);
		for (int64_t k = 0; k < n; k++) entry.second->push_back(a[k]);
	}
	const Array fill = d.get("fill", Array()), cut = d.get("cut", Array());
	if (fill.size() != n || cut.size() != n) return {};
	for (int64_t k = 0; k < n; k++) {
		p.fill.push_back(bool(fill[k]));
		p.cut.push_back(bool(cut[k]));
	}
	p.length = d.get("length", p.s.back());
	p.salt = d.get("salt", 0);
	return p;
}

Dictionary atDict(const At &p) {
	return dict("x", p.x, "z", p.z, "y", p.y, "w", p.w, "bed", p.bed, "dx", p.dx, "dz", p.dz, "k", p.k);
}

Variant nearDict(const std::optional<Near> &p) {
	if (!p) return {};
	return dict("path", pathDict(*p->path), "d", p->d, "y", p->y, "w", p->w, "s", p->s, "lat", p->lat);
}

Dictionary siteDict(const Site &s) {
	Array rotors, smoke, lamps;
	for (const auto &v : s.rotors) rotors.push_back(array(v));
	for (const auto &v : s.smoke) smoke.push_back(array(v));
	for (const auto &v : s.lamps) lamps.push_back(array(v));
	auto d = dict("kind", String(s.kind.c_str()), "x", s.x, "z", s.z, "y", s.y, "turn", s.turn, "snow", s.snow,
	              "solids", solidArray(s.solids), "radius", s.radius, "rotors", rotors, "smoke", smoke, "lamps", lamps,
	              "name", String::utf8(s.name.c_str()));
	if (s.beam) d["beam"] = array(*s.beam);
	return d;
}

} // namespace

Geography &simulationGeography(int32_t seed) {
	return simulation().get(seed);
}

Geography &workerGeography(int32_t seed) {
	return generation().get(seed);
}

class AstraLayer : public RefCounted {
	GDCLASS(AstraLayer, RefCounted);
	int32_t seed = 3517;
	bool road = false;

	auto &layer() const {
		auto &g = simulation().get(seed);
		return road ? g.roads : g.rivers;
	}

  protected:
	static void _bind_methods() {
		ClassDB::bind_method(D_METHOD("near", "x", "z"), &AstraLayer::near);
		ClassDB::bind_method(D_METHOD("within", "x", "z", "r"), &AstraLayer::within);
		ClassDB::bind_method(D_METHOD("shape", "x", "z", "height"), &AstraLayer::shape);
		ClassDB::bind_method(D_METHOD("visit", "x", "z"), &AstraLayer::visit);
	}

  public:
	void configure(int32_t value, bool roads) {
		seed = value;
		road = roads;
	}
	Variant near(double x, double z) const { return nearDict(layer().near(x, z)); }
	Array within(double x, double z, double r) const {
		Array out;
		for (const auto &p : layer().within(x, z, r)) out.push_back(pathDict(*p));
		return out;
	}
	double shape(double x, double z, double h) const { return layer().shape(x, z, h); }
	void visit(double x, double z) const { layer().visit(x, z); }
};

class AstraGeo : public RefCounted {
	GDCLASS(AstraGeo, RefCounted);
	std::atomic<int32_t> seed{3517};

	Geography &geo() const { return simulation().get(getSeed()); }
	std::shared_ptr<City> town(const Dictionary &t) const { return geo().city(int(t.get("i", 0)), int(t.get("j", 0))); }
	Ref<AstraLayer> layer(bool road) const {
		Ref<AstraLayer> out;
		out.instantiate();
		out->configure(getSeed(), road);
		return out;
	}

  protected:
	static void _bind_methods() {
		ClassDB::bind_method(D_METHOD("set_seed", "seed"), &AstraGeo::setSeed);
		ClassDB::bind_method(D_METHOD("get_seed"), &AstraGeo::getSeed);
		ADD_PROPERTY(PropertyInfo(Variant::INT, "seed"), "set_seed", "get_seed");
		ClassDB::bind_method(D_METHOD("region", "x", "z"), &AstraGeo::region);
		ClassDB::bind_method(D_METHOD("hash", "i", "j", "k"), &AstraGeo::hash, DEFVAL(0.0));
		ClassDB::bind_method(D_METHOD("noise", "x", "z", "span", "k"), &AstraGeo::noise);
		ClassDB::bind_method(D_METHOD("city", "i", "j"), &AstraGeo::city);
		ClassDB::bind_method(D_METHOD("nearest", "x", "z"), &AstraGeo::nearest);
		ClassDB::bind_method(D_METHOD("raw", "x", "z"), &AstraGeo::raw);
		ClassDB::bind_method(D_METHOD("height", "x", "z"), &AstraGeo::height);
		ClassDB::bind_method(D_METHOD("surface", "x", "z", "step", "height"), &AstraGeo::surface, DEFVAL(128.0),
		                     DEFVAL(Callable()));
		ClassDB::bind_method(D_METHOD("lot", "town", "i", "j", "small"), &AstraGeo::lot, DEFVAL(false));
		ClassDB::bind_method(D_METHOD("parcels", "lot"), &AstraGeo::parcels);
		ClassDB::bind_method(D_METHOD("harbour", "town"), &AstraGeo::harbour);
		ClassDB::bind_method(D_METHOD("contact", "x", "z", "alt"), &AstraGeo::contact, DEFVAL(INF));
		ClassDB::bind_method(D_METHOD("get_airport"), &AstraGeo::getAirport);
		ADD_PROPERTY(PropertyInfo(Variant::ARRAY, "airport"), "", "get_airport");
		ClassDB::bind_method(D_METHOD("smooth", "a", "b", "x"), &AstraGeo::smooth);
		ClassDB::bind_method(D_METHOD("get_roads"), &AstraGeo::getRoads);
		ClassDB::bind_method(D_METHOD("get_rivers"), &AstraGeo::getRivers);
		ADD_PROPERTY(PropertyInfo(Variant::OBJECT, "roads", PROPERTY_HINT_RESOURCE_TYPE, "AstraLayer"), "",
		             "get_roads");
		ADD_PROPERTY(PropertyInfo(Variant::OBJECT, "rivers", PROPERTY_HINT_RESOURCE_TYPE, "AstraLayer"), "",
		             "get_rivers");
		ClassDB::bind_method(D_METHOD("at", "path", "s"), &AstraGeo::at);
		ClassDB::bind_method(D_METHOD("roadDeck", "near", "base"), &AstraGeo::roadDeck);
		ClassDB::bind_method(D_METHOD("restStop", "path", "slot"), &AstraGeo::restStop);
		ClassDB::bind_method(D_METHOD("site", "i", "j"), &AstraGeo::site);
		ClassDB::bind_method(D_METHOD("lanes", "x", "z", "r"), &AstraGeo::lanes);
		ClassDB::bind_method(D_METHOD("snowline", "x", "z"), &AstraGeo::snowline);
		ClassDB::bind_method(D_METHOD("builtUp", "x", "z"), &AstraGeo::builtUp);
		ClassDB::bind_method(D_METHOD("quayContact", "town", "x", "z"), &AstraGeo::quayContact);
		ClassDB::bind_method(D_METHOD("get_cell"), &AstraGeo::getCell);
		ADD_PROPERTY(PropertyInfo(Variant::INT, "cell"), "", "get_cell");
		BIND_CONSTANT(STOP);
		BIND_CONSTANT(TOWER);
		BIND_CONSTANT(SITE);
	}

  public:
	static constexpr int STOP = Geography::STOP, TOWER = Geography::TOWER, SITE = Geography::SITE;
	void setSeed(int32_t value) { seed.store(value, std::memory_order_relaxed); }
	int32_t getSeed() const { return seed.load(std::memory_order_relaxed); }
	int getCell() const { return Geography::cell; }
	int region(double x, double z) const { return Geography::region(x, z); }
	double hash(double i, double j, double k) const { return geo().hash(i, j, k); }
	double noise(double x, double z, double span, double k) const { return geo().noise(x, z, span, k); }
	Dictionary city(int i, int j) const { return cityDict(*geo().city(i, j)); }
	Dictionary nearest(double x, double z) const { return cityDict(*geo().nearest(x, z)); }
	double raw(double x, double z) const { return geo().raw(x, z); }
	double height(double x, double z) const { return geo().height(x, z); }
	double surface(double x, double z, double step, const Callable &h) const {
		if (h.is_valid()) {
			auto &cache = simulation();
			cache.get(getSeed());
			// The callback can reenter with a different seed.
			const auto world = cache.world;
			return world->surface(x, z, step, [&](double a, double b) { return double(h.call(a, b)); });
		}
		return geo().surface(x, z, step);
	}
	Variant lot(const Dictionary &t, int i, int j, bool small) const {
		const auto b = geo().lot(*town(t), i, j, small);
		if (!b) return {};
		return lotDict(*b);
	}
	Array parcels(const Dictionary &b) const {
		const Lot lot = {b.get("x", 0.0),       b.get("z", 0.0),         b.get("w", 0.0), b.get("d", 0.0),
		                 b.get("h", 0.0),       b.get("pad", false),     b.get("a", 0.0), b.get("r", 0.0),
		                 b.get("split", false), b.get("industry", false)};
		Array out;
		for (const auto &p : Geography::parcels(lot)) out.push_back(lotDict(p));
		return out;
	}
	Variant harbour(const Dictionary &t) const {
		const auto c = town(t);
		const auto *p = geo().harbour(*c);
		if (!p) return {};
		return dict("solids", solidArray(p->solids, true), "pad", dict("x", p->x, "z", p->z, "y", p->y));
	}
	Dictionary contact(double x, double z, double alt) const { return contactDict(geo().contact(x, z, alt)); }
	Array getAirport() const {
		Array out;
		for (const auto &terminal : Geography::airport) out.push_back(array(terminal));
		return out;
	}
	double smooth(double a, double b, double x) const { return Geography::smooth(a, b, x); }
	Ref<AstraLayer> getRoads() const { return layer(true); }
	Ref<AstraLayer> getRivers() const { return layer(false); }
	Dictionary at(const Dictionary &path, double s) const {
		struct PathView {
			Array x, z, s, y, w, bed;
			double length;
		};
		const PathView p{path.get("x", Array()), path.get("z", Array()), path.get("s", Array()),
		                 path.get("y", Array()), path.get("w", Array()), path.get("bed", Array()),
		                 path.get("length", 0.0)};
		const int64_t n = p.s.size();
		if (n < 2 || p.x.size() != n || p.z.size() != n || p.y.size() != n || p.w.size() != n || p.bed.size() != n)
			return {};
		return atDict(Geography::at(p, s));
	}
	Dictionary roadDeck(const Dictionary &n, double base) const {
		const auto deck = Geography::roadDeck(n.get("y", 0.0), base);
		return dict("y", deck.y, "gap", deck.gap);
	}
	Array restStop(const Dictionary &path, int slot) const {
		auto p = pathFromDict(path);
		return p ? solidArray(geo().restStop(*p, slot)) : Array();
	}
	Variant site(int i, int j) const {
		const auto p = geo().site(i, j);
		if (!p) return {};
		return siteDict(*p);
	}
	Array lanes(double x, double z, double r) const {
		Array out;
		for (const auto &lane : geo().lanes(x, z, r)) {
			Array pts;
			for (const auto &pt : lane.pts) pts.push_back(array(pt));
			auto d = dict("pts", pts, "w", lane.w);
			if (lane.paved) d["paved"] = true;
			if (lane.rail) d["rail"] = true;
			out.push_back(d);
		}
		return out;
	}
	double snowline(double x, double z) const { return geo().snowline(x, z); }
	bool builtUp(double x, double z) const { return geo().builtUp(x, z); }
	Variant quayContact(const Dictionary &t, double x, double z) const {
		const auto hit = geo().quayContact(*town(t), x, z);
		if (!hit) return {};
		return contactDict(*hit);
	}
};

class AstraGenerator : public RefCounted {
	GDCLASS(AstraGenerator, RefCounted);

  protected:
	static void _bind_methods() { ClassDB::bind_method(D_METHOD("generate", "request"), &AstraGenerator::generate); }

  public:
	Dictionary generate(const Dictionary &request) const;
};

Dictionary AstraGenerator::generate(const Dictionary &request) const {
	const String kind = request.get("kind", "");
	if (kind != "terrain" && kind != "trees" && kind != "places" && kind != "city") return {};
	const double x = request.get("x", 0.0), z = request.get("z", 0.0);
	const int level = request.get("level", 0), quality = request.get("quality", 0);
	const int i = request.get("i", 0), j = request.get("j", 0);
	const int32_t seed = request.get("seed", 3517);
	const bool raw = request.get("raw", false);
	if (!std::isfinite(x) || !std::isfinite(z) || std::abs(x) > 1e12 || std::abs(z) > 1e12 || level < -1 ||
	    level > 16 || std::abs(double(i)) > 20000000 || std::abs(double(j)) > 20000000)
		return {};

	const auto chunk = Generator::generate(workerGeography(seed), {kind.utf8().get_data(), x, z, level, quality, i, j});
	const int64_t count = chunk.data.size() / 9;
	PackedVector3Array vertices, normals;
	PackedColorArray colors;
	PackedVector2Array uv;
	PackedFloat32Array custom;
	PackedInt32Array index;
	vertices.resize(count);
	normals.resize(count);
	colors.resize(count);
	uv.resize(count);
	custom.resize(count);
	index.resize(chunk.index.size());

	auto *v = vertices.ptrw(), *n = normals.ptrw();
	auto *c = colors.ptrw();
	auto *u = uv.ptrw();
	auto *types = custom.ptrw();
	for (int64_t k = 0; k < count; k++) {
		const float *p = chunk.data.data() + k * 9;
		v[k] = Vector3(p[0], p[1], p[2]);
		n[k] = Vector3();
		c[k] = Color(p[3], p[4], p[5]);
		u[k] = Vector2(p[6], p[7]);
		types[k] = p[8];
	}
	if (!chunk.index.empty()) std::memcpy(index.ptrw(), chunk.index.data(), chunk.index.size() * sizeof(int32_t));
	for (size_t k = 0; k < chunk.index.size(); k += 3) {
		const int a = chunk.index[k], b = chunk.index[k + 1], d = chunk.index[k + 2];
		const auto normal = (v[d] - v[a]).cross(v[b] - v[a]);
		n[a] += normal;
		n[b] += normal;
		n[d] += normal;
	}
	for (int64_t k = 0; k < count; k++) n[k] = n[k].length_squared() > 0 ? n[k].normalized() : Vector3(0, 1, 0);

	Array arrays;
	arrays.resize(Mesh::ARRAY_MAX);
	arrays[Mesh::ARRAY_VERTEX] = vertices;
	arrays[Mesh::ARRAY_NORMAL] = normals;
	arrays[Mesh::ARRAY_COLOR] = colors;
	arrays[Mesh::ARRAY_TEX_UV] = uv;
	arrays[Mesh::ARRAY_CUSTOM0] = custom;
	arrays[Mesh::ARRAY_INDEX] = index;
	constexpr int64_t format = int64_t(Mesh::ARRAY_CUSTOM_R_FLOAT) << Mesh::ARRAY_FORMAT_CUSTOM0_SHIFT;
	auto out = dict("arrays", arrays, "format", format, "vertex", vertices, "normal", normals, "color", colors, "uv",
	                uv, "custom0", custom, "index", index);
	if (raw) {
		PackedFloat32Array data;
		data.resize(chunk.data.size());
		if (!chunk.data.empty()) std::memcpy(data.ptrw(), chunk.data.data(), chunk.data.size() * sizeof(float));
		out["data"] = data;
	}
	return out;
}

} // namespace astra

extern "C" GDExtensionBool GDE_EXPORT astra_library_init(GDExtensionInterfaceGetProcAddress get_proc_address,
                                                         GDExtensionClassLibraryPtr library,
                                                         GDExtensionInitialization *initialization) {
	godot::GDExtensionBinding::InitObject init(get_proc_address, library, initialization);
	init.register_initializer([](godot::ModuleInitializationLevel level) {
		if (level != godot::MODULE_INITIALIZATION_LEVEL_SCENE) return;
		godot::ClassDB::register_class<astra::AstraLayer>();
		godot::ClassDB::register_class<astra::AstraGeo>();
		godot::ClassDB::register_class<astra::AstraGenerator>();
		godot::ClassDB::register_class<astra::AstraScenery>();
	});
	init.register_terminator([](godot::ModuleInitializationLevel) {});
	init.set_minimum_library_initialization_level(godot::MODULE_INITIALIZATION_LEVEL_SCENE);
	return init.init();
}
