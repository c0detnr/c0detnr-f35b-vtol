// Run node tests-v89.cjs. Three.js in a mock canvas and audio environment.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
process.chdir(__dirname);
const page=fs.readFileSync('v89.html','utf8');
assert(!/<script\s+src=/i.test(page));
for(const id of ['v4-stores-model.js','v4-stores-fx.js','v4-stores.js','v4-stores-panel.js'])assert(page.includes('data-module="'+id+'"'));
global.Worker=class {
 constructor(){
  const self={postMessage:data=>this.onmessage({data})};
  vm.runInNewContext(global.atlasWorkerSource,{self,importScripts(){}});
  this.worker=self
 }
 postMessage(request){setImmediate(()=>this.worker.onmessage({data:request}))}
};
const noop=()=>{};
const pixels=(x,y,w,h)=>({data:new Uint8ClampedArray((w||x)*(h||y)*4)});
const ctxStub=new Proxy({
 createRadialGradient:()=>({addColorStop:noop}),createLinearGradient:()=>({addColorStop:noop}),
 getTransform:()=>({a:1,d:1,e:0,f:0}),getImageData:pixels,createImageData:pixels
},{get:(o,k)=>o[k]??noop});
global.window=global;
Object.assign(global,{innerWidth:1600,innerHeight:900,devicePixelRatio:1,requestAnimationFrame:noop,
 document:{createElement:()=>({getContext:()=>ctxStub}),querySelector:()=>({getContext:()=>ctxStub,style:{}})}});
