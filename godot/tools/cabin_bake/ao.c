// Ambient occlusion of the cabin for bake.gd. Depth maps from directions all over the sphere, read back per texel.
// The second channel holds the distance to the nearest convex edge, for the wear of the paint.
// Groups: 0 cabin, 1 torso and legs, 2 arms. The body never darkens the cabin, the arms only darken themselves.
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
enum { MAPS = 384, RES = 2048 };
typedef struct { float x, y, z; } V;
static V sub(V a, V b) { return (V){a.x - b.x, a.y - b.y, a.z - b.z}; }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V cross(V a, V b) { return (V){a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static V unit(V a) { float l = 1 / sqrtf(dot(a, a) + 1e-20f); return (V){a.x * l, a.y * l, a.z * l}; }
// Convex edges: two faces that share both end points, bend away from each other by more than 20 degrees and are not shaded as one curve.
typedef struct { V a, b, n[2]; } Edge;
typedef struct { int64_t key; int tri, corner; } Half;
static int byKey(const void *a, const void *b) { int64_t x = ((Half *)a)->key, y = ((Half *)b)->key; return (x > y) - (x < y); }
static uint32_t spot(V v) { uint32_t h = 2166136261u; for (int k = 0; k < 3; k++) h = (h ^ (uint32_t)lrintf((&v.x)[k] * 1e4f)) * 16777619u; return h; }
static int findEdges(V *p, V *vn, int32_t *ix, int ni, Edge **out) {
	Half *h = malloc(sizeof(Half) * ni);
	int n = 0;
	for (int i = 0; i < ni; i++) {
		uint32_t a = spot(p[ix[i]]), b = spot(p[ix[i - i % 3 + (i + 1) % 3]]);
		h[i] = (Half){(int64_t)(a < b ? a : b) << 32 | (a < b ? b : a), i / 3, i % 3};
	}
	qsort(h, ni, sizeof(Half), byKey);
	*out = malloc(sizeof(Edge) * ni);
	for (int i = 0; i + 1 < ni; i++) {
		if (h[i].key != h[i + 1].key || (i + 2 < ni && h[i + 2].key == h[i].key) || (i && h[i - 1].key == h[i].key)) continue;
		Edge e;
		V far[2], shade[2][2];
		for (int s = 0; s < 2; s++) {
			int32_t *t = ix + 3 * h[i + s].tri;
			V A = p[t[h[i + s].corner]], B = p[t[(h[i + s].corner + 1) % 3]];
			far[s] = p[t[(h[i + s].corner + 2) % 3]];
			e.n[s] = unit(cross(sub(far[s], A), sub(B, A))); // Godot winds its faces clockwise.
			if (!s) e.a = A, e.b = B;
			for (int k = 0; k < 2; k++) {
				V m = vn[t[(h[i + s].corner + k) % 3]];
				// The second face runs along the edge the other way.
				shade[s][s ? 1 - k : k] = dot(m, m) > .5f ? m : e.n[s];
			}
		}
		if (dot(e.n[0], e.n[1]) < .94f && dot(shade[0][0], shade[1][0]) + dot(shade[0][1], shade[1][1]) < 1.9f && dot(e.n[0], sub(far[1], e.a)) < 0) (*out)[n++] = e;
	}
	free(h);
	return n;
}
int main(int argc, char **argv) {
	FILE *f = fopen(argv[1], "rb");
	int32_t h[5]; // Width, height, vertices, indices, and how many of those are in the map
	if (argc < 3 || !f || fread(h, 4, 5, f) != 5) return 1;
	int W = h[0], H = h[1], nv = h[2], ni = h[3], ok = 0;
	V *p = malloc(12L * nv), *n = malloc(12L * nv);
	float *uv = malloc(8L * nv);
	int32_t *g = malloc(4L * nv), *ix = malloc(4L * ni);
	ok += fread(p, 12, nv, f) + fread(n, 12, nv, f) + fread(uv, 8, nv, f) + fread(g, 4, nv, f) + fread(ix, 4, ni, f);
	fclose(f);
	if (ok != 4 * nv + ni) return 1;
	// Texels
	int32_t *slot = malloc(4L * W * H);
	memset(slot, 255, 4L * W * H);
	V *tp = malloc(12L * W * H), *tn = malloc(12L * W * H);
	uint8_t *tg = malloc((size_t)W * H), *seen = malloc(h[4] / 3); // Faces: 2 no texel, 1 light reaches it, 0 buried
	int *tt = malloc(4L * W * H);
	memset(seen, 2, h[4] / 3);
	int count = 0;
	for (int t = 0; t < h[4]; t += 3) {
		int *v = ix + t;
		float x[3], y[3];
		for (int k = 0; k < 3; k++) x[k] = uv[2 * v[k]] * W - .5f, y[k] = uv[2 * v[k] + 1] * H - .5f;
		float area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
		if (fabsf(area) < 1e-9f) continue;
		int x0 = floorf(fminf(x[0], fminf(x[1], x[2])) - .5f), x1 = ceilf(fmaxf(x[0], fmaxf(x[1], x[2])) + .5f);
		int y0 = floorf(fminf(y[0], fminf(y[1], y[2])) - .5f), y1 = ceilf(fmaxf(y[0], fmaxf(y[1], y[2])) + .5f);
		for (int j = y0 < 0 ? 0 : y0; j <= y1 && j < H; j++) for (int i = x0 < 0 ? 0 : x0; i <= x1 && i < W; i++) {
			float b1 = ((i - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j - y[0])) / area, b2 = ((x[1] - x[0]) * (j - y[0]) - (i - x[0]) * (y[1] - y[0])) / area, b0 = 1 - b1 - b2;
			float out = -fminf(b0, fminf(b1, b2));
			int at = j * W + i;
			if (out > 0) {
				// Half a texel of border: clamp to the triangle, never overwrite a covered texel.
				if (slot[at] >= 0) continue;
				b0 = fmaxf(b0, 0), b1 = fmaxf(b1, 0), b2 = fmaxf(b2, 0);
				float s = b0 + b1 + b2;
				b0 /= s, b1 /= s, b2 /= s;
				float dx = b0 * x[0] + b1 * x[1] + b2 * x[2] - i, dy = b0 * y[0] + b1 * y[1] + b2 * y[2] - j;
				if (dx * dx + dy * dy > .72f) continue;
			}
			int s = slot[at] >= 0 ? slot[at] : (slot[at] = count++);
#define MIX(a, m) (b0 * a[v[0]].m + b1 * a[v[1]].m + b2 * a[v[2]].m)
			tp[s] = (V){MIX(p, x), MIX(p, y), MIX(p, z)};
			tn[s] = unit((V){MIX(n, x), MIX(n, y), MIX(n, z)});
			tg[s] = g[v[0]], tt[s] = t / 3;
		}
	}
	// Distance to the edges of the own surface. Cells of 12 mm, each edge is in every cell it comes near.
	enum { CELLS = 1 << 18 };
	const float reach = .006f, cell = .012f;
	Edge *edge;
	int edges = findEdges(p, n, ix, ni, &edge), links = 0, room = 1 << 20, *first = malloc(4L * CELLS), *next = malloc(4L * room), *which = malloc(4L * room);
	memset(first, 255, 4L * CELLS);
#define CELL(x, y, z) (((uint32_t)(x) * 73856093u ^ (uint32_t)(y) * 19349663u ^ (uint32_t)(z) * 83492791u) % CELLS)
#define AT(v) ((int)floorf((v) / cell))
	for (int e = 0; e < edges; e++) {
		V d = sub(edge[e].b, edge[e].a);
		int steps = 1 + sqrtf(dot(d, d)) / .004f;
		for (int s = 0; s <= steps; s++) {
			float t = (float)s / steps;
			V q = {edge[e].a.x + d.x * t, edge[e].a.y + d.y * t, edge[e].a.z + d.z * t};
			for (int k = 0; k < 8; k++) {
				int c = CELL(AT(q.x + (k & 1 ? reach : -reach)), AT(q.y + (k & 2 ? reach : -reach)), AT(q.z + (k & 4 ? reach : -reach)));
				if (first[c] >= 0 && which[first[c]] == e) continue;
				if (links == room) room *= 2, next = realloc(next, 4L * room), which = realloc(which, 4L * room);
				which[links] = e, next[links] = first[c], first[c] = links++;
			}
		}
	}
	float *worn = calloc(count, 4);
#pragma omp parallel for schedule(dynamic, 4096)
	for (int s = 0; s < count; s++) {
		float best = reach;
		for (int l = first[CELL(AT(tp[s].x), AT(tp[s].y), AT(tp[s].z))]; l >= 0; l = next[l]) {
			Edge *e = edge + which[l];
			if (fmaxf(dot(tn[s], e->n[0]), dot(tn[s], e->n[1])) < .8f) continue;
			V d = sub(e->b, e->a), q = sub(tp[s], e->a);
			float t = fminf(fmaxf(dot(q, d) / (dot(d, d) + 1e-20f), 0), 1);
			q = (V){q.x - d.x * t, q.y - d.y * t, q.z - d.z * t};
			float far = sqrtf(dot(q, q));
			// An edge of another thing above or below this face does not count.
			if (far < best && fabsf(dot(q, tn[s])) < .0004f + .5f * far) best = far;
		}
		worn[s] = 1 - best / reach;
	}
	float *open = calloc(count, 4), *sum = calloc(count, 4);
	const float R = 2.1f, texel = 2 * R / RES;
	const V mid = {0, -.35f, -.2f};
#pragma omp parallel
	{
		float *map[3];
		for (int k = 0; k < 3; k++) map[k] = malloc(4L * RES * RES);
		float *o = calloc(count, 4), *w = calloc(count, 4);
#pragma omp for schedule(dynamic)
		for (int d = 0; d < MAPS; d++) {
			float z = 1 - (2 * d + 1.f) / MAPS, a = d * 2.39996323f, r = sqrtf(1 - z * z);
			V D = {r * cosf(a), z, r * sinf(a)}, X = unit(cross(fabsf(D.y) < .9f ? (V){0, 1, 0} : (V){1, 0, 0}, D)), Y = cross(D, X);
			for (int k = 0; k < 3; k++) for (int i = 0; i < RES * RES; i++) map[k][i] = -1e9f;
			for (int t = 0; t < ni; t += 3) {
				float x[3], y[3], e[3];
				for (int k = 0; k < 3; k++) { V q = sub(p[ix[t + k]], mid); x[k] = (dot(q, X) + R) / texel, y[k] = (dot(q, Y) + R) / texel, e[k] = dot(q, D); }
				float area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
				if (fabsf(area) < 1e-6f) continue;
				float *m = map[g[ix[t]]];
				int x0 = ceilf(fminf(x[0], fminf(x[1], x[2]))), x1 = floorf(fmaxf(x[0], fmaxf(x[1], x[2]))), y0 = ceilf(fminf(y[0], fminf(y[1], y[2]))), y1 = floorf(fmaxf(y[0], fmaxf(y[1], y[2])));
				for (int j = y0 < 0 ? 0 : y0; j <= y1 && j < RES; j++) for (int i = x0 < 0 ? 0 : x0; i <= x1 && i < RES; i++) {
					float b1 = ((i - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j - y[0])) / area, b2 = ((x[1] - x[0]) * (j - y[0]) - (i - x[0]) * (y[1] - y[0])) / area;
					if (b1 < 0 || b2 < 0 || b1 + b2 > 1) continue;
					float depth = e[0] + b1 * (e[1] - e[0]) + b2 * (e[2] - e[0]);
					if (depth > m[j * RES + i]) m[j * RES + i] = depth;
				}
			}
			for (int s = 0; s < count; s++) {
				float c = dot(tn[s], D);
				// The shell is drawn from both sides and seen from the pilot: light only comes from the outward normal.
				if (c <= .02f) continue;
				V q = sub(tp[s], mid);
				q = (V){q.x + tn[s].x * .003f, q.y + tn[s].y * .003f, q.z + tn[s].z * .003f};
				int i = lrintf((dot(q, X) + R) / texel), j = lrintf((dot(q, Y) + R) / texel);
				w[s] += c;
				if (i < 0 || j < 0 || i >= RES || j >= RES) { o[s] += c; continue; }
				float depth = dot(q, D) + .0015f + texel * sqrtf(1 - c * c) / c * .6f;
				int at = j * RES + i, hid = 0;
				for (int k = 0; k < 3; k++) if ((tg[s] == 2 ? k == 2 : k <= tg[s]) && map[k][at] > depth) hid = 1;
				// Nothing shines up from under the aircraft.
				if (!hid) o[s] += c * (D.y > -.15f ? 1 : .35f);
			}
		}
#pragma omp critical
		for (int s = 0; s < count; s++) open[s] += o[s], sum[s] += w[s];
	}
	uint8_t *img = malloc((size_t)W * H * 2), *had = malloc((size_t)W * H);
	double mean = 0;
	for (long i = 0; i < (long)W * H; i++) {
		had[i] = slot[i] >= 0;
		float v = had[i] && sum[slot[i]] > 0 ? open[slot[i]] / sum[slot[i]] : 0;
		mean += v;
		if (had[i]) seen[tt[slot[i]]] = v > .004f || seen[tt[slot[i]]] == 1;
		img[2 * i] = had[i] ? lrintf(255 * sqrtf(v)) : 0;
		img[2 * i + 1] = had[i] ? lrintf(255 * worn[slot[i]]) : 0;
	}
	// Bleed into the gutters for the mipmaps.
	for (int pass = 0; pass < 6; pass++) {
		uint8_t *next = malloc((size_t)W * H * 2), *mark = malloc((size_t)W * H);
		memcpy(next, img, (size_t)W * H * 2);
		memcpy(mark, had, (size_t)W * H);
#pragma omp parallel for
		for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) if (!had[j * W + i]) {
			int t = 0, u = 0, c = 0;
			for (int b = -1; b < 2; b++) for (int a = -1; a < 2; a++) if (i + a >= 0 && j + b >= 0 && i + a < W && j + b < H && had[(j + b) * W + i + a]) t += img[2 * ((j + b) * W + i + a)], u += img[2 * ((j + b) * W + i + a) + 1], c++;
			if (c) next[2 * (j * W + i)] = t / c, next[2 * (j * W + i) + 1] = u / c, mark[j * W + i] = 1;
		}
		free(img), free(had);
		img = next, had = mark;
	}
	printf("occlusion %d texels, mean %.3f, %d worn edges", count, mean / count, edges);
	f = fopen(argv[2], "wb");
	fwrite(img, 2, (size_t)W * H, f);
	fwrite(seen, 1, h[4] / 3, f);
	return fclose(f);
}
