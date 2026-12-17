#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["numpy", "pillow"]
# ///
"""Bakes the tiling detail textures of the landscape, sea and clouds into assets/textures."""
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "assets/textures"
rng = np.random.default_rng(3517)


def unit(a):
    return (a - a.min()) / (a.max() - a.min())


def fractal(n, power, low=1, high=None, stretch=(1, 1)):
    """Periodic noise with amplitude 1/f^power between two frequencies, zero mean and unit deviation."""
    fy, fx = np.meshgrid(np.fft.fftfreq(n, 1 / n) * stretch[0], np.fft.fftfreq(n, 1 / n) * stretch[1], indexing="ij")
    f = np.hypot(fx, fy)
    amp = np.where((f >= low) & (f <= (high or n)), np.maximum(f, 1) ** -power, 0)
    a = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * amp).real
    return (a - a.mean()) / a.std()


def cells(n, count):
    """Distance to the nearest and second nearest of some points, and the id of the nearest, on a torus."""
    side = round(count ** .5)
    gy, gx = np.mgrid[0:side, 0:side]
    p = (np.stack([gy, gx], -1).reshape(-1, 2) + rng.random((side * side, 2)) * .95) * n / side
    y, x = np.mgrid[0:n, 0:n]
    first = np.full((n, n), 1e9)
    second = first.copy()
    name = np.zeros((n, n), int)
    for k, (a, b) in enumerate(p):
        dy, dx = np.abs(y - a), np.abs(x - b)
        d = np.hypot(np.minimum(dy, n - dy), np.minimum(dx, n - dx))
        near = d < first
        second = np.where(near, first, np.minimum(second, d))
        name[near] = k
        first = np.minimum(first, d)
    return first * side / n, second * side / n, name