ctxStub.measureText=t=>({width:t.length*12});
let decoders=0;
const create=document.createElement;
document.createElement=tag=>{
 if(tag!=='video')return create();
 decoders++;
 return {paused:true,readyState:3,currentTime:0,duration:100,videoWidth:320,videoHeight:180,
  play(){this.paused=false;return Promise.resolve()},pause(){this.paused=true},removeAttribute:noop,load:noop}
};
global.location={protocol:'http:',search:''};
global.fetch=async()=>({ok:true,json:async()=>['İzmir / Çeşme','B'].map((title,i)=>({title,url:'/radio/'+i+'.mp4'}))});
for(const [,attrs,inline] of page.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){
 const src=attrs.match(/src="([^"]+)"/)?.[1];
 const code=src?fs.readFileSync(src,'utf8'):inline;
 new vm.Script(code,{filename:src||attrs});
 vm.runInThisContext(code.replace(/const renderer=new T.WebGLRenderer.*;/,`const renderer={
  shadowMap:{},getRenderTarget(){return null},setRenderTarget(){},clear(){},clearDepth(){},capabilities:{getMaxAnisotropy:()=>8},
  info:{reset(){}},domElement:{width:1600,height:900},
  render:(root,camera)=>{root.updateMatrixWorld();camera.updateMatrixWorld()},setSize(){},setPixelRatio(){}};`),{filename:src||attrs})
}
function aim(o){
 const pos=o.getWorldPosition(vec()).project(head);
 return {clientX:(pos.x+1)*W/2,clientY:(1-pos.y)*H/2,button:0,pointerId:1}
}
setImmediate(async()=>{
 checkPulse();
 checkRates();
 checkEight();
 checkHealth();
 checkWorld84();
 checkMissions();
 checkRefuel();
 for(const result of verifySimulator())console.log('PASS',result);
 action('quick');advanceClock(11);viewPreset(3);render3d(s,1);
 ui.setPointerCapture=noop;
 function tap(i,k,f=.5){
  const z=zones[i].find(b=>b.k===k);assert(z,k);
  const p=screenPlane.localToWorld(vec(((512*i+z.x+z.w*f)/1536-.5)*.773,(.5-(z.y+z.h/2)/568)*.284,0)).project(head);
  const e={button:0,pointerId:1,clientX:(p.x+1)*W/2,clientY:(1-p.y)*H/2};
  assert.equal(pick3D(e.clientX,e.clientY)?.k,k);
  ui.onpointerdown(e);ui.onpointerup(e);render3d(s,.05)
 }
 for(let i=0;i<3;i++)tap(i,'page:'+i+':8');
 tap(0,'rd:play');assert(!radio.video.paused);assert.equal(decoders,1);
 tap(1,'rd:seek',.62);assert(Math.abs(radio.video.currentTime-62)<.01);
 for(let i=0;i<3;i++){
  tap(i,'rd:focus:'+i);render3d(s,1);assert.equal(focusedPane,i);
  const center=screenPlane.localToWorld(vec((i-1)*.773/3,0,0)).project(head);
  assert(Math.hypot(center.x,center.y)<.005,'RD display centered');
  for(const x of [-1,1])for(const y of [-1,1]){
   const corner=screenPlane.localToWorld(vec((i-1+x*.5)*.773/3,y*.142,0)).project(head);
   assert(Math.abs(corner.x)<1&&Math.abs(corner.y)<1,'RD controls fit viewport')
  }
  tap(i,'rd:volume',.65);tap(i,'rd:focus:'+i);render3d(s,1);
  assert.equal(focusedPane,-1);assert.equal(view,3)
 }
 run('pause');assert(radio.video.paused);run('pause');assert(!radio.video.paused);
 assert(Math.abs(radio.video.currentTime-62)<.01);
 tap(1,'rd:play');run('help');run('help');assert(radio.video.paused);
 tap(1,'rd:play');assert(!radio.video.paused);
 console.log('PASS three in-cockpit video close-ups, framing, game pause and manual pause');
 tap(2,'rd:next');assert.equal(radio.video.src,'/radio/1.mp4');
 radio.video.onended();assert.equal(radio.video.src,'/radio/0.mp4');
 tap(0,'rd:list');tap(2,'rd:track:1');tap(1,'rd:loop');assert(radio.video.loop);
 tap(0,'page:0:0');viewPreset(5);render3d(s,.1);assert(!radio.video.paused);
 tapMediaError();
 function tapMediaError(){
  viewPreset(3);render3d(s,.1);
  const labels=[];ctxStub.fillText=t=>labels.push(t);
  radio.video.onerror();render3d(s,.1);refreshDisplays();
  assert(labels.includes('UNSUPPORTED MEDIA'));
  radio.command('next');assert(!radio.video.paused);
  ctxStub.fillText=noop
 }
 console.log('PASS shared RD controls, seek, playlist, next and background playback (mock decoder)');
 for(let i=1;i<=4;i++){
  onkeydown({code:'Digit'+i,preventDefault:noop});render3d(s,.1);
  assert.equal(view,[0,1,5,11,12][i]);assert.equal(s.cam,i!==1);
  assert(camera.position.toArray().every(Number.isFinite))
 }
 onkeydown({code:'Digit3',shiftKey:true,preventDefault:noop});render3d(s,.1);
 assert.equal(view,3);
 const dial=aim(clickable.find(o=>o.userData.k==='brightness'));
 let capture=null;ui.setPointerCapture=id=>capture=id;
 ui.onpointerdown(dial);assert.equal(capture,1);assert.equal(drag,'brightness');
 ui.onpointermove({...dial,clientX:dial.clientX-90});render3d(s,.05);
 assert(Math.abs(s.brightness-.5)<.001);assert(screenMaterial.color.r<.3);
 assert(Math.abs(brightDial.rotation.z)<.001);
 ui.onpointermove({...dial,clientX:dial.clientX-90,clientY:dial.clientY-45});ui.onpointerup(dial);
 assert(Math.abs(s.brightness-.75)<.001);
 ui.onwheel({...dial,deltaY:1,preventDefault:noop});assert(Math.abs(s.brightness-.7)<.001);
 console.log('PASS four cameras, Shift preset, captured horizontal/vertical drag, wheel and screen brightness');
 for(const z of zones)assert(!z.some(b=>['SET','WX'].includes(b.label)));
 const initial=weather.hour;
 for(let i=0;i<90*60;i++)weather.tick(1/60);
 assert(Math.abs(weather.hour-initial)<1e-8);
 desk.handle('wx-NIGHT');weather.tick(15);assert.equal(weather.dark,1);
 assert(Math.abs(weather.hour-initial)<1e-8);
 desk.handle('wx-RAIN');weather.tick(2);render3d(s,.05);assert(weather.wet>.49);
 const drops=scene.children.find(o=>o.renderOrder===13);
 assert(drops.visible);
 desk.handle('wx-AUTO');weather.tick(3.75);assert(Math.abs(weather.hour-initial-1)<1e-8);
 desk.handle('wx-RAIN');weather.tick(3);assert.equal(weather.wet,0);
 weather.command('NIGHT');weather.tick(0);viewPreset(7);s.power=1;render3d(s,.01);
 assert.equal(burn,0,'No flame before spool');
 advanceClock(2.5);render3d(s,1);
 const jet=nozzle.children.at(-1);
 for(const z of [0,6.65]){
  const tip=jet.localToWorld(vec(0,0,z)).project(camera);
  assert(Math.abs(tip.x)<.97&&Math.abs(tip.y)<.97&&tip.z<1,'Full flame fits camera 7')
 }
 const levels={};
 const set={setTargetAtTime(v){assert(Number.isFinite(v))}};
 const mixer=Object.assign(Object.create(Soundscape.prototype),{
  ac:{currentTime:10},playing:true,level:s.volume,muted:false,prev:{},nextUpdate:0,nextWarn:1000,
  exhaustPoint:vec(),exhaustAxis:vec(),ear:vec(),engineBus:{pan:set},exterior:{frequency:set},
  layer(k,hz,value){assert(Number.isFinite(hz+value));levels[k]=value},tap:noop
 });
 mixer.tick(true);assert(levels.crackle>0&&levels.jet>0);
 const outside=levels.jet;
 viewPreset(1);render3d(s,.1);mixer.ac.currentTime++;mixer.tick(true);
 assert(levels.jet<outside&&!jet.visible);
 viewPreset(7);render3d(s,.1);
 action('idle');advanceClock(.6);render3d(s,1);assert(burn<.005);
 mixer.ac.currentTime++;mixer.tick(true);assert(levels.crackle<.001);
 action('full');advanceClock(2.5);render3d(s,1);
 console.log('PASS motor camera framing, thrust spool, afterburner fade, cabin attenuation and exhaust mix');
 assert(burn>.99&&nozzle.children.at(-1).visible&&!drops.visible);
 s.engine=false;render3d(s,.01);assert.equal(burn,0);assert(!nozzle.children.at(-1).visible);
 const beforePause=weather.hour;pause=true;frame(last+2500);assert.equal(weather.hour,beforePause);pause=false;
 global.fetch=async()=>({ok:true,json:async()=>[]});
 await new Promise(resolve=>setImmediate(resolve));await radio.scan();
 const labels=[];ctxStub.fillText=t=>labels.push(t);
 viewPreset(3);s.pages[0]=8;render3d(s,.1);
 assert(labels.includes('NO MEDIA'));assert(radio.video.paused);
 console.log('PASS unsupported and empty media, pause');
 console.log('PASS weather modes, 90 s cycle, AUTO resume, rain, full throttle and engine off');
 // V3-specific coverage. The older V4 HTML can still use the shared checks above.
 if(typeof airParts==='undefined')return;
 const key=(code,shiftKey=false)=>onkeydown({code,shiftKey,preventDefault:noop});
 const release=code=>onkeyup({code});
 const middle=o=>ui.onpointerdown({...aim(o),button:1,preventDefault:noop});
 action('reset');action('quick');advanceClock(11);
 for(const [digit,id] of [1,5,11,12,6,13,7,10].entries()){
  key('Digit'+(digit+1));render3d(s,1);assert.equal(view,id);
  assert(camera.projectionMatrix.elements.every(Number.isFinite))
 }
 key('Digit8',true);render3d(s,1);assert.equal(view,8);
 key('Digit1');key('KeyM');render3d(s,1);assert(flyingMouse());
 const wide=camera.fov;key('KeyZ');render3d(s,1);assert(camera.fov<wide*.6);
 release('KeyZ');render3d(s,1);assert(Math.abs(camera.fov-wide)<.05);
 const p0=aim(screenPlane);key('Tab');assert(!flyingMouse());
 middle(screenPlane);render3d(s,1);assert.equal(focusedPane,1);
 assert(Math.abs(aim(screenPlane).clientX-W/2)<2);
 action('page:1:2');assert.equal(focusedPane,1);
 release('Tab');render3d(s,1);assert(flyingMouse()&&view===1&&!reading&&focusedPane===-1);
 assert(Math.abs(aim(screenPlane).clientY-p0.clientY)<1);
 ui.onpointermove({clientX:W*.96,clientY:0});assert.equal(s.stickX,0);
 ui.onpointermove({clientX:W/2,clientY:H*.45});assert(!stickGuard);
 key('KeyM');
 for(const [id,name] of [[9,'engine'],[4,'nav'],[8,'ack']]){
  viewPreset(id);render3d(s,1);
  const obj=clickable.find(o=>o.userData.k===name);
  middle(obj);render3d(s,1);assert(reading,name+' was not focused');
  assert.equal(pick3D(aim(obj).clientX,aim(obj).clientY)?.k,name);
  middle(obj);render3d(s,1);assert(!reading&&view===id)
 }
 viewPreset(8);render3d(s,1);
 for(const needle of needles){
  middle(needle);render3d(s,1);assert(reading);
  assert(Math.abs(aim(needle).clientX-W/2)<3);
  middle(needle);render3d(s,1);assert(!reading)
 }
 key('Digit7');key('Tab');assert(!s.cam);release('Tab');assert(view===7&&s.cam);
 key('Digit1');render3d(s,1);
 ui.setPointerCapture=noop;
 const rightMouse={clientX:415,clientY:236,button:2,pointerId:12};
 lookX=.66;
 for(let i=0;i<2;i++){ui.onpointerdown(rightMouse);ui.onpointerup(rightMouse)}
 assert.equal(lookX,0);assert.equal(view,1);
 console.log('PASS eight views, optical zoom, Tab, panel focus, dials, view restore and recenter');
 key('Escape');action('desk:Interface');draw();assert(pause);
 const menu=hits.find(h=>h.k==='menu:hudSize:1');assert(menu);
 ui.onpointerdown({clientX:menu.x+5,clientY:menu.y+5,button:0});
 assert.equal(s.hudSize,150);key('Escape');render3d(s,1);
 assert.equal(hudGlass.scale.x,1.5);
 assert.equal(hudProfile(),'FLIGHT');s.ground=false;assert.equal(hudProfile(),'LANDING');
 s.vtol=true;assert.equal(hudProfile(),'VTOL');s.vtol=false;
 let meshCount=0;aircraft.traverse(o=>{
  if(!o.geometry)return;meshCount++;
  const g=o.geometry;
  assert(g.attributes.position.array.every(Number.isFinite));
  if(g.index)assert(g.index.array.every(v=>v<g.attributes.position.count))
 });
 assert(meshCount>40);
 viewPreset(13);
 for(const g of [0,.12,.26,.5,1,.5,.12,0]){
  s.gear=g;render3d(s,1);
  for(const {doors,arm,o} of undercarriage){
   assert.equal(o.visible,g!==0);assert.equal(doors[0].rotation.z,-doors[1].rotation.z);
   if(!g)assert.equal(Math.abs(doors[0].rotation.z),0);
   if(g>=.26)assert(Math.abs(doors[0].rotation.z)>1.4);
   if(g===1)assert(Math.abs(arm.rotation.x)<.001)
  }
 }
 console.log('PASS GLB indices, three HUD profiles, pause controls and six independent gear doors');
 action("reset");
 if(typeof buildStandby==='undefined')return;
 assert.equal(needles.length,6);
 assert(!s.live);render3d(s,1);
 const baseline=needles.map(n=>n.rotation.z);
 Object.assign(s,{v:133,y:2540,vy:-9,rpm:.7,fuel:43,load:2.5});
 render3d(s,1);
 needles.forEach((n,i)=>assert(Math.abs(n.rotation.z-baseline[i])>.05,instruments[i][0]));
 action('reset');assert.equal(step()[0],'open');action('guide');assert(!s.guide);action('guide');
 action('quick');advanceClock(11);
 for(const [i,deck] of sideDecks.decks.entries()){
  const buttons=clickable.filter(o=>o.parent===deck);
  assert.equal(buttons.length,i?12:7);
  const verifyDeck=()=>{
   for(const o of buttons){
    const {clientX:x,clientY:y}=aim(o);
    assert(x>=0&&x<W&&y>=0&&y<H,o.userData.k+' offscreen');
    assert.equal(pick3D(x,y)?.k,o.userData.k)
   }
  };
  viewPreset(i?0:9);
  for(const power of [0,.5,1]){s.power=power;render3d(s,1);verifyDeck()}
  middle(buttons[4]);render3d(s,1);assert(reading);verifyDeck();
  middle(buttons[4]);render3d(s,1);assert(!reading)
 }
 for(const mode of [0,1,2,3,0]){
  adjust('lightMode',mode-s.lightMode);render3d(s,1);
  assert.equal(flood.intensity>0,mode>0);assert.equal(flood.color.getHex(),deckColours[mode])
 }
 action('timer');advanceClock(1.2);action('timer');advanceClock(1.2);
 assert.equal(elapsedText(),'00:01');action('zeroTimer');assert.equal(elapsedText(),'00:00');
 action('sysFuel');assert.equal(s.pages[2],3);
 assert(!pageNames.includes('SET')&&!pageNames.includes('WX'));
 action('homePanels');assert.deepEqual(s.pages,[1,0,2]);
 const oldRange=s.range;action('zoomIn');assert.equal(s.range,oldRange/2);
 action('zoomOut');assert.equal(s.range,oldRange);
 s.fuel=8;action('ack');assert.equal(s.ack,'LOW FUEL');
 s.hud=false;viewPreset(3);render3d(s,1);assert.equal(c,ctx);
 console.log('PASS six unpowered gauges, side decks at three throttle positions, focus, lighting, timer, shortcuts and caution');
});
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
 console.log('PASS V8.9 road start, free fuel, NAV and STORES');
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
 const spoken=[];mix.speak=name=>spoken.push(name);
 action('reset');worldAtlasV5.start(s,'return');clips.length=0;
 tick();tick();assert.deepEqual(spoken,['FUEL LEAK']);
 assert(clips.some(c=>c[0]===1330)&&clips.some(c=>c[0]===1640));
 action('ack');tick();assert.equal(spoken.at(-1),'GEAR UNSAFE');assert(clips.some(c=>c[0]===820));
 action('ack');action('ack');action('ack');s.time+=8;tick();assert.equal(spoken.length,2);
 s.fuel=4;tick();assert.equal(spoken.at(-1),'LOW FUEL');
 console.log('PASS warning and caution tones, silence after ACK and new alert playback');
 action('reset');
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
 key('F9');assert(pulseGame.active);key('Escape');assert(optics.full&&!pulseGame.active);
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

