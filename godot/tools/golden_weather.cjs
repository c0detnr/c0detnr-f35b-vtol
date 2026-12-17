'use strict';
// Dumps the sky of the original at many hours and modes into tests/golden/weather.json.
// Dawn and dusk have their own colours in this version.
const fs = require('node:fs'), path = require('node:path');
const ref = process.argv[2] || process.env.REF || '/tmp/f35-ref';
Object.defineProperty(global, 'performance', {value: {now: () => 0}});
const read = fs.readFileSync, palette = {
	'0x4d568f,0xffa355,0xffbf85,0x493d58,0xffa358,0xe5b9ad': '0x4a5c90,0xffa355,0xffbf85,0x1c3044,0xffa358,0xd8c6c4',
	'0x7561b9,0xffb3cc,0xffc9e2,0x554380,0xffb5cb,0xf4c3ff': '0x5f80b4,0xffc2ad,0xffded6,0x28495f,0xffc89e,0xdde3f0'};
fs.readFileSync = (...a) => {
	let text = read(...a);
	if (String(a[0]).endsWith('v91/weather.js'))
		for (const [from, to] of Object.entries(palette)) {
			if (!text.includes(from)) throw Error('Palette not found: ' + from);
			text = text.replace(from, to);
		}
	return text;
};
const {vm} = require(path.resolve(ref, 'tests/harness.cjs'));
const rows = vm.runInThisContext(`{
const rows=[],rgb=c=>[c.r,c.g,c.b],u=uniforms;
const dump=()=>rows.push({hour:weather.hour,mode:weather.mode,wet:weather.wet,dark:weather.dark,
 sky:rgb(u.sky.value),horizon:rgb(u.horizon.value),cloud:rgb(u.cloud.value),sea:rgb(u.sea.value),tint:rgb(u.tint.value),
 light:rgb(sun.color),power:sun.intensity,sunDir:sunDir.toArray(),
 ambient:rgb(scene.children.find(o=>o.isHemisphereLight).color),fill:scene.children.find(o=>o.isHemisphereLight).intensity});
for(const m of ['DAY','SUNSET','PINK','NIGHT'])for(const r of [false,true]){weather.begin(m,12,r);dump()}
weather.begin('AUTO');
for(let k=0;k<160;k++){weather.tick(k%7?1.9:2.6);if(k===40||k===90)weather.command('RAIN');dump()}
rows}`);
fs.writeFileSync(path.resolve(__dirname, '../tests/golden/weather.json'), JSON.stringify(rows) + '\n');
console.log(rows.length, 'rows');
process.exit();
