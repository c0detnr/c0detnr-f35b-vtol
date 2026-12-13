"""USS Gerald R. Ford (CVN-78) for ASTRA. Run from the project folder.

blender -b --python model/ford.py                    rebuild Ford.blend from this script, then export
blender -b model/Ford.blend --python model/ford.py   export a hand-edited Ford.blend

Both write model/Ford.glb and replace the generated line inside v7.html.
Game axes are used throughout: x starboard, y up from the flight deck, z aft. One unit is one metre.
The deck plan was measured from US Navy overhead photographs.
"""
from math import cos, sin, pi, hypot, atan2
from pathlib import Path
import base64
import json
import re
import bpy

FOLDER = Path(__file__).resolve().parent
SEA = -17  # the game keeps every deck 17 m above the water

# Flight deck outline, clockwise from the port bow corner.
DECK = [(-12.8, -167), (12.8, -167), (18.1, -89), (34.7, -69), (34.7, 154), (20.4, 154), (20.4, 165),
        (-16, 165), (-18, 138), (-33, 138), (-38, 132), (-38.5, 65), (-35.5, 58), (-35.5, -9),
        (-40.8, -29), (-40.8, -55), (-18.9, -87)]
# Deck-edge elevators: side, forward z, aft z.
LIFTS = [(1, -24.5, 0), (1, 51.8, 76.7), (-1, 94, 117.5)]
ISLE = (25, 88)

HAZE, TOWER, SHADE, DARK, BLACK = 0x889196, 0x939ca1, 0x545d63, 0x2a3136, 0x101417
WHITE, DOME, YELLOW, PIPE = 0xd5d8d6, 0xb9c0c2, 0xd39b1c, 0x9aa3a6


def linear(rgb):
    c = [(rgb >> s & 255) / 255 for s in (16, 8, 0)]
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c)


def smooth(t):
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)


class Part:
    """One exported node with one material. Colour lives in the vertices to keep draw calls low."""
    all = {}

    def __init__(self, name):
        self.v, self.f, self.c, self.uv = [], [], [], {}
        Part.all[name] = self

    def add(self, verts, faces, color):
        n = len(self.v)
        self.v += verts
        self.c += [linear(color)] * len(verts)
        self.f += [[n + i for i in face] for face in faces]


flat, soft, glass = Part('Flat'), Part('Soft'), Part('Glass')
fine, finelamp, top, signs = Part('Fine'), Part('FineLamp'), Part('Deck'), Part('Signs')


def loft(part, color, rings, caps=True):
    """Join equally long closed rings of points."""
    n, faces = len(rings[0]), []
    for j in range(len(rings) - 1):
        faces += [[j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i] for i in range(n)]
    if caps:
        faces += [list(range(n))[::-1], [(len(rings) - 1) * n + i for i in range(n)]]
    part.add([p for r in rings for p in r], faces, color)


def prism(part, color, plan, y0, y1, upper=None):
    loft(part, color, [[(x, y0, z) for x, z in plan], [(x, y1, z) for x, z in upper or plan]])


def box(part, color, x, y, z, w, h, d, ry=0):
    """Centre, size and yaw. Local -z is the front, like the aircraft."""
    c, s = cos(ry), sin(ry)
    plan = [(x + a * w / 2 * c + b * d / 2 * s, z - a * w / 2 * s + b * d / 2 * c)
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    prism(part, color, plan, y - h / 2, y + h / 2)


def rod(part, color, a, b, r, end=None, n=6, caps=True):
    d = [q - p for p, q in zip(a, b)]
    l = hypot(*d)
    d = [v / l for v in d]
    u = (0, 0, 1) if abs(d[1]) > .9 else (0, 1, 0)
    e = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]]
    m = hypot(*e)
    e = [v / m for v in e]
    f = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]]
    loft(part, color, [[tuple(o[k] + t * (e[k] * cos(2 * pi * i / n) + f[k] * sin(2 * pi * i / n)) for k in range(3))
                        for i in range(n)] for o, t in ((a, r), (b, r if end is None else end))], caps)


def dome(color, x, y, z, r, neck=0, n=14, part=None):
    """Radome: a ball with its lower third cut off, on an optional cylindrical neck."""
    rings = [[(x + r * .82 * cos(2 * pi * i / n), y - neck - r * .57, z + r * .82 * sin(2 * pi * i / n)) for i in range(n)]]
    for j in range(8):
        t = -.6 + j * (pi / 2 + .5) / 7
        rings.append([(x + r * cos(t) * cos(2 * pi * i / n), y + r * sin(t), z + r * cos(t) * sin(2 * pi * i / n))
                      for i in range(n)])
    loft(part or soft, color, rings)


def rail(part, path, y, step=2.6, h=1.08, closed=False):
    """Guard rail with posts and two wires along a list of (x, z)."""
    for (x0, z0), (x1, z1) in zip(path, path[1:] + (path[:1] if closed else [])):
        l = hypot(x1 - x0, z1 - z0)
        yaw, n = atan2(-(x1 - x0), -(z1 - z0)), max(1, round(l / step))
        for i in range(n):
            t = i / n
            box(part, PIPE, x0 + (x1 - x0) * t, y + h / 2, z0 + (z1 - z0) * t, .055, h, .055)
        for k in (.55, 1):
            box(part, PIPE, (x0 + x1) / 2, y + h * k, (z0 + z1) / 2, .04, .04, l, yaw)