function checkEight(){
 function stepClock(dt){advanceClock(dt);render3d(s,dt);draw()}
 assert(desk.home&&pause);stepClock(0);
 for(const k of ['Controls','Interface','Environment','Flight']){action('desk:'+k);draw()}
 assert(hits.some(o=>o.k==='desk:launch'));
 action('desk:pick-road');action('desk:launch');s.windOn=false;
 checkV7(assert);
 action('reset');action('quick');stepClock(11);viewPreset(2);stepClock(.5);
 ui.setPointerCapture=noop;
 const clickDrag=(obj,dy)=>{
  const p=aim(obj);assert.equal(pick3D(p.clientX,p.clientY)?.k,obj.userData.k);
  ui.onpointerdown(p);ui.onpointermove({...p,clientY:p.clientY+dy});ui.onpointerup()
 };
 clickDrag(vectorPick,90);stepClock(4);
 assert.equal(s.vectorGoal,45);assert.equal(s.vector,.5);assert(!vectorMoving());
 const flap=mechanical.find(o=>o.key==='flap');
 clickDrag(flap.solid,60);stepClock(2);
 assert.equal(s.flap,2);assert.equal(s.flaps,2/3);
 action('flapUp');stepClock(1);assert.equal(s.flaps,1/3);
 for(const angle of [30,15,0,45,60,75,83,90]){
  selectVector(angle);stepClock(7);assert(Math.abs(s.vector*90-angle)<1e-6)
 }
 console.log('PASS manual vector angles, flap stages, drag and intermediate stops');
 action('reset');worldAtlasV5.start(s,'roof');viewPreset(1);stepClock(.6);
 const origin=s.y;
 for(const [code,axis,sign] of [['ArrowRight','x',1],['ArrowLeft','x',-1],['ArrowUp','z',-1],['ArrowDown','z',1]]){
  const p=s[axis];keys[code]=true;stepClock(3);assert(Math.abs(s.velocity[axis]*sign-12)<.08);keys[code]=false;
  assert((s[axis]-p)*sign>3);stepClock(5);
  assert(Math.abs(s.y-origin)<.06&&Math.hypot(s.velocity.x,s.velocity.z)<.03&&!s.crash);
 }
 const start=s.x;
 keys.ShiftLeft=keys.ArrowRight=true;stepClock(1.4);keys={};stepClock(5);
 assert(s.x-start>.6&&s.x-start<2.2);
 keys.KeyW=true;stepClock(2);keys={};stepClock(4);
 assert(Math.abs(s.y-origin-10)<.12&&s.hover);
 keys.KeyS=true;stepClock(2);keys={};stepClock(4);
 assert(Math.abs(s.y-origin)<.15&&s.hover);
 keys.ShiftRight=keys.KeyW=keys.ArrowUp=true;stepClock(4);
 assert(Math.abs(s.velocity.z+1.05)<.05&&Math.abs(s.vy-.45)<.05);
 keys={};stepClock(4);
 keys.KeyA=true;stepClock(1);keys={};stepClock(1);assert(Math.abs(s.heading)>.25);
 s.stickY=-.7;stepClock(.8);s.stickY=0;stepClock(5);assert(Math.hypot(s.velocity.x,s.velocity.z)<.03);
 console.log('PASS 4-way hover, braking, precision, vertical hold, yaw and mouse movement');
 for(const [key,hand] of [['down',0],['nav',1],['angleDn',0]]){
  const a=crewRig.limbs[hand],rest=a.wrist.clone();
  run(key);stepClock(.5*a.duration);
  assert.equal(a.owner,s);assert(rest.distanceTo(a.wrist)>.15);
  assert(a.wrist.distanceTo(a.aim)<.17);
  stepClock(.8);assert(a.wrist.distanceTo(rest)<.08)
 }
 viewPreset(5);for(const n of [0,1,2,3]){s.instruments=n;s.clean=n===3;draw()}
 s.instruments=0;action('reset');
 console.log('PASS two-handed reach and return, all HUD settings')
}

