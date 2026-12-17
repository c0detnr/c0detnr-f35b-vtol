#include "generator.h"

namespace astra {
using std::abs;
using std::atan2;
using std::ceil;
using std::cos;
using std::floor;
using std::fmod;
using std::sin;

Generator::Generator(Geography &geo, const Request &request)
    : g(geo), x(request.x), z(request.z), level(request.level), quality(request.quality), split(request.split) {}

Chunk Generator::generate(Geography &geo, const Request &request) {
	Generator out(geo, request);
	if (request.kind == "terrain") out.terrain();
	if (request.kind == "trees") out.countryside();
	if (request.kind == "places") out.places();
	if (request.kind == "city") {
		const auto t = geo.city(request.i, request.j);
		out.settlement(*t, false);
		out.settlement(*t, true);
	}
	return std::move(out.mesh);
}

void Generator::point(double a, double y, double b, int c, double u, double v, int type) {
	const double data[] = {a - x, y, b - z,       (c >> 16) / 255.0, ((c >> 8) & 255) / 255.0, (c & 255) / 255.0,
	                       u,     v, double(type)};
	mesh.data.insert(mesh.data.end(), std::begin(data), std::end(data));
}

void Generator::face(const XYZ &a, const XYZ &b, const XYZ &c, const XYZ &d, double w, double h, int color, int type) {
	const int32_t n = mesh.data.size() / 9;
	if (facade >= 0 && (type == 1 || type == 6)) {
		// The shader needs the size of the wall: u also carries its width, v the height of the roof.
		const double across = 256 * std::round(w * 2) + 128, up = 512 * std::round(top) + 480 - foot - top;
		const int style = facade + (type == 6 ? 48 : 32);
		const std::array<XYZ, 4> corners{a, b, c, d};
		for (int k = 0; k < 4; k++)
			point(corners[k][0], corners[k][1], corners[k][2], color, across + (k == 1 || k == 2 ? w : -w) / 2,
			      up + corners[k][1], style);
		mesh.index.insert(mesh.index.end(), {n, n + 1, n + 2, n, n + 2, n + 3});
		return;
	}
	point(a[0], a[1], a[2], color, -w / 2, -h / 2, type);
	point(b[0], b[1], b[2], color, w / 2, -h / 2, type);
	point(c[0], c[1], c[2], color, w / 2, h / 2, type);
	point(d[0], d[1], d[2], color, -w / 2, h / 2, type);
	mesh.index.insert(mesh.index.end(), {n, n + 1, n + 2, n, n + 2, n + 3});
}

void Generator::flat(double a, double y, double b, double w, double d, int c, int type) {
	const double l = a - w / 2, r = a + w / 2, f = b - d / 2, k = b + d / 2;
	face({l, y, f}, {r, y, f}, {r, y, k}, {l, y, k}, w, d, c, type);
}

void Generator::solid(const Solid &b) {
	const double y = b.y + b.lift, t = y + b.h, foot = b.lift ? y : y - 7, c = cos(b.turn), s = sin(b.turn);
	const auto P = [&](double u, double v, double h) { return XYZ{b.x + u * c + v * s, h, b.z + v * c - u * s}; };
	const int roof = b.roof < 0 ? b.c : b.roof, type = std::max(0, b.type);
	const double w = b.w / 2, d = b.d / 2;
	if (b.round) {
		constexpr int n = 7;
		std::array<XY, n + 1> q;
		for (int k = 0; k <= n; k++) q[k] = {cos(double(k) / n * 6.28319) * w, sin(double(k) / n * 6.28319) * w};
		for (int k = 0; k < n; k++) {
			const auto [e, f] = q[k];
			const auto [g, h] = q[k + 1];
			const double r = b.round;
			face(P(e, f, foot), P(g, h, foot), P(g * r, h * r, t), P(e * r, f * r, t), w, b.h, b.c);
			if (r > .2) face(P(e * r, f * r, t), P(g * r, h * r, t), P(0, 0, t), P(0, 0, t), w, w, roof);
		}
		return;
	}
	const auto wall = [&](double a, double b2, double e, double f, double len) {
		face(P(a, b2, foot), P(e, f, foot), P(e, f, t), P(a, b2, t), len, t - foot, b.c, type);
	};
	if (b.h > .4) {
		wall(-w, -d, w, -d, b.w);
		wall(w, d, -w, d, b.w);
		wall(w, -d, w, d, b.d);
		wall(-w, d, -w, -d, b.d);
	}
	if (b.gable) {
		const double e = w + .7, f = d + .7, g = t + b.gable;
		for (int a : {-1, 1}) {
			face(P(a * e, -f, t - .4), P(a * e, f, t - .4), P(0, f, g), P(0, -f, g), b.d, b.w, roof);
			face(P(-w, a * d, t), P(w, a * d, t), P(0, a * d, g), P(0, a * d, g), b.w, b.gable, b.c);
		}
	} else
		face(P(-w, -d, t), P(w, -d, t), P(w, d, t), P(-w, d, t), b.w, b.d, roof, std::max(0, b.kind));
}

void Generator::block(double a, double y, double b, double w, double h, double d, int c, int type, int roof, bool pad) {
	const double l = a - w / 2, r = a + w / 2, f = b - d / 2, k = b + d / 2, t = y + h;
	face({l, y, f}, {r, y, f}, {r, t, f}, {l, t, f}, w, h, c, type);
	face({r, y, k}, {l, y, k}, {l, t, k}, {r, t, k}, w, h, c, type);
	face({r, y, f}, {r, y, k}, {r, t, k}, {r, t, f}, d, h, c, type);
	face({l, y, k}, {l, y, f}, {l, t, f}, {l, t, k}, d, h, c, type);
	flat(a, t, b, w, d, roof, pad ? 2 : 0);
}

// The ground darkens towards the foot of a wall.
void Generator::contact(double a, double y, double b, double w, double d, int c) {
	const int dark = mix(c, 0x14181b, .62);
	const double e = 5;
	const std::array<XY, 4> ring{{{-1, -1}, {1, -1}, {1, 1}, {-1, 1}}};
	for (int k = 0; k < 4; k++) {
		const int32_t n = mesh.data.size() / 9;
		for (const auto &[q, out] : {std::pair{ring[k], 0.}, {ring[(k + 1) % 4], 0.}, {ring[(k + 1) % 4], e}, {ring[k], e}})
			point(a + q[0] * (w / 2 + out), y, b + q[1] * (d / 2 + out), out ? c : dark, 0, 0, 7);
		mesh.index.insert(mesh.index.end(), {n, n + 1, n + 2, n, n + 2, n + 3});
	}
}

void Generator::tree(double a, double y, double b, double h, int c) {
	if (split) {
		mesh.trees.push_back({a, y, b, h, c});
		return;
	}
	const int32_t n = mesh.data.size() / 9;
	point(a, y + h, b, c);
	for (int i = 0; i < 5; i++) point(a + cos(i * 1.256637) * h * .31, y - 2, b + sin(i * 1.256637) * h * .31, c);
	for (int i = 0; i < 5; i++) mesh.index.insert(mesh.index.end(), {n, n + i + 1, n + (i + 1) % 5 + 1});
}

double Generator::aridity(double a, double b) {
	return .46 + (g.noise(a, b, 41000, 88) - .46) * g.smooth(6200, 21800, hypot(a, b + 7168));
}

bool Generator::snowy(double a, double b, double y) {
	return y > g.snowline(a, b);
}

int Generator::mix(int a, int b, double t) {
	if (t <= 0) return a;
	const auto ch = [&](int k) { return int(round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t)) << k; };
	return ch(16) | ch(8) | ch(0);
}

