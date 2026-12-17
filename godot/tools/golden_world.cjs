'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { gzipSync } = require('node:zlib');
const { performance } = require('node:perf_hooks');

const ref = path.resolve(process.argv[2] || '/tmp/f35-ref');
const output = path.join(__dirname, '../tests/golden_world');
const world = path.join(ref, 'src/world');
const read = file => fs.readFileSync(file, 'utf8');
const browser = { window: {} };
vm.runInNewContext(read(path.join(world, 'worker-source.js')), browser);
assert.equal(browser.window.atlasWorkerSource,
  ['geography.js', 'generator.js'].map(file => read(path.join(world, file))).join('\n'));
const makeGeography = require(path.join(world, 'geography.js'));
const buildLandscape = require(path.join(world, 'generator.js'));
const geo = makeGeography(3517);
const points = [];
function sample(x, z, alt) {
  points.push({ x, z, alt, height: geo.height(x,z), raw: geo.raw(x,z),
    contact: geo.contact(x,z,alt), snowline: geo.snowline(x,z),
    surface: geo.surface(x,z), region: geo.region(x,z) });
}
for (const [x,z,spacing] of [[0,-7168,211],[15360,8704,297],[-15360,-22016,533],
  [0,4800,137],[250000,-115200,853],[0,-56320,763],[-39000,29000,413],[49000,3000,503]]) {
  for (let j=-10;j<10;j++) for (let i=-10;i<10;i++)
    sample(x+i*spacing+geo.hash(i,j,10)*97,z+j*spacing+geo.hash(i,j,11)*97,geo.hash(i,j,12)*380);
}
for (const [x,z,alt] of [[15360,8704,100],[15360,8704,350],[15872,8720,350],
  [-900,-3258,70],[2370,-7168,0],[2130,-6928,0],[0,-6400,300],[0,0,0]]) sample(x,z,alt);

const cities = [[0,0],[1,-1],[-3,4],[5,-2]].map(([i,j]) => {
  const city = geo.city(i,j);
  const lots = [[0,6,false],[-4,2,false],[5,-4,false],[1,3,false],[3,1,false],[0,0,true],[0,-8,false],[12,8,false]]
    .map(([a,b,small]) => {
      const lot = geo.lot(city,a,b,small);
      return {i:a,j:b,small,lot:lot ?? null,parcels:lot ? geo.parcels(lot) : []};
    });
  return {i,j,city,lots,harbour:geo.harbour(city) ?? null};
});
const lanes = [[0,-7168,6500],[15360,8704,11000],[250000,-115200,11000]]
  .map(([x,z,r]) => ({x,z,r,value:geo.lanes(x,z,r)}));
const sites = [[0,0],[-2,0],[2,-1],[-2,-1],[1,-1],[0,3],[3,1],[41,-19],[-7,6]]
  .map(([i,j])=>({i,j,value:geo.site(i,j) ?? null}));
const layers = ['rivers','roads'].map(layer => {
  const x=0,z=-7168,r=17000;
  const paths=geo[layer].within(x,z,r);
  const path=paths[0];
  const s=path.length*.38;
  const at=geo.at(path,s);
  const near=geo[layer].near(at.x,at.z);
  return {layer,x,z,r,ids:paths.map(p=>p.id),s,at,near,deck:geo.roadDeck(near,at.y-8),
    shape:geo[layer].shape(at.x,at.z,at.y+100),
    stops:layer==='roads' ? geo.restStop(path,2) : []};
});

const seed = 3517;
const workerGeo = makeGeography(seed);
const requests = [
  {kind:'terrain',x:0,z:-7168,level:4,quality:0},
  {kind:'terrain',x:15360,z:8704,level:4,quality:1},
  {kind:'terrain',x:-15360,z:-22016,level:2,quality:0},
  {kind:'terrain',x:250000,z:-115200,level:5,quality:1},
  {kind:'trees',x:-12800,z:4096,level:0,quality:0},
  {kind:'trees',x:250000,z:-115200,level:0,quality:1},
  {kind:'places',x:0,z:-7168,level:0,quality:0},
  {kind:'places',x:250000,z:-115200,level:0,quality:1},
  {kind:'city',i:0,j:0,level:0,quality:0},
  {kind:'city',i:0,j:0,level:2,quality:1},
  {kind:'city',i:1,j:-1,level:1,quality:1},
  {kind:'city',i:5,j:-2,level:2,quality:0},
];
fs.mkdirSync(output,{recursive:true});
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const chunks=requests.map((job,n)=>{
  const t=job.kind==='city' ? geo.city(job.i,job.j) : job;
  const request={...job,x:t.x,z:t.z,seed,raw:true};
  const start=performance.now();
  const {data,index}=buildLandscape(workerGeo,request);
  const ms=performance.now()-start;
  const buffer=Buffer.from(data.buffer);
  const indices=Buffer.from(Int32Array.from(index).buffer);
  const file='chunk_'+n+'.f32.gz';
  fs.writeFileSync(path.join(output,file),gzipSync(buffer,{level:9}));
  console.log(job.kind,job.level,job.quality,request.x,request.z,data.length/9,index.length,ms.toFixed(2)+' ms');
  return {request,file,vertices:data.length/9,indices:index.length,dataHash:sha(buffer),indexHash:sha(indices),ms};
});
const functions = [
  {args:[1.5,-2.75,350],hash32:geo.hash(1.5,-2.75,350)*2**32,noise:geo.noise(1.5,-2.75,128,350)},
  {args:[250000,-115200,-950],hash32:geo.hash(250000,-115200,-950)*2**32,noise:geo.noise(250000,-115200,128,-950)},
];
const harbourCity=geo.city(0,0);
const quay=geo.contact(harbourCity.x-900,harbourCity.z+3910);
fs.writeFileSync(path.join(output,'world.json'),JSON.stringify({
  points,cities,lanes,sites,layers,chunks,airport:geo.airport,quay,functions,
}));
