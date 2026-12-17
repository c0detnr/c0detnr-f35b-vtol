# Scene export

Dumps the static parts of the browser game (geometry, pivots, names, materials, textures, fonts) into `assets/`. Never edit the output by hand.

```sh
node tools/export_scene/export.mjs <folder with v91.html> && godot --headless --path . --import
```

Add `--cockpit` to write only the cockpit (its GLB, manifest rows and textures) and leave everything else as it is. Bake `cabin.scn` again after it: `tools/cabin_bake/bake.gd`.

Run it from `godot/`. Without a folder it reads the repository root. It needs Node 22+, Chromium (or `CHROME=/path`), and the Arch packages `ttf-liberation` and `ttf-jetbrains-mono-nerd-basic`. The exporter stops with an error when the game animates an object that has no name here, so nothing that moves can be merged away unnoticed.

Count the cockpit against the browser's own sources (controls, click boxes, gauges, lamps, glass, triangles): `node tools/export_scene/coverage.mjs`.

Check: `godot --headless --path . --script res://tools/export_scene/check.gd` compares every imported node with the manifest. For pictures, add `--shots=/abs/dir` to the exporter and then `-- --shots=/abs/dir` to the check (with a display). It writes `*_js.png` and `*_godot.png` from the same cameras.

## Loading

```gdscript
const Exported := preload("res://assets/models/exported.gd")
var cockpit := Exported.model("cockpit")        # aircraft, cockpit, ship, stores, escort
var info: Dictionary = Exported.manifest()
cockpit.get_node(info.models.cockpit.nodes.Handle_down.path)
```

Always load through `Exported.model`. With a plain `instantiate()` Godot reads Euler angles in the wrong order. After it, `rotation`, `position` and `scale` equal the three.js values, and `rotation_order` is the three.js order of that object (three's default is XYZ, Godot's is YXZ). So `o.rotation.x=v` ports as `node.rotation.x = v`.

## manifest.json

- `models.<file>.nodes.<name>`: `path` from the scene root, `js` (variable or registry entry), `position`, `rotation`, `order`, `scale`, `visible`, `surfaces` (material keys in surface order), and for animated nodes `dof`: property, JS expression, value at 0/false (`from`), at 1/true (`to`) and at export (`rest`). The JS assigns absolute values, so do the same. `turn.x`, `turn.z`, `slide.y` and `slide.z` (VX35 controls) are in the control's own axes: take `home` (position, quaternion) of the row, then turn about or move along that local axis, in radians and metres. The exporter tests every such row against 40 random flight states.
- `registries`: `clickable`, `controls` (`node`, `kind`, `k` = command, `pick` = click box, `area` = inspection area), `gauges`, `pedals`, `inspectionAreas`, `undercarriage`, `limbs`, `mounts` and others, in JS order, with node names instead of objects.
- `rest.state`: the flight state `s` at export: gear down with open doors, canopy and lift doors shut, nozzle aft, power off, HUD size 100, controls centred, day.
- `materials.<key>`: every three.js parameter. `color` is sRGB hex, `linear` is what the GPU gets. `animated` says what the game changes. `shader` marks three.js ShaderMaterials: the GLB has a blank material of that name, put the ported shader on it.
- `textures.<key>`: file, wrap, repeat. `dynamic` ones are redrawn by the named function and have no file. UVs are already flipped for Godot: three's `vUv` is `vec2(UV.x, 1.0 - UV.y)`.
- `lights`, `planes` (ground shadow, landing light pool, afterburner glow, heat haze: plain quads, not in a GLB), `data` (cabin offset from the aircraft origin, display sizes, ship positions, deck outline, deck lights).

Surface names equal material keys: `mesh.surface_find_by_name("Print")`. Plain `mat(0xRRGGBB)` colours are `cRRGGBB`, and where one node has several of them they become one surface `mats` with the colours in the vertices. COLOR_0 is stored as sRGB (the material has `vertex_color_is_srgb`).

## Node names

Aircraft (root `aircraft`, origin = `aircraft.position`):
`Hull` (+ `CabinDetail`), `Wings`, `Canopy`, `Hatch`, `HatchStrut0/1` + `_rod`, `Fan`, `Socket` (knuckle), `Nozzle` > `jet` > `jetLayer0..2`, `jetFlare`; `Flap0/1` (ailerons), `Rudder0/1`, `Stab0/1`, `Brake0/1` (spoilers), index 0 = left; `gear0..2` > `Leg` > `Tyre` (0 nose, 1 left, 2 right), `landingLamp`, `Door0L..2R`; `flash0/1`, `navLight0/1`, `eoRig` > `eoLens`, `vapourCone`.

Cockpit (root `cabin`, origin = pilot's eye):
- Controls have the names of the VX35 model: `Key_*`, `Switch_*`, `Dial_*`, `Guard_*`, `Handle_*`, `Grip_*` (under `Stick`), `Throttle`, `Stick`, `Pedal_L`, `Pedal_R`. `registries.controls` gives the command of each: `Dial_illumination` is `panelLevel`, `Key_rd_play` is `rd:play`. `Key_prop_*` are decoration.
- `pick_<command>`: click box, an empty node at its centre, `size` in the manifest.
- Inspection areas, empty nodes: `dash`, `wingL/R`, `rampL/R`, `deckL/R`, `assistPanel`, `gaugePanel`, each with its box in `area_<name>`.
- `gaugeRack` > `gauge0..3` > `needle0..3`, `screenPlane` (on `dash`), `HUD` > `hudMount` > `hudPane`, `hudImage`, `bow` (canopy frame) > `canopyWater`, `opticsPane0..2`.
- Fixed body: `Tub`, `Seat`, `InstrumentPod`, `Standby`, `Assist`, `UpperCowl`, `FrontBridge`, `Wing*`, `*Console`, `*Ramp`, `*Shelf`, `StickBase`. Surface `Lights` holds the lamps, in `LeftRamp` the three gear lamps.
- `crew` > `crew_chest`, `crew_L_upper/sleeve/hand/finger0..3/tip0..3/thigh/shin/boot`, the same with `R`.

Other characters in a command become `_` (`rd:play` is `pick_rd_play`). The registries hold the exact names.

Ship (root `ship`, place at `Frame.at(0, 0, 0)`): `ford` > `Deck`, `Flat`, `Fine`, `FineLamp`, `Glass`, `Soft`, `Signs`, `jets` > `parked0..9`; `ship1..4` > `shipN_full`, `shipN_simple`. Tractors, crew and deck objects are part of the merged Ford meshes (`Flat`, `Fine`, `Soft`) and of `shipN_full`.

Stores (root `storesModel`): `stores` (child of the aircraft in the game) > `fixed`, `carriage`, `shutter`, `door0/1`; `weapons` > `weapon1..7`, prototypes to copy or put in a MultiMesh. 7 is the JSOW with its wings out.

Escort: `escort`, one mesh, the F-16.

## Fonts

Canvas `Arial` and `sans-serif` are Liberation Sans, `"Liberation Mono"` is Liberation Mono, bare `monospace` is JetBrains Mono, on the machine of the export. The menu uses Barlow Condensed 500 and 600. All are under the SIL Open Font License, files next to them.