function checkHealth(){
 const launch=()=>{action('desk:pick-return');action('desk:launch')};
 action('desk:home');action('desk:pick-return');action('desk:Environment');draw();
 assert(!hits.some(o=>o.k==='menu:freeFuel'));
 launch();assert(s.recovery&&s.hover&&s.engine);
 action('service');assert.equal(s.health.service,0);
 assert.equal(evaluateAlerts().length,4);
 assert.equal(nextAlarm().id,'FUEL LEAK');
 action('cautAck');assert(s.health.faults.get('GEAR UNSAFE').ack);
 assert.equal(nextAlarm().id,'FUEL LEAK');
 action('warnAck');assert.equal(nextAlarm().id,'HYD PRESS LOW');
 action('ack');action('ack');assert(!nextAlarm());assert.equal(s.health.active.length,4);
 s.fuel=11;assert.equal(nextAlarm().level,1);action('ack');assert(!nextAlarm());
 s.fuel=4;assert.equal(nextAlarm().level,2);action('ack');assert(!nextAlarm());
 s.fuel=14;evaluateAlerts();s.fuel=4;assert.equal(nextAlarm().id,'LOW FUEL');
 console.log('PASS independent alerts, priority, same event escalation and recurrence');
 s.health.bus=.55;viewPreset(5);s.mouse=true;
 let prevented=false;
 const sys=()=>window.onkeydown({code:'F5',preventDefault(){prevented=true}});
 sys();render3d(s,1);draw();
 assert(prevented&&reading&&focusedPane===2&&!flyingMouse());
 assert.equal(s.pages[2],7);assert.equal(s.health.screen,'ALERTS');
 assert(!zones[0].length&&zones[1].length&&zones[2].some(o=>o.k==='health:next'));
 action('health:next');assert.equal(s.health.offset,1);
 for(let i=0;i<40;i++)journal('CHECK '+i);
 assert.equal(s.health.history.length,32);assert.equal(s.health.history[0].msg,'CHECK 39');
 action('health:LOG');action('health:next');assert.equal(s.health.offset,1);render3d(s,.5);
 action('health:AIR');assert.equal(s.health.offset,0);render3d(s,.5);
 sys();assert(s.cam&&view===5&&!reading&&flyingMouse());s.mouse=false;
 console.log('PASS bus fault disables one display, SYS alert pagination, bounded history');
 action('reset');impactDamage(2);assert.equal(s.health.gear,0);
 impactDamage(5.9);assert(s.health.bus&&s.health.glass&&s.health.leak);
 s.freeFuel=true;assert.equal(fuelBurn(),0);
 s.freeFuel=false;assert(fuelBurn()>0);s.freeFuel=true;
 action('service');advanceClock(3);assert(s.health.service>4);
 action('brake');advanceClock(.05);assert.equal(s.health.service,0);assert(s.health.leak);
 action('brake');action('service');advanceClock(8.1);
 assert(!s.health.leak&&!s.health.bus&&!s.health.gear&&!s.health.glass);
 assert.equal(s.fuel,100);
 console.log('PASS impact thresholds, fuel mode, interrupted and successful service');
 action('reset');Object.assign(s,{ground:false,v:260,gear:1,flaps:1,load:10,vector:.7});
 for(let i=0;i<2400;i++)wearTick(1/120);
 evaluateAlerts();
 for(const id of ['GEAR UNSAFE','HYD PRESS LOW','FLAP ASYM','VECTOR FAULT'])assert(s.health.faults.has(id),id);
 assert.equal(maxVector(),72);
 action('reset');action('quick');advanceClock(11);
 s.power=1;advanceClock(90);
 assert(s.health.heat>.91&&s.health.engine>.05&&s.thrust<.98);
 s.power=0;advanceClock(30);assert(!s.health.heat&&s.health.engine>.05);
 s.power=1;advanceClock(165);assert(!s.engine&&s.health.engine===1);
 action('engine');assert(!s.engine);
 console.log('PASS stress damage, heat, cooling, derating, engine trip and restart lock');
 launch();s.windOn=true;
 advanceClock(3);keys.ArrowUp=true;advanceClock(47.5);keys={};advanceClock(6);
 assert.equal(surface(s.x,s.z),0);assert(s.fuel<15&&!s.ground);
 keys.KeyS=true;advanceClock(11);keys={};advanceClock(4);
 keys.KeyS=keys.ShiftLeft=true;advanceClock(21);keys={};
 assert(parked()&&!s.crash&&s.touchSpeed<1);
 assert(!s.recovery.complete);action('service');advanceClock(9);
 assert(s.recovery.complete&&s.recovery.score>0&&s.recovery.score<=100);
 assert(!s.health.active.length);draw();
 console.log('PASS Return to Ford with wind, touchdown and recovery',s.recovery.time.toFixed(1),'s',s.recovery.score,'/ 100');
 action('desk:retry');assert(!s.recovery.complete&&s.fuel===18);action('reset');
 assert(!s.recovery&&!s.health.history.length);
}

