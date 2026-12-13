// Run with node tests-v4.cjs. Reuse the V3 fake browser and all shared checks.
// Substitute only its old three-clip, finite-counter test with V4 coverage.
const fs=require('node:fs'),assert=require('node:assert/strict');
process.chdir(__dirname);
const shared=fs.readFileSync('tests-v3.cjs','utf8');
const a=shared.indexOf("action('reset');key('Digit2');key('KeyT');assert.equal(training.mode,1)");
const b=shared.indexOf("if(typeof buildStandby",a);
assert(a>=0&&b>a,'V3 tests changed, review the shared harness');
const driver=shared.slice(0,a)+
 "checkStores({key,release,tap,aim,noop,assert});\n "+shared.slice(b);
const html=fs.readFileSync('v4.html','utf8');
const base=fs.readFileSync('v3.html','utf8');
const physics=page=>page.slice(page.indexOf('function simulate(dt)'),page.indexOf("const ui=document"));
assert(physics(base).length>1000);
assert.equal(physics(base),physics(html));
assert(!html.includes('v4-weapons.js')&&!html.includes('v3-training.js'));
new Function('require','__dirname','checkStores','page',
 driver.replace(/const html=fs.readFileSync\(process.argv.*;/,'const html=page;'))(require,__dirname,checkStores,html);

function checkStores({key,release,tap,aim,noop,assert}){
 const {model,fx,pool}=stores;
 const tick=dt=>{advanceClock(dt);render3d(s,dt)};
 const trigger=()=>{key('KeyY');release('KeyY')};
 const press=code=>{key(code);release(code)};
 action('reset');action('quick');advanceClock(11);viewPreset(3);render3d(s,1);
 press('KeyI');render3d(s,.05);assert.deepEqual(s.pages,[1,0,10]);
 for(let i=0;i<3;i++){
  tap(i,'page:'+i+':10');
  for(let id=1;id<=6;id++){tap(i,'store:'+id);assert.equal(stores.mode,id)}
  tap(i,'store:0');assert.equal(stores.mode,0)
 }
 for(const k of ['stores','training','preview']){
  const button=clickable.find(o=>o.userData.k===k),e=aim(button);
  assert.equal(pick3D(e.clientX,e.clientY).k,k);ui.onpointerdown(e);ui.onpointerup(e)
 }
 assert.equal(stores.mode,1);assert(!stores.active);
 tick(.05);assert(stores.cover>0&&stores.cover<1);
 tick(.06);assert(stores.active);assert.equal(stores.cover,1);
 tick(.58);assert.equal(stores.cover,0);assert(!stores.active);
 focusDisplay(2);render3d(s,1);tap(2,'store:4');tap(2,'flares');
 assert(stores.active);assert.equal(stores.mode,4);assert(stores.flareWait>0);
 closeFocus();
 console.log('PASS 3 STORES panels, station touch, STR / SEL / ACT and flight code identity');
 action('reset');viewPreset(1);render3d(s,1);
 assert.equal(glassFlag.parent,bow);assert.equal(glassFlag.material.map,flagTexture);
 const posFlag=glassFlag.geometry.attributes.position,uvFlag=glassFlag.geometry.attributes.uv;
 const glass=bow.children.find(o=>o.material===plexi);
 const flagCenter=()=>new T.Box3().setFromObject(glassFlag).getCenter(vec());
 const openFlag=flagCenter();
 assert(posFlag.count>6);
 action('open');tick(3.5);assert.equal(s.canopy,0);
 assert(flagCenter().distanceTo(openFlag)>.2);
 const flagNormal=vec(.76,-.22,.61).normalize().negate();
 let area=0;
 for(let i=0;i<posFlag.count;i++){
  const v=glassFlag.localToWorld(vec().fromBufferAttribute(posFlag,i));
  const hit=new T.Raycaster(v,flagNormal).intersectObject(glass)[0];
  assert(hit&&Math.abs(hit.distance-.00065)<.00001,'sticker sits on the glazing');
  if(i%3===0){
   const a=new T.Vector2().fromBufferAttribute(uvFlag,i);
   const b=new T.Vector2().fromBufferAttribute(uvFlag,i+1);
   const c=new T.Vector2().fromBufferAttribute(uvFlag,i+2);
   area+=Math.abs(b.sub(a).cross(c.sub(a)))/2
  }
 }
 assert(Math.abs(area-1)<.00001,'complete flag texture');
 console.log('PASS conforming flag decal, UV area and canopy travel');
 action('reset');key('Digit6',true);tick(.02);assert.equal(view,14);
 assert.equal(model.mounts.length,9);
 assert.deepEqual(model.mounts.filter(m=>Math.abs(m.at.x)>2).map(m=>m.id),[2,6,3,2,6,3]);
 assert.equal(model.mounts.filter(m=>m.id===1).length,1);
 assert.equal(model.doors.length,2);assert(!model.carriage.visible);
 const ray=new T.Raycaster(aircraft.localToWorld(vec(.4,-2,-1.34)),axisY.clone().applyQuaternion(aircraft.quaternion));
 const belly=body.children.find(o=>o.material===bellyPaint);
 const hit=()=>ray.intersectObjects(model.doors,true);
 assert.equal(ray.intersectObject(belly).length,0);assert(hit().length>0);
 // Check each tooth tip on both sides of the closed seam in aircraft space.
 for(let j=0;j<5;j++)for(const [phase,sign] of [[.25,1],[.75,-1]]){
  const z=-1.34-.95+(j+phase)*.38;
  for(const side of [-1,1]){
   const start=aircraft.localToWorld(vec(sign*.091+side*.033,-1.5,z));
   const cuts=new T.Raycaster(start,ray.ray.direction).intersectObjects(model.doors,true);
   assert(cuts.length&&cuts.every(hit=>hit.object.parent===model.doors[side<0?0:1]),'matching tooth')
  }
 }
 console.log('PASS 10 alternating edge cuts and closed panel clearance');
 press('KeyU');tick(.21);
 assert(stores.open>0&&stores.open<1);
 assert.equal(model.doors[0].rotation.z,-model.doors[1].rotation.z);
 tick(.32);assert.equal(stores.open,1);assert(!hit().length);
 const gearState=undercarriage.map(g=>g.arm.rotation.x);
 for(let i=4;i<6;i++){
  const mesh=model.batches[i],m=new T.Matrix4();mesh.getMatrixAt(0,m);
  assert.equal(mesh.count,1);
  const p=mesh.geometry.attributes.position;
  for(let j=0;j<p.count;j++){
   const q=vec().fromBufferAttribute(p,j).applyMatrix4(m).project(camera);
   assert(Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))<1,'bay camera framing')
  }
 }
 press('KeyU');tick(.56);assert.equal(stores.open,0);assert(hit().length);
 assert.deepEqual(gearState,undercarriage.map(g=>g.arm.rotation.x));
 key('KeyT',true);assert.equal(stores.mode,6);key('KeyT',true);assert.equal(stores.mode,5);
 trigger();tick(.2);assert(!stores.active);tick(.31);assert(stores.active);
 press('KeyU');tick(1.5);assert.equal(stores.open,0);
 console.log('PASS open well, gear isolation, mirrored hinges, camera, queued NOVA and closing');
 for(const cam of [1,5]){
  action('reset');viewPreset(cam);
  for(let id=1;id<=6;id++){
   press('KeyT');tick(.55);assert.equal(stores.mode,id);
   const d=stores.current;
   trigger();tick(id===1?.1:id===3?.103:id===6?.15:.016);
   assert(stores.active&&stores.shake>0);
   if(id!==4)assert(fx.light.intensity>0);
   assert.equal(model.root.visible,!!s.cam);
   const heat=d.heat,count=pool.filter(e=>e.active).length;
   trigger();assert.equal(d.heat,heat);assert.equal(pool.filter(e=>e.active).length,count);
   assert(heat>0&&d.readyAt>s.time);assert.equal(fx.glow.points.visible,id!==4);
   if([2,3,6].includes(id))assert(fx.mist.points.visible);
   if(id===5){tick(.5);assert(fx.glow.points.geometry.drawRange.count>16)}
   tick(d.life+1);assert(!stores.active&&!fx.glow.points.visible&&!fx.mist.points.visible&&!fx.beams.visible);
   assert.equal(fx.light.intensity,s.cam?.54*stores.open:0);assert.equal(stores.shake,0);
   if(s.cam)assert.equal(model.batches[id].count,id===1?0:d.internal?1:2)
  }
  press('KeyT');assert.equal(stores.mode,0)
 }
 console.log('PASS 6 unique clips inside and outside, heat, cooldown, renewal, flash and expiry');
 action('reset');key('Digit5',true);tick(.01);assert.equal(view,15);
 press('KeyT');trigger();tick(.041);assert(model.shutter.rotation.x>0&&model.shutter.rotation.x<.34);
 tick(.07);assert.equal(model.shutter.rotation.x,.34);assert(stores.active);
 assert.equal(model.batches[1].count,1);assert.equal(stores.open,0);
 tick(.61);assert.equal(model.shutter.rotation.x,0);assert.equal(model.batches[1].count,0);
 trigger();press('KeyT');tick(.21);assert(!stores.active);
 action('reset');viewPreset(5);stores.select(4);tick(.6);
 s.orientation.setFromAxisAngle(vec(0,0,1),1.2);s.velocity.set(0,0,-74);
 trigger();const drop=pool.find(e=>e.active);assert.equal(drop.def.id,4);
 const mat=new T.Matrix4(),pos=vec();
 for(const t of [.12,.55,1.25]){
  s.time=drop.start+t;stores.update();model.batches[4].getMatrixAt(model.batches[4].count-1,mat);pos.setFromMatrixPosition(mat);
  assert(pos.y<drop.origin.y-t);assert(Math.abs(pos.x-drop.origin.x)<.001);
  assert(Math.abs(pos.z-drop.origin.z+74*t)<.001);
  assert(!fx.mist.points.visible&&!fx.glow.points.visible)
 }
 action('reset');viewPreset(5);press('KeyT');key('KeyF',true);release('KeyF');
 tick(.32);assert(!s.clean&&stores.mode===1&&stores.flareWait>0);
 assert(fx.glow.points.geometry.drawRange.count>=6*3&&fx.mist.points.visible);
 assert.equal(fx.beams.count,6*5);
 key('KeyF',true);assert.equal(pool.filter(e=>e.active).length,1);
 tick(2.85);assert(!stores.active&&!stores.flareWait&&!fx.mist.points.visible);
 press('KeyF');assert(s.clean);press('KeyF');
 console.log('PASS shutter, tap retention, cancel, world-down release, flare shortcut, cooldown and expiry');
 action('reset');viewPreset(5);press('KeyT');key('KeyY');
 for(let i=0;i<14;i++)tick(.11);
 release('KeyY');assert(stores.current.hot);
 tick(3);assert(!stores.current.hot);
 for(const code of ['F1','Escape']){
  press(code);trigger();render3d(s,0);assert(!stores.active);press(code)
 }
 key('Tab');trigger();release('Tab');assert(!stores.active);
 const ref=model.batches.slice(1).map(o=>[o.geometry.uuid,o.material.uuid]);
 const refs=[...pool],emitted=[];
 for(let quality=0;quality<3;quality++){
  s.quality=quality;resize();stores.select(2);trigger();tick(.21);
  emitted.push(fx.mist.points.geometry.drawRange.count);tick(4)
 }
 assert(emitted[0]<emitted[1]&&emitted[1]<emitted[2]);
 let uses=0;
 for(let i=0;i<2400;i++){
  if(i%20===0)stores.cycle();
  if(i%3===0)stores.activate();
  if(i%10===0)stores.flares();
  s.time+=1/30;stores.update();
  uses+=pool.filter(e=>e.active&&Math.abs(e.start-s.time)<.04).length;
  for(const b of model.batches.slice(1))assert(b.count<=b.instanceMatrix.count);
  assert(fx.beams.count<=fx.beams.instanceMatrix.count);
  assert(pool.some(e=>!e.active))
 }
 assert(uses>60);assert(refs.every((e,i)=>e===pool[i]));
 assert.deepEqual(ref,model.batches.slice(1).map(o=>[o.geometry.uuid,o.material.uuid]));
 action('reset');assert(!stores.active&&!stores.open&&!fx.light.intensity);
 console.log('PASS repeat, thermal lock, pause, inspection, 2400 frames, stable pools and LOW/MED/HIGH');
 // Capture generated PCM and filter changes without a physical audio device.
 const clips=[],gain=[],frequency=[];
 const param=list=>({setTargetAtTime:v=>list.push(v)});
 const ac={sampleRate:24000,currentTime:0,
  createGain:()=>({gain:param(gain),connect:noop}),
  createBiquadFilter:()=>({frequency:param(frequency),Q:{},connect:noop}),
  createBuffer:(channels,n)=>{const pcm=new Float32Array(n);return {getChannelData:()=>pcm}},
  createBufferSource:()=>({connect:noop,stop:noop,disconnect:noop,start(){clips.push(this.buffer.getChannelData(0))}})};
 audio={ac,master:{}};
 const snd=storesAudio();
 for(let i=1;i<=7;i++)snd.play(i);
 assert.equal(new Set(clips).size,7);
 for(const clip of clips)assert(clip.every(Number.isFinite)&&clip.some(x=>Math.abs(x)>.08));
 viewPreset(5);snd.update();assert(gain[1]>gain[0]&&frequency[1]>frequency[0]);
 s.vol=false;snd.play(1);assert.equal(clips.length,7);
 snd.reset();audio=undefined;s.vol=true;action('reset');
 console.log('PASS seven distinct PCM buffers, cockpit filter, exterior volume and mute')
}
