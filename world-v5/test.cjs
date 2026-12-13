// Run the real preview page in the project's existing offline Three.js harness.
const assert=require('node:assert/strict'), fs=require('node:fs');
process.chdir(__dirname+'/..');
const geo=require('./geography.js')(),generate=require('./generator.js');
for(let i=-12;i<12;i++)for(let j=-12;j<12;j++){
  const t=geo.city(i,j),other=geo.city(i+1,j);
  const d=Math.hypot(t.x-other.x,t.z-other.z);
  assert(d>=30000&&d<=80000);
  assert.equal(geo.height(t.x+2370,t.z),12);
  assert(geo.contact(t.x,t.z+768).pad);
}
for(const [x,z] of [[0,0],[280,-2350],[-1600,-1350],[1820,780],[-570,2300]])assert(geo.height(x,z)<0);
const job={kind:'terrain',x:10240000,z:-8000512,level:5,quality:1};
const geom=generate(geo,job);
assert.deepEqual(geom,generate(geo,job));
assert(geom.data.every(Number.isFinite));
assert(geom.index.every(i=>i*9<geom.data.length));
assert.equal(geo.contact(0,-6400).y,198);
assert.equal(geo.contact(2370,-7100).landable,true);
console.log('PASS city spacing, carrier water, roofs, runway, deterministic far mesh');