function checkWorld84(){
 action('desk:home');draw();
 const spots=hits.filter(o=>o.k.startsWith('desk:pick-'));
 assert.equal(spots.length,14);
 assert(spots.some(o=>o.k==='desk:pick-port')&&spots.some(o=>o.k==='desk:pick-isles'));
 action('desk:pick-port');action('desk:launch');s.windOn=true;
 assert(s.cam&&s.hover&&s.engine&&s.down);
 assert.equal(hudDestination().name,'H4');assert.equal(approachPad().distance,336);
 render3d(s,.5);draw();
 advanceClock(1);keys.ArrowUp=true;advanceClock(28.15);keys={};advanceClock(5);
 assert(approachPad().distance<2&&s.floor===26);
 keys.KeyS=true;advanceClock(17.2);keys={};advanceClock(4);
 keys.KeyS=keys.ShiftLeft=true;advanceClock(18);keys={};
 assert(s.ground&&s.y===26&&!s.crash&&s.touchSpeed<.5&&s.landings===1);
 render3d(s,1);draw();
 console.log('PASS Harbour H4 with wind,',approachPad().distance.toFixed(2),'m from centre,',s.touchSpeed.toFixed(2),'m/s');
 action('reset');worldAtlasV5.start(s,'isles');advanceClock(29);assert(!s.crash&&s.z<2000&&!s.ground);
 action('reset');worldAtlasV5.start(s,'roof');assert.equal(approachPad().id,'H1');
 const plans=new Set();
 for(const seed of [3517,25,0,-783]){
  const g=makeGeography(seed);
  assert.equal(g.site(0,0).kind,'lighthouse');
  assert(g.contact(1370,5460).y>100);
  for(const [x,z] of ships)assert(g.surface(x,z)<0);
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
   const t=g.city(i,j);plans.add(t.plan);
   for(const [a,b] of [[0,6],[-4,2],[5,-4]]){
    assert(g.contact(t.x+a*128,t.z+b*128).pad);
   }
   assert(g.contact(t.x+2370,t.z).landable);
   if(!t.coast){assert.equal(g.harbour(t),undefined);continue}
   const {pad,solids}=g.harbour(t),x=t.x+pad.x,z=t.z+pad.z;
   const deck=g.contact(x,z);
   assert(deck.landable&&deck.pad&&deck.y===pad.y);
   assert(!g.contact(x+32,z).landable);
   const crane=solids.find(b=>b.y===112);
   assert.equal(g.contact(t.x+crane.x,t.z+crane.z).y,115);
   assert(g.surface(x,z)<0,'H4 should be offshore');
  }
 }
 assert.equal(plans.size,4);
 console.log('PASS island channel, beacons and 196 city layouts across four seeds, port collisions, carriers, H1–H4');
 const api={};vm.runInNewContext(atlasWorkerSource+'\nObject.assign(api,{makeGeography,buildLandscape})',{api});
 const geo=api.makeGeography(),sim=makeGeography();
 for(let j=-12;j<=12;j++)for(let i=-15;i<=15;i++){
  const t=geo.city(0,0),b=geo.lot(t,i,j);
  if(!b?.split)continue;
  for(const parcel of geo.parcels(b)){
   assert.equal(sim.contact(parcel.x,t.z+parcel.z).y,12+parcel.h);
  }
 }
 const mesh=(kind,x,z,level,quality)=>api.buildLandscape(geo,{kind,x,z,level,quality,i:0,j:0});
 const valid=m=>{
  assert(m.data.length>0&&m.data.length%9===0&&m.index.length%3===0);
  assert(m.data.every(Number.isFinite)&&m.index.every(i=>i*9<m.data.length));
 };
 for(const n of [0,1,2]){
  const city=mesh('city',0,-7168,n,n);valid(city);
  const d=city.data;
  let corners=0;
  for(let k=0;k<d.length;k+=9)if(d[k+8]===2&&d[k+1]===26)corners++;
  assert.equal(corners,4);
 }
 const far=mesh('terrain',10240000,-8000512,5,1);valid(far);
 valid(mesh('terrain',0,5120,4,0));valid(mesh('trees',0,-9216,0,1));valid(mesh('places',0,5120,0,1));
 assert.deepEqual(far,mesh('terrain',10240000,-8000512,5,1));
 console.log('PASS all city LODs, shared parcel collisions, geometry indices, distant terrain revisit and low quality');
 action('reset')
}