void Generator::terrain() {
	const int count = quality == 0 ? 48 : 64;
	std::optional<Ring> inner;
	std::vector<Ring> rings;
	for (int layer = 0; layer <= level; layer++) {
		const double step = std::ldexp(128.0, layer);
		const int stride = count + 1;
		const double left = round(x / (2 * step)) * 2 * step - count * step / 2;
		const double top = round(z / (2 * step)) * 2 * step - count * step / 2;
		const int32_t first = mesh.data.size() / 9;
		if (split) mesh.relief.resize(first + stride * stride);
		for (int j = 0; j <= count; j++)
			for (int i = 0; i <= count; i++) {
				const double a = left + i * step, b = top + j * step;
				const bool edge = !i || !j || i == count || j == count;
				const auto h = [&](double a, double b) {
					return layer > 3 || (layer == 3 && edge) ? g.raw(a, b) : g.height(a, b);
				};
				double y = h(a, b);
				if ((i == 0 || i == count) && j % 2) {
					const double p = h(a, b - step);
					y = (p + h(a, b + step)) / 2;
				}
				if ((j == 0 || j == count) && i % 2) {
					const double p = h(a - step, b);
					y = (p + h(a + step, b)) / 2;
				}
				const double dry = aridity(a, b), forest = g.noise(a, b, 2100, 42);
				const auto bank = layer < 3 ? g.rivers.near(a, b) : std::optional<Near>{};
				const int col = mix(y > 1310                          ? 0x908b83
				                    : y > 920                         ? 0x827e67
				                    : dry > .71                       ? 0xdab479
				                    : dry > .62                       ? 0xb6a567
				                    : bank && bank->d < bank->w + 190 ? 0x5f8a4b
				                    : forest > .59                    ? 0x345742
				                    : forest > .44                    ? 0x657f4e
				                                                      : 0x9c9f61,
				                    forest > .5 ? 0xc3d0da : 0xd6dfe8, g.smooth(-110, 110, y - g.snowline(a, b)));
				const double outcrop = hypot(a / 3600, (b - 5350) / 1950);
				const int rockTint = mix(0x80805c, 0x435d46, forest);
				point(a, y, b, mix(col, rockTint, 1 - g.smooth(.78, 1, outcrop)), a - x, b - z, 5);
				if (split) mesh.relief[first + j * stride + i] = {0, 1, 0, float(forest)};
				if (!i || !j) continue;
				if (inner && a > inner->left && a <= inner->right && b > inner->top && b <= inner->bottom) continue;
				const int32_t m = first + j * stride + i;
				mesh.index.insert(mesh.index.end(), {m - stride - 1, m - stride, m, m - stride - 1, m, m - 1});
			}
		if (split) {
			// Central differences over the whole grid, so light does not break where two rings meet.
			const auto at = [&](int i, int j) {
				if (i >= 0 && j >= 0 && i <= count && j <= count)
					return double(mesh.data[(first + j * stride + i) * 9 + 1]);
				return layer > 2 ? g.raw(left + i * step, top + j * step) : g.height(left + i * step, top + j * step);
			};
			for (int j = 0; j <= count; j++)
				for (int i = 0; i <= count; i++) {
					const double u = at(i - 1, j) - at(i + 1, j), v = at(i, j - 1) - at(i, j + 1);
					const double n = hypot(u, 2 * step, v);
					auto &out = mesh.relief[first + j * stride + i];
					out = {float(u / n), float(2 * step / n), float(v / n), out[3]};
				}
		}
		inner = Ring{left, top, left + step * count, top + step * count, step};
		if (layer < 4) rings.push_back(*inner);
	}
	network(rings);
	if (hypot(x - 15360, z - 8704) < 29000) strait();
	if (hypot(x + 15360, z + 22016) < 27000) flat(-15360, 1106, -22016, 915, 915, 0xff651f, 18);
}

