// node tools/export_scene/coverage.mjs   (from godot/)
// Counts that cockpit.glb has every control, gauge, lamp and surface of the browser cockpit, read from the browser's own sources and not from the manifest.
import fs from 'node:fs'

const root = new URL('../../../', import.meta.url), read = f => fs.readFileSync(new URL(f, root), 'utf8')
const model = new Function(read('v91/cockpit-model.js') + ';return vx35Model')()
const page = read('v91/vx35.js'), panel = read('v91/panel.js')
const glbFile = fs.readFileSync(new URL('godot/assets/models/cockpit.glb', root))
const glb = JSON.parse(glbFile.subarray(20, 20 + glbFile.readUInt32LE(12)))
const byName = new Map(glb.nodes.map(n => [n.name, n]))
const count = { }, missing = []
const want = (group, name, ok = byName.has(name)) => {
	count[group] ??= [0, 0]
	count[group][1]++
	if (ok) count[group][0]++
	else missing.push(group + ': ' + name)
}
const triangles = o => (o?.mesh === undefined ? [] : glb.meshes[o.mesh].primitives).reduce((n, p) => n + glb.accessors[p.indices].count / 3, 0)

const aliases = new Function('return ' + page.match(/aliases=(\{.*?\})/)[1])()
const physical = new Set()
for (const [name, [, parts]] of Object.entries(model.nodes)) {
	const node = name === 'Canopy' ? 'bow' : name, kind = name.split('_')[0]
	want('model parts', node)
	// buildHud draws its own combiner glass, so the model's is not used.
	const expected = parts.filter(p => !(name === 'HUD' && p[0] === 'Glazing')).reduce((n, p) => n + Buffer.from(p[1], 'base64').length / 6, 0)
	const under = o => triangles(o) + (o?.children ?? []).map(i => glb.nodes[i]).filter(c => !model.nodes[c.name]).reduce((n, c) => n + under(c), 0)
	want('parts with all their triangles', `${node} (${under(byName.get(node))} of ${expected})`, under(byName.get(node)) >= expected)
	for (const surface of new Set(parts.map(p => p[0]))) if (surface === 'Lights') want('parts with lamps', node)
	if (!/^(Key|Switch|Dial|Guard|Handle|Grip)_|^(Throttle|Stick)$/.test(name) || name.startsWith('Key_prop_')) continue
	const raw = name.slice(kind.length + 1), k = aliases[name] || aliases[raw] || raw.replace('rd_', 'rd:')
	physical.add(k)
	want('controls', name)
	want('click boxes', 'pick_' + k.replace(/\W/g, '_'))
}
for (let i = 0; i < 4; i++) for (const name of ['gauge', 'needle']) want('gauges and needles', name + i)
for (const name of ['screenPlane', 'hudMount', 'hudPane', 'hudImage', 'canopyWater', 'opticsPane0', 'opticsPane1', 'opticsPane2']) want('screens and glass', name)
for (const side of ['L', 'R']) for (const part of ['upper', 'sleeve', 'hand', 'thigh', 'shin', 'boot', ...[0, 1, 2, 3].flatMap(i => ['finger' + i, 'tip' + i])]) want('pilot', `crew_${side}_${part}`)
const listed = ['left', 'right'].flatMap(side => [...panel.match(new RegExp(`const ${side}=\\[([\\s\\S]*?)\\n\\];`))[1].matchAll(/\[\s*'([^']+)'/g)].map(m => m[1]))

for (const [group, [have, all]] of Object.entries(count)) console.log(`${group}: ${have} of ${all}`)
for (const text of missing) console.log('missing  ' + text)
console.log('commands without a control in the browser model either: ' + listed.filter(k => !physical.has(k)).join(', '))
process.exitCode = missing.length ? 1 : 0