// Closed-loop flight regression. Use the stick and keyboard only, no jumps between gates.
function checkMissions(){
 const scores=new Map();
 Object.defineProperty(global,'localStorage',{configurable:true,value:{removeItem:k=>scores.delete(k),getItem:k=>scores.get(k),setItem:(k,v)=>scores.set(k,v)}});
 const key=code=>{window.onkeydown({code,preventDefault(){}});window.onkeyup({code})};
 const launch=id=>{
  action('desk:board');action('desk:pick-'+id);draw();
  assert(hits.some(h=>h.k==='desk:pick-'+id));key('Enter');assert(!pause&&!desk.home&&s.sortie.id===id);
  s.windOn=true;render3d(s,.6);draw()
 };
 launch('blackout');
 key('F7');assert(pause);draw();assert(hits.some(h=>h.k==='desk:checkpoint'));
 const t=s.time;frame(last+4000);assert.equal(s.time,t);key('F7');assert(!pause);
 action('pause');action('desk:Missions');draw();key('Escape');assert(!desk.home&&!pause&&s.sortie.id==='blackout');
 key('Space');assert(s.sortie.cooldown>0&&!s.sortie.blocked);
 advanceClock(18);assert(operations.wave().ready);render3d(s,1);draw();
 key('Space');assert.equal(s.sortie.blocked,1);render3d(s,.1);
 advanceClock(.9);render3d(s,.1);
 const time=s.time;advanceClock(s.sortie.pulseAt-time+.1);assert.equal(s.sortie.shield,7);
 while(!s.crash&&s.time<550)advanceClock(1);
 assert.equal(s.crash,'Grid offline');draw();assert(hits.some(h=>h.k==='desk:checkpoint'));
 const savedShield=s.sortie.checkpoint.stats.shield;assert.equal(savedShield,7);
 action('desk:checkpoint');assert(!s.crash&&s.sortie.retries===1&&s.sortie.shield===savedShield);draw();
 console.log('PASS briefing, F7 freeze, pulse window, shield depletion, failure and restart');
 for(const id of ['hook','blackout','stream','signal']){
  launch(id);
  if(id==='signal'){
   key('F8');render3d(s,.3);assert.equal(view,16);key('F8');assert.equal(view,5);
  }
  let retry=false,prior=0;
  if(id==='hook'){
   key('F8');render3d(s,.4);draw();
   assert.equal(view,16);assert(camera.getWorldDirection(vec()).y<-.999);
   assert(Math.abs(camera.position.x-s.x)<.01);
   key('F8');assert.equal(view,5);
   keys.Space=true;advanceClock(3);assert.equal(s.sortie.progress,0);
   assert(!operations.envelope(operations.goal(),100).ready);
   action('reset');launch(id)
  }
  while(!s.crash&&!s.sortie.done&&s.time<1880){
   const m=s.sortie,p=operations.destination();
   if(m.index!==prior){
    prior=m.index;
    if(id==='hook'&&m.index===2){
     assert(m.attached);
     const cp=operations.saved(id);
     assert(cp.stats.attached&&cp.stats.trace.length);
     key('F8');render3d(s,.2);draw();assert.equal(view,16);key('F8');
     const length=cp.stats.trace.length;
     keys={ArrowRight:true};advanceClock(3);
     assert(Math.abs(m.sx)>1);assert.equal(cp.stats.trace.length,length);
     keys={};
     key('F7');draw();action('desk:log-seek-25');const time=s.time;
     draw();assert.equal(s.time,time);key('F7');
     action('desk:board');action('desk:continue');assert(s.sortie.attached&&!pause);
     continue
    }
    if(m.index===3&&!retry){
     const original=m.checkpoint.air,progress=m.score;
     s.health.leak=.04;s.velocity.set(99,101,203);s.crash='Test';
     action('desk:checkpoint');assert(!s.crash&&s.sortie.index===3);
     assert.equal(s.time,original.time);assert.equal(s.sortie.score,progress);
     assert.equal(s.health.leak,0);assert(s.velocity.equals(original.velocity));assert.notEqual(s.velocity,original.velocity);
     action('reset');action('desk:board');action('desk:pick-'+id);draw();
     assert(hits.some(h=>h.k==='desk:continue'),id+' resume missing');
     action('desk:continue');assert(!pause&&!desk.home);
     assert.equal(s.sortie.index,3);assert.equal(s.sortie.retries,1);
     assert(s.health.faults instanceof Map);assert(s.orientation.equals(original.orientation));
     assert(s.velocity.equals(original.velocity));assert.equal(s.sortie.score,progress);
     retry=true;continue
    }
   }
   keys={};
   if(id==='signal'||id==='hook'){
    if(p.d<18)keys.ShiftLeft=true;
    if(Math.abs(p.dx)>4)keys[p.dx>0?'ArrowRight':'ArrowLeft']=true;
    if(Math.abs(p.dz)>4)keys[p.dz>0?'ArrowDown':'ArrowUp']=true;
    if(p.kind==='deck'&&p.d<19){
     keys.KeyS=true;keys.ShiftLeft=s.y-p.y<10
    }else if(p.kind!=='deck'&&Math.abs(p.y-s.holdAlt)>1)keys[p.y>s.holdAlt?'KeyW':'KeyS']=true;
    keys.Space=true;
    if(m.progress>.48&&m.progress<.51){render3d(s,.21);draw()}
   }else{
    const diff=p.angle-s.heading;
    s.stickX=clamp(Math.atan2(Math.sin(diff),Math.cos(diff))*6,-.96,.96);
    if(id==='blackout'&&operations.wave().ready)key('Space');
    if(id==='stream'&&Math.abs(s.holdAlt-p.y)>6)keys[p.y>s.holdAlt?'ArrowUp':'ArrowDown']=true
   }
   advanceClock(.2)
  }
  const m=s.sortie;
  assert(!s.crash&&m.done&&pause,id+' '+s.crash+' stage '+m.index);
  draw();assert(hits.some(h=>h.k==='desk:again'));assert(!hits.some(h=>h.k==='desk:checkpoint'));
  assert(s.time>(id==='hook'?300:id==='signal'?600:1200)&&s.time<1800);assert(m.retries===1&&m.record&&m.score===operations.best(id));
  if(id==='hook'){assert.equal(m.loads,3);assert(!m.attached)}else if(id==='signal')assert.equal(m.rescued,4);else assert(m.precision>=20);
  if(id==='blackout')assert(m.blocked>30&&m.hits===0);
  assert(!operations.saved(id));assert(!scores.has('cfs86.slot.'+id));
  assert.equal(operations.fastest(id).at(-1),s.time);
  assert(m.trace.length>100&&m.trace.length<=1200);
  assert(m.trace.every((p,i)=>p.every(Number.isFinite)&&(!i||p[0]>m.trace[i-1][0])));
  assert(hits.some(h=>h.k==='desk:log-play'));
  action('desk:log-seek-50');draw();assert(Math.abs(flightLog.cursor-s.time/2)<.01);
  action('desk:log-play');draw();assert(flightLog.playing);
  action('desk:log-end');assert(!flightLog.playing&&flightLog.cursor===s.time);
  const end=s.time;advanceClock(1);assert.equal(s.time,end);
  console.log('PASS '+id,stamp(s.time),m.score,'pts, all stages with one checkpoint recovery');
  action('desk:again');assert(!pause&&!s.sortie.done&&s.sortie.index===1);
 }
 action('reset');render3d(s,1);assert(!s.sortie);
}

