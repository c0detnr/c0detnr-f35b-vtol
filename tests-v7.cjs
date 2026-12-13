// Exercise the fully bundled file in the existing Three.js harness.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
process.chdir(__dirname);
const page=fs.readFileSync('v7.html','utf8');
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
 .replace('setImmediate(async()=>{','setImmediate(async()=>{checkV7(assert);');
new Function('require','__dirname','page','checkV7',driver)(require,__dirname,page,checkV7);
function checkV7(assert){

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
 console.log('PASS V7 road start, free fuel, NAV and STORES');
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
 checkFord(assert);
 action('reset');worldAtlasV5.start(s);checkCamera(assert);
 action('reset');
}
function checkFord(assert){
 for(const p of ['Flat','Soft','Glass','Fine','FineLamp','Deck','Signs'])
  ford.parts[p].traverse(o=>o.isMesh&&assert(o.geometry.attributes.position.array.every(Number.isFinite),p));
 assert(ford.parts.Deck.children[0].material.map,'painted deck');
 // The deck has to face up, or the browser culls it.
 scene.updateMatrixWorld();
 const down=new T.Raycaster(vec(5,60,30),vec(0,-1,0)).intersectObject(ford.root,true)[0];
 assert.equal(down.object.parent.name,'Deck');assert(Math.abs(down.point.y-deck)<.001);
 // Outline: bow, angled deck, island side and the cut-outs around them.
 for(const [x,z] of [[0,84],[0,-160],[-38,-40],[33,0],[0,160]])assert.equal(surface(x,z),0,x+','+z);
 for(const [x,z] of [[0,-170],[-30,-100],[28,-100],[0,170],[-30,150],[40,0]])assert.equal(surface(x,z),-1,x+','+z);
 assert.equal(surface(...ships[1]),1);
 for(const [x,z] of fordParked){
  assert(ford.on(x,z));assert.equal(ford.hit(x,z,0),'Parking area collision');assert(!ford.hit(x,z,9))
 }
 // Both corridors stay clear of everything that ends a flight.
 for(let z=160;z>-166;z-=2)assert(!ford.hit(0,z,0),'axial '+z);
 for(let d=0;d<235;d+=2)assert(!ford.hit(...ford.track(d),0),'angled '+d);
 const crashAt=(x,z,h)=>{action('reset');Object.assign(s,{x,z,y:deck+h,ground:false,airTime:2});s.velocity.set(0,0,-1);simulate(1/120);return s.crash};
 assert.equal(crashAt(25,88,12),'Tower impact');assert.equal(crashAt(25,88,40),'Tower impact');
 assert.equal(crashAt(26,20,1),'Parking area collision');assert(!crashAt(0,0,12));
 const fly=seconds=>{for(let i=0;i<seconds*120;i++)simulate(1/120)};
 // Arrive over the ramp along the angled deck.
 action('reset');action('quick');fly(11);action('brake');
 const [x,z]=ford.track(0),[a,b]=ford.track(-8),l=Math.hypot(x-a,z-b),ux=(x-a)/l,uz=(z-b)/l;
 Object.assign(s,{x:a,z:b,y:deck+5.6,ground:false,power:.14,thrust:.14,stickY:-.077});
 s.velocity.set(45*ux,-2,45*uz);
 s.orientation.setFromEuler(new T.Euler(.109,Math.atan2(-ux,-uz),0,'YXZ'));fly(8);
 assert(!s.crash&&s.ground&&s.landings===1&&s.v<.1&&surface(s.x,s.z)===0,s.crash||'angled landing');
 // Full-length roll from the start position over the bow.
 action('reset');action('quick');fly(11);action('brake');keys.KeyW=true;fly(9);keys.KeyW=false;
 assert(!s.crash&&!s.ground&&s.z< -167&&s.y>deck,s.crash||'bow takeoff');
 weather.command('NIGHT');weather.tick(0);ford.update();
 assert(ford.parts.Glass.children[0].material.emissiveIntensity>0);
 camera.position.set(0,deck,5000);ford.update();assert(ford.root.visible&&!ford.parts.Fine.visible&&!ford.jets.visible);
 camera.position.set(0,deck,60);ford.update();assert(ford.parts.Fine.visible&&ford.jets.visible);
 weather.command('AUTO');action('reset');
 console.log('PASS Ford outline, clear corridors, island and parking collisions, angled landing, bow takeoff, night and distance detail')
}
function checkCamera(assert){
 const initialPage=s.pages[2],original=renderer.render;
 const key=code=>window.onkeydown({code,preventDefault(){}});
 const frame=dt=>{advanceClock(dt);render3d(s,dt);draw()};
 const feed=screenPlane.children[2],material=feed.material.uniforms;
 let target=null,count=0,eye;
 renderer.getRenderTarget=()=>target;
 renderer.setRenderTarget=v=>{target=v};
 renderer.render=(root,cam)=>{
  if(target){
   assert.equal(root,scene);assert.equal(aircraft.visible,false);
   assert.notEqual(cam,camera);eye=cam;count++;
  }
  original(root,cam)
 };
 const savedMouse=s.mouse;s.mouse=true;ui.setPointerCapture=()=>{};
 key('F4');assert.equal(view,3);assert.equal(s.pages[2],11);
 frame(2.98);assert.equal(count,0);
 frame(.03);assert.equal(count,1);assert(feed.visible&&aircraft.visible&&!target);
 assert.equal(material.feed.value.image.width,512);
 frame(.015);assert.equal(count,1);
 action('page:0:11');frame(.06);assert.equal(count,2);assert(screenPlane.children[0].visible);
 action('page:0:1');
 const aim=k=>{
  const z=zones[2].find(x=>x.k==='eo:'+k);assert(z,k);
  const v=screenPlane.localToWorld(vec(((1024+z.x+z.w/2)/1536-.5)*.773,(.5-(z.y+z.h/2)/568)*.284,0)).project(head);
  return {clientX:(v.x+1)*W/2,clientY:(1-v.y)*H/2,button:0,pointerId:1,preventDefault(){}}
 };
 key('Tab');frame(.1);
 const pos=aim('pan');
 assert.equal(pick3D(pos.clientX,pos.clientY)?.k,'eo:pan');
 const before=eye.quaternion.clone(),fov=eye.fov;
 ui.onpointerdown(pos);ui.onpointermove({...pos,clientX:pos.clientX+110});ui.onpointerup();
 ui.onwheel({...pos,deltaY:-1});frame(.5);
 assert.equal(s.stickX,0);assert(eye.fov<fov&&eye.quaternion.angleTo(before)>.1);
 for(const m of [1,2,3,0]){
  ui.onpointerdown(aim('mode'));ui.onpointerup();frame(.06);
  assert.equal(material.mode.value,m)
 }
 ui.ondblclick(aim('pan'));window.onkeyup({code:'Tab'});frame(.11);
 assert(optics.full&&!feed.visible&&!flyingMouse());assert.equal(eye.aspect,W/H);
 const quality=s.quality;
 for(const [i,side] of [256,512,1024].entries()){
  s.quality=i;frame(.13);assert.equal(material.feed.value.image.width,side)
 }
 s.quality=quality;
 key('Home');frame(1);assert(Math.abs(eye.fov-47)<.01);
 key('Escape');frame(.12);assert(!optics.full&&!pause);
 viewPreset(5);const off=count;frame(.5);assert.equal(count,off);
 viewPreset(3);frame(.1);assert(count>off);
 key('F4');frame(.12);assert.equal(s.pages[2],initialPage);assert.equal(view,5);
 const hidden=count;frame(.2);assert.equal(count,hidden);
 key('F4');frame(3.04);
 const q=s.orientation.clone();
 s.orientation.setFromAxisAngle(vec(0,0,1),.62);s.heading=0;
 render3d(s,.2);const level=eye.quaternion.clone();
 assert(Math.abs(vec(1,0,0).applyQuaternion(level).y)<.001);
 action('eo:stab');render3d(s,.2);
 assert(eye.quaternion.angleTo(level)>.6);
 s.orientation.copy(q);
 action('eo:full');s.display=false;render3d(s,.1);
 assert(!feed.visible&&!optics.full);
 const powerOff=count;s.display=true;render3d(s,.1);frame(2.94);assert.equal(count,powerOff);
 frame(.1);assert(count>powerOff);
 key('F4');s.mouse=savedMouse;renderer.render=original;
 console.log('PASS EOTS boot, shared feed, throttle, UV drag, wheel, filters, full view, stabilization, F4 restore, power cycle');
}