def layer(height, steep, tone, extra):
    """Normal in RG, brightness in B, a second variation in A."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * steep
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * steep
    size = np.sqrt(dx ** 2 + dy ** 2 + 1)
    rgba = np.stack([.5 - .5 * dx / size, .5 - .5 * dy / size, np.clip(tone, 0, 1), np.clip(extra, 0, 1)], -1)
    return (rgba * 255 + .5).astype(np.uint8)


def save(name, array, importer, **params):
    Image.fromarray(array).save(OUT / name, optimize=True)
    kind = {"2d_array_texture": "CompressedTexture2DArray", "3d_texture": "CompressedTexture3D", "texture": "CompressedTexture2D"}
    lines = ["[remap]", "", f'importer="{importer}"', f'type="{kind[importer]}"', "", "[params]", ""]
    lines += [f"{k.replace('__', '/')}={str(v).lower()}" for k, v in params.items()]
    (OUT / (name + ".import")).write_text("\n".join(lines) + "\n")


N = 512
# Grass and soil: tufts over a soft mottling.
tuft, soil = fractal(N, .55, 24), fractal(N, 1.1, 3, 60)
grass = layer(tuft * .5 + soil * .6, .30, .5 + .13 * tuft + .09 * soil, .5 + .2 * fractal(N, 1, 2, 40))
# Rock: blocks split by cracks, with grain.
a1, a2, ida = cells(N, 49)
b1, b2, idb = cells(N, 400)
crack = np.clip((a2 - a1) * 5, 0, 1) * .65 + np.clip((b2 - b1) * 4, 0, 1) * .35
level = rng.random(5000)
grain = fractal(N, .8, 4)
block = level[ida] * 1.6 + level[idb + 900] * .55
height = crack * 1.5 + block + .42 * grain + .7 * fractal(N, 1.5, 2, 30)
rock = layer(height, .62, .30 + .17 * crack + .10 * level[ida] + .075 * grain + .05 * level[idb + 900], .5 + .2 * fractal(N, 1.3, 2, 60))
# Sand: wind ripples bent by a slow field.
y, x = np.mgrid[0:N, 0:N] / N
bend = fractal(N, 2, 1, 5)
ripple = np.sin(2 * np.pi * (3 * x + 26 * y) + bend * 2.1)
speck = fractal(N, .2, 60)
sand = layer(ripple * .55 + speck * .16 + .5 * bend, .38, .5 + .05 * ripple + .07 * speck + .035 * bend, .5 + .16 * fractal(N, 1.2, 2, 30))
# Snow: drifts and a crust.
drift = fractal(N, 1.9, 2, 60, (1, 2.2))
crust = fractal(N, .6, 40)
snow = layer(drift * 1.7 + crust * .12, .34, .5 + .06 * drift + .04 * crust, .5 + .2 * crust)
# Forest canopy: rounded crowns with dark gaps.
c1, c2, idc = cells(N, 1156)
d1, _, idd = cells(N, 4900)
crown = np.sqrt(np.clip(1.05 - c1 ** 2 * 1.9, 0, 1))
canopy = crown * (.65 + .7 * level[idc]) + .14 * (1 - d1) + .05 * fractal(N, .4, 60)
forest = layer(canopy, 1.9, .12 + .46 * canopy * (.75 + .4 * level[idc + 1500]), level[idc + 2500])
save("ground.png", np.concatenate([grass, rock, sand, snow, forest], 1), "2d_array_texture",
     compress__mode=2, compress__high_quality="true", mipmaps__generate="true", slices__horizontal=5, slices__vertical=1)

# Sea: one instant of a wind sea, 256 m across. Slopes in RG, height in B, folding crests in A.
span, wind, gravity = 256., 11., 9.81
k = np.fft.fftfreq(N, span / N / 2 / np.pi)
ky, kx = np.meshgrid(k, k, indexing="ij")
size = np.maximum(np.hypot(kx, ky), 1e-6)
along = (kx * .8 + ky * .6) / size
spectrum = np.exp(-1 / (size * wind ** 2 / gravity) ** 2) / size ** 3.65 * (.18 + along ** 2) * np.where(along < 0, .35, 1)
spectrum[0, 0] = 0
wave = np.fft.fft2(rng.standard_normal((N, N))) * np.sqrt(spectrum)
heightmap = np.fft.ifft2(wave).real
norm = heightmap.std()
sx, sy = np.fft.ifft2(1j * kx * wave).real, np.fft.ifft2(1j * ky * wave).real
steep = np.hypot(sx, sy).std() ** -1 * .115
jx, jy = np.fft.ifft2(kx * kx / size * wave).real, np.fft.ifft2(ky * ky / size * wave).real
fold = -(jx + jy)
rgba = np.stack([.5 + sx * steep * .5 / .5, .5 + sy * steep * .5 / .5, .5 + heightmap / norm / 8, .5 + fold / fold.std() / 8], -1)
save("sea.png", (np.clip(rgba, 0, 1) * 255 + .5).astype(np.uint8), "texture",
     compress__mode=0, mipmaps__generate="true", detect_3d__compress_to=0)

# Clouds: billows in R, fine erosion in G, as 48 slices.
M = 48
z, y, x = np.mgrid[0:M, 0:M, 0:M]


def billow(count):
    p = (np.stack(np.mgrid[0:count, 0:count, 0:count], -1).reshape(-1, 3) + rng.random((count ** 3, 3))) * M / count
    d = np.full((M, M, M), 1e9)
    for a, b, c in p:
        e = [np.minimum(np.abs(u - v), M - np.abs(u - v)) for u, v in ((z, a), (y, b), (x, c))]
        d = np.minimum(d, e[0] ** 2 + e[1] ** 2 + e[2] ** 2)
    return 1 - np.clip(np.sqrt(d) * count / M, 0, 1)


big = unit(.62 * billow(4) + .26 * billow(8) + .12 * billow(15))
fine = unit(.6 * billow(9) + .4 * billow(17))
volume = (np.stack([big, fine, 0 * big], -1) * 255 + .5).astype(np.uint8)
save("cloud.png", np.concatenate(volume.reshape(6, 8, M, M, 3).transpose(0, 2, 1, 3, 4).reshape(6, M, 8 * M, 3), 0), "3d_texture",
     compress__mode=0, mipmaps__generate="true", slices__horizontal=8, slices__vertical=6)