void Generator::network(const std::vector<Ring> &rings) {
	const double far = quality == 0 ? 15000 : 27000;
	const auto drawn = [&](double a, double b) {
		const auto r = std::find_if(rings.begin(), rings.end(), [&](const Ring &r) {
			return a >= r.left && a < r.right && b >= r.top && b < r.bottom;
		});
		return r == rings.end() ? -1e9 : g.surface(a, b, r->step);
	};
	const auto away = [&](double a, double b) { return max(abs(a - x), abs(b - z)); };
	const auto strip = [&](const At &p, const At &q, double l, double r, int c, int type, double under = 0,
	                       bool swap = false) {
		const int32_t n = mesh.data.size() / 9;
		for (const auto &[e, o] : std::array<std::pair<const At *, double>, 4>{{{&p, l}, {&p, r}, {&q, r}, {&q, l}}}) {
			const double v = fmod(e->s, 4096) + (e == &q && fmod(q.s, 4096) < fmod(p.s, 4096) ? 4096 : 0),
			             u = o - (l + r) / 2;
			point(e->x - e->dz * o, e->y - under, e->z + e->dx * o, c, swap ? v : u, swap ? u : v, type);
		}
		mesh.index.insert(mesh.index.end(), {n, n + 1, n + 2, n, n + 2, n + 3});
	};
	const auto side = [&](const At &p, const At &q, double o, double top, double bottom, int c) {
		const auto P = [&](const At &e, double h) { return XYZ{e.x - e.dz * o, e.y + h, e.z + e.dx * o}; };
		face(P(p, bottom), P(q, bottom), P(q, top), P(p, top), q.s - p.s, top - bottom, c);
	};
	const auto walk = [&](const Path &path, const auto &emit) {
		for (double s = 0; s < path.length;) {
			const auto p = g.at(path, s);
			const double d = away(p.x, p.z);
			const double step = d < 4200 ? 48 : (d < 9000 || fmod(s, 192)) ? 96 - fmod(s, 96) : 192;
			if (d < far) emit(s, min(path.length, s + step), d);
			s += step;
		}
	};
	for (const auto &path : g.rivers.within(x, z, far)) {
		std::optional<At> last;
		walk(*path, [&](double s, double e, double) {
			const auto cut = [&](double v) {
				auto p = g.at(*path, v);
				const bool near = away(p.x, p.z) < 4000;
				p.s = v;
				p.y = max(p.y + .5, near ? -1e9 : drawn(p.x, p.z) + .5);
				return p;
			};
			const auto p = last && last->s == s ? *last : cut(s), q = cut(e);
			last = q;
			if (q.bed < -5.5) return;
			const bool ice = snowy(p.x, p.z, p.y + 40);
			const int32_t n = mesh.data.size() / 9;
			for (const auto &[a, o] : std::array<std::pair<const At *, int>, 4>{{{&p, -1}, {&p, 1}, {&q, 1}, {&q, -1}}})
				point(a->x - a->dz * o * a->w, a->y, a->z + a->dx * o * a->w, ice ? 0xd4e6ee : 0x2b6f86, o * a->w, a->s,
				      12);
			mesh.index.insert(mesh.index.end(), {n, n + 1, n + 2, n, n + 2, n + 3});
		});
	}
	for (const auto &path : g.roads.within(x, z, far)) {
		std::optional<At> last;
		const int rails = path->rail ? 2 : 1;
		walk(*path, [&](double s, double e, double d) {
			const auto cut = [&](double v) {
				auto p = g.at(*path, v);
				const double base = drawn(p.x, p.z);
				const auto deck = g.roadDeck(p.y, base);
				p.s = v;
				p.ground = base;
				p.gap = deck.gap;
				p.y = deck.y;
				if (away(p.x, p.z) > 3900 && deck.gap < -5 && path->cut[p.k]) {
					p.y = base + .5;
					p.gap = 0;
				}
				return p;
			};
			const auto p = last && last->s == s ? *last : cut(s), q = cut(e);
			last = q;
			const bool close = d < 4200;
			if (close && ((p.gap < -4) != (q.gap < -4))) {
				double a = p.gap < -4 ? e : s, b = p.gap < -4 ? s : e;
				const double out = a > b ? 1 : -1;
				for (int k = 0; k < 6; k++) {
					const double v = (a + b) / 2;
					if (cut(v).gap < -3)
						b = v;
					else
						a = v;
				}
				auto m = cut(a);
				const double turn = atan2(m.dx, m.dz);
				m.y = g.at(*path, a).y;
				m.x -= m.dx * out * 17;
				m.z -= m.dz * out * 17;
				constexpr XY mouths[] = {{0, 36}, {72, 16}};
				for (int k = 0; k < rails; k++) {
					const auto [o, w] = mouths[k];
					solid({m.x - m.dz * o, m.z + m.dx * o, m.y, w, 12.5, 36, turn, 0xa9a69b, 0x7f8a6a});
					solid({m.x - m.dz * o + m.dx * out * 18.2, m.z + m.dx * o + m.dz * out * 18.2, m.y, w - 6, 8.5, .4,
					       turn, 0x14171a, 0x14171a});
				}
			}
			if (p.gap < -5 && q.gap < -5) return;
			if (path->road) strip(p, q, -15, 15, 0x50565b, 10);
			if (path->rail) strip(p, q, 67, 77, 0x6b6259, 9, 0, true);
			const bool bridge = p.gap > 3 || q.gap > 3;
			if (bridge && d < 14000) {
				constexpr XY borders[] = {{-15, 15}, {67, 77}};
				for (int k = 0; k < rails; k++) {
					const auto [l, r] = borders[k];
					side(p, q, l, 1.1, -2.8, 0xc4c1b6);
					side(p, q, r, 1.1, -2.8, 0xc4c1b6);
					if (close) strip(p, q, l, r, 0x8d8c86, 0, 2.8);
				}
				const auto span = std::find_if(path->spans.begin(), path->spans.end(),
				                               [&](const Span &v) { return s >= v.from && e <= v.to; });
				const bool hasSpan = span != path->spans.end();
				if (fmod(s, close ? 96 : 192) == 0 && p.gap > 5) {
					constexpr XY pillars[] = {{0, 16}, {72, 6}};
					for (int k = 0; k < rails; k++) {
						const auto [o, w] = pillars[k];
						if (hasSpan && !o) continue;
						const double a = p.x - p.dz * o, b = p.z + p.dx * o;
						solid({a, b, min(p.ground, 0) - 4, w, p.y - min(p.ground, 0) + 1.6, 3.4, atan2(p.dx, p.dz),
						       0xb4b1a6});
					}
				}
				if (hasSpan) {
					const auto sag = [&](double v) {
						return 5 + 82 * sq(2 * fmod((v - span->from) / span->bay, 1) - 1);
					};
					const double turn = atan2(p.dx, p.dz);
					for (const auto &[m, v] : std::array<std::pair<const At *, double>, 2>{{{&p, s}, {&q, e}}})
						if (fmod(v - span->from, span->bay) == 0 && (m == &p || v == span->to)) {
							const double foot = min(m->ground, 0) - 5;
							for (int o : {-17, 17})
								solid({m->x - m->dz * o, m->z + m->dx * o, foot, 4.5, m->y + g.TOWER - foot, 6, turn,
								       0xc9cdca});
							for (int h : {-6, 40, 86}) {
								Solid b{m->x, m->z, m->y, 34, 4, 4.5, turn, 0xc9cdca};
								b.lift = h;
								solid(b);
							}
						}
					for (int o : {-16, 16}) {
						const XYZ A{p.x - p.dz * o, p.y + sag(s), p.z + p.dx * o},
						    B{q.x - q.dz * o, q.y + sag(e), q.z + q.dx * o};
						face({A[0], A[1] - .9, A[2]}, {B[0], B[1] - .9, B[2]}, B, A, 1, 1, 0xd7dbd9);
						if (close)
							face({A[0] - .2, p.y, A[2]}, {A[0] + .2, p.y, A[2]}, {A[0] + .2, A[1], A[2]},
							     {A[0] - .2, A[1], A[2]}, 1, 1, 0xd7dbd9);
					}
				}
			}
			if (close && !bridge && p.gap > -3) {
				const double turn = atan2(p.dx, p.dz);
				const auto spot = [&](double o, double w, double h, double d, int c, double lift = 0) {
					Solid b{p.x - p.dz * o, p.z + p.dx * o, p.y, w, h, d, turn, c};
					b.lift = lift;
					solid(b);
				};
				if (fmod(s, 3072) == 1536) {
					for (int o : {-17, 17}) spot(o, .7, 9, .7, 0x9aa1a5);
					spot(0, 34, .8, .8, 0x9aa1a5, 8.6);
					for (int o : {-8, 8}) spot(o, 11, 3.6, .4, 0x1c6b49, 6.4);
				}
			}
			if (close && fmod(s, 288) == 0 && p.gap < 8 && p.gap > -9) {
				const auto pole = [&](double v) {
					const auto m = g.at(*path, v);
					const double a = m.x + m.dz * 150, b = m.z - m.dx * 150;
					At out;
					out.x = a;
					out.z = b;
					out.y = g.surface(a, b);
					out.dx = m.dx;
					out.dz = m.dz;
					return out;
				};
				const auto a = pole(s), b = pole(min(path->length, s + 288));
				Solid tower{a.x, a.z, a.y, 2.6, 36, 2.6, atan2(a.dx, a.dz), 0x8f989d};
				tower.round = .3;
				solid(tower);
				tower.round = 0;
				tower.w = 19;
				tower.h = .7;
				tower.d = .7;
				tower.lift = 29;
				solid(tower);
				tower.w = 13;
				tower.lift = 33.4;
				solid(tower);
				constexpr XY wires[] = {{-9, 29}, {9, 29}, {0, 34}};
				if (abs(a.y - b.y) < 130)
					for (const auto &line : wires)
						for (int k = 0; k < 4; k++) {
							const double o = line[0], h = line[1];
							const auto wire = [&](double u) {
								return XYZ{a.x + (b.x - a.x) * u - a.dz * -o,
								           a.y + (b.y - a.y) * u + h - 18 * u * (1 - u),
								           a.z + (b.z - a.z) * u + a.dx * -o};
							};
							const auto A = wire(k / 4.0), B = wire(k / 4.0 + .25);
							face(A, B, {B[0], B[1] + .16, B[2]}, {A[0], A[1] + .16, A[2]}, 1, 1, 0x3d464c);
						}
			}
		});
		for (int n = 1; n * g.STOP < path->length; n++) {
			const auto p = g.at(*path, n * g.STOP);
			if (away(p.x, p.z) < 9000)
				for (const auto &b : g.restStop(*path, n)) solid(b);
		}
	}
	for (const auto &lane : g.lanes(x, z, quality == 0 ? 6500 : 11000)) {
		std::optional<At> last;
		for (int k = 0; k < int(lane.pts.size()) - 1; k++) {
			const auto [a, b] = lane.pts[k];
			const auto [c, d] = lane.pts[k + 1];
			const double len = hypot(c - a, d - b);
			if (away(a, b) > 13000) continue;
			const int n = max(1, ceil(len / (away(a, b) < 4200 ? 32 : 120)));
			for (int m = k ? 1 : 0; m <= n; m++) {
				const double u = double(m) / n;
				At p;
				p.x = a + (c - a) * u;
				p.z = b + (d - b) * u;
				p.dx = (c - a) / len;
				p.dz = (d - b) / len;
				p.s = k * 96 + u * 96;
				const double l = drawn(p.x + p.dz * lane.w, p.z - p.dx * lane.w),
				             r = drawn(p.x - p.dz * lane.w, p.z + p.dx * lane.w);
				p.y = max(l, r, drawn(p.x, p.z)) + .45;
				if (last && p.y > 1 && last->y > 1)
					strip(*last, p, -lane.w, lane.w,
					      lane.rail              ? 0x6b6259
					      : lane.paved           ? 0x50565b
					      : snowy(p.x, p.z, p.y) ? 0xb9b6ad
					                             : 0xb39d74,
					      lane.rail    ? 9
					      : lane.paved ? 11
					                   : 13,
					      0, lane.rail);
				last = p;
			}
		}
	}
}

