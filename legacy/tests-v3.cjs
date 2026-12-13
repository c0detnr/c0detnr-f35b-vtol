// Run with "node tests-v3.cjs". No browser, network access or third-party test runner required.
// Geometry, Raycaster, quaternions and physics are real. Drawing/audio are excluded.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
process.chdir(__dirname);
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
global.location={protocol:'http:'};
global.fetch=async()=>({ok:true,json:async()=>['İzmir / Çeşme','B'].map((title,i)=>({title,url:'/radio/'+i+'.mp4'}))});
const html=fs.readFileSync(process.argv[2]||'v3.html','utf8');
for(const [,attrs,inline] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){
 const src=attrs.match(/src="([^"]+)"/)?.[1];
 const code=src?fs.readFileSync(src,'utf8'):inline;
 new vm.Script(code,{filename:src||attrs});
 vm.runInThisContext(code.replace(/const renderer=new T.WebGLRenderer.*;/,`const renderer={
  shadowMap:{},clear(){},clearDepth(){},capabilities:{getMaxAnisotropy:()=>8},
  info:{reset(){}},domElement:{width:1600,height:900},
  render:(root,camera)=>{root.updateMatrixWorld();camera.updateMatrixWorld()},setSize(){},setPixelRatio(){}};`),{filename:src||attrs})
}
function aim(o){
 const pos=o.getWorldPosition(vec()).project(head);
 return {clientX:(pos.x+1)*W/2,clientY:(1-pos.y)*H/2,button:0,pointerId:1}
}
setImmediate(async()=>{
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
 for(let i=0;i<3;i++)tap(i,'page:'+i+':9');
 const initial=weather.hour;
 for(let i=0;i<90*60;i++)weather.tick(1/60);
 assert(Math.abs(weather.hour-initial)<1e-8);
 tap(0,'wx:NIGHT');weather.tick(15);assert.equal(weather.dark,1);
 assert(Math.abs(weather.hour-initial)<1e-8);
 tap(1,'wx:RAIN');weather.tick(2);render3d(s,.05);assert(weather.wet>.49);
 const drops=scene.children.find(o=>o.renderOrder===13);
 assert(drops.visible);
 tap(2,'wx:AUTO');weather.tick(3.75);assert(Math.abs(weather.hour-initial-1)<1e-8);
 tap(0,'wx:RAIN');weather.tick(3);assert.equal(weather.wet,0);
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
 for(const [id,name] of [[2,'engine'],[4,'nav'],[8,'ack']]){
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
 key('Escape');draw();assert(pause);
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
 action('reset');key('Digit2');key('KeyT');assert.equal(training.mode,1);
 for(const mode of [1,2,3]){
  const before=training.count;key('KeyY');release('KeyY');render3d(s,.1);
  assert(training.visible);assert.equal(training.count,before-1);
  advanceClock(1.4);render3d(s,.1);assert(!training.visible);
  key('KeyT')
 }
 assert.equal(training.mode,0);action('reset');
 console.log('PASS isolated simulation effects, counters and expiry');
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
  assert.equal(buttons.length,12);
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
 action('settings');assert.equal(s.pages[0],7);
 action('homePanels');assert.deepEqual(s.pages,[1,0,2]);
 const oldRange=s.range;action('zoomIn');assert.equal(s.range,oldRange/2);
 action('zoomOut');assert.equal(s.range,oldRange);
 s.fuel=8;action('ack');assert.equal(s.ack,'LOW FUEL');
 s.hud=false;viewPreset(3);render3d(s,1);assert.equal(c,ctx);
 console.log('PASS six unpowered gauges, side decks at three throttle positions, focus, lighting, timer, shortcuts and caution');
});
