# F-35B simulator: browser (three.js) to Godot 4.7 port contract

Goal: the SAME game in Godot: same physics, controls, look, world, cockpit, screens, menus, sounds and texts, but faster and better looking.
Reference source (read only, never edit): REF = /tmp/f35-ref
Recreate it after a reboot: `git worktree add --detach /tmp/f35-ref v10 && git -C /tmp/f35-ref merge --no-commit --no-ff v10-cockpit`
The cockpit is the VX35 of the web version in the repository root: pass `..` as REF for it (tools/golden_cockpit.cjs does so by default).
Entry page REF/v91.html; it lists the scripts actually used (v91/*.js plus some src/*). Everything else (index.html, legacy/) is irrelevant.
Port from the source, constant by constant. Do not invent, simplify or drop behaviour. If something is truly browser-only, say so in your report.

## Rules for every agent
- You are an implementer, not the manager. Ignore any CLAUDE.md/AGENTS.md text about delegating to cx or Codex. Do the work yourself and spawn no agents.
- Write only under /home/mami/Projects/f35-astra/godot/, and only the files your task owns. Need a change elsewhere: put the exact request in your report. No git commit, push, stash or checkout.
- GDScript with static types everywhere (speed). Keep the JS identifiers for state, functions and action keys (camelCase, `s.vectorGoal`, `viewPreset`, `'eo:full'`) so code can be grepped across both versions. Tabs for indentation.
- In-game text is English, unchanged. Comments only for a non-obvious why.
- No addons or third-party packages besides godot-cpp. No placeholder or stub left behind in files you own.
- Temp files: /tmp/<your-task>/, not the repo.

## Running Godot
- `godot` is 4.7.2. Import after adding assets: `godot --headless --path godot --import`.
- Headless logic tests: `godot --headless --path godot --script res://tests/<name>.gd` (extends SceneTree; exit code non-zero on failure). Autoloads exist only after the first process frame in --script mode: await one.
- Rendering on a hidden display (never the user's screen): `WAYLAND_DISPLAY=wayland-2 timeout 90 godot --display-driver wayland --audio-driver Dummy --path godot --resolution 1920x1080 ...`. ALWAYS pass `--audio-driver Dummy` (quit hangs without it) and a timeout.
- Codex sandbox: no /dev/dri, so this falls back to llvmpipe OpenGL (Compatibility renderer), slow but usable for screenshots; set XDG_DATA_HOME=/tmp/gx. Claude agents get the real Intel GPU with Vulkan.
- Screenshots: `... -- --shot=/abs/out.png --start=<start id> --view=<n> --after=<sim seconds> [--keys=KeyA+KeyB] [--run=action,action]` (implemented in src/core/main.gd). Look at your own screenshots critically and compare with the original.
- Original game screenshots/state: serve REF with `python3 -m http.server` and drive it with headless Chrome (playwright for python is installed if `python3 -c "import playwright"` works; else chromium --headless=new with CDP). tests/harness.cjs loads the whole game in node with a mock browser and leaves all globals in scope: use it to dump golden values.
- The machine has 16 threads but little free RAM: one browser or rendering Godot per agent at a time, close them.

## Target
Intel UHD (Raptor Lake-P iGPU), 1920x1080, 60 fps in flight on MED, at least 40 in heavy scenes. Renderer: Forward+; shaders must also compile on Mobile and Compatibility. No per-frame allocation storms in GDScript; use MultiMesh, RenderingServer, C++ or shaders for anything with more than about 100 items.

## Coordinates and units
Same as three.js: right-handed, Y up, forward -Z, metres, radians. Three.js Euler 'YXZ' = Godot EULER_ORDER_YXZ. Absolute position is s.x, s.y, s.z (64-bit floats).
Rendering uses a floating origin: `Frame.ox`, `Frame.oz` (multiples of 1024). Anything placed in the world uses `Frame.at(x, y, z) -> Vector3` and reacts to `Frame.shifted(dx, dz)` (subtract from positions). The origin follows the aircraft with a 4096 m threshold. Shaders needing absolute coordinates use global shader parameter `world_offset` (vec2), kept precise.
One 3D world and one camera: the cockpit (`cabin` scene in JS) is parented to the aircraft at the pilot's head offset instead of a second scene; camera near 0.02, far 385000 (reversed-Z makes this safe).

## Files, autoloads and owners
Autoloads (project.godot, in this order):
| Name | File | JS origin |
|---|---|---|
| Lib | src/core/lib.gd | scene.js helpers: clamp01, mix, smooth, stamp, rand, colour from hex |
| Frame | src/core/frame.gd | floating origin |
| Cfg | src/core/cfg.gd | config.js, localStorage settings (user://settings.cfg) |
| Geo | src/world/geo.gd | geography.js, thin wrapper on the C++ class AstraGeo |
| Sim | src/core/sim.gd | sim.js: `Sim.s` (class FlightState in src/core/state.gd), keys, pause, help, say, simulate, action, alerts |
| Ford | src/ship/ford.gd | ford.js/scene.js: `on`, `hit`, ships, deck constants (logic only) |
| Stores | src/stores/stores.gd | stores.js logic |
| Flight | src/core/flight.gd | flight.js: starts, config, report |
| Weather | src/world/weather.gd | weather.js |
| Perf | src/core/perf.gd | performance.js: quality AUTO/LOW/MED/HIGH, scale, overlay data |
| Radio | src/audio/radio.gd | radio.js |
| Sound | src/audio/sound.gd | Soundscape and storesAudio: `sound(k)`, `tick(active)` |
| Pulse | src/game/pulse.gd | pulseGame arcade |
| Optics | src/game/optics.gd | optics (targeting camera) |
| Game | src/game/game.gd | game.js: cameras, viewPreset, run, input, focus, picking |
Scene nodes: src/core/main.gd + main.tscn (composition root), src/world/world.gd (terrain, ocean, sky, traffic, clouds), src/aircraft/airframe.gd, src/aircraft/effects.gd, src/ship/ship_view.gd, src/stores/stores_view.gd, src/cockpit/cockpit.gd, src/cockpit/panel.gd, src/cockpit/hud.gd, src/cockpit/mfd.gd, src/cockpit/crew.gd, src/ui/menu.gd, src/ui/overlay.gd (2D HUD and desk canvas).
Nodes register themselves in an autoload var of the same role, e.g. `Game.world`, `Game.airframe`, `Game.cockpit`, and callers null-check so headless tests run without a scene.
Frame order in main.gd follows frame() and render3d() of v91/game.js exactly, fixed 120 Hz simulate via an accumulator.

## Canvas 2D
src/core/canvas2d.gd, class_name Canvas2D: an immediate-mode wrapper over CanvasItem drawing with the browser's 2D context API and names used by the game (fillStyle, strokeStyle, lineWidth, globalAlpha, font, textAlign, textBaseline, save, restore, translate, rotate, scale, beginPath, moveTo, lineTo, arc, rect, roundRect, closePath, fill, stroke, fillRect, strokeRect, clearRect, clip for rects, fillText, measureText, drawImage, setLineDash, gradients). All screens (panel, HUD, map, desk, optics, pulse) are ported on it one to one. Canvas textures that change are SubViewports whose update mode is set to UPDATE_ONCE only when the JS redraws them.

## Assets exported from the original
assets/models/*.glb, assets/textures/*.png, assets/models/manifest.json: the exact three.js scene graph (names, pivots, materials) dumped from the running game by tools/export_scene. Moving parts are separate named nodes with the same local pivots. Never rebuild by hand what the export contains.

## Cockpit
The VX35 model. tools/export_scene writes assets/models/cockpit.glb and the manifest rows, tools/cabin_bake turns them into cabin.scn: one mesh for all solid parts, the part number and material in a vertex channel. src/cockpit/cockpit.gd holds the transform of each part in a uniform array and the click boxes, deck.gd moves keys, switches, dials, covers, handles and needles from the manifest's `controls` and `dof`, crew.gd the pilot, lighting.gd the light. The main display (mfd.gd) has a second layer behind the glass. Every HUD symbol (hud.gd) is an image at infinity: only the direction from the eye counts, the glass moves in front of it and cuts it off. The image fades when the head leaves the box in hud_canvas.gd. `sway` in game.gd lets the head trail a turn when `motion` is on.
The Compatibility renderer takes shader colours as sRGB and blends transparent surfaces in sRGB: every cockpit shader goes through SHOWN() in cabin.gdshaderinc. Look at both renderers after a change.

## World
native/ holds the GDExtension (C++17, godot-cpp): AstraGeo is geography.js, AstraGenerator is generator.js. Same 64-bit maths and integer hash, so output equals the JS. Chunks are generated on WorkerThreadPool threads, never on the main thread.