def grow(plan, d):
    """Push a convex plan outwards from its centre."""
    cx, cz = sum(p[0] for p in plan) / len(plan), sum(p[1] for p in plan) / len(plan)
    return [(x + d * (x - cx) / hypot(x - cx, z - cz), z + d * (z - cz) / hypot(x - cx, z - cz)) for x, z in plan]


def sign(name, a, b, c, d):
    """Textured quad. Corners: lower left, lower right, upper right, upper left."""
    n = len(signs.v)
    signs.add([a, b, c, d], [[0, 1, 2, 3]], 0xffffff)
    signs.uv[len(signs.f) - 1] = (name, [(0, 0), (1, 0), (1, 1), (0, 1)])


# ---------------------------------------------------------------- hull
def edge(side, z):
    """Half breadth of the hull just below the flight deck."""
    for s, a, b in LIFTS:
        if s == side and a < z < b:
            return 20.7
    if side > 0:
        pts = [(-167, 12.2), (-89, 17.2), (-69, 33.6), (163, 33.6)]
    else:
        pts = [(-167, 12.2), (-87, 18), (-55, 39.6), (-29, 39.6), (-9, 34.4), (58, 34.4), (65, 37.4), (132, 37), (138, 32.4), (163, 32.4)]
    for (z0, w0), (z1, w1) in zip(pts, pts[1:]):
        if z <= z1:
            return w0 + (w1 - w0) * (z - z0) / (z1 - z0)
    return pts[-1][1]


ROWS = [SEA, -15.2, -13, -10.4, -7.4, -4.4, -1.2]
MID, BOW = [0, 0, 0, 0, .46, 1, 1], [0, .015, .05, .15, .36, .9, 1]
STEM = [-152, -152.6, -154, -156.6, -160.4, -165.4, -165.4]


def shell(side, z, j):
    """Hull surface point for a station and a height row. The bow rakes forward above the water."""
    bow = smooth((-88 - z) / 45)
    if z < -100:
        z = -100 + (z + 100) * (STEM[j] + 100) / -66
    entry = min(1, max(0, (z - STEM[j]) / 92))
    water = .35 + 20.1 * sin(entry * pi / 2) ** .86 - 3 * smooth((z - 105) / 58)
    f = MID[j] + (BOW[j] - MID[j]) * bow
    return side * (water + (max(water, edge(side, min(z, 163))) - water) * f), ROWS[j], z


def hull():
    for side in (1, -1):
        stations = [-166 + 5 * i for i in range(14)] + [-96, -91.5, -89, -87, -82, -76, -69, -62, -55, -42, -29, -19, -9, 20,
                    40, 58, 65, 80, 90, 105, 125, 132, 138, 150, 163]
        for s, a, b in LIFTS:
            if s == side:
                stations = [z for z in stations if not a - 1 < z < b + 1] + [a - .01, a + .01, (a + b) / 2, b - .01, b + .01]
        stations.sort()
        for part, color, rows in ((flat, BLACK, range(0, 2)), (soft, HAZE, range(1, 6)), (soft, HAZE, range(5, 7))):
            rows = list(rows)
            n = len(rows)
            verts = [shell(side, z, j) for z in stations for j in rows]
            part.add(verts, [[k * n + i, k * n + i + 1, (k + 1) * n + i + 1, (k + 1) * n + i]
                             for k in range(len(stations) - 1) for i in range(n - 1)], color)
    # Flat forehead of the bow and the transom with its open fantail.
    for j in range(6):
        p, q = shell(-1, -166, j), shell(1, -166, j)
        r, t = shell(1, -166, j + 1), shell(-1, -166, j + 1)
        flat.add([p, q, r, t], [[0, 1, 2, 3]], BLACK if j == 0 else HAZE)
        p, q, r, t = shell(-1, 163, j), shell(1, 163, j), shell(1, 163, j + 1), shell(-1, 163, j + 1)
        color = BLACK if j == 0 else HAZE
        if j in (3, 4):
            flat.add([p, (-12, p[1], 163), (-12, t[1], 163), t], [[0, 1, 2, 3]], color)
            flat.add([(12, q[1], 163), q, r, (12, r[1], 163)], [[0, 1, 2, 3]], color)
        else:
            flat.add([p, q, r, t], [[0, 1, 2, 3]], color)
    y0, y1 = ROWS[3], ROWS[5]
    for pts in ([(-12, y0, 163), (12, y0, 163), (12, y0, 153), (-12, y0, 153)],
                [(-12, y1, 163), (12, y1, 163), (12, y1, 153), (-12, y1, 153)],
                [(-12, y0, 153), (12, y0, 153), (12, y1, 153), (-12, y1, 153)],
                [(-12, y0, 163), (-12, y0, 153), (-12, y1, 153), (-12, y1, 163)],
                [(12, y0, 163), (12, y0, 153), (12, y1, 153), (12, y1, 163)]):
        flat.add(pts, [[0, 1, 2, 3]], SHADE)
    for x in (-9, -3.2, 4.1):
        box(flat, TOWER, x, y0 + 1.5, 155.5, 3.4, 3, 3)
    box(flat, DARK, 0, y0 + 2.4, 153.2, 5, 4.4, .3)
    rail(fine, [(-12, 162.8), (12, 162.8)], y0)
    for x in (-6, 0, 6):
        box(finelamp, 0xffdca0, x, y1 - .2, 157, 1.2, .1, .3)
    sign('name', (-9.5, -13, 163.06), (9.5, -13, 163.06), (9.5, -11.3, 163.06), (-9.5, -11.3, 163.06))
    # Drop line that pilots see below the ramp.
    for i in range(6):
        box(finelamp, 0xff3524, 2.3, -2 - i * 1.6, 163.2, .28, .28, .1)
    # Underside knuckle windows, bilge openings and side ports.
    for side in (1, -1):
        for z in (-146, -137, -128, -119, -108):
            x, y, zz = shell(side, z, 4)
            box(fine, DARK, x, y + 1, zz, .5, .6, 1.5)
        for z in range(12, 48, 5):
            box(fine, DARK, side * (edge(side, z) - .02), -2.7, z, .2, .9, 1.7)
        for z in (124, 128, 144, 148, 152, 156):
            box(fine, DARK, side * (edge(side, z) - .02), -2.8, z, .2, .9, 1.5)
        for z in (-50, 14, 40, 128):
            box(flat, DARK, side * 20.55, -11.6, z, .5, 1.9, 5.4)
            box(flat, HAZE, side * 20.75, -10.5, z, .5, .25, 6)
        # Anchor on its bolster.
        x, y, z = shell(side, -146, 3)
        rod(flat, SHADE, (x - side * .4, y + .9, z), (x + side * .9, y + .6, z - .3), .95, .7, 8)
        box(flat, BLACK, x + side * .9, y - .5, z - .3, .34, 2.7, .34)
        box(flat, BLACK, x + side * .9, y - 1.6, z - .3, .4, .5, 2.3)