// Rivers run downhill to the sea. Roads join both cities within the grade limit and clear the water.
const network=geo.roads.within(0,-7168,60000),streams=geo.rivers.within(0,-7168,60000);
assert(network.length>12&&streams.length>6);
for(const p of streams){
  assert(p.y.every((y,k)=>!k||y<=p.y[k-1]));
  assert.equal(p.y.at(-1),0);
}
let deep,tower,flat;
for(const p of network){
  const [i,j,n]=p.id.split('/').map(Number),a=geo.city(i,j),b=geo.city(i+(n?0:1),j+n);
  assert(Math.hypot(p.x[0]-a.x,p.z[0]-a.z)<3200&&Math.hypot(p.x.at(-1)-b.x,p.z.at(-1)-b.z)<3200);
  for(let k=1;k<p.x.length;k++){
    assert(Math.abs(p.y[k]-p.y[k-1])<=.07*(p.s[k]-p.s[k-1])+.01,'grade '+p.id);
    const r=geo.rivers.near(p.x[k],p.z[k]);
    if(r&&r.d<r.w&&Math.min(p.s[k],p.length-p.s[k])>2000)assert(Math.abs(p.y[k]-r.y)>15,'river clearance '+p.id);
  }
  for(const v of p.spans)for(let s=v.from;s<v.to;s+=v.bay){tower||=geo.at(p,s);deep||=geo.at(p,s+v.bay/2)}
  if(p.id==='0/0/0')for(let s=3000;s<p.length&&!flat;s+=100){
    const c=geo.at(p,s);
    if(p.fill[c.k]&&p.cut[c.k]&&Math.abs(c.y-geo.surface(c.x,c.z))<1)flat=c;
  }
}
assert(deep&&tower&&flat);
assert(geo.contact(deep.x,deep.z).landable);
assert.equal(geo.contact(deep.x,deep.z,deep.y-12).reason,'Sea impact');
const leg=geo.contact(tower.x-tower.dz*17,tower.z+tower.dx*17,20);
assert.equal(leg.reason,'Bridge tower impact');assert(leg.y>tower.y+80);
assert.equal(geo.contact(flat.x,flat.z).name,'Otoyol');
// The order in which regions are visited must not change the ground.
const other=require('./geography.js')();
const points=Array.from({length:4000},(_,k)=>[(geo.hash(k,1)-.5)*150000,(geo.hash(k,2)-.5)*150000]);
const forward=points.map(([x,z])=>geo.height(x,z)),reverse=points.toReversed().map(([x,z])=>other.height(x,z));
assert.deepEqual(forward,reverse.reverse());
const kinds=new Map();
for(let i=-12;i<12;i++)for(let j=-12;j<12;j++){const v=geo.site(i,j);if(v)kinds.set(v.kind,v)}
assert.deepEqual([...kinds.keys()].sort(),['castle','factory','farm','lighthouse','mast','solar','temple','village','wind']);
for(const v of kinds.values()){
  const b=v.solids.find(b=>b.h>3);
  assert.equal(geo.contact(b.x,b.z).reason,'Building impact',v.kind);
}
for(const kind of ['trees','places']){
  const m=generate(geo,{kind,x:0,z:-9216,level:0,quality:1});
  assert(m.index.length>1000&&m.data.every(Number.isFinite)&&m.index.every(i=>i*9<m.data.length));
}
assert(geo.snowline(0,-7168-49152)<0&&geo.snowline(0,-7168)>700);
console.log('PASS rivers, roads, bridges, tunnels, places, snow, visit order');
global.Worker=class {
  constructor(){
    const self={postMessage:data=>{global.waitingV5=false;this.onmessage({data})}};
    require('node:vm').runInNewContext(global.atlasWorkerSource,{self,importScripts(){}});
    this.worker=self;
  }
  postMessage(request){
    global.waitingV5=true;
    setImmediate(()=>this.worker.onmessage({data:request}));
  }
};
const html=fs.readFileSync('world-v5/preview.html','utf8');
const driver=fs.readFileSync('tests-v3.cjs','utf8')
  .replace("process.chdir(__dirname);","")
  .replace(/const html=fs.readFileSync\(process.argv.*;/,'const html=page;')
  .replace("global.location={protocol:'http:'};","global.location={protocol:'http:',search:'?start='+process.argv[2]};")
  .replace("setImmediate(async()=>{",`
    if(process.argv[2]){
      const preset=process.argv[2];
      assert(s.engine&&s.cam&&!s.ground);
      const alt=s.y;
      advanceClock(preset==='roof'?7:21);
      assert(!s.crash,s.crash);
      assert(Math.abs(alt-s.y)<85, 'altitude drift '+(s.y-alt));
      render3d(s,.016);
      console.log('PASS',preset,s.x,s.y,s.z,s.v);
    }

    const testLanding=(x,z,y,reason)=>{
      action('reset');action('quick');advanceClock(11);
      Object.assign(s,{x,z,y:y+.07,ground:false,airTime:2,windOn:false,brake:false});
      s.velocity.set(0,-1,0);advanceClock(.18);
      if(reason)assert.equal(s.crash,reason);
      else {assert(!s.crash);assert(s.ground);assert.equal(s.landings,1);assert.equal(s.floor,y)}
    };
    testLanding(0,-6400,198);
    testLanding(2370,-7100,12.6);
    const strip=worldAtlasV5.contact(FLAT_X,FLAT_Z);
    testLanding(FLAT_X,FLAT_Z,strip.y);
    testLanding(32,-6400,198,'Building impact');
    testLanding(1800,-5400,worldAtlasV5.contact(1800,-5400).y,'Terrain impact');
    action('reset');console.log('PASS roof, airport and motorway touchdowns, building and terrain impacts');
    setImmediate(async()=>{
      if(process.env.LONG_FLIGHT){
        let disposed=0,first,peak=0;
        const steps=[0,1,5,10,20,50,80,130,200,0];
        for(const i of steps){
          s.x=i*49152;s.y=i?10400:900;s.z=-7168;
          s.velocity.set(500,0,0);
          render3d(s,.016);
          while(global.waitingV5)await new Promise(resolve=>setImmediate(resolve));
          const meshes=[];
          scene.traverse(o=>{
            if(!o.geometry?.attributes.detail)return;
            meshes.push(o);
            if(!o.userData.checked){
              o.userData.checked=true;
              o.geometry.addEventListener('dispose',()=>disposed++);
            }
          });
          assert(meshes.length>1&&meshes.length<=27);
          peak=Math.max(peak,meshes.length);
          if(!i){
            const city=meshes.find(o=>o.position.x===0&&o.position.z===-7168&&
              o.geometry.attributes.detail.getZ(0)===7);
            const data=city.geometry.attributes.position.data.array;
            if(!first)first=data.slice();else assert.deepEqual(first,data);
          }
          assert(scene.position.length()===0);
        }
        assert(disposed>25);
        console.log('PASS 9830 km sampled route, peak patches',peak,'disposed',disposed,'identical home district');
        action('reset');
      }`);
new Function('require','page','FLAT_X','FLAT_Z',driver)(require,html,flat.x,flat.z);
