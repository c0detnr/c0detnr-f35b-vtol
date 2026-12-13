// Exercise the fully bundled file in the existing Three.js harness.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
process.chdir(__dirname);
const page=fs.readFileSync('v6.html','utf8');
assert(!/<script\s+src=/i.test(page));
for(const file of ['v4-stores-model.js','v4-stores-fx.js','v4-stores.js','v4-stores-panel.js'])
 assert(page.includes(fs.readFileSync(file,'utf8')),file+' missing from bundle');
global.Worker=class {
 constructor(){
  const self={postMessage:data=>this.onmessage({data})};
  vm.runInNewContext(global.atlasWorkerSource,{self,importScripts(){}});
  this.worker=self
 }
 postMessage(request){setImmediate(()=>this.worker.onmessage({data:request}))}
};
const shared=fs.readFileSync('tests-v3.cjs','utf8');
const from=shared.indexOf("action('reset');key('Digit2');key('KeyT');assert.equal(training.mode,1)");
const to=shared.indexOf('if(typeof buildStandby',from);
assert(from>0&&to>from);
const driver=(shared.slice(0,from)+"action('reset');\n"+shared.slice(to))
 .replace(/const html=fs.readFileSync\(process.argv.*;/,'const html=page;')
 .replace("global.location={protocol:'http:'};","global.location={protocol:'http:',search:process.argv[2]||''};")
 .replace('setImmediate(async()=>{','setImmediate(async()=>{checkV6(assert);');
new Function('require','__dirname','page','checkV6',driver)(require,__dirname,page,checkV6);
function checkV6(assert){
 assert(s.cam&&s.engine&&!s.ground&&worldAtlasV5.freeFuel&&view===5);
 render3d(s,.016);draw();
 assert(Math.abs(s.v-190)<.01&&s.y>130);
 assert(s.miniNav);action('miniNav');assert(!s.miniNav);action('miniNav');
 assert(plume.visible);
 advanceClock(.033);render3d(s,.033);
 const strips=scene.children.filter(o=>o.geometry?.attributes.density);
 assert.equal(strips.length,2);
 assert(strips.every(o=>o.visible&&o.geometry.drawRange.count>=6));
 const fuel=s.fuel;
 advanceClock(21);render3d(s,.02);draw();assert(!s.crash,s.crash);assert.equal(s.fuel,fuel);
 action('stores');render3d(s,1);assert.equal(s.pages[2],10);viewPreset(3);render3d(s,1);draw();
 console.log('PASS V6 road start, free fuel, NAV and STORES');
 assert(zones[2].some(z=>z.k==='store:1'));
 viewPreset(5);Object.assign(s,{y:3000,holdAlt:3000,windOn:false,gear:0,thrust:1,power:1});
 s.orientation.identity();s.velocity.set(0,0,-351);advanceClock(.05);render3d(s,.05);
 assert(s.mach>1&&vapour.cone.visible&&camera.fov>52);
 const crossed=s.sonicAt;
 advanceClock(1);render3d(s,1);assert(!vapour.cone.visible);assert.equal(s.sonicAt,crossed);
 s.speedFov=false;render3d(s,1);assert.equal(camera.fov,47);
 s.speedFov=true;viewPreset(1);s.motion=false;s.headG=4;render3d(s,1);
 assert(Math.abs(head.position.y)<.0001);s.motion=true;render3d(s,1);assert(head.position.y<-.015);
 viewPreset(3);render3d(s,1);assert(Math.abs(head.position.y)<.0001);
 console.log('PASS heat refraction, two wing trails, single Mach pulse, speed FOV and steady panels');
 const params={},clips=[];
 const mix=Object.assign(Object.create(Soundscape.prototype),{
  ac:{currentTime:1},playing:true,level:s.volume,muted:false,prev:{},nextWarn:999,
  exterior:{frequency:{setTargetAtTime(f){params.cutoff=f}}},
  engineBus:{pan:{setTargetAtTime(){}}},exhaustPoint:vec(),exhaustAxis:vec(),ear:vec(),
  layer(k,hz,gain){assert(Number.isFinite(hz+gain)&&gain>=0);params[k]=[hz,gain]},
  tap(...clip){clips.push(clip)}
 });
 const tick=()=>{mix.ac.currentTime+=.05;mix.tick(true)};
 s.canopy=0;s.v=50;s.thrust=.1;tick();
 const quiet=params.wind[1],sealed=params.cutoff,low=params.whine[0];
 s.v=315;s.thrust=.9;tick();assert(params.wind[1]>quiet*4&&params.whine[0]>low);
 s.canopy=.45;tick();assert(params.cutoff>sealed*3&&params.canopy[1]>0);
 for(const k of ['canopy','door','gear']){
  s[k]=.4;tick();const n=clips.length;s[k]=1;tick();assert(clips.length>n,k);
  const end=clips.length;tick();assert.equal(clips.length,end)
 }
 console.log('PASS turbine pitch, wind level, canopy filter, hatch and landing sound events');
 action('reset');
}
