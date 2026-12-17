'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const out = path.resolve(__dirname, '../tests/golden');
const ref = process.argv[2] || process.env.REF || '/tmp/f35-ref';
let seed = 3517;
Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
Object.defineProperty(global, 'performance', {value: {now: () => 0}});
const {vm} = require(path.resolve(ref, 'tests/harness.cjs'));

const runs = vm.runInThisContext(`{
const scenarios = [
 {id:'deck', seconds:24, events:[[0,'quick'],[1320,'brake'],[1320,'full'],[2320,{ArrowDown:true}],[2600,{}]]},
 {id:'quick', seconds:12, events:[[0,'quick']]},
 {id:'hover', seconds:26, init:'running', events:[[0,'vtol'],[730,'brake'],[730,{KeyW:true}],[1040,{}],[1240,'hover'],[1310,{ArrowUp:true}],[1610,{ArrowUp:true,ShiftLeft:true,KeyW:true}],[1900,{}],[2510,'angleDn']]},
 {id:'road', start:'road', seconds:12, events:[[1,{KeyW:true}],[300,{ArrowDown:true}],[480,{ArrowRight:true}],[600,{}]]},
 {id:'road_takeoff', init:'roadGround', seconds:13, events:[[0,'full'],[0,'brake'],[540,{ArrowDown:true}],[840,{}]]},
 {id:'stall', start:'high', init:'slow', seconds:5, events:[[0,'idle'],[0,{ArrowDown:true}]]},
 {id:'hard', init:'hard', seconds:3, events:[]},
 {id:'service', init:'damage', seconds:12, events:[[40,'warnAck'],[70,'service']]},
 {id:'approach', start:'approach', seconds:16, events:[[0,'hover'],[0,{ArrowUp:true}],[780,{ShiftLeft:true,KeyS:true}],[1090,{}]]},
];
const stateJSON = () => JSON.parse(JSON.stringify(s, (_,v) => v instanceof Map ? Object.fromEntries(v) :
 v?.isQuaternion ? {x:v.x,y:v.y,z:v.z,w:v.w} : v));
const contact = worldAtlasV5.contact;
for (const run of scenarios) {
 startFlight({start:run.start || 'deck'});
 const started = stateJSON();
 if (['running','roadGround','hard','damage'].includes(run.init))
  Object.assign(s,{open:false,canopy:0,bat:true,bus:true,avionics:true,fuelOn:true,live:true,engine:true,rpm:1,boot:3});
 if (run.init === 'running') s.z=35;
 if (run.init === 'slow') s.velocity.set(0,0,-28);
 if (run.init === 'hard' || run.init === 'damage') {
  Object.assign(s,{ground:false,airTime:2,y:deck+.15,brake:false});
  s.velocity.y=run.init==='hard'?-8:-5.3;
  s.parkAuto=true;
 }
 if (run.init === 'roadGround') {
  // The straight motorway at the Körfez exit, sampled by the reference contact solver.
  const g=makeGeography(3517), road=g.roads.within(0,-9000,3000).find(p=>p.id==='0/0/0');
  const p=g.at(road,2600), yaw=Math.atan2(-p.dx,-p.dz);
  Object.assign(s,{x:p.x,z:p.z,y:p.y+.5,heading:-yaw,assist:true,takeoff:true});
  s.y=s.floor=contact(s.x,s.z,s.y).y;
  s.orientation.setFromAxisAngle(vec(0,1,0),yaw);
 }
 run.initial = stateJSON(); run.samples = [run.initial]; run.contacts = [];
 run.setup = Object.fromEntries(Object.entries(run.initial).filter(([key,value])=>JSON.stringify(value)!==JSON.stringify(started[key])));
 let step = 0;
 worldAtlasV5.contact = (x,z,alt) => {
  const c=contact(x,z,alt);run.contacts[step]=[x,z,alt,c];return c;
 };
 for (;step<run.seconds*120;step++) {
  for (const [at,event] of run.events) if (at===step) {
   if (typeof event==='string') action(event); else keys=event;
  }
  simulate(1/120);
  if ((step+1)%30===0) run.samples.push(stateJSON());
 }
 worldAtlasV5.contact=contact;
}
scenarios;
}`);
const byId = Object.fromEntries(runs.map(run => [run.id, run.samples]));
for (const id of ['deck', 'road_takeoff', 'hover']) {
  assert.equal(byId[id].at(-1).ground, false, id);
  assert.equal(byId[id].at(-1).crash, undefined, id);
}
assert(byId.quick.at(-1).engine && byId.quick.at(-1).rpm === 1);
assert(byId.hover.some(s => s.hover && s.lockX !== null));
assert(byId.stall.some(s => s.stall));
assert.equal(byId.hard.at(-1).crash, 'Hard landing');
assert(byId.service.at(-1).health.history.some(entry => entry.msg === 'SERVICE DONE'));
assert(byId.approach.at(-1).hover && byId.approach.at(-1).z < byId.approach[0].z);
fs.mkdirSync(out, {recursive:true});
for (const run of runs) {
  fs.writeFileSync(path.join(out, run.id + '.json'), JSON.stringify(run) + '\n');
}