# ---------------------------------------------------------------- flight deck, elevators and galleries
def flight_deck():
    n = len(DECK)
    top.add([(x, 0, z) for x, z in DECK[::-1]], [list(range(n))], 0xffffff)  # faces up
    top.uv[0] = ('deck', [((x + 42) / 84, 1 - (z + 168) / 336) for x, z in DECK[::-1]])
    ring = [(x, z) for x, z in DECK]
    flat.add([(x, y, z) for y in (0, -1.2) for x, z in ring],
             [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)] + [[n + i for i in range(n)]], SHADE)
    for side, a, b in LIFTS:
        m, w = (a + b) / 2, b - a
        # Hangar bay door seen below the platform, with its sill and frame.
        box(flat, BLACK, side * 20.6, -7, m, .5, 7.6, w - 2)
        for z in (a + .9, b - .9):
            box(flat, TOWER, side * 20.9, -7, z, .7, 8, .6)
        box(flat, TOWER, side * 21.4, -11.1, m, 1.8, .5, w)
        rail(fine, [(side * 22.2, a), (side * 22.2, b)], -10.9)
        for i in range(5):
            z = a + 1.6 + i * (w - 3.2) / 4
            rod(flat, SHADE, (side * 20.8, -4.6, z), (side * (33 if side > 0 else 36), -1.2, z), .24, n=4)
            box(flat, SHADE, side * 27.4, -1.55, z, 13.4, .7, .4)
            box(finelamp, 0xffd58f, side * 20.92, -3.6, z, .12, .12, 1.7)
        for z in (a + .3, b - .3):
            box(flat, DARK, side * 21, -6, z, .5, 10, .5)
    # Sunken aft platforms on both quarters.
    for x, w, z, d in ((-24.6, 17, 150.6, 25), (27.1, 14.6, 159.4, 11)):
        box(flat, 0x6f6a5c if x < 0 else SHADE, x, -2.3, z, w, .5, d)
    rail(fine, [(-33, 138.5), (-33, 163), (-18, 163)], -2.05)
    rail(fine, [(21, 164.5), (34.4, 164.5), (34.4, 155)], -2.05)