function checkPulse(){
 const key=code=>{window.onkeydown({code,preventDefault(){}});window.onkeyup({code})};
 const click=(k,button=0)=>{
  const b=hits.find(h=>h.k===k);assert(b,k);
  ui.onpointerdown({button,clientX:(b.x+b.w/2)*innerWidth/W,clientY:(b.y+b.h/2)*innerHeight/H,preventDefault(){}});
  ui.onpointerup()
 };
 const state=new Map();
 Object.defineProperty(global,'localStorage',{configurable:true,value:{getItem:k=>state.get(k),setItem:(k,v)=>state.set(k,v)}});
 draw();click('desk:arcade');
 assert(pulseGame.active&&optics.full&&!pause);
 const t=s.time;frame(last+100);key('Space');assert(!pulseGame.status.hits);
 click('pulse:orb1');assert.equal(pulseGame.status.selected,1);
 draw();click('pulse:fire');assert.equal(pulseGame.status.hits,1);
 frame(last+200);frame(last+200);frame(last+200);
 for(let i=1;i<12;i++){
  key('Tab');assert(pulseGame.status.selected>=0);
  if(i===1)click('pulse:fire',2);else key('Space');
  for(let j=0;j<3;j++)frame(last+210)
 }
 assert.equal(s.time,t);assert(pulseGame.status.done&&pulseGame.status.hits===12);
 assert.equal(Number(state.get('cfs88.pulse')),pulseGame.status.score);
 draw();click('pulse:again');key('Tab');pulseGame.advance(46);draw();
 assert(pulseGame.status.done&&!pulseGame.status.hits);
 key('Escape');assert(desk.home&&pause&&!optics.full&&!pulseGame.active);
 action('desk:pick-blackout');action('desk:launch');
 const before=s.sortie;key('F9');key('Tab');key('Space');frame(last+180);
 assert(!s.sortie.cooldown&&s.sortie===before&&s.time===0);
 key('F9');assert(!optics.full&&!pause&&s.sortie===before);
 action('reset');action('desk:board');action('desk:pick-hook');
 console.log('PASS Pulse menu, mouse, keyboard, 12 hits, timer, record, restart and flight isolation')
}