void Generator::countryside() {
	const int radius = quality == 0 ? 11 : 18;
	for (int j = -radius; j <= radius; j++)
		for (int i = -radius; i <= radius; i++) {
			const double a = x + i * 256, b = z + j * 256;
			const auto t = g.nearest(a, b);
			if ((abs(a - t->x) < 2960 && abs(b - t->z) < 2130) ||
			    (abs(a - t->x + 12800) < 744 && abs(b - t->z - 11264) < 744))
				continue;
			const double y = g.surface(a, b);
			if (y < 18 || y > 1440 || g.region(a, b) || aridity(a, b) > .66) continue;
			const auto road = g.roads.near(a, b), river = g.rivers.near(a, b);
			const auto s = g.site(floor(a / g.SITE), floor(b / g.SITE));
			const bool snow = snowy(a, b, y);
			const double forest = g.noise(a, b, 2100, 42);
			const int density = int(round(2 + 30 * g.smooth(.36, .69, forest))) >> (quality == 0 ? 1 : 0);
			for (int k = 0; k < density; k++) {
				const int cluster = k % 5;
				const double px = a + g.hash(a, b, 410 + cluster) * 195 - 97 + (g.hash(a, b, k + 30) - .5) * 72;
				const double pz = b + g.hash(a, b, 430 + cluster) * 195 - 97 + (g.hash(a, b, k + 70) - .5) * 72;
				if (road && road->d < 300) {
					const auto n = g.roads.near(px, pz);
					if (n && n->d < 100) continue;
				}
				if (river && river->d < river->w + 190) {
					const auto r = g.rivers.near(px, pz);
					if (r && r->d < r->w + 12) continue;
				}
				if (s && hypot(px - s->x, pz - s->z) < s->radius) continue;
				const double ground = g.surface(px, pz);
				if (ground > 8)
					tree(px, ground, pz, 8 + 14 * g.hash(a, b, k),
					     snow    ? k % 2 ? 0xd3dfe2 : 0x5d7c78
					     : k % 2 ? 0x275644
					             : 0x385d39);
			}
		}
}

