#!/usr/bin/env python3
"""Render the shared frames in Chromium, compare PNGs and check text widths."""
import argparse
import base64
import html
import json
import os
from pathlib import Path
import re
import subprocess

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
SIZE = (256, 160)
TEXT_BANDS = {"11_text_mono": [(0, 56), (56, 98), (98, 160)],
              "12_text_sans": [(0, 62), (62, 160)]}

BROWSER = """
const frames = FRAME_DATA;
const results = {};
const widths = {};
let timing;
function drawable(input) {
  if (!(input instanceof ImageData)) return input;
  const image = document.createElement('canvas');
  image.width = input.width;
  image.height = input.height;
  image.getContext('2d').putImageData(input, 0, 0);
  return image;
}
for (const [name, commands] of Object.entries(frames)) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [256,160];
  const ctx = canvas.getContext('2d');
  const values = {};
  widths[name] = [];
  for (const [instruction, ...args] of commands) {
    let receiver = ctx, method = instruction, id;
    if (method.startsWith('$')) {
      const [reference, key] = method.slice(1).split('.');
      receiver = values[reference];
      method = key;
    }
    if (method.startsWith('=')) [id, method] = method.slice(1).split(':');
    const parameters = args.map(a => typeof a === 'string' && a.startsWith('$')
        ? values[a.slice(1)] : a);
    if (method === '#put') {
      const {data, width} = values[args[0]];
      for (let i = 0; i < data.length; i += 4) {
        const x = (i >> 2) % width, y = Math.floor((i >> 2) / width);
        data.set([(x + y) % 2 ? 28 : 238, 128, 210, 255], i);
      }
    } else if (method === '#bench') {
      const start = performance.now();
      for (let i = 0; i < 1000; i++) ctx.fillRect(i % 32 * 8, Math.floor(i / 32) * 5, 7, 4);
      timing = performance.now() - start;
    } else if (method === 'set') {
      receiver[parameters[0]] = parameters[1];
    } else if (method === 'measureText') {
      widths[name].push(receiver.measureText(...parameters).width);
    } else {
      if (['drawImage', 'createPattern'].includes(method)) parameters[0] = drawable(parameters[0]);
      const result = receiver[method](...parameters);
      if (id) values[id] = result;
    }
  }
  results[name] = canvas.toDataURL('image/png').split(',')[1];
}
document.querySelector('pre').textContent = JSON.stringify({results, widths, timing});
"""


def chrome(out, executable, frames):
    out.mkdir(parents=True, exist_ok=True)
    runner = out / "frames.html"
    runner.write_text("<meta charset=utf-8><pre></pre><script>" +
                      BROWSER.replace("FRAME_DATA", frames) + "</script>")
    process = subprocess.run(
        [executable, "--headless=new", "--no-sandbox", "--disable-dev-shm-usage",
         f"--user-data-dir={out / 'profile'}", "--dump-dom", runner.as_uri()],
        check=True, capture_output=True, text=True, timeout=45)
    payload = json.loads(html.unescape(re.search(r"<pre>(.*?)</pre>", process.stdout).group(1)))
    for name, data in payload["results"].items():
        (out / f"{name}.png").write_bytes(base64.b64decode(data))
    (out / "metrics.json").write_text(json.dumps(payload["widths"]))
    print(f"Chrome: 1000 fillRect commands took {payload['timing']:.3f} ms", flush=True)


def rgba(path):
    return subprocess.check_output(["magick", str(path), "-depth", "8", "RGBA:-"], timeout=10)


def text_bounds(pixels, band):
    width = SIZE[0]
    positions = []
    for i in range(band[0] * width, band[1] * width):
        r, g, b, alpha = pixels[i * 4:i * 4 + 4]
        if min(r, g, b, alpha) >= 127 and max(r, g, b) - min(r, g, b) <= 16:
            positions.append((i % width, i // width))
    return tuple(edge(point[axis] for point in positions)
                 for axis in (0, 1) for edge in (min, max))


def compare(browser, godot, frame_names):
    chrome_metrics = json.loads((browser / "metrics.json").read_text())
    godot_metrics = json.loads((godot / "metrics.json").read_text())
    passed = True
    for name in frame_names:
        a, b = rgba(browser / f"{name}.png"), rgba(godot / f"{name}.png")
        assert len(a) == len(b) == SIZE[0] * SIZE[1] * 4
        error = 0
        # Chrome PNGs are straight RGBA. Godot viewport readbacks contain
        # premultiplied RGBA. Compare both in the same representation.
        for index in range(0, len(a), 4):
            alpha_a, alpha_b = a[index + 3], b[index + 3]
            error += abs(alpha_a - alpha_b) * 255
            error += sum(abs(a[index + c] * alpha_a - b[index + c] * 255) for c in range(3))
        difference = error / (len(a) * 255 * 255)
        expected, actual = chrome_metrics[name], godot_metrics[name]
        assert len(expected) == len(actual)
        widths = [abs(g / c - 1) for c, g in zip(expected, actual)]
        edges = [abs(x - y) for band in TEXT_BANDS.get(name, ())
                 for x, y in zip(text_bounds(a, band), text_bounds(b, band))]
        print(f"{name}: pixel MAE {difference:.3%}  " +
              "  ".join(f"text {g:.2f}/{c:.2f} px ({err:.2%})"
                        for c, g, err in zip(expected, actual, widths)) +
              (f"  max text edge offset {max(edges)} px" if edges else ""))
        passed &= (bool(widths) or difference < 0.02) and all(err <= 0.02 for err in widths) and all(edge <= 1 for edge in edges)
    return passed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--project", type=Path, default=PROJECT)
    parser.add_argument("--chromium", default="chromium")
    parser.add_argument("--renderer", default="gl_compatibility")
    parser.add_argument("--reuse-chrome", action="store_true")
    parser.add_argument("--reuse-godot", action="store_true")
    args = parser.parse_args()
    output = args.output.resolve()
    browser, godot = output / "chrome", output / "godot"
    frames = (HERE / "frames.json").read_text()
    if not args.reuse_chrome:
        chrome(browser, args.chromium, frames)
    if not args.reuse_godot:
        godot.mkdir(parents=True, exist_ok=True)
        env = dict(os.environ)
        env.setdefault("WAYLAND_DISPLAY", "wayland-2")
        for kind in ("DATA", "CACHE", "CONFIG"):
            env[f"XDG_{kind}_HOME"] = str(output / kind.lower())
        godot_run = subprocess.run(["godot", "--display-driver", "wayland", "--audio-driver", "Dummy",
                        "--rendering-method", args.renderer, "--path", str(args.project),
                        "--resolution", "256x160", "--script", "res://tests/canvas_test.gd",
                        "--", f"--out={godot}"], env=env, check=True, capture_output=True, text=True, timeout=90)
        print(godot_run.stdout, end="")
        if godot_run.stderr:
            print(godot_run.stderr, end="")
        if "SCRIPT ERROR:" in godot_run.stderr or "Shader compilation failed" in godot_run.stderr:
            return 1
    return 0 if compare(browser, godot, json.loads(frames)) else 1


if __name__ == "__main__":
    raise SystemExit(main())