def gallery():
    """Catwalks, rails, safety nets and life rafts hung along the deck edge."""
    skip = {0, 4, 5, 6, 7, 8}
    for i, (a, b) in enumerate(zip(DECK, DECK[1:] + DECK[:1])):
        if i in skip:
            continue
        l = hypot(b[0] - a[0], b[1] - a[1])
        dx, dz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
        nx, nz = dz * -1, dx  # outward on a clockwise plan is the left normal in x/z
        if nx * (a[0] + b[0]) < 0:
            nx, nz = -nx, -nz
        yaw = atan2(-dx, -dz)
        cuts = [(0, l)]
        if abs(dx) < .05:
            for side, z0, z1 in LIFTS:
                if side * a[0] > 0:
                    out = []
                    for c0, c1 in cuts:
                        t0, t1 = sorted(((z0 - a[1]) / dz, (z1 - a[1]) / dz))
                        out += [(c0, min(c1, t0)), (max(c0, t1), c1)]
                    cuts = [c for c in out if c[1] - c[0] > 1]
        at = lambda t, off: (a[0] + dx * t + nx * off, a[1] + dz * t + nz * off)
        for c0, c1 in cuts:
            m, (x, z) = c1 - c0, at((c0 + c1) / 2, .7)
            box(flat, SHADE, x, -1.35, z, 1.4, .14, m, yaw)
            rail(fine, [at(c0, 1.38), at(c1, 1.38)], -1.28)
            for k in range(int(m / 5.2)):
                t = c0 + (k + .5) * 5.2
                p, q = at(t, 1.4), at(t, -.6)
                rod(fine, SHADE, (p[0], -1.45, p[1]), (q[0], -3.2, q[1]), .09, n=4, caps=False)
            # Raft canisters in pairs, leaving gaps the way the real ship does.
            for k in range(int(m / 1.55)):
                if (k // 8 + i) % 3 == 0:
                    for y in (-.95, -.28):
                        p, q = at(c0 + k * 1.55 + .2, 1.75), at(c0 + k * 1.55 + 1.5, 1.75)
                        rod(fine, WHITE, (p[0], y, p[1]), (q[0], y, q[1]), .32, n=7)
    # Low deck-edge coaming lights and the round-down at the ramp.
    flat.add([(-16, 0, 165), (20.4, 0, 165), (20.4, -1.3, 166.6), (-16, -1.3, 166.6)], [[0, 1, 2, 3]], WHITE)
    flat.add([(-12.8, 0, -167), (12.8, 0, -167), (12.8, -1.2, -168), (-12.8, -1.2, -168)], [[0, 1, 2, 3]], PIPE)
    # Whip antennas and the bow lattice mast.
    for x, z, h in ((-39.5, 72, 11), (-36.8, 26, 11), (36, 30, 9), (36, 122, 9), (-40, 128, 9)):
        rod(fine, PIPE, (x, -1.2, z), (x * 1.03, h, z), .09, .03, n=5)
        rod(fine, SHADE, (x, -1.4, z), (x, .3, z), .2, n=6)
    rod(flat, TOWER, (24, -2, -92), (24, 11.5, -92), .28, .16, n=6)
    for y in (4, 7.5, 10.5):
        box(flat, TOWER, 24, y, -92, 1.6, .14, .5)


# ---------------------------------------------------------------- weapons and landing aids
def phalanx(x, y, z, yaw):
    rod(flat, SHADE, (x, y, z), (x, y + .9, z), 1.15, 1.0, n=10)
    box(flat, WHITE, x, y + 1.6, z, 1.25, 1.5, 1.2, yaw)
    rod(soft, WHITE, (x, y + 2.2, z), (x, y + 3.6, z), .62, n=12)
    dome(WHITE, x, y + 3.7, z, .63, n=12)
    c, s = cos(yaw), sin(yaw)
    rod(flat, BLACK, (x - s * .4, y + 1.7, z - c * .4), (x - s * 2.2, y + 1.85, z - c * 2.2), .13, n=6)


def launcher(x, y, z, yaw, cols, rows, size, depth):
    """Trainable box launcher: Mk 29 (ESSM) or Mk 49 (RAM)."""
    w, h = cols * size + .2, rows * size + .2
    rod(flat, SHADE, (x, y, z), (x, y + 1, z), 1, .8, n=10)
    for s in (-1, 1):
        box(flat, TOWER, x + s * cos(yaw) * (w / 2 + .12), y + 1.5, z - s * sin(yaw) * (w / 2 + .12), .2, 1.7, 1.3, yaw)
    box(flat, WHITE if cols < 5 else TOWER, x, y + 1.9, z, w, h, depth, yaw)
    for i in range(cols):
        for j in range(rows):
            a, f = (i - (cols - 1) / 2) * size, -depth / 2 - .03
            box(fine, DARK, x + a * cos(yaw) + f * sin(yaw), y + 1.9 + (j - (rows - 1) / 2) * size,
                z - a * sin(yaw) + f * cos(yaw), size * .78, size * .78, .06, yaw)


def sponson(plan, y, depth, rails=True):
    """Weapon platform with a faired underside running back into the hull."""
    inner = [(x * .78, z) for x, z in plan]
    loft(flat, HAZE, [[(x, y - depth, z) for x, z in inner], [(x, y - .9, z) for x, z in plan], [(x, y, z) for x, z in plan]])
    if rails:
        rail(fine, plan[1:] + plan[:1], y, closed=False)


def armament():
    sponson([(17.5, -108), (25.4, -106), (26, -91), (18, -88)], -2.4, 5)
    launcher(22.2, -2.4, -101, -pi / 2, 4, 2, .62, 3.9)
    box(flat, TOWER, 21.5, -1.5, -94, 3, 1.8, 3)
    sponson([(-18, -90), (-24, -93), (-24, -105), (-17.4, -108)], -2.6, 5)
    launcher(-21.3, -2.6, -98, pi / 2, 7, 3, .33, 2.9)
    phalanx(-28.5, -2.05, 156, pi / 2)
    launcher(-23, -2.05, 146, pi, 4, 2, .62, 3.9)
    phalanx(30, -2.05, 160, -pi / 2)
    phalanx(7.5, -10.4, 160, pi)
    launcher(26, -2.05, 161.4, pi, 7, 3, .33, 2.9)
    # Improved Fresnel lens landing system on the port edge.
    sponson([(-35.4, 2), (-40.6, 3), (-40.6, 16), (-35.4, 17)], -1.2, 3.4)
    box(flat, SHADE, -38.6, .5, 9, .5, 3.2, 1.3)
    for i in range(12):
        box(finelamp, 0xffb02e if i == 7 else 0x3a2a12 if i > 2 else 0x40100c, -38.6, -.7 + i * .24, 9.7, .5, .17, .1)
    for s in (-1, 1):
        box(flat, SHADE, -38.6 + s * 2.1, .98, 9.5, 3.2, .34, .3)
        for i in range(5):
            box(finelamp, 0x39ff9a, -38.6 + s * (.95 + i * .56), .98, 9.7, .3, .2, .1)
    # Landing signal officers' platform and wind screen.
    box(flat, SHADE, -20.2, -1, 130, 4.6, .3, 6)
    box(flat, DARK, -20.2, .1, 127, 4.6, 2, .15)


# ---------------------------------------------------------------- island
def lerp_plan(a, b, t):
    return [(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for p, q in zip(a, b)]


def panel(plan, upper, k, y0, y1, u, w, h, t, color=0x47627a):
    """Phased-array face lying on side k of a tapered tower level, at fractions u and t."""
    a0, b0, a1, b1 = plan[k], plan[(k + 1) % len(plan)], upper[k], upper[(k + 1) % len(plan)]
    def at(s, f, off=0):
        p = [a0[i] + (b0[i] - a0[i]) * s for i in (0, 1)]
        q = [a1[i] + (b1[i] - a1[i]) * s for i in (0, 1)]
        x, z = p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f
        dx, dz = b0[0] - a0[0], b0[1] - a0[1]
        l = hypot(dx, dz)
        return x + off * dz / l, y0 + (y1 - y0) * f, z - off * dx / l
    l = hypot(b0[0] - a0[0], b0[1] - a0[1])
    for size, off, c in ((1.14, .1, SHADE), (1, .2, color)):
        du, dt = w * size / l / 2, h * size / (y1 - y0) / 2
        front = [at(u - du, t - dt, off), at(u + du, t - dt, off), at(u + du, t + dt, off), at(u - du, t + dt, off)]
        back = [at(u - du, t - dt, -.2), at(u + du, t - dt, -.2), at(u + du, t + dt, -.2), at(u - du, t + dt, -.2)]
        loft(flat, c, [back, front])


def island():
    base = [(20, 78.5), (30, 78.5), (31.6, 80), (31.6, 97), (29.8, 98.8), (20.2, 98.8), (18.4, 97), (18.4, 80)]
    prism(flat, TOWER, base, 0, 9)
    low = [(19.8, 79), (30.2, 79), (31.9, 83), (31.4, 86), (28.6, 98.4), (21.4, 98.4), (18.6, 86), (18.1, 83)]
    high = [(21, 80.4), (29, 80.4), (30.2, 83.4), (29.8, 86), (27.4, 96.4), (22.6, 96.4), (20.2, 86), (19.8, 83.4)]
    crown = [(22, 81.8), (28, 81.8), (28.9, 84), (28.6, 86), (26.9, 94), (23.1, 94), (21.4, 86), (21.1, 84)]
    prism(flat, TOWER, low, 9, 18.2, high)
    prism(flat, TOWER, high, 18.2, 24.4, crown)
    prism(flat, SHADE, grow(high, .5), 18.05, 18.35)
    # Dual-band radar arrays: large S-band below, small X-band above, 120 degrees apart.
    for k, u in ((5, .5), (3, .5)):
        panel(low, high, k, 9, 18.2, u, 5.4, 5.6, .58)
        panel(high, crown, k, 18.2, 24.4, u, 2.6, 3, .55)
    panel(high, crown, 0, 18.2, 24.4, .5, 2.6, 3, .62)
    # Bridge tiers step out over the forward end. Windows lean outwards.
    tier = [(19.5, 72.6), (30.5, 72.6), (33, 75.4), (33, 84), (30, 86), (20, 86), (17, 84), (17, 75.4)]
    for i, (y, d) in enumerate(((9.6, 0), (12.9, -.35), (16.2, -.8), (19.4, -2))):
        plan = [(x, max(z, 72.6 - d * 1.2)) for x, z in grow(tier, d)]
        prism(flat, SHADE, grow(plan, 1.05), y - .22, y)
        rail(fine, grow(plan, .95), y, closed=True, step=1.9)
        prism(flat, TOWER, plan, y, y + 1.05)
        prism(glass, 0x14303f, grow(plan, -.1), y + 1.05, y + 2.1, grow(plan, .25))
        for (x0, z0), (x1, z1) in zip(plan, plan[1:] + plan[:1]):
            n = max(1, round(hypot(x1 - x0, z1 - z0) / 1.45))
            for k in range(n):
                t = k / n
                a, c = (x0 + (x1 - x0) * t, z0 + (z1 - z0) * t), None
                c = grow(plan, .3)
                j = plan.index((x0, z0))
                q = (c[j][0] + (c[(j + 1) % 8][0] - c[j][0]) * t, c[j][1] + (c[(j + 1) % 8][1] - c[j][1]) * t)
                rod(fine, TOWER, (a[0], y + 1, a[1]), (q[0], y + 2.15, q[1]), .07, n=4, caps=False)
        prism(flat, TOWER, grow(plan, .32), y + 2.1, y + 2.75)
    # Brackets under the first tier.
    for x in (20, 25, 30):
        rod(flat, SHADE, (x, 5.6, 78.6), (x, 9.4, 73.4), .22, n=4)
    # Satellite domes.
    for x, y, z, r in ((20.8, 23.4, 76.4, 1.05), (24.2, 23.5, 75.8, 1.25), (29.4, 23.3, 77.6, .95),
                       (22.4, 26.3, 84, 1.5), (27.8, 26.4, 84.4, 1.7), (25, 26.2, 92.2, 1.45),
                       (33.4, 15.2, 91, 1), (25, 13.4, 100.4, .9), (33.6, 10.4, 97, 1.25)):
        dome(DOME, x, y, z, r, .5)
    # Aft and side platforms carrying the lower domes.
    for x, y, z, w, d in ((33, 14, 91, 4.2, 5), (33, 8.8, 97, 4.4, 5), (25, 12, 100, 8, 3), (25, 6, 100.4, 9, 3.4)):
        box(flat, SHADE, x, y, z, w, .24, d)
        p = [(x - w / 2, z - d / 2), (x + w / 2, z - d / 2), (x + w / 2, z + d / 2), (x - w / 2, z + d / 2)]
        rail(fine, p, y + .1, closed=True, step=1.5)
    for y in range(2, 24, 2):
        if y < 18:
            box(fine, DARK, 18.28, y * .5, 95.6, .1, .12, .8)
    # Doors, lockers, pipes and hose reels along the foot of the island.
    for z in (81.6, 87.8, 93.8):
        for x in (18.36, 31.64):
            box(fine, 0x2d5f8f, x, 1.15, z, .12, 2.1, 1)
    for z, c in ((84.4, 0xb3331f), (90.6, 0xb3331f), (96, YELLOW)):
        box(fine, c, 18.1, .6, z, .5, 1.1, .9)
    for i in range(9):
        box(fine, SHADE, 18.3, 7.7, 80.8 + i * 1.9, .22, .3, .9)
    for x in (21, 23.4, 27, 29.2):
        rod(fine, SHADE, (x, 0, 98.95), (x, 8.8, 98.95), .13, n=6)
    for x in (22.4, 27.6):
        box(fine, 0x2d5f8f, x, 1.15, 78.4, 1, 2.1, .12)
    # Hull numbers face both beams. The jet blast warning faces the landing area.
    sign('78', (18.33, 2.1, 80.3), (18.33, 2.1, 85.9), (18.33, 7.3, 85.9), (18.33, 7.3, 80.3))
    sign('78', (31.67, 2.1, 85.9), (31.67, 2.1, 80.3), (31.67, 7.3, 80.3), (31.67, 7.3, 85.9))
    sign('blast', (18.32, 5.1, 86.9), (18.32, 5.1, 94.6), (18.32, 6.9, 94.6), (18.32, 6.9, 86.9))
    # Mast with two yards and the enclosed sensor head.
    mx, mz = 25, 88
    rod(soft, TOWER, (mx, 24, mz), (mx, 37, mz), 1.35, 1, n=12)
    for y in (29, 33.2, 34.6, 36):
        rod(flat, SHADE, (mx, y - .2, mz), (mx, y + .2, mz), 1.9, n=12)
    for y, half, d in ((30.4, 9.2, 1.5), (37.4, 8, 1.3)):
        box(flat, TOWER, mx, y, mz, half * 2, .4, d)
        rail(fine, [(mx - half, mz - d / 2), (mx + half, mz - d / 2), (mx + half, mz + d / 2), (mx - half, mz + d / 2)], y + .2, closed=True, step=1.5)
        for s in (-1, 1):
            rod(flat, TOWER, (mx + s * .8, y - 3.2, mz), (mx + s * half * .66, y - .1, mz), .22, n=5)
            for k in (.97, .8, .64):
                rod(fine, PIPE, (mx + s * half * k, y, mz), (mx + s * half * k, y + 1.9, mz), .06, n=5)
            box(finelamp, 0xff2a1c, mx + s * half, y + .5, mz, .3, .3, .3)
            for k in (.95, .86, .77):
                rod(fine, 0x596166, (mx + s * half * k, y, mz), (mx + s * half * k * .55, y - 9.5, mz), .02, n=3, caps=False)
    octo = lambda r: [(mx + r * cos(pi / 8 + i * pi / 4), mz + r * sin(pi / 8 + i * pi / 4)) for i in range(8)]
    prism(flat, SHADE, octo(1.2), 35.8, 37.6, octo(3))
    prism(flat, TOWER, octo(3), 37.6, 39.6, octo(2.6))
    rail(fine, octo(2.9), 39.6, closed=True, step=1.5)
    dome(DOME, mx, 41, mz, 2.1, .4, 18)
    for s in (-1, 1):
        dome(DOME, mx + s * 5, 38.9, mz, .8, .3)
    rod(flat, TOWER, (mx, 39, mz + 2.6), (mx, 46.4, mz + 2.6), .2, .12, n=6)
    rod(flat, SHADE, (mx, 45, mz + 2.6), (mx, 46, mz + 2.6), .65, n=10)
    box(finelamp, 0xff2a1c, mx, 46.6, mz + 2.6, .35, .35, .35)
    sign('ensign', (mx + 5.2, 34.2, mz + .3), (mx + 5.2, 34.2, mz + 3.8), (mx + 5.2, 36, mz + 3.8), (mx + 5.2, 36, mz + .3))
    # Detached aft structure with its radome.
    prism(flat, TOWER, [(29, 109), (33.6, 109), (33.6, 115), (29, 115)], 0, 4.6, [(29.6, 109.6), (33.6, 109.6), (33.6, 114.4), (29.6, 114.4)])
    rail(fine, [(29.6, 109.6), (33.6, 109.6), (33.6, 114.4), (29.6, 114.4)], 4.6, closed=True, step=1.4)
    dome(DOME, 31.6, 6.6, 112, 1.2, .8)


# ---------------------------------------------------------------- deck equipment and crew
def tractor(x, z, yaw, color=WHITE):
    c, s = cos(yaw), sin(yaw)
    at = lambda a, b: (x + a * c + b * s, z - a * s + b * c)
    box(fine, color, x, .62, z, 1.7, .62, 3.2, yaw)
    px, pz = at(0, .7)
    box(fine, DARK, px, 1.1, pz, 1.2, .4, 1, yaw)
    px, pz = at(.45, -.8)
    box(fine, YELLOW, px, 1.05, pz, .5, .25, 1.2, yaw)
    for a in (-.8, .8):
        for b in (-1, 1):
            p, q = at(a - .16, b), at(a + .16, b)
            rod(fine, BLACK, (p[0], .34, p[1]), (q[0], .34, q[1]), .34, n=9)


def crane(x, z, yaw):
    """Crash and salvage crane parked aft of the island."""
    c, s = cos(yaw), sin(yaw)
    at = lambda a, y, b: (x + a * c + b * s, y, z - a * s + b * c)
    def part(color, a, y, b, w, h, d):
        p = at(a, y, b)
        box(flat, color, p[0], y, p[2], w, h, d, yaw)
    part(WHITE, 0, 2, 1, 3, 1.5, 8)
    part(WHITE, .7, 3.6, 3, 1.5, 1.9, 2.4)
    part(DARK, .7, 3.9, 1.75, 1.3, 1, .12)
    part(YELLOW, 0, 1.2, 5.2, 3, .5, .6)
    for a in (-1.5, 1.5):
        for b in (-1.6, 3.6):
            rod(flat, BLACK, at(a - .4, 1, b), at(a + .4, 1, b), 1, n=12)
        rod(flat, WHITE, at(a * .7, 2.7, -2), at(a * .25, 7.8, -9), .17, n=5)
        rod(flat, WHITE, at(a * .7, 2.7, 1), at(a * .5, 6.6, .4), .15, n=5)
        rod(fine, WHITE, at(a * .5, 6.6, .4), at(a * .25, 7.8, -9), .06, n=4)
    for k in range(5):
        t = k / 5
        rod(fine, WHITE, at(-1 + .68 * t, 2.7 + 5.1 * t, -2 - 7 * t), at(1 - .68 * t, 2.7 + 5.1 * t, -2 - 7 * t), .06, n=4)
    rod(fine, BLACK, at(0, 7.8, -9), at(0, 4, -9), .03, n=4)
    part(YELLOW, 0, 3.8, -9, .4, .6, .4)


def sailor(x, z, yaw, jersey, arms=0):
    c, s = cos(yaw), sin(yaw)
    at = lambda a, y, b=0: (x + a * c + b * s, y, z - a * s + b * c)
    for a in (-.1, .1):
        rod(fine, 0x2b3444, at(a * 1.15, .1), at(a, .88), .08, .11, n=6)
        rod(fine, BLACK, at(a * 1.15, 0, .05), at(a * 1.15, .12, -.03), .1, n=6)
    rod(fine, jersey, at(0, .84), at(0, 1.36), .17, .22, n=8)
    rod(fine, jersey, at(0, 1.36), at(0, 1.5), .22, .09, n=8)
    rod(fine, 0xb98a6b, at(0, 1.48), at(0, 1.66), .085, .1, n=7)
    rod(fine, jersey, at(0, 1.62, .01), at(0, 1.74, .01), .13, .12, n=8)
    rod(fine, jersey, at(0, 1.74, .01), at(0, 1.81, .01), .12, .05, n=8)
    box(fine, BLACK, *at(0, 1.64, -.1), .17, .07, .07, yaw)
    for a in (-1, 1):
        elbow, hand = (at(a * .47, 1.52, -.06), at(a * .5, 1.86, -.1)) if arms else (at(a * .31, 1.12, .04), at(a * .27, .84, -.1))
        rod(fine, jersey, at(a * .2, 1.39), elbow, .07, .055, n=6)
        rod(fine, jersey, elbow, hand, .055, .045, n=6)


def equipment():
    for x, z, yaw in ((22, 70, .3), (26.5, 70.4, .1), (30.5, 69.6, -.2), (22, 43, 1.3), (30, -33, -.4), (31.5, 104.5, 1.6)):
        tractor(x, z, yaw)
    tractor(27, 104, 1.4, YELLOW)
    crane(24.6, 108, pi / 2 + .12)
    yellow, green, red, purple, blue, white, brown = 0xe0b31e, 0x2f8a4a, 0xb23426, 0x6c3f93, 0x2d62ae, 0xdfe2e0, 0x7a4e2c
    crew = [(13.6, 71, 1.5, yellow, 1), (14.8, 68, 1.2, green, 0), (15.6, 66.8, 1.4, green, 0), (16, 90, 1.5, white, 0),
            (16.2, 92.2, 1.6, red, 0), (17, 101, 1.3, purple, 0), (17.4, 102.4, 1.2, purple, 0), (15.2, 52, 1.2, brown, 0),
            (16.2, 50.4, 1, blue, 0), (24, 45, 2, blue, 0), (14.6, -40, .6, yellow, 1), (15.6, -41.6, .5, green, 0),
            (12.2, -66, .3, yellow, 0), (13.6, -67, .3, green, 0), (-11.6, -62, -.3, green, 0), (-13, -63, -.4, yellow, 0),
            (31, 66, 0, green, 0), (29.4, 65, .4, red, 0), (-21.2, 131, 0, white, 0), (-19.6, 131.6, 0, white, 0),
            (-24, 88, 1.6, purple, 0), (-20.5, 105.5, 1.4, brown, 0), (17, 26.5, 1.2, blue, 0), (19.6, 128, 1.4, green, 0)]
    for x, z, yaw, color, arms in crew:
        sailor(x, z, yaw, color, arms)
    # Bomb carts and tow bars between the aircraft.
    for x, z in ((29, 42.5), (30.5, 46), (30.5, 125.5), (-34, 124)):
        box(fine, YELLOW, x, .4, z, 1, .25, 2.6)
        for a in (-.25, .25):
            rod(fine, 0x57614f, (x + a, .68, z - 1.5), (x + a, .68, z + 1.2), .17, .12, n=7)
    # Three arresting wires square to the angled deck.
    for k in (70, 83, 96):
        cx, t = deck_axis(k)
        nx, nz = cos(t), sin(t)
        p, q = (cx - 13 * nx, .05, k - 13 * nz), (cx + 13 * nx, .05, k + 13 * nz)
        rod(fine, DARK, p, q, .035, n=4, caps=False)
        for e in (p, q):
            rod(fine, YELLOW, (e[0], 0, e[2]), (e[0], .09, e[2]), .4, n=8)


def deck_axis(z):
    """Centre line of the angled landing area: x at z and its angle off the keel."""
    return 4.5 + (z - 164) * 33.5 / 233.8, -atan2(33.5, 233.8)


# ---------------------------------------------------------------- low-detail copy of the player's aircraft
def jet():
    with bpy.data.libraries.load(str(FOLDER / 'ZM144.blend')) as (src, dst):
        dst.objects = [n for n in src.objects if not n.startswith(('Door', 'Fan', 'Brake', 'Socket'))]
    ratio = {'Hull': .3, 'Canopy': .16, 'Hatch': .05, 'Nozzle': .13, 'Leg': .3, 'Tyre': .12}
    keep = {'paint', 'sidePaint', 'bellyPaint', 'plain', 'flag', 'tailNumber', 'serial'}
    dark = bpy.data.materials.new('jetDark')
    dark.use_nodes = True
    objects = [o for o in dst.objects if o and o.type == 'MESH']
    for o in objects:
        bpy.context.scene.collection.objects.link(o)
        o.data = o.data.copy()
        names = [m.name.split('.')[0] for m in o.data.materials]
        if o.name.startswith('Hull'):  # drop the cockpit and every inner liner
            drop = {i for i, n in enumerate(names) if n not in keep}
            import bmesh
            b = bmesh.new()
            b.from_mesh(o.data)
            bmesh.ops.delete(b, geom=[f for f in b.faces if f.material_index in drop], context='FACES')
            b.to_mesh(o.data)
            b.free()
        for i, n in enumerate(names):
            if n not in keep:
                o.data.materials[i] = dark
        r = next((v for k, v in ratio.items() if o.name.startswith(k)), 1)
        if r < 1:
            m = o.modifiers.new('lod', 'DECIMATE')
            m.ratio = r
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    hull_object = next(o for o in objects if o.name.startswith('Hull'))
    bpy.context.view_layer.objects.active = hull_object
    bpy.ops.object.join()
    hull_object.name = hull_object.data.name = 'Jet'
    for a in list(hull_object.data.color_attributes):
        hull_object.data.color_attributes.remove(a)
    hull_object.location = (0, 0, 0)
    hull_object.data.validate()
    return hull_object


# ---------------------------------------------------------------- Blender objects
def material(name, **inputs):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    shader = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for k, v in inputs.items():
        shader.inputs[k].default_value = v
    return m, shader


def realise(name, part):
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x, -z, y) for x, y, z in part.v], [], part.f)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if part.uv:
        layer = me.uv_layers.new(name='UVMap')
        for i, (texture, uvs) in part.uv.items():
            m, _ = material(texture, Roughness=.9)
            if m.name not in me.materials:
                me.materials.append(m)
            me.polygons[i].material_index = me.materials.find(m.name)
            for loop, uv in zip(me.polygons[i].loop_indices, uvs):
                layer.data[loop].uv = uv
        return o
    tone = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(part.c):
        tone.data[i].color = (*c, 1)
    m, shader = material(name, Roughness=.12 if name == 'Glass' else .72)
    node = m.node_tree.nodes.new('ShaderNodeVertexColor')
    node.layer_name = 'Color'
    m.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
    me.materials.append(m)
    return o