void Generator::places() {
	const int r = quality == 0 ? 9000 : 17000;
	for (int i = floor((x - r) / g.SITE); i <= (x + r) / g.SITE; i++)
		for (int j = floor((z - r) / g.SITE); j <= (z + r) / g.SITE; j++) {
			const auto s = g.site(i, j);
			if (!s) continue;
			for (const auto &b : s->solids) solid(b);
			if (hypot(s->x - x, s->z - z) > 8000 || s->y > 1440 || (s->kind != "village" && s->kind != "farm"))
				continue;
			for (int k = 0; k < 70; k++) {
				const double e = 90 + 230 * std::sqrt(g.hash(i, j, 600 + k)), f = g.hash(i, j, 700 + k) * 6.283,
				             a = s->x + e * cos(f), b = s->z + e * sin(f);
				if (std::any_of(s->solids.begin(), s->solids.end(),
				                [&](const Solid &q) { return hypot(q.x - a, q.z - b) < 13; }))
					continue;
				tree(a, g.surface(a, b), b, 6 + 6 * g.hash(i, j, 800 + k),
				     s->snow ? 0xc6d5d8
				     : k % 3 ? 0x4d7a3f
				             : 0x2c5b41);
			}
		}
}

void Generator::girder(const XYZ &a, const XYZ &b, double width, int color) {
	const double dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
	const double len = hypot(dx, dy, dz), xz = hypot(dx, dz);
	const auto ring = [&](const XYZ &p) {
		std::array<XYZ, 4> out;
		int k = 0;
		for (int i : {-1, 1})
			for (int j : {-i, i})
				out[k++] = {p[0] + width * (i * dz - j * dx * dy / len) / xz, p[1] + width * j * xz / len,
				            p[2] + width * (-i * dx - j * dz * dy / len) / xz};
		return out;
	};
	const auto A = ring(a), B = ring(b);
	for (int k = 0; k < 4; k++) {
		const int n = (k + 1) % 4;
		face(A[k], B[k], B[n], A[n], len, width * 2, color);
	}
}

