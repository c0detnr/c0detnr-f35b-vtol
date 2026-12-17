#include "geography.h"

#include <mutex>

namespace astra {
using std::abs;
using std::atan2;
using std::ceil;
using std::cos;
using std::floor;
using std::sin;

namespace {
constexpr const char *names[] = {"Ak", "Kara", "Gök",   "Yel",   "Sarı",  "Taş",
                                 "Ay", "Çam",  "Kızıl", "Gümüş", "Yeşil", "Boz"};
constexpr const char *ends[] = {"kaya", "ova",  "tepe", "bel",  "hisar", "pınar",
                                "dere", "yaka", "dağ",  "ören", "kent",  "yurt"};

uint32_t uint32(double x) {
	if (!std::isfinite(x)) return 0;
	if (x >= -4294967295.0 && x <= 4294967295.0) return uint32_t(int64_t(x));
	return uint32_t(int64_t(std::fmod(std::trunc(x), 4294967296.0)));
}
} // namespace

Geography::Geography(int32_t p_seed)
    : seed(p_seed), rivers(std::to_string(p_seed) + "/river/", [this](int i, int j) { return riverPlans(i, j); }),
      roads(std::to_string(p_seed) + "/road/", [this](int i, int j) { return roadPlans(i, j); }) {}

std::string Geography::key(int i, int j) {
	return std::to_string(i) + "/" + std::to_string(j);
}

double Geography::smooth(double a, double b, double x) {
	const double ratio = (x - a) / (b - a);
	if (std::isnan(ratio)) return ratio;
	const double t = max(0, min(1, ratio));
	return t * t * (3 - 2 * t);
}

double Geography::hash(double i, double j, double k) const {
	uint32_t h = uint32(i) * 1597334677u ^ uint32(j) * 3812015801u ^ uint32(k + seed) * 2798796415u;
	h = (h ^ (h >> 16)) * 0x7feb352du;
	h = (h ^ (h >> 15)) * 0x846ca68bu;
	return (h ^ (h >> 16)) / 4294967296.0;
}

double Geography::noise(double x, double z, double span, double k) const {
	x /= span;
	z /= span;
	const double i = floor(x), j = floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, z - j);
	return lerp(lerp(hash(i, j, k), hash(i + 1, j, k), u), lerp(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v);
}

std::shared_ptr<City> Geography::city(int i, int j) {
	const auto id = key(i, j);
	const auto old = cities.find(id);
	if (old != cities.end()) return old->second;
	const bool home = !i && !j;
	const double x = i * cell + (home ? 0 : round(hash(i, j, 9) * 10 - 5) * 1024);
	const double z = j * cell + startZ + (home ? 0 : round(hash(i, j, 8) * 10 - 5) * 1024);
	auto town = std::make_shared<City>(City{
	    x,
	    z,
	    i,
	    j,
	    id,
	    home,
	    home ? 0 : int(floor(hash(i, j, 67) * 4)),
	    home || hash(i, j, 18) > .52,
	    home ? "Körfez" : std::string(names[int(floor(hash(i, j, 2) * 12))]) + ends[int(floor(hash(i, j, 3) * 12))],
	    int(floor(hash(i, j, 1) * 65536)),
	    noise(x, z, 41000, 88),
	    {},
	    {}});
	if (cities.size() >= 256) {
		cities.erase(cityOrder.front());
		cityOrder.pop_front();
	}
	cityOrder.push_back(id);
	cities.emplace(id, town);
	return town;
}

std::shared_ptr<City> Geography::nearest(double x, double z) {
	return city(round(x / cell), round((z - startZ) / cell));
}

int Geography::region(double x, double z) {
	if (abs(x - 15360) < 4608 && abs(z - 8704) < 7936) return 1;
	if (abs(x + 15360) < 7552 && abs(z + 22016) < 7552 && hypot(x + 15360, z + 22016) < 7552) return 2;
	return 0;
}

double Geography::sculpt(double x, double z, double h, double grain, double detail) {
	const int zone = region(x, z);
	if (zone == 1) {
		const double dx = x - 15360, dz = z - 8704;
		const double bend = smooth(2500, 5600, abs(dz)) * sin(dz * .00117) * 840;
		const double r = abs(dx - bend);
		const double blend = smooth(3200, 4608, abs(dx)), end = smooth(6300, 7936, abs(dz));
		const double gap = 455 + 66 * sin(dz * .0026) + grain * 115;
		const double cliffs = smooth(gap, gap + 385, r);
		const double mesa = 715 + grain * 310 + detail * 67 + 130 * sin(dx * .006 + grain * 3) + 165 * cos(dz * .0034);
		double y = lerp(-49, mesa, cliffs);
		y -= smooth(920, 1270, r) * (1 - smooth(1940, 2670, r)) * 210;
		const double abutment = smooth(720, 850, r) * (1 - smooth(1560, 2100, r)) * (1 - smooth(140, 720, abs(dz)));
		y = lerp(y, 196, abutment);
		return lerp(y, h, max(blend, end));
	}
	if (zone == 2) {
		const double dx = x + 15360, dz = z + 22016, d = hypot(dx, dz), a = atan2(dz, dx);
		const double r = d * (1 + .041 * sin(7 * a) + .052 * cos(3 * a));
		const double cone = 1610 - max(0, r - 560) * .48 + grain * 210 + detail * 84 + sin(17 * a + r * .001) * 47;
		const double basin = 990 + smooth(275, 580, r) * 710 + grain * 120;
		const double outer = max(-88, 290 - .68 * hypot(dx + 3790, dz - 1420), 465 - .57 * hypot(dx - 3610, dz + 2340));
		return lerp(max(outer, min(cone, basin)), h, smooth(5350, 7552, d));
	}
	return h;
}

double Geography::raw(double x, double z) {
	const auto town = nearest(x, z);
	const double dx = x - town->x, dz = z - town->z, ax = abs(dx), az = abs(dz);
	const double sea = noise(x, z, 14200, 1) * 2 - 1;
	const double hills = noise(x, z, 5000, 4) * 2 - 1;
	const double ridge = 1 - abs(noise(x, z, 8200, 10) * 2 - 1);
	const double grain = noise(x, z, 1280, 6) - .5;
	const double detail = noise(x, z, 370, 7) - .5;
	double h = sea * 630 + hills * 265 + grain * 135 + detail * 35 + 75;
	h += smooth(.33, .8, noise(x, z, 20700, 8)) * std::pow(ridge, 3) * 2290;
	if (h > 440) {
		const double crag = 1 - abs(2 * noise(x + grain * 1250, z + grain * 475, 1750, 144) - 1);
		h += smooth(440, 1520, h) * (325 * (crag * crag - .46) + 92 * detail);
	}
	const double d = hypot(dx, dz);
	h = lerp(112 + ridge * 420 + hills * 216 + grain * 175 + detail * 38, h, smooth(4900, 11100, d));
	const double apron = hypot(max(0, ax - 1920), max(0, az - 1250));
	const double slope = max(900, 2900 + 1500 * hills + grain * 1200);
	h = lerp(12, h, smooth(750, slope + 750, apron));
	if (town->coast) {
		const double edge = 3650 + sin(dz * .0008) * 1250 + grain * 1100 + hills * 920;
		const double inlet = 1990 + 200 * sin(dx * .002) + max(0, dx) * .18 + grain * 300;
		const double shore = max(ax - edge, max(1770, inlet) - dz, dz - 13700);
		if (shore < 0) h = lerp(-65 + grain * 25, h, smooth(-420, 0, shore));
		if (ax < 2400 && dz > 1600 && dz < 4900) {
			const double water = smooth(1664, 2250, dz) * (1 - smooth(4250, 4900, dz)) * (1 - smooth(1600, 2400, ax));
			h = lerp(h, -63 + grain * 17, water);
		}
		if (town->home) {
			h = lerp(-88, h, smooth(2780, 3680, hypot(x, z)));
			if (z > 3350 && z < 7350 && ax < 3800) {
				const double cove = hypot(x / 3600, (z - 5350) / 1950);
				const double a = hypot((x + 1350 + (z - 4850) * .58) / 1240, (z - 4850) / 705);
				const double b = hypot((x - 1390 - (z - 5460) * .38) / 810, (z - 5460) / 1130);
				const double c = hypot((x + 90) / 454, (z - 6280) / 330);
				const double bay = hypot((x + 1010) / 425, (z - 5490) / 640);
				const double teeth = (noise(x, z, 236, 158) - .5) * 92 + (noise(x + z, z - x, 515, 94) - .5) * 122;
				const double stack = 81 - hypot(x - 505, z - 5180) * .56;
				const double isle = max(min(338 - 410 * a, bay * 310 - 223), 236 - 290 * b, 131 - 185 * c, stack) +
				                    grain * 108 + detail * 72 + teeth;
				h = lerp(max(-86, isle), h, smooth(.81, 1, cove));
			}
		}
	}
	const double village = max(abs(dx + 12800), abs(dz - 11264));
	return sculpt(x, z, lerp(36, h, smooth(640, 2850, village)), grain, detail);
}

double Geography::snowline(double x, double z) const {
	double cold = lerp(.3, noise(x, z, 70000, 77), smooth(14000, 40000, hypot(x, z - startZ)));
	cold = lerp(.9, cold, smooth(17000, 34000, hypot(x, z - startZ + cell)));
	return lerp(1180, -260, smooth(.5, .68, cold)) + (noise(x, z, 1280, 6) - .5) * 260;
}

bool Geography::builtUp(double x, double z) {
	const auto t = nearest(x, z);
	const double dx = x - t->x, dz = z - t->z;
	return (dx > -2300 && dx < 2900 && abs(dz) < 1900) || (abs(dx + 12800) < 950 && abs(dz - 11264) < 950) ||
	       hypot(x, z) < 4300;
}

Line Geography::route(double x0, double z0, int nx, int nz, const std::vector<int> &starts,
                      const std::function<bool(int, const std::function<Line()> &)> &done,
                      const std::function<double(int, int, double)> &cost) {
	std::vector<double> best(nx * nz, INF);
	std::vector<int> from(nx * nz, -1);
	std::vector<std::vector<int>> queue = {starts};
	for (const int k : starts) best[k] = 0;
	for (size_t q = 0; q < queue.size(); q++)
		for (size_t entry = 0; entry < queue[q].size(); entry++) {
			const int n = queue[q][entry];
			if (best[n] < q * 64) continue;
			const auto back = [&]() {
				Line line;
				for (int k = n; k >= 0; k = from[k]) line.push_back({x0 + k % nx * GRID, z0 + (k / nx) * GRID});
				std::reverse(line.begin(), line.end());
				return line;
			};
			if (done(n, back)) return back();
			const int i = n % nx, j = n / nx;
			for (int b = std::max(0, j - 1); b <= std::min(nz - 1, j + 1); b++)
				for (int a = std::max(0, i - 1); a <= std::min(nx - 1, i + 1); a++) {
					const int m = b * nx + a;
					if (m == n) continue;
					const double c = best[n] + cost(n, m, GRID * hypot(a - i, b - j));
					if (c >= best[m]) continue;
					best[m] = c;
					from[m] = n;
					const size_t bin = floor(c / 64);
					if (bin >= queue.size()) queue.resize(bin + 1);
					queue[bin].push_back(m);
				}
		}
	return {};
}

PathPtr Geography::curve(Line line, double wander) {
	for (int pass = 0; pass < 3; pass++) {
		auto next = line;
		for (size_t k = 1; k + 1 < line.size(); k++)
			for (int a = 0; a < 2; a++) next[k][a] = (line[k - 1][a] + 2 * line[k][a] + line[k + 1][a]) / 4;
		line = std::move(next);
	}
	auto p = std::make_shared<Path>();
	const auto spline = [](double a, double b, double c, double d, double t) {
		return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
	};
	for (int k = 0; k < int(line.size()) - 1; k++)
		for (int t = 0; t < (k == int(line.size()) - 2 ? 7 : 6); t++) {
			const auto &a = line[std::max(0, k - 1)], &b = line[k], &c = line[k + 1],
			           &d = line[std::min(int(line.size()) - 1, k + 2)];
			const double px = spline(a[0], b[0], c[0], d[0], t / 6.0), pz = spline(a[1], b[1], c[1], d[1], t / 6.0);
			p->x.push_back(px + (noise(px, pz, 900, 51) - .5) * wander);
			p->z.push_back(pz + (noise(px, pz, 900, 52) - .5) * wander);
			const int n = p->x.size() - 1;
			p->s.push_back(n ? p->s[n - 1] + hypot(p->x[n] - p->x[n - 1], p->z[n] - p->z[n - 1]) : 0);
		}
	p->length = p->s.back();
	return p;
}

namespace {

// Routes take milliseconds to find. The threads exchange finished ones, so the simulation
// never waits for a route that a landscape worker has already built. Each gets its own copy.
PathPtr shared(const std::string &id, const std::function<PathPtr()> &build) {
	static std::mutex lock;
	static std::unordered_map<std::string, std::shared_ptr<const Path>> store;
	{
		const std::lock_guard<std::mutex> guard(lock);
		const auto it = store.find(id);
		if (it != store.end()) return it->second ? std::make_shared<Path>(*it->second) : nullptr;
	}
	const auto path = build();
	const std::lock_guard<std::mutex> guard(lock);
	if (store.size() > 1600) store.clear();
	store[id] = path ? std::make_shared<const Path>(*path) : nullptr;
	return path;
}

} // namespace

void Geography::Layer::index(const PathPtr &p) {
	for (int k = 0; k < int(p->x.size()) - 1; k++) {
		const double x0 = min(p->x[k], p->x[k + 1]) - REACH, x1 = max(p->x[k], p->x[k + 1]) + REACH;
		const double z0 = min(p->z[k], p->z[k + 1]) - REACH, z1 = max(p->z[k], p->z[k + 1]) + REACH;
		for (int64_t a = floor(x0 / 1024); a <= x1 / 1024; a++)
			for (int64_t b = floor(z0 / 1024); b <= z1 / 1024; b++) grid[pack(a, b)].emplace_back(p, k);
	}
}

void Geography::Layer::visit(double x, double z) {
	const int64_t a = floor(x / BLOCK), b = floor(z / BLOCK), id = pack(a, b);
	if (seen.count(id)) return;
	if (made.size() > 400) {
		grid.clear();
		made.clear();
		seen.clear();
		paths.clear();
	}
	seen.insert(id);
	lastKey.reset();
	const int ci = round(x / cell), cj = round((z - startZ) / cell);
	for (int j = cj - 2; j <= cj + 2; j++)
		for (int i = ci - 2; i <= ci + 2; i++)
			for (const auto &p : plan(i, j)) {
				if (made.count(p.id) || p.x0 - REACH > (a + 1) * BLOCK || p.x1 + REACH < a * BLOCK ||
				    p.z0 - REACH > (b + 1) * BLOCK || p.z1 + REACH < b * BLOCK)
					continue;
				const auto path = shared(tag + p.id, p.build);
				made.insert(p.id);
				if (path) {
					path->id = p.id;
					paths.push_back(path);
					index(path);
				}
			}
}

const Geography::Layer::Segments *Geography::Layer::squares(double x, double z) {
	visit(x, z);
	const int64_t id = pack(floor(x / 1024), floor(z / 1024));
	if (lastKey != id) {
		lastKey = id;
		const auto it = grid.find(id);
		last = it == grid.end() ? nullptr : &it->second;
	}
	return last;
}

XY Geography::Layer::project(const Path &p, int k, double x, double z) {
	const double dx = p.x[k + 1] - p.x[k], dz = p.z[k + 1] - p.z[k];
	const double t = max(0, min(1, ((x - p.x[k]) * dx + (z - p.z[k]) * dz) / (dx * dx + dz * dz)));
	return {t, hypot(x - p.x[k] - dx * t, z - p.z[k] - dz * t)};
}

double Geography::Layer::shape(double x, double z, double h) {
	const auto *list = squares(x, z);
	if (!list) return h;
	double lo = -INF, hi = INF;
	for (const auto &[p, k] : *list) {
		const auto [t, d] = project(*p, k, x, z);
		const double e = max(0, d - lerp(p->w[k], p->w[k + 1], t) - p->shoulder), y = lerp(p->bed[k], p->bed[k + 1], t);
		const double f = .42 * e * (1 + sq(e / 560));
		if (p->fill[k]) lo = max(lo, y - f);
		if (p->cut[k]) hi = min(hi, y + f);
	}
	return min(max(h, lo), hi);
}

std::optional<Near> Geography::Layer::near(double x, double z) {
	const auto *list = squares(x, z);
	double d = REACH, t = 0;
	int k = 0;
	PathPtr p;
	if (list)
		for (const auto &[path, n] : *list) {
			const auto [u, e] = project(*path, n, x, z);
			if (e < d) {
				d = e;
				p = path;
				k = n;
				t = u;
			}
		}
	if (!p) return {};
	const double dx = p->x[k + 1] - p->x[k], dz = p->z[k + 1] - p->z[k];
	return Near{p,
	            d,
	            lerp(p->y[k], p->y[k + 1], t),
	            lerp(p->w[k], p->w[k + 1], t),
	            lerp(p->s[k], p->s[k + 1], t),
	            ((z - p->z[k]) * dx - (x - p->x[k]) * dz) / hypot(dx, dz)};
}

std::vector<PathPtr> Geography::Layer::within(double x, double z, double r) {
	for (int64_t a = floor((x - r) / BLOCK); a <= (x + r) / BLOCK; a++)
		for (int64_t b = floor((z - r) / BLOCK); b <= (z + r) / BLOCK; b++) visit((a + .5) * BLOCK, (b + .5) * BLOCK);
	std::vector<PathPtr> result;
	for (const auto &p : paths)
		for (size_t k = 0; k < p->x.size(); k++)
			if (abs(p->x[k] - x) < r && abs(p->z[k] - z) < r) {
				result.push_back(p);
				break;
			}
	return result;
}

std::vector<Geography::Plan> Geography::riverPlans(int i, int j) {
	std::vector<Plan> result;
	const double x0 = i * cell - cell / 2, z0 = j * cell + startZ - cell / 2;
	const auto id = key(i, j);
	for (int n = 0; n < 3; n++)
		result.push_back(
		    {id + "/" + std::to_string(n), x0, z0, x0 + cell, z0 + cell, [=]() { return river(i, j, n, x0, z0); }});
	return result;
}

PathPtr Geography::river(int i, int j, int n, double x0, double z0) {
	constexpr int N = 48;
	std::array<double, N * N> h;
	h.fill(NAN);
	const auto H = [&](int k) { return std::isnan(h[k]) ? h[k] = raw(x0 + k % N * GRID, z0 + (k / N) * GRID) : h[k]; };
	const auto t = city(i, j);
	const auto keepOut = [&](int k) {
		const double dx = x0 + k % N * GRID - t->x, dz = z0 + (k / N) * GRID - t->z;
		return region(t->x + dx, t->z + dz) || (abs(dx) < 4700 && abs(dz) < 4200) ||
		       hypot(dx + 12800, dz - 11264) < 2600;
	};
	const auto strip = [&](int k) { return (((i + j) & 1) ? k % N : k / N) / 16 == n; };
	std::vector<int> mouths;
	for (int k = 0; k < N * N; k++)
		if (strip(k) && !keepOut(k) && H(k) < -12) mouths.push_back(k);
	Line line;
	route(
	    x0, z0, N, N, mouths,
	    [&](int k, const std::function<Line()> &back) {
		    if (H(k) > 120 && H(k) < 1000 && hash(k, n, t->salt) > .35) {
			    auto l = back();
			    if (l.size() > line.size()) line = std::move(l);
		    }
		    return false;
	    },
	    [&](int a, int b, double len) {
		    return !strip(b) || keepOut(b) || H(b) < -12 ? INF
			                                             : len * (1 + max(0, H(b)) / 260) + max(0, H(a) - H(b)) * 24;
	    });
	if (line.size() < 7) return {};
	std::reverse(line.begin(), line.end());
	const auto p = curve(std::move(line), 420);
	const double lake = hash(i, j, n + 270) > .3 ? 170 + 190 * hash(i, j, n + 280) : 0;
	p->shoulder = 130;
	double y = INF;
	for (size_t k = 0; k < p->x.size(); k++) {
		y = max(0, min(y, raw(p->x[k], p->z[k]) - 5));
		p->y.push_back(y);
		p->bed.push_back(y - 9 * (1 - smooth(0, 9, y)));
		p->w.push_back(15 + 52 * p->s[k] / p->length + lake * sq(sin(PI * min(1, (p->s[k] + 90) / 1500))));
	}
	p->fill.assign(p->x.size(), true);
	p->cut = p->fill;
	return p;
}

double Geography::ground(double x, double z) {
	return rivers.shape(x, z, raw(x, z));
}

std::vector<Geography::Plan> Geography::roadPlans(int i, int j) {
	const auto t = city(i, j);
	const double x0 = t->x - 2432, z0 = t->z - 1984;
	const auto id = key(i, j);
	std::vector<Plan> result;
	for (int n = 0; n < 2; n++) {
		const auto end = city(i + !n, j + n);
		const double x1 = end->x - 2432, z1 = end->z - 1984;
		result.push_back({id + "/" + std::to_string(n), min(x0, x1) - MARGIN, min(z0, z1) - MARGIN,
		                  max(x0, x1) + MARGIN, max(z0, z1) + MARGIN, [=]() { return road(i, j, n, x0, z0, x1, z1); }});
	}
	return result;
}

PathPtr Geography::road(int i, int j, int n, double xa, double za, double xb, double zb) {
	const double x0 = min(xa, xb) - MARGIN, z0 = min(za, zb) - MARGIN;
	const int nx = abs(xa - xb) / GRID + 19, nz = abs(za - zb) / GRID + 19;
	std::vector<double> h(nx * nz, NAN);
	const auto H = [&](int k) {
		if (std::isnan(h[k])) {
			const double x = x0 + k % nx * GRID, z = z0 + (k / nx) * GRID;
			h[k] = region(x, z) || builtUp(x, z) ? INF : max(0, ground(x, z));
		}
		return h[k];
	};
	const auto node = [&](double x, double z) { return int((z - z0) / GRID * nx + (x - x0) / GRID); };
	const int end = node(xb, zb);
	auto line = route(
	    x0, z0, nx, nz, {node(xa, za)}, [&](int k, const auto &) { return k == end; },
	    [&](int a, int b, double len) {
		    const double y = H(b), x = x0 + b % nx * GRID, z = z0 + (b / nx) * GRID;
		    const double steep = y - 12 - GRADE * max(0, min(hypot(x - xa, z - za), hypot(x - xb, z - zb)) - 700);
		    return y == INF ? y
			                : len * (1 + max(0, min(12, steep / 22)) + min(9, sq((y - H(a)) / len / .06)) +
			                         (y < 3 ? 5 : 0) + max(0, y - 350) / 350);
	    });
	if (line.empty()) return {};
	const auto p = curve(std::move(line));
	const int N = p->x.size();
	std::vector<double> g(N), clear(N), floorY(N), y(N);
	for (int k = 0; k < N; k++) {
		g[k] = ground(p->x[k], p->z[k]);
		floorY[k] = max(g[k], 2);
	}
	for (int k = 0; k < N; k++) {
		const auto r = rivers.near(p->x[k], p->z[k]);
		clear[k] = g[k] < 3 ? 26 : r && r->d < r->w + 60 ? r->y + 26 : -INF;
	}
	const auto envelope = [&](std::vector<double> v, int sign) {
		for (int k = 1; k < N; k++) v[k] = sign * max(sign * v[k], sign * v[k - 1] - GRADE * (p->s[k] - p->s[k - 1]));
		for (int k = N - 2; k >= 0; k--)
			v[k] = sign * max(sign * v[k], sign * v[k + 1] - GRADE * (p->s[k + 1] - p->s[k]));
		return v;
	};
	const auto high = envelope(g, 1), low = envelope(floorY, -1), water = envelope(clear, 1);
	for (int k = 0; k < N; k++) y[k] = max(lerp(low[k], high[k], .35), water[k]);
	for (int pass = 0; pass < 3; pass++) {
		auto next = y;
		for (int k = 1; k < N - 1; k++) next[k] = (y[k - 1] + 2 * y[k] + y[k + 1]) / 4;
		y = std::move(next);
	}
	for (int k = 0; k < N; k++) {
		const double s = GRADE * max(0, min(p->s[k], p->length - p->s[k]) - 700);
		y[k] = max(12 - s, min(12 + s, max(y[k], water[k])));
	}
	p->y = p->bed = y;
	p->w.assign(N, 15);
	p->shoulder = 190;
	std::vector<bool> banks(N + 1);
	for (int k = 0; k < N; k++) {
		const auto r = rivers.near(p->x[k], p->z[k]);
		banks[k] = r && r->d < r->w + 300;
	}
	for (int k = 0; k < N; k++) {
		p->fill.push_back(!banks[k] && !banks[k + 1] && max(y[k] - g[k], k < N - 1 ? y[k + 1] - g[k + 1] : 0) < 24);
		p->cut.push_back(max(g[k] - y[k], k < N - 1 ? g[k + 1] - y[k + 1] : 0) < 70);
	}
	p->road = true;
	p->rail = double(i) * i + double(j) * j < 2 || hash(i, j, n + 300) < .68;
	p->salt = floor(hash(i, j, n + 310) * 65536);
	for (int a = 0; a < N; a++)
		if (g[a] < 0) {
			int b = a;
			while (b < N - 1 && g[b + 1] < 0) b++;
			const double length = p->s[b] - p->s[a];
			if (length > 800) {
				const double from = ceil(p->s[a] / 96) * 96,
				             bay = 96 * floor(length / max(1, round(length / 900)) / 96);
				p->spans.push_back({from, bay, from + bay * floor((p->s[b] - from) / bay)});
			}
			a = b;
		}
	return p;
}

double Geography::height(double x, double z) {
	return roads.shape(x, z, ground(x, z));
}

double Geography::surface(double x, double z, double step, const std::function<double(double, double)> &h) {
	const double a = floor(x / step) * step, b = floor(z / step) * step;
	const double u = (x - a) / step, v = (z - b) / step;
	const auto H = [&](double px, double pz) { return h ? h(px, pz) : height(px, pz); };
	const double p = H(a, b), q = H(a + step, b + step);
	return u > v ? p * (1 - u) + q * v + H(a + step, b) * (u - v) : p * (1 - v) + q * u + H(a, b + step) * (v - u);
}

Deck Geography::roadDeck(double y, double base) {
	return {(base - y < 5 ? max(base, y) : y) + .5, y - base};
}

void Geography::put(std::vector<Solid> &solids, double x, double z, double turn, double dx, double dz, double w,
                    double h, double d, int color, Solid more) {
	const double c = cos(turn), s = sin(turn);
	more.x = x + dx * c + dz * s;
	more.z = z + dz * c - dx * s;
	more.y = surface(more.x, more.z);
	more.w = w;
	more.h = h;
	more.d = d;
	more.turn = turn;
	more.c = color;
	solids.push_back(more);
}

const std::vector<Solid> &Geography::restStop(Path &path, int slot) {
	const auto old = path.stops.find(slot);
	if (old != path.stops.end()) return old->second;
	const auto p = at(path, slot * double(STOP));
	const double y = surface(p.x, p.z);
	std::vector<Solid> solids;
	if (slot > 0 && slot * double(STOP) < path.length - 3000 && path.fill[p.k] && path.cut[p.k] && abs(p.y - y) < 3) {
		const double turn = atan2(p.dx, p.dz);
		const auto add = [&](double dx, double dz, double w, double h, double d, int c, Solid more = {}) {
			put(solids, p.x, p.z, turn, dx, dz, w, h, d, c, more);
		};
		Solid pavement;
		pavement.kind = 3;
		Solid shop;
		shop.type = 1;
		shop.roof = 0xb5523f;
		Solid canopy;
		canopy.lift = 6;
		canopy.roof = 0xf2f2ee;
		add(62, 0, 60, .3, 190, 0x4c5257, pavement);
		add(82, 48, 22, 7, 44, 0xe9e3d4, shop);
		add(52, -40, 20, 1, 34, 0xd8443a, canopy);
		for (int a : {-13, 13})
			for (int e : {-7, 7}) add(52 + e, -40 + a, .8, 6, .8, 0xdedfdf);
		constexpr int paint[] = {0xf3f0d9, 0xb7493b, 0x435a72, 0xf0af42};
		for (int k = 0; k < 7; k++)
			if (hash(path.salt, slot, k) > .3) add(45 + (k & 1) * 7, 8 + k * 9, 2.6, 3.4, k % 3 ? 5 : 13, paint[k % 4]);
		Solid sign;
		sign.lift = 17;
		add(36, -84, 1.6, 17, 1.6, 0xe2e4e4);
		add(36, -84, 1, 5, 9, 0xd8443a, sign);
	}
	return path.stops.emplace(slot, std::move(solids)).first->second;
}

std::shared_ptr<Site> Geography::site(int i, int j) {
	const auto id = key(i, j);
	const auto old = sites.find(id);
	if (old != sites.end()) return old->second;
	if (sites.size() > 900) sites.clear();
	return sites.emplace(id, place(i, j)).first->second;
}

std::shared_ptr<Site> Geography::place(int i, int j) {
	const auto r = [&](int k) { return hash(i, j, 400 + k); };
	const double pick = r(0);
	std::string kind = pick < .5    ? "village"
	                   : pick < .62 ? "farm"
	                   : pick < .71 ? "wind"
	                   : pick < .79 ? "castle"
	                   : pick < .85 ? "temple"
	                   : pick < .90 ? "solar"
	                   : pick < .95 ? "factory"
	                                : "mast";
	struct Spot {
		double x, z, y, slope;
	};
	std::vector<Spot> options;
	std::optional<XY> sea;
	for (int k = 0; k < 12; k++) {
		const double x = (i + .5) * SITE + (r(10 + k) - .5) * 3400, z = (j + .5) * SITE + (r(30 + k) - .5) * 3400,
		             y = surface(x, z);
		if (y < 0) sea = XY{x, z};
		if (y < 14 || region(x, z)) continue;
		const auto t = nearest(x, z);
		const double dx = x - t->x, dz = z - t->z;
		if ((abs(dx) < 4300 && abs(dz) < 3700) || hypot(dx + 12800, dz - 11264) < 2300) continue;
		const auto road = roads.near(x, z);
		if ((road ? road->d : REACH) < 430) continue;
		const auto v = rivers.near(x, z);
		if (v && v->d < v->w + 330) continue;
		const double slope = max(abs(surface(x + 190, z) - y), abs(surface(x - 190, z) - y),
		                         abs(surface(x, z + 190) - y), abs(surface(x, z - 190) - y));
		options.push_back({x, z, y, slope});
	}
	const bool summit = kind == "wind" || kind == "castle" || kind == "mast";
	if (summit)
		options.erase(std::remove_if(options.begin(), options.end(), [](const Spot &o) { return o.slope >= 75; }),
		              options.end());
	const bool beacon = !i && !j;
	if (beacon) options.push_back({1370, 5460, surface(1370, 5460), 0});
	if (options.empty()) return {};
	std::stable_sort(options.begin(), options.end(),
	                 [&](const Spot &a, const Spot &b) { return summit ? b.y < a.y : a.slope < b.slope; });
	Spot spot = options.front();
	if (sea && r(1) < .6) {
		for (int k = 0; k <= 60; k++) {
			const double x = lerp((*sea)[0], spot.x, k / 60.0), z = lerp((*sea)[1], spot.z, k / 60.0),
			             y = surface(x, z);
			if (y < 7) continue;
			const auto road = roads.near(x, z);
			if ((road ? road->d : REACH) > 260) {
				kind = "lighthouse";
				spot = {x, z, y, 0};
			}
			break;
		}
	}
	if (beacon) {
		kind = "lighthouse";
		spot = {1370, 5460, surface(1370, 5460), 0};
	}
	if (!summit && kind != "lighthouse") {
		if (spot.y > 1500 || spot.slope > 64) return {};
		if (spot.slope > 26) kind = "village";
	}
	const double x = spot.x, z = spot.z, y = spot.y;
	const double turn = r(2) * PI * 2;
	const bool snow = y > snowline(x, z);
	auto out = std::make_shared<Site>(Site{kind,
	                                       x,
	                                       z,
	                                       y,
	                                       turn,
	                                       snow,
	                                       kind == "village" ? 170.0
	                                       : kind == "solar" ? 230.0
	                                       : kind == "wind"  ? 30.0
	                                                         : 110.0,
	                                       {},
	                                       {},
	                                       {},
	                                       {},
	                                       {},
	                                       std::string(names[int(floor(r(3) * 12))]) + ends[int(floor(r(4) * 12))]});
	auto &solids = out->solids;
	const auto add = [&](double dx, double dz, double w, double h, double d, int c, Solid more = {}) {
		put(solids, x, z, turn, dx, dz, w, h, d, c, more);
		return solids.back();
	};
	const auto top = [](const Solid &b) { return XYZ{b.x, b.y + b.h + b.lift, b.z}; };
	const auto attach = [&](std::vector<std::array<double, 4>> &list, const Solid &b, double value) {
		const auto p = top(b);
		list.push_back({p[0], p[1], p[2], value});
	};
	const std::vector<int> roofs =
	    snow ? std::vector<int>{0xf1f5f8, 0xe6edf2} : std::vector<int>{0xb5573c, 0xa84d36, 0xc0694a, 0x8d5a45};
	const auto house = [&](double dx, double dz, double w, double h, double d, int c, int type = 1) {
		Solid b;
		b.type = type;
		b.gable = w * .36;
		b.roof = roofs[solids.size() % roofs.size()];
		add(dx, dz, w, h, d, c, b);
	};
	const auto details = [](int type = -1, int roof = -1, double lift = NAN, double round = 0, int kind = -1) {
		Solid b;
		b.type = type;
		b.roof = roof;
		b.liftSpecified = !std::isnan(lift);
		if (b.liftSpecified) b.lift = lift;
		b.round = round;
		b.kind = kind;
		return b;
	};
	if (kind == "village") {
		const int count = 16 + floor(r(5) * 30);
		const std::vector<int> walls = snow ? std::vector<int>{0x8a6248, 0x9a7355, 0xd9d2c4}
		                                    : std::vector<int>{0xeee6d6, 0xe3d3b8, 0xf3efe6, 0xcfc3ae};
		for (int k = 0; k < count; k++) {
			const bool cross = k % 3 == 2;
			const double along =
			    (k / (cross ? 3 : 2)) * (cross ? 25 : 20) - (cross ? count * 4 : count * 5) + 6 * r(60 + k);
			const double side = (k % 2 ? 1 : -1) * (17 + (k % 5 == 0 ? 24 : 0) + 7 * r(110 + k));
			if ((!cross && abs(along) < 40) || (cross && abs(along) < 54)) continue;
			house(cross ? along : side, cross ? side : along, 8 + 3 * r(160 + k), 3.8 + (r(210 + k) > .6 ? 3.2 : 0),
			      9 + 5 * r(260 + k), walls[k % walls.size()]);
		}
		add(27, 0, 17, 8, 17, 0xf1ece0, details(1, 0xd8d5ca));
		add(27, 0, 14, 6, 14, 0x8fa5ab, details(-1, -1, 8, .18));
		add(38, 11, 3, 27, 3, 0xf4f1e8, details(-1, -1, NAN, .85));
		add(38, 11, 3.4, 7, 3.4, 0x6f8790, details(-1, -1, 27, .03));
		out->lamps.push_back(
		    {x + 38 * cos(turn) + 11 * sin(turn), y + 35, z + 11 * cos(turn) - 38 * sin(turn), 0xbfffd8});
		if (snow)
			for (size_t k = 0; k < std::min(size_t(3), solids.size()); k++) out->smoke.push_back(top(solids[k]));
	} else if (kind == "farm") {
		house(0, 0, 15, 8, 26, 0x9c3b2e, 0);
		house(38, 14, 11, 5, 13, 0xefe9db);
		for (int a : {0, 9}) add(-17, a - 8, 7, 16, 7, 0xc9ced0, details(-1, 0x9ca6aa, NAN, .96));
		for (int k = 0; k < 14; k++) add(60 + k % 5 * 9, -50 + (k / 5) * 13, 2.4, 1.9, 2.4, 0xd9b65c);
		add(-40, -30, 24, 4, 9, 0xd9e8e4, details(6));
		add(-40, -16, 24, 4, 9, 0xd9e8e4, details(6));
	} else if (kind == "wind") {
		for (int k = -3; k <= 3; k++) {
			const auto b = add(k * 330, (r(60 + k) - .5) * 260, 4.6, 84, 4.6, 0xf1f3f2, details(-1, -1, NAN, .55));
			attach(out->rotors, b, turn);
			attach(out->lamps, b, 0xff3524);
			add(0, 0, 0, 0, 0, 0);
			auto &cap = solids.back();
			cap.x = b.x;
			cap.z = b.z;
			cap.y = b.y;
			cap.w = 3.6;
			cap.h = 3.8;
			cap.d = 10;
			cap.c = 0xe7eaea;
			cap.lift = 83;
		}
	} else if (kind == "castle") {
		const int stone = 0xa79c86, walk = snow ? 0xeef3f5 : 0xb9ae98;
		for (int a : {-1, 1})
			for (int b : {-1, 1}) {
				add(a * 38, b * 30, 15, 23, 15, stone, details(-1, walk, NAN, .94));
				for (int k = -3; k < 3; k++) add(a * 38, b * (k * 9 + 4), 3, 2, 3, stone, details(-1, -1, 15));
			}
		for (int a : {-1, 1}) {
			add(a * 38, 0, 5, 15, 54, stone, details(-1, walk));
			add(0, a * 30, 70, 15, 5, stone, details(-1, walk));
		}
		for (int a : {-1, 1})
			for (int k = -3; k <= 3; k++) add(k * 9, a * 30, 3, 2, 3, stone, details(-1, -1, 15));
		add(8, 4, 20, 31, 18, 0x988c76, details(-1, walk));
		add(8, 4, .5, 12, .5, 0x5d4a3a, details(-1, -1, 31));
		add(11.4, 4, 6.5, 4, .3, 0xd22f2c, details(-1, -1, 38));
	} else if (kind == "temple") {
		const int marble = 0xe9e2d0;
		for (int k = 0; k < 3; k++) add(0, 0, 27 - k * 2.4, 1.1, 47 - k * 2.4, 0xd2c9b4, details(-1, -1, k * 1.1));
		for (int a = 0; a < 6; a++)
			for (int b = 0; b < 11; b++) {
				if (a && a < 5 && b && b < 10) continue;
				const bool whole = b < 5 || r(60 + a * 11 + b) > .5;
				add(a * 4 - 10, b * 4 - 20, 1.9, whole ? 10 : 2 + 6 * r(140 + a * 11 + b), 1.9, marble,
				    details(-1, -1, 3.3, .86));
			}
		add(0, -12, 23, 1.8, 18, marble, details(-1, -1, 13.3));
		for (int k = 0; k < 9; k++) add(-26 + r(220 + k) * 18, 26 + r(230 + k) * 22, 3, 1.3, 2, 0xd8cfba);
		for (int k = 0; k < 7; k++) add(44 + k * 3, 0, 3, 1 + k * 1.1, 40 + k * 7, 0xcfc5ae);
	} else if (kind == "solar") {
		for (int a = -5; a <= 5; a++)
			for (int b = -3; b <= 3; b++) add(a * 31, b * 17, 28, .5, 7, 0x21406b, details(-1, -1, 1.6, 0, 14));
		add(0, 74, 12, 4, 7, 0xe5e6e2);
	} else if (kind == "factory") {
		add(0, 0, 74, 17, 44, 0xaab4b8, details(1, snow ? 0xeef2f4 : 0x838b8e));
		add(0, 46, 50, 11, 30, 0xc7b59a, details(1, 0x8d7f70));
		for (int a : {0, 16}) {
			const auto b = add(-52, a - 10, 6, 58, 6, 0xd9d4ca, details(-1, -1, NAN, .66));
			add(-52, a - 10, 4.7, 6, 4.7, 0xc4473a, details(-1, -1, 50, .94));
			out->smoke.push_back(top(b));
			attach(out->lamps, b, 0xff3524);
		}
		for (int k = 0; k < 4; k++)
			add(56 + (k & 1) * 18, (k >> 1) * 18 - 12, 14, 12, 14, 0xe2e5e3, details(-1, 0xc3cacc, NAN, .99));
		add(0, -40, 96, .3, 26, 0x4c5257, details(-1, -1, NAN, 0, 3));
	} else if (kind == "mast") {
		for (int k = 0; k < 6; k++)
			add(0, 0, 3.4 - k * .4, 22, 3.4 - k * .4, k % 2 ? 0xf1f1ec : 0xce3b2c, details(-1, -1, k * 22));
		add(9, 0, 8, 4, 6, 0xdde0dd);
		out->lamps.push_back({x, y + 133, z, 0xff2a1c});
	} else {
		for (int k = 0; k < 4; k++) add(0, 0, 8 - k, 7, 8 - k, k % 2 ? 0xcb3a2e : 0xf6f4ec, details(-1, -1, k * 7, .9));
		add(0, 0, 3.6, 4, 3.6, 0x2d3b40, details(-1, -1, 28, .95));
		add(0, 0, 4.6, 2, 4.6, 0xcb3a2e, details(-1, -1, 32, .1));
		house(14, 3, 9, 4, 11, 0xf2eee2);
		out->lamps.push_back({x, y + 30, z, 0xfff2b0});
		out->beam = XYZ{x, y + 30, z};
	}
	return out;
}

std::vector<Lane> Geography::lanes(double x, double z, double r) {
	std::vector<Lane> all;
	const auto near = roads.within(x, z, r + 7000);
	const auto join = [&](double a, double b, double w) {
		double best = 7000;
		std::optional<XY> to;
		for (const auto &p : near)
			for (int k = 4; k < int(p->x.size()) - 4; k++) {
				const double d = hypot(p->x[k] - a, p->z[k] - b);
				if (d < best && p->fill[k] && p->cut[k]) {
					best = d;
					to = XY{p->x[k], p->z[k]};
				}
			}
		if (!to) return;
		const int n = max(2, round(best / 90));
		Line pts;
		for (int k = 0; k <= n; k++) {
			const double u = double(k) / n,
			             bend = sin(u * PI) * (noise(a + u * best, b, 700, 61) - .5) * min(420, best * .5);
			pts.push_back({lerp(a, (*to)[0], u) + ((*to)[1] - b) / best * bend,
			               lerp(b, (*to)[1], u) - ((*to)[0] - a) / best * bend});
		}
		all.push_back({std::move(pts), w});
	};
	for (int i = floor((x - r) / SITE); i <= (x + r) / SITE; i++)
		for (int j = floor((z - r) / SITE); j <= (z + r) / SITE; j++) {
			const auto t = site(i, j);
			if (!t || t->kind == "wind" || t->kind == "lighthouse") continue;
			join(t->x, t->z, 3);
			if (t->kind != "village") continue;
			const double n = t->solids.size();
			for (const auto &[a, b] : Line{{n * 5, 0}, {0, n * 6}}) {
				const double c = cos(t->turn), s = sin(t->turn);
				Line pts;
				for (double u : {-1.0, -.5, 0.0, .5, 1.0})
					pts.push_back({t->x + u * (a * c + b * s), t->z + u * (b * c - a * s)});
				all.push_back({std::move(pts), 3});
			}
		}
	const auto here = nearest(x, z);
	for (int i = here->i - 1; i <= here->i + 1; i++)
		for (int j = here->j - 1; j <= here->j + 1; j++) {
			const auto t = city(i, j);
			if (max(abs(t->x - x), abs(t->z - z)) > r + 16000) continue;
			const auto line = [&](Line pts, bool rail = false) {
				for (auto &[a, b] : pts) {
					a += t->x;
					b += t->z;
				}
				all.push_back({std::move(pts), 9, !rail, rail});
			};
			line({{-2432, -1984},
			      {-2200, -1960},
			      {-1700, -1900},
			      {-900, -1880},
			      {-300, -1870},
			      {-120, -1840},
			      {-64, -1780},
			      {-64, -1660}});
			line({{-2432, -1984},
			      {-2330, -1700},
			      {-2260, -1200},
			      {-2240, -400},
			      {-2240, 500},
			      {-2234, 650},
			      {-2205, 765},
			      {-2140, 822},
			      {-2040, 832}});
			line({{-2400, -2050}, {-2330, -1800}, {-2200, -1400}, {-2130, -1150}, {-2060, -1035}, {-1980, -1024}},
			     true);
			join(t->x - 12800, t->z + 11264 - 500, 5);
		}
	return all;
}

const Harbour *Geography::harbour(City &t) {
	if (!t.coast) return nullptr;
	if (t.harbour) return &*t.harbour;
	auto &result = t.harbour.emplace();
	auto &solids = result.solids;
	const auto put = [&](double x, double z, double y, double w, double h, double d, int c, int roof = -1, int type = 0,
	                     bool detail = false) {
		Solid b{x, z, y, w, h, d, 0, c, roof < 0 ? c : roof, type};
		b.detail = detail;
		solids.push_back(b);
	};
	constexpr int navy = 0x263e49, red = 0xcf462b, iron = 0x677785, cream = 0xe7dac1, amber = 0xf4af3e;
	put(-1088, 1940, -52, 1152, 65, 552, iron, 0x85817b);
	put(-1088, 2212, 13, 1152, 1, 8, 0xe7c571);
	const int n = t.home ? 4 : 2 + t.salt % 3;
	for (int i = 0; i < n; i++) {
		const double x = -1088 + (i - (n - 1) / 2.0) * 267;
		put(x, 1740, 13, 212, 23, 94, 0xc2c1b2, i % 2 ? 0x53788b : 0xa9583c, 15);
		for (int j = 0; j < 3; j++) put(x - 65 + j * 65, 1740, 36, 6, 1, 74, 0xbddee4, 0xbddee4, 0, true);
		for (int j = 0; j < 7; j++)
			for (int k = 0; k < 4; k++) {
				const double a = hash(i * 8 + j, k, t.salt + 12);
				if (a < .15) continue;
				constexpr int paints[] = {0x923d2e, 0x255368, 0xa55a3f, 0xd09232, 0x456a69, 0xccc4ab};
				const int paint = paints[int(floor(a * 6))];
				put(x + j * 32 - 96, 1845 + k * 62, 13, 28, 4 + floor(a * 4) * 4, 50, paint, paint, 16);
			}
		for (int s : {-1, 1})
			for (int p : {-1, 1}) put(x + s * 23, 2156 + p * 32, 13, 6, 58, 6, red);
		put(x, 2156, 69, 54, 5, 74, red);
		put(x, 2141, 74, 12, 38, 12, red);
		put(x, 2141, 112, 13, 3, 13, cream);
		put(x, 2185, 77, 13, 6, 211, red, amber);
		put(x, 2107, 83, 23, 13, 26, cream, navy, 6);
		put(x, 2246, 58, 2, 19, 2, navy);
		put(x, 2246, 55, 25, 3, 6, amber);
	}
	put(-1088, 2262, -12, 368, 27, 46, navy, 0x9f583a);
	put(-1235, 2262, 15, 40, 28, 38, cream, 0x718397, 6);
	for (int k = 0; k < 10; k++) put(-1188 + 30 * k, 2262, 15, 28, 11, 39, k % 3 ? 0x934732 : 0x2b5866);
	const double x = result.x, z = result.z;
	for (int a : {-34, 34})
		for (int b : {-34, 34}) put(x + a, z + b, -42, 8, 65, 8, 0xb56836);
	put(x, z, 21, 90, 5, 90, amber, 0x384d54);
	solids.back().pad = true;
	put(x - 65, z, 22, 40, 3, 12, iron);
	for (int i : {-1, 1})
		for (int j : {-1, 1}) put(x - 112 + i * 25, z + j * 28, -38, 8, 59, 8, 0xb56836);
	put(x - 112, z, 21, 64, 4, 74, navy, iron);
	put(x - 112, z - 10, 25, 48, 17, 44, cream, 0xc98639, 6);
	put(x - 129, z - 20, 42, 4, 31, 4, red);
	put(x - 129, z - 20, 73, 5, 3, 5, cream);
	put(x - 105, z, 42, 14, 8, 14, navy, 0xb3c5ca);
	return &result;
}

std::optional<Contact> Geography::quayContact(City &t, double x, double z) {
	const auto *port = harbour(t);
	if (!port) return {};
	double top = -INF;
	const Solid *hit = nullptr;
	for (const auto &b : port->solids) {
		if (abs(x - b.x) > b.w / 2 + 2 || abs(z - b.z) > b.d / 2 + 2 || b.y + b.h <= top) continue;
		top = b.y + b.h;
		hit = &b;
	}
	if (!hit) return {};
	const bool pad = hit->pad && hypot(x - hit->x, z - hit->z) <= 26;
	return Contact{top, "Harbour impact", t.name + " H4", pad, pad};
}

std::vector<Lot> Geography::parcels(const Lot &b) {
	if (!b.split) return {b};
	const bool along = b.w >= b.d;
	const double span = along ? b.w : b.d, half = (span - 10) / 2;
	std::vector<Lot> result;
	for (int side : {-1, 1})
		result.push_back({b.x + (along ? side * (span - half) / 2 : 0), b.z + (along ? 0 : side * (span - half) / 2),
		                  along ? half : b.w, along ? b.d : half,
		                  side < 0 ? b.h : max(6, floor(b.h * (.48 + .4 * b.a))), b.pad, b.a, b.r, false, b.industry});
	return result;
}

std::optional<Lot> Geography::lot(City &t, int i, int j, bool small) {
	if (abs(i) > 15 || abs(j) > 12) return {};
	const int id = i + 32 * j + (small ? 1024 : 0);
	const auto old = t.lots.find(id);
	if (old != t.lots.end()) return old->second;
	return t.lots.emplace(id, makeLot(t, i, j, small)).first->second;
}

std::optional<Lot> Geography::makeLot(const City &t, int i, int j, bool small) {
	if (small ? (abs(i) > 3 || abs(j) > 3) : (abs(i) > 15 || abs(j) > 12)) return {};
	const int k = t.salt + (small ? 19312 : 0);
	const double r = hash(i, j, k), a = hash(i, j, k + 1);
	const double dist = hypot(i - (t.home ? 0 : t.salt % 11 - 5), j - (t.home ? 3 : t.salt % 7 - 3));
	const double district = noise(i + t.i * 33.0, j + t.j * 32.0, 5, k + 19);
	const bool pad = !small && ((i == 0 && j == 6) || (i == -4 && j == 2) || (i == 5 && j == -4));
	if (!pad && (r < .058 || (!small && (j == -8 || district < .19 || hypot(i * .78, j) > 12 + district * 6))))
		return {};
	const double edge = max(abs(i) / 15.0, abs(j) / 12.0);
	const double rim = t.plan == 1 ? abs(i + .4 * j) / 15 : t.plan == 2 ? hypot(i * .77, j) / 12 : edge;
	if (!small && !pad && rim > .73 && district + .36 * r < (rim - .73) * 1.65) return {};
	const double hub = t.plan == 1   ? abs(i + j * .4) * 1.15 + abs(j) * .4
	                   : t.plan == 2 ? min(hypot(i + 7, j - 4), hypot(i - 6, j + 4))
	                                 : dist;
	const bool high = !small && hub < (t.plan == 3 ? 3 : 7) && a > .19;
	const double w = pad ? 74 : small ? 26 + 26 * r : 36 + 48 * a;
	const double d = pad ? 70 : small ? 25 + 29 * a : 38 + 45 * r;
	const bool industry = !small && !pad && !high && j < -8 && i > 1;
	const double h =
	    pad     ? 162 + 4 * j
		: small ? 7 + 10 * r
		: industry
	        ? 10 + floor(13 * r)
	        : round((high ? 45 + 315 * (1 - hub / 8) * r * r : 7 + (t.plan == 3 ? 22 : 27 + district * 46) * r * r) *
	                (1 + .26 * a));
	const bool split = !small && !pad && !industry && h < 65 && max(w, d) > 60 && hash(i, j, k + 5) > .43;
	return Lot{i * 128 + (pad ? 0 : (hash(i, j, k + 2) - .5) * (96 - w)),
	           j * 128 + (pad ? 0 : (hash(i, j, k + 3) - .5) * (96 - d)),
	           w,
	           d,
	           h,
	           pad,
	           a,
	           r,
	           split,
	           industry};
}

Contact Geography::contact(double x, double z, double alt) {
	const auto t = nearest(x, z);
	double dx = x - t->x, dz = z - t->z;
	if (abs(z - 8704) < 26 && abs(x - 15360) < 1250) {
		const double lateral = abs(x - 15360);
		if (abs(lateral - 512) < 17 && abs(z - 8704) > 8) return {387, "Span tower"};
		if (abs(z - 8704) < 22 && alt > 181) return {202, "Bridge deck"};
	}
	const bool small = abs(dx + 12800) < 620 && abs(dz - 11264) < 620;
	if (small) {
		dx += 12800;
		dz -= 11264;
	}
	const double base = small ? 36 : 12;
	if (t->coast && dx < -470 && dx > -1710 && dz > 1650 && dz < 3970) {
		const auto pier = quayContact(*t, dx, dz);
		if (pier) return *pier;
	}
	auto b = lot(*t, round(dx / 128), round(dz / 128), small);
	const auto hits = [&](const Lot &p) { return abs(dx - p.x) <= p.w / 2 + 4 && abs(dz - p.z) <= p.d / 2 + 4; };
	if (b && b->split) {
		const auto parts = parcels(*b);
		const auto hit = std::find_if(parts.begin(), parts.end(), hits);
		b = hit == parts.end() ? std::optional<Lot>{} : *hit;
	}
	if (b && hits(*b)) {
		const bool pad = b->pad && hypot(dx - b->x, dz - b->z) <= 26;
		return {base + b->h, "Building impact", t->name + " H", pad, pad};
	}
	if (!small) {
		if (abs(dx - 2370) < 39 && abs(dz) <= 1390) return {12.6, "Runway impact", t->name + " RWY", true};
		for (const auto &[cx, cz, w, d, h] : airport)
			if (abs(dx - cx) < w / 2 + 4 && abs(dz - cz) < d / 2 + 4) return {12 + h, "Terminal impact"};
	}
	const double y = surface(x, z);
	const auto n = roads.near(x, z);
	const auto s = site(floor(x / SITE), floor(z / SITE));
	const std::vector<Solid> *stop = nullptr;
	if (n) {
		const auto deck = roadDeck(n->y, y);
		if (n->path->road && abs(n->lat) <= 15 && deck.gap > -5 && (deck.gap < 7 || alt > deck.y - 4))
			return {deck.y, "Road impact", "Otoyol", true};
		const double side = abs(n->lat);
		const auto span = std::find_if(n->path->spans.begin(), n->path->spans.end(),
		                               [&](const Span &v) { return n->s > v.from - 5 && n->s < v.to + 5; });
		const bool hasSpan = span != n->path->spans.end();
		if (hasSpan && abs(side - 17) < 5 &&
		    abs(std::fmod(n->s - span->from + span->bay / 2, span->bay) - span->bay / 2) < 5)
			return {deck.y + TOWER, "Bridge tower impact"};
		if (deck.gap > 7 && abs(n->s - round(n->s / 96) * 96) < 4 &&
		    ((side < 10 && !hasSpan) || (n->path->rail && abs(n->lat - 72) < 5)))
			return {deck.y - 3, "Bridge pier impact"};
		if (n->path->rail && deck.gap > 7 && abs(n->lat - 72) <= 6 && alt > deck.y - 4)
			return {deck.y, "Railway impact"};
		const int slot = round(n->s / STOP);
		if (abs(n->s - slot * STOP) < 200) stop = &restStop(*n->path, slot);
	}
	double highest = y;
	const auto check = [&](const std::vector<Solid> &solids) {
		for (const auto &b : solids) {
			const double dx = x - b.x, dz = z - b.z, c = cos(b.turn), s = sin(b.turn);
			if (abs(dx * c - dz * s) <= b.w / 2 + 3 && abs(dx * s + dz * c) <= b.d / 2 + 3)
				highest = max(highest, b.y + b.lift + b.h + b.gable);
		}
	};
	if (s) check(s->solids);
	if (stop) check(*stop);
	if (highest > y) return {highest, "Building impact"};
	const auto r = rivers.near(x, z);
	return {max(0, y), y <= 0 ? "Sea impact" : r && r->d < r->w ? "River impact" : "Terrain impact"};
}

} // namespace astra
