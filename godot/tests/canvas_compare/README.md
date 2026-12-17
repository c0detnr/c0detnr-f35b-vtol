# Canvas2D comparison

Run from the Godot project directory while the hidden Wayland display is
available. The runner needs Python 3, Chromium, Godot and ImageMagick.

```sh
godot --headless --audio-driver Dummy --path . --script res://tests/canvas_test.gd
python tests/canvas_compare/compare.py /path/to/scratchpad/canvas
```

Both renderers execute `frames.json` at 256 × 160. The runner saves each PNG
and the measured text widths. It checks mean absolute error over
premultiplied RGBA channels, browser text widths and the edges of five
individual text runs. The benchmark measures CPU command submission for
1,000 rectangles. Forward+ enables 4× 2D MSAA in the test viewport with
`--renderer forward_plus`.

The [reference inventory](reference-contexts.md) records the members found in
each source file. The supplied operations use `Texture2D`, `Image`,
`SubViewport` or `Canvas2D.ImageData` as image sources. Instantiate the
context inside the owner's `_draw()` to start with browser default state.

The reference retains source-over compositing throughout. Fixtures also
exercise lighter and copy. The stroke outline and shadow rasterization use
Godot's font rasterizer and a distance-based visual approximation for path
shadows.