void Generator::strait() {
	constexpr double cx = 15360, cz = 8704;
	block(cx, 188, cz, 2500, 13, 37, 0x73342c, 0, 0x424953);
	flat(cx, 201.25, cz, 2500, 1.2, 0xfcd68e, 7);
	for (int sign : {-1, 1}) {
		const double edge = cz + sign * 17;
		block(cx, 201, edge, 2500, 2, 1, 0xa64d30);
		for (int x : {-512, 512}) {
			block(cx + x, -3, edge, 26, 390, 15, 0xb64325, 0, 0xf39657);
			block(cx + x, -4, edge, 43, 16, 30, 0x737c82);
			if (sign == 1)
				for (int y : {167, 292, 360}) block(cx + x, y, cz, 21, 12, 36, 0xad4025);
			flat(cx + x, 388, edge, 7, 7, 0xff321a, 17);
		}
		const auto cable = [&](double d) {
			return XYZ{cx + d, abs(d) <= 512 ? 226 + 151 * sq(d / 512) : 207 + 170 * sq((1220 - abs(d)) / 708), edge};
		};
		constexpr XY ranges[] = {{-1220, -512}, {-512, 512}, {512, 1220}};
		for (const auto &[a, b] : ranges) {
			const int steps = quality ? 30 : 14;
			for (int i = 0; i < steps; i++) {
				const auto P = cable(a + (b - a) * i / steps), Q = cable(a + (b - a) * (i + 1) / steps);
				girder(P, Q, 1.7, 0xc45130);
				block(P[0], 202, edge, .93, P[1] - 202, .93, 0x9a6150);
				flat(P[0], 204, edge, 2, 2, 0xffc167, 17);
			}
		}
	}
}

void Generator::portDetail(City &t) {
	const auto &port = *g.harbour(t);
	const double x = t.x + port.x, z = t.z + port.z;
	constexpr int iron = 0x525e63, yellow = 0xf7b536, red = 0xbf3826, light = 0xdbe2df;
	const auto pier = [&](double u, double v, double y, double w, double h, double d, int c) {
		block(x + u, y, z + v, w, h, d, c, 0, c);
	};
	for (int side : {-1, 1}) {
		for (int a : {-1, 1}) {
			girder({x - 34 * a, 2, z + side * 34}, {x + 34 * a, 21, z + side * 34}, .78, iron);
			girder({x + side * 34, 2, z - a * 34}, {x + side * 34, 21, z + a * 34}, .78, iron);
			pier(side * 34, 34 * a, .2, 9, 3.7, 9, 0x34393a);
			pier(side * 34, 34 * a, 15, 9, 2.5, 9, 0xdab448);
			girder({x - 112 + a * 25, 2, z + side * 28}, {x - 112 - a * 25, 21, z + side * 28}, .83, iron);
		}
		pier(side * 39, 0, 18, 5, 3, 85, iron);
		pier(0, side * 39, 18, 85, 3, 5, iron);
		for (int k = -5; k <= 5; k++) {
			const double a = k * 7.5;
			const int color = k % 2 ? yellow : 0x222932;
			pier(a, side * 45, 22, 7.55, 3.1, .5, color);
			pier(side * 45, a, 22, .5, 3.1, 7.55, color);
		}
		pier(-65, side * 5, 26, 40, .4, .4, yellow);
		for (int u = -84; u <= -46; u += 5) pier(u, side * 5, 25, .4, 1.4, .4, yellow);
		for (int level = 0; level < 2; level++) {
			const double y = 25 + level * 9;
			pier(-112, side * 26 - 10, y, 55, .9, 4, light);
			pier(-112, side * 27 - 10, y + 2, 55, .42, .42, yellow);
			for (int k = -25; k <= 25; k += 5) pier(-112 + k, side * 27 - 10, y, .4, 2, .4, yellow);
		}
		for (int n = 0; n < 3; n++) pier(-129, -20, 46 + n * 10, 4.3, 5, 4.3, light);
		girder({x - 129, 68, z - 20}, {x - 116 + side * 17, 42, z - 10}, .23, iron);
	}
	flat(x - 129, 76.1, z - 20, 3, 3, 0xf55232, 17);
	for (int j = 0; j < 3; j++) {
		const double q = 6.6 * cos(.49 * j);
		Solid b{x - 105, z, 49.0 + 3 * j, q * 2, 3, q * 2, 0, 0xd5dad7};
		b.lift = 1;
		b.round = cos(.49 * (j + 1)) / cos(.49 * j);
		solid(b);
	}
	for (const auto &b : port.solids) {
		if (b.y != 77) continue;
		const double cx = t.x + b.x;
		for (int side : {-1, 1}) {
			const XYZ cable{cx + side * 5, 112, t.z + 2141};
			for (int end : {2086, 2246, 2287}) girder(cable, {cx + side * 5, 83, t.z + end}, .6, iron);
			girder({cx + side * 23, 14, t.z + 2124}, {cx + side * 23, 69, t.z + 2188}, 1.5, red);
		}
		flat(cx, 115.2, t.z + 2141, 4, 4, 0xff8a53, 17);
	}
	for (int j = 0; j < 14; j++) {
		const double x = t.x - 1650 + j * 85;
		for (int n = 0; n < 3; n++) block(x + n * 10, 1, t.z + 2217, 6, 11, 3, 0x323834);
	}
}

