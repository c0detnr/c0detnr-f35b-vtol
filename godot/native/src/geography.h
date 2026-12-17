#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <deque>
#include <functional>
#include <limits>

#include <memory>
#include <optional>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>

namespace astra {

constexpr double PI = 3.14159265358979323846;
constexpr double INF = std::numeric_limits<double>::infinity();

inline double round(double x) {
	const double n = std::floor(x);
	return n + (x - n >= .5);
}

template <class... T> double min(T... x) {
	return std::min({double(x)...});
}

template <class... T> double max(T... x) {
	return std::max({double(x)...});
}

template <class... T> double hypot(T... x) {
	const double scale = max(std::abs(double(x))...);
	if (scale == 0 || scale == INF) return scale;
	double sum = 0, correction = 0;
	for (double a : {double(x)...}) {
		const double n = a / scale;
		const double term = n * n - correction, next = sum + term;
		correction = (next - sum) - term;
		sum = next;
	}
	return std::sqrt(sum) * scale;
}

inline double sq(double x) {
	return x * x;
}
inline double lerp(double a, double b, double t) {
	return a + (b - a) * t;
}

using XY = std::array<double, 2>;
using XYZ = std::array<double, 3>;
using Line = std::vector<XY>;

struct Solid {
	double x = 0, z = 0, y = 0, w = 0, h = 0, d = 0, turn = 0;
	int c = 0, roof = -1, type = -1, kind = -1;
	double lift = 0, gable = 0, round = 0;
	bool detail = false, pad = false, liftSpecified = false;
};

struct Lot {
	double x, z, w, d, h;
	bool pad;
	double a, r;
	bool split, industry;
};

struct Harbour {
	std::vector<Solid> solids;
	double x = -900, z = 3910, y = 26;
};

struct City {
	double x, z;
	int i, j;
	std::string key;
	bool home;
	int plan;
	bool coast;
	std::string name;
	int salt;
	double dry;
	std::unordered_map<int, std::optional<Lot>> lots;
	std::optional<Harbour> harbour;
};

struct Span {
	double from, bay, to;
};

struct Path {
	std::vector<double> x, z, s, y, w, bed;
	double length = 0, shoulder = 0;
	std::vector<bool> fill, cut;
	bool road = false, rail = false;
	int salt = 0;
	std::string id;
	std::vector<Span> spans;
	std::unordered_map<int, std::vector<Solid>> stops;
};
using PathPtr = std::shared_ptr<Path>;

struct At {
	double x = 0, z = 0, y = 0, w = 0, bed = 0, dx = 0, dz = 0;
	int k = 0;
	double s = 0, ground = 0, gap = 0;
};
struct Near {
	PathPtr path;
	double d, y, w, s, lat;
};
struct Deck {
	double y, gap;
};
struct Lane {
	Line pts;
	double w;
	bool paved = false, rail = false;
};
struct Contact {
	double y;
	std::string reason;
	std::string name = {};
	std::optional<bool> landable = {}, pad = {};
};

struct Site {
	std::string kind;
	double x, z, y, turn;
	bool snow;
	double radius;
	std::vector<Solid> solids;
	std::vector<std::array<double, 4>> rotors, lamps;
	std::vector<XYZ> smoke;
	std::optional<XYZ> beam;
	std::string name;
};

class Geography {
	struct Plan {
		std::string id;
		double x0, z0, x1, z1;
		std::function<PathPtr()> build;
	};
	class Layer {
		using Segments = std::vector<std::pair<PathPtr, int>>;
		static constexpr double BLOCK = 12288;
		const std::string tag;
		std::function<std::vector<Plan>(int, int)> plan;
		std::unordered_map<int64_t, Segments> grid;
		std::unordered_set<int64_t> seen;
		std::unordered_set<std::string> made;
		std::vector<PathPtr> paths;
		std::optional<int64_t> lastKey;
		const Segments *last = nullptr;
		static int64_t pack(int64_t a, int64_t b) { return a * 4194304 + b; }
		void index(const PathPtr &p);
		const Segments *squares(double x, double z);
		static XY project(const Path &p, int k, double x, double z);