function checkRates(){
 action('reset');worldAtlasV5.start(s,'port');s.windOn=true;
 keys={KeyW:true,ArrowUp:true,ArrowRight:true};advanceClock(6);
 const speed=()=>Math.hypot(s.velocity.x,s.velocity.z);
 assert(Math.abs(speed()-12)<.03&&Math.abs(s.vy-5)<.05);
 keys.ShiftLeft=true;advanceClock(5);
 assert(Math.abs(speed()-1.05)<.03&&Math.abs(s.vy-.45)<.05);
 keys={KeyS:true};advanceClock(6);
 assert(speed()<.03&&Math.abs(s.vy+5)<.05);
 keys.ShiftLeft=true;advanceClock(5);assert(Math.abs(s.vy+.45)<.05);
 keys={};action('reset');action('desk:board');action('desk:pick-hook');
 console.log('PASS hover diagonal cap and Shift transition during climb and descent')
}

function checkRefuel(){
 const key=code=>{window.onkeydown({code,preventDefault(){}});window.onkeyup({code})};
 for(const id of ['rift','ember','runway','formation']){
  action('reset');worldAtlasV5.start(s,id);render3d(s,.2);draw();
  if(id==='formation')assert(scene.getObjectByName('Turkish F-16').visible);
  if(id==='rift'){
   assert.equal(worldAtlasV5.contact(15360,8704,194).y,202);
   assert(worldAtlasV5.contact(15360,8704,104).y<10);
  }
  advanceClock(id==='ember'?33:15);assert(!s.crash,id+' '+s.crash)
 }
 for(const seed of [3517,0,-783]){
  const g=makeGeography(seed);
  assert(g.surface(15360,8704)<0&&g.surface(16384,8704)>140);
  assert(g.surface(-15360,-22016)>800&&g.surface(-15360,-21436)>1200)
 }
 assert(!ocean.frustumCulled&&ocean.material.fragmentShader.includes('dFdx(p)'));
 assert(ocean.material.fragmentShader.includes('ray=normalize(wp)'));
 console.log('PASS formation flight, low bridge pass, airport, volcanic rim, sea projection and world seeds');
 key('F10');assert(desk.home&&pause);key('Escape');assert(s.formation&&!pause);key('F10');key('Enter');assert.equal(s.sortie.id,'refuel');
 action('desk:board');action('desk:pick-refuel');draw();key('Enter');assert.equal(s.sortie.id,'refuel');
 render3d(s,.1);draw();
 assert(scene.getObjectByName('C-130 tanker').visible);
 key('F8');assert(s.sortie.detail);key('F8');
 key('F7');assert(pause);draw();key('F7');
 const steer=()=>{
  const e=operations.errorAt(s.sortie);
  keys={KeyW:e.z>.29,KeyS:e.z<-.29,ArrowRight:e.x<-.24,ArrowLeft:e.x>.24,ArrowUp:e.y<-.24,ArrowDown:e.y>.24,ShiftLeft:e.z<1.25};
  advanceClock(.05)
 };
 for(let i=0;i<400;i++)steer();
 assert.equal(s.fuel,25);assert.equal(s.sortie.index,2);
 key('Space');for(let i=0;i<70;i++)steer();
 assert(s.sortie.link&&s.fuel>25);render3d(s,.1);draw();
 assert(scene.getObjectByName('M.E.T. probe').visible);
 const fuel=s.fuel;
 keys={ArrowRight:true};advanceClock(2);keys={};advanceClock(.5);
 assert(!s.sortie.link&&s.sortie.breaks===1&&s.fuel>=fuel);
 const left=s.fuel;advanceClock(.5);assert.equal(s.fuel,left);
 for(let i=0;i<850&&s.sortie.index<4;i++)steer();
 assert.equal(s.fuel,100);assert(!s.sortie.probe);assert.equal(s.sortie.index,4);
 action('desk:checkpoint');assert.equal(s.sortie.retries,1);assert.equal(s.fuel,100);
 keys={KeyS:true};advanceClock(5);keys={};
 assert(s.sortie.done&&pause&&s.sortie.splits.length===4);draw();render3d(s,.1);
 assert(!scene.getObjectByName('C-130 tanker').visible);
 console.log('PASS Air Bridge, manual probe, break, reconnect, full fuel, checkpoint and debrief',s.time.toFixed(1),'seconds');
 action('desk:egress');assert(!s.sortie&&s.formation&&s.fuel===100&&!pause);advanceClock(2);assert(!s.crash);
 action('desk:board');action('desk:pick-refuel');key('Enter');keys={KeyW:true};advanceClock(25);assert.equal(s.crash,'Overrun');
 action('desk:checkpoint');assert(!s.crash&&s.sortie.index===2);
 action('reset');render3d(s,.1);assert(!scene.getObjectByName('Turkish F-16').visible)
}