void Generator::settlement(City &t, bool small) {
	const double cx = t.x - (small ? 12800 : 0), cz = t.z + (small ? 11264 : 0), y = small ? 36 : 12;
	const int nx = small ? 3 : 15, nz = small ? 3 : 12;
	constexpr int walls[] = {0xb8c7c9, 0xe6d5ba, 0xece2d2, 0xabb7c0, 0xe0cdb4, 0xdfdfd1, 0xc2bcb3};
	const bool snow = snowy(cx, cz, y);
	const int grass = snow ? 0xe6ecee : 0x8d9b76, leaf = snow ? 0xcfdcdf : 0x34664e;
	constexpr int glass[] = {0x557989, 0x96b8ca, 0x6e8c9f, 0x87a6aa};
	if (!level && small) return;
	if (level) {
		for (bool north : {true, false}) {
			const int span = north ? nx : nz, limit = north ? nz : nx;
			for (int k = -span - 1; k <= span; k++) {
				const bool trunk = north ? k == -1 || k == -9 : k == 6 || k == -5;
				int lo = limit, hi = -limit;
				for (int n = -limit; n <= limit; n++) {
					const auto occupied = [&](int v) { return north ? g.lot(t, v, n, small) : g.lot(t, n, v, small); };
					if (trunk || occupied(k) || occupied(k + 1)) {
						lo = std::min(lo, n);
						hi = std::max(hi, n);
					}
				}
				if (hi < lo) continue;
				const double full = (hi - lo + 1) * 128 + 10, mid = (lo + hi) * 64, lane = k * 128 + 64;
				const int width = trunk ? 26 : small ? 10 : 16;
				flat(cx + (north ? lane : mid), y + (north ? .46 : .5), cz + (north ? mid : lane), north ? width : full,
				     north ? full : width, trunk ? 0x464b4d : 0x585b59, north ? 3 : 4);
			}
		}
	}
	for (int j = -nz; j <= nz; j++)
		for (int i = -nx; i <= nx; i++) {
			const auto lot = g.lot(t, i, j, small);
			const double lx = cx + i * 128, lz = cz + j * 128;
			if (!small && j == -8) continue;
			if (!lot) {
				if (level) {
					const double grove = g.hash(i, j, t.salt + 53);
					if (grove > .55 && abs(i) < nx - 2 && abs(j) < nz - 1)
						flat(lx, y + .36, lz, 96, 96, snow ? 0xdfe8ea : 0x597749, 7);
					if (level > 1)
						for (int k = 0; k < 3 + grove * 8; k++)
							tree(lx + 87 * g.hash(i, j, k) - 44, y, lz + 87 * g.hash(j, i, k + 12) - 44,
							     10 + 9 * g.hash(j, i, k), leaf);
				}
				continue;
			}
			if (!level && lot->h < 66) {
				flat(lx, y + .55, lz, 107, 107, snow ? 0xd8e3e7 : lot->r > .6 ? 0x938677 : 0x838886, 7);
				continue;
			}
			int ground = 0;
			if (level) {
				const int yard = lot->industry || lot->r > .48 ? 0x908e85 : lot->a > .42 ? 0x7d905b : grass;
				ground = snow ? 0xe3eaec : yard;
				flat(lx, y + .35, lz, 102, 102, ground, 7);
				if (level > 1 && !small && !lot->industry)
					for (int k = 0; k < (lot->a > .6 ? 3 : 1); k++)
						tree(lx - 46, y, lz - 42 + 32 * k, 9 + 7 * lot->a, snow ? 0xcfdcdf : 0x435f37);
			}
			for (const auto &b : g.parcels(*lot)) {
				const double a = cx + b.x, p = cz + b.z;
				const bool tall = b.h > 84;
				const int roof = b.pad ? 0x434e54 : snow ? 0xeef3f6 : !tall && b.a > .52 ? 0xa95037 : 0xa6a49c;
				int shade = tall ? glass[int(floor(b.r * std::size(glass)))] : walls[int(floor(b.r * std::size(walls)))];
				const bool crowned = split && !b.industry && !b.pad && (tall || b.h >= 27 || b.a <= .36);
				if (split) {
					constexpr int towers[] = {0x8d9aa1, 0x5d6b75, 0xa8afa9, 0xc4cacb, 0xb3a68f, 0x6f817e, 0xd9d4c6, 0x7e92a3};
					constexpr int houses[] = {0xc9c5bb, 0xdcd0ba, 0xa9a79f, 0xe4ded2, 0xb98f76, 0x9d6a55, 0xc7b59a, 0x8f9496, 0xd5c3a8};
					const double pick = g.hash(b.x, b.z, t.salt + 71), tone = .9 + .18 * g.hash(b.z, b.x, t.salt + 72);
					const int base = tall ? towers[int(pick * std::size(towers))] : houses[int(pick * std::size(houses))];
					shade = 0;
					for (int bits : {16, 8, 0}) shade |= int(std::min(255., ((base >> bits) & 255) * tone)) << bits;
					facade = floor(16 * g.hash(b.x + b.z, b.x, t.salt + 73));
					foot = y;
					top = b.h;
					if (level == 2) contact(a, y + .5, p, b.w, b.d, ground);
				}
				if (b.industry) {
					block(a, y, p, b.w, b.h, b.d, 0xa6a39a, 15, snow ? 0xe5eef1 : b.a > .5 ? 0x967561 : 0x607a87);
					if (level == 2)
						for (int k = -1; k <= 1; k++)
							flat(a + k * b.w * .28, y + b.h + .17, p, 4, b.d * .87, 0xaccad5, 7);
				} else if (tall && !b.pad) {
					const int tiers = b.h > 175 ? 3 : 2;
					double bottom = 0;
					for (int k = 0; k < tiers; k++) {
						const double top = k == tiers - 1 ? b.h : b.h * (k == 0 ? .54 : .82), scale = 1 - k * .22;
						this->top = top;
						block(a, y + bottom, p, b.w * scale, top - bottom, b.d * scale, shade, 6, split ? 0x6f7474 : 0x929d9d);
						bottom = top;
					}
				} else if (!b.pad && b.h < 27 && b.a > .36) {
					const double cap = min(5, b.h * .25);
					Solid box{a, p, y, b.w, b.h - cap, b.d, 0, shade, roof, 1};
					box.gable = cap;
					solid(box);
				} else
					block(a, y, p, b.w, b.h, b.d, shade, tall ? 6 : 1, roof, b.pad);
				facade = -1;
				if (crowned && level == 2) {
					// A parapet and some plant on the roof.
					const double scale = tall ? 1 - .22 * (b.h > 175 ? 2 : 1) : 1, w = b.w * scale, d = b.d * scale;
					for (int side : {-1, 1}) {
						block(a, y + b.h, p + side * (d / 2 - .3), w, 1.1, .6, shade, 0, shade);
						block(a + side * (w / 2 - .3), y + b.h, p, .6, 1.1, d, shade, 0, shade);
					}
					for (int k = 0; k < 3; k++)
						block(a + (g.hash(b.x, k, 74) - .5) * w * .7, y + b.h, p + (g.hash(b.z, k, 75) - .5) * d * .7, 3 + 3 * b.a,
						      1.6 + k * .5, 2.6 + 2 * b.r, k % 2 ? 0x9a9d9b : 0x6d7375, 0, 0x888c8a);
					if (b.h > 150) block(a, y + b.h, p, .7, 14 + 16 * b.a, .7, 0xb9bdbe);
				}
				if (level == 2 && !b.pad && !b.industry && b.h >= 27) {
					const double size = tall ? .31 : .48;
					block(a, y + b.h, p, b.w * size, 2.1, b.d * size, 0x757b76, 0, 0xbcbdb3);
					if (!tall && b.r > .48) flat(a + b.w * .36, y + b.h + .22, p, b.w * .21, b.d * .76, 0x354c60, 14);
				}
			}
		}
	if (small) return;
	if (t.coast) {
		if (level == 2) portDetail(t);
		const auto &port = *g.harbour(t);
		for (const auto &b : port.solids) {
			if (!level && b.h < 20 && !b.pad) continue;
			if (level < 2 && b.detail) continue;
			block(cx + b.x, b.y, cz + b.z, b.w, b.h, b.d, b.c, b.type, b.roof, b.pad);
		}
		if (level) {
			for (int k = 0; k < 4; k++) flat(cx - 1088, 13.2, cz + 1810 + k * 62, 1110, 2, 0xdbbd75, 7);
			for (int i = 0; i < 12; i++) flat(cx - 1630 + i * 98, 14.1, cz + 2212, 5, 5, 0xffe09b, 17);
			for (int side : {-1, 1}) {
				flat(cx + port.x + side * 42, port.y + .08, cz + port.z, 1.3, 85, 0xf2cd66, 7);
				flat(cx + port.x, port.y + .08, cz + port.z + side * 42, 85, 1.3, 0xf2cd66, 7);
				for (int n = -2; n <= 2; n++) {
					flat(cx + port.x + side * 41, port.y + .17, cz + port.z + n * 20, 2, 2, 0x75f9dd, 17);
					flat(cx + port.x + n * 20, port.y + .17, cz + port.z + side * 41, 2, 2, 0x75f9dd, 17);
				}
			}
		}
	}
	flat(cx + 2370, y + .6, cz, 78, 2780, 0x434c53, 8);
	if (!level) return;
	flat(cx + 2210, y + .35, cz, 206, 1550, 0x848887, 7);
	flat(cx + 2250, y + .42, cz, 32, 2600, 0x474d52, 3);
	for (int dz : {-1280, -560, 560, 1280}) {
		flat(cx + 2280, y + .5, cz + dz, 180, 34, 0x474d52, 4);
		flat(cx + 2280, y + .54, cz + dz, 176, 1.5, 0xe4b449, 7);
	}
	flat(cx + 2250, y + .56, cz, 1.5, 2560, 0xe4b449, 7);
	for (const auto &[a, b, w, d, h] : g.airport) block(cx + a, y, cz + b, w, h, d, 0x7b99ab, 6, 0xc3c6c2);
	if (level == 2) {
		for (int dz : {240, 385, 530}) {
			block(cx + 2191, 12.5, cz + dz, 2, 17, 86, 0x223442);
			for (int side = -3; side <= 3; side++) block(cx + 2192.5, 12.5, cz + dz + side * 13, 1, 17, 1, 0x889797);
			flat(cx + 2222, 12.66, cz + dz, 62, 1, 0xffc44f, 7);
		}
		for (int dz = -540; dz < -214; dz += 73) {
			block(cx + 2179, 18, cz + dz, 40, 4, 6, 0xb3babd);
			block(cx + 2198, 12, cz + dz, 6, 10, 7, 0x748592);
			flat(cx + 2224, 12.6, cz + dz, 48, 1, 0xf5c841, 7);
		}
		for (int dir : {-1, 1})
			for (int n = -6; n <= 6; n++) flat(cx + 2370 + 5 * n, 12.82, cz + dir * 1360, 2, 2, 0x75ffce, 17);
	}
	flat(cx, y + .72, cz - 1024, 3980, 18, 0x423f3d, 9);
	for (int side : {-1, 1}) flat(cx, y + .8, cz - 1024 + side * 15, 315, 10, 0xb6b2a8, 7);
}

} // namespace astra