	  public:
		Layer(std::string name, std::function<std::vector<Plan>(int, int)> p)
		    : tag(std::move(name)), plan(std::move(p)) {}
		void visit(double x, double z);
		double shape(double x, double z, double h);
		std::optional<Near> near(double x, double z);
		std::vector<PathPtr> within(double x, double z, double r);
	};

	int32_t seed;
	std::unordered_map<std::string, std::shared_ptr<City>> cities;
	std::deque<std::string> cityOrder;
	std::unordered_map<std::string, std::shared_ptr<Site>> sites;
	static std::string key(int i, int j);
	std::vector<Plan> riverPlans(int i, int j);
	std::vector<Plan> roadPlans(int i, int j);
	PathPtr river(int i, int j, int n, double x0, double z0);
	PathPtr road(int i, int j, int n, double xa, double za, double xb, double zb);
	static Line route(double x0, double z0, int nx, int nz, const std::vector<int> &starts,
	                  const std::function<bool(int, const std::function<Line()> &)> &done,
	                  const std::function<double(int, int, double)> &cost);
	PathPtr curve(Line line, double wander = 0);
	static double sculpt(double x, double z, double h, double grain, double detail);
	double ground(double x, double z);
	void put(std::vector<Solid> &solids, double x, double z, double turn, double dx, double dz, double w, double h,
	         double d, int color, Solid more = {});
	std::shared_ptr<Site> place(int i, int j);
	std::optional<Lot> makeLot(const City &t, int i, int j, bool small);

  public:
	static constexpr double cell = 49152, startZ = -7168, GRID = 1024, REACH = 1500;
	static constexpr int STOP = 12288, TOWER = 92, SITE = 6144;
	static constexpr double GRADE = .055, MARGIN = 9 * GRID;
	static constexpr std::array<std::array<double, 5>, 6> airport = {{{2110, -400, 110, 380, 26},
	                                                                  {2110, 0, 34, 34, 63},
	                                                                  {2110, 0, 52, 52, 70},
	                                                                  {2130, 240, 120, 112, 22},
	                                                                  {2130, 385, 120, 112, 22},
	                                                                  {2130, 530, 120, 112, 22}}};
	Layer rivers, roads;
	explicit Geography(int32_t seed = 3517);
	Geography(const Geography &) = delete;
	Geography &operator=(const Geography &) = delete;

	static double smooth(double a, double b, double x);
	double hash(double i, double j, double k = 0) const;
	double noise(double x, double z, double span, double k) const;
	std::shared_ptr<City> city(int i, int j);
	std::shared_ptr<City> nearest(double x, double z);
	static int region(double x, double z);
	double raw(double x, double z);
	double snowline(double x, double z) const;
	bool builtUp(double x, double z);
	double height(double x, double z);
	double surface(double x, double z, double step = 128, const std::function<double(double, double)> &h = {});
	template <class Track> static At at(const Track &p, double s) {
		s = max(0, min(p.length, s));
		int a = 0, b = int(p.s.size()) - 1;
		while (b - a > 1) {
			const int m = (a + b) >> 1;
			if (double(p.s[m]) <= s)
				a = m;
			else
				b = m;
		}
		const double len = double(p.s[b]) - double(p.s[a]), t = (s - double(p.s[a])) / len;
		const double dx = (double(p.x[b]) - double(p.x[a])) / len, dz = (double(p.z[b]) - double(p.z[a])) / len;
		return {lerp(p.x[a], p.x[b], t),
		        lerp(p.z[a], p.z[b], t),
		        lerp(p.y[a], p.y[b], t),
		        lerp(p.w[a], p.w[b], t),
		        lerp(p.bed[a], p.bed[b], t),
		        dx,
		        dz,
		        a};
	}
	static Deck roadDeck(double y, double base);
	const std::vector<Solid> &restStop(Path &path, int slot);
	std::shared_ptr<Site> site(int i, int j);
	std::vector<Lane> lanes(double x, double z, double r);
	const Harbour *harbour(City &t);
	std::optional<Contact> quayContact(City &t, double x, double z);
	static std::vector<Lot> parcels(const Lot &b);
	std::optional<Lot> lot(City &t, int i, int j, bool small = false);
	Contact contact(double x, double z, double alt = INF);
};

} // namespace astra