def bake(objects):
    """Multiply baked sky occlusion into the vertex colours: depth without a runtime cost."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.world = scene.world or bpy.data.worlds.new('World')
    scene.world.light_settings.distance = 9
    for o in objects:
        me = o.data
        base = [tuple(d.color) for d in me.color_attributes['Color'].data]
        ao = me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color = ao
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        ao = me.color_attributes['AO']
        shade = [.42 + .58 * min(1, d.color[0] * 1.15) for d in ao.data]
        me.color_attributes.remove(ao)
        tone = me.color_attributes['Color']
        me.color_attributes.active_color = tone
        for d, c, k in zip(tone.data, base, shade):
            d.color = (c[0] * k, c[1] * k, c[2] * k, 1)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    hull()
    flight_deck()
    gallery()
    armament()
    island()
    equipment()
    made = {name: realise(name, part) for name, part in Part.all.items()}
    bake([made[n] for n in ('Flat', 'Soft', 'Fine', 'Glass')])
    jet().location = (60, 0, 2.17)  # shown beside the ship, the game places the copies
    bpy.ops.wm.save_as_mainfile(filepath=str(FOLDER / 'Ford.blend'), compress=True)


def export():
    path = FOLDER / 'Ford.glb'
    status = bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', export_image_format='NONE', export_normals=False,
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=False,
        export_cameras=False, export_lights=False, export_yup=True, export_animations=False)
    if 'FINISHED' not in status:
        raise RuntimeError('Blender could not export the ship')
    line = ('// Generated by model/ford.py\nconst fordDeck=' + json.dumps(DECK, separators=(',', ':'))
            + ';\nlet fordGlb="' + base64.b64encode(path.read_bytes()).decode() + '";\n')
    page = FOLDER.parent / 'v7.html'
    text, n = re.subn(r'(<script data-module="v7-ford-model\.js">\n).*?(</script>)', lambda m: m[1] + line + m[2],
                      page.read_text(), flags=re.S)
    if n != 1:
        raise RuntimeError('v7.html has no v7-ford-model.js block')
    page.write_text(text)
    for o in bpy.data.objects:
        if o.type == 'MESH':
            print('PART', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), 'triangles')
    print('GLB', path.stat().st_size)


if not bpy.data.filepath:
    build()
export()
