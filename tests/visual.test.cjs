const {test}=require('node:test');
const {assert,noop,ctxStub}=require('./harness.cjs');
// Everything the exterior overlay prints in one frame, with its on-screen scale in CSS pixels.
function overlay(){
 const words=[];let scale=0;
 ctxStub.fillText=t=>words.push(String(t));ctxStub.scale=x=>{scale||=x};
 flightOverlay();
 ctxStub.fillText=ctxStub.scale=noop;
 return {words,size:scale*innerWidth/W}
}
function airborne(){
 action('reset');worldAtlasV5.start(s,'port');s.cam=true;s.windOn=false;msg='';
 assert(!s.ground&&s.gear===1)
}
test('gear doors are mirror images and stay below the wing at every gear position',()=>{
 const box=name=>new T.Box3().setFromObject(airParts[name],true);
 airborne();Object.assign(s,{x:0,y:100,z:0});s.orientation.identity();
 for(const gear of [0,.13,.26,.6,1]){
  s.gear=gear;updateAirframe(s,0);aircraft.updateMatrixWorld(true);
  for(const [left,right] of [['Door0L','Door0R'],['Door1L','Door2R'],['Door1R','Door2L']]){
   const a=box(left),b=box(right);
   for(const [x,y] of [[a.min.x,-b.max.x],[a.max.x,-b.min.x],[a.min.y,b.min.y],[a.max.y,b.max.y]])assert(Math.abs(x-y)<.06,left+' '+gear);
   assert(a.max.y<aircraft.position.y-.5,left+' reaches the wing at '+gear)
  }
 }
});
test('gear indicator follows the legs, not the lever',()=>{
 airborne();assert(overlay().words.includes('GEAR DN'));
 action('down');assert(!s.down);advanceClock(.1);
 assert(overlay().words.includes('GEAR TRANS'));assert.equal(hudProfile(),s.vector?'VTOL':'LANDING');
 advanceClock(4);assert(overlay().words.includes('GEAR UP'));
 action('down');advanceClock(.02);assert(overlay().words.includes('GEAR TRANS'));
 advanceClock(4);assert(overlay().words.includes('GEAR DN'))
});
test('VX35 gear handle follows the command and its lamp follows the gear locks',()=>{
 airborne();
 const lamp=vx35.nodes.LeftRamp.userData.gear,handle=vx35.nodes.Handle_down;
 const color=test=>{vx35.update(1,test);return lamp.color.getHex()};
 assert.equal(color(false),0x65e7b2);
 const down=handle.position.clone();
 action('down');assert.equal(color(false),0x65e7b2);
 assert(handle.position.distanceTo(down)>.07);
 for(const gear of [.9999,.5,.0001]){s.gear=gear;assert.equal(color(false),0xffb139)}
 s.gear=0;assert.equal(color(false),0);
 action('down');assert.equal(color(false),0);assert(handle.position.equals(down));
 assert.equal(color(true),0x65e7b2);
 s.gear=1;s.live=false;assert.equal(color(false),0)
});
test('mode indicator follows the nozzle, not the selection',()=>{
 airborne();action('hover');assert(s.hover&&overlay().words.includes('HOV'));
 selectVector(0);advanceClock(.1);assert(overlay().words.includes('TRANS'));
 advanceClock(8);assert.equal(s.vector,0);assert(overlay().words.includes('FLY'));
 selectVector(45);assert(overlay().words.includes('TRANS')&&!overlay().words.includes('VTOL'));
 advanceClock(5);assert(overlay().words.includes('VTOL'))
});
test('exterior HUD keeps its size at every quality level and pixel ratio',()=>{
 const old=[innerWidth,innerHeight,devicePixelRatio,s.quality];airborne();
 for(const [w,h] of [[1280,720],[1920,1080]]){
  const sizes=[];Object.assign(global,{innerWidth:w,innerHeight:h});
  for(const dpr of [1,1.5,2])for(const quality of [0,1,2]){
   global.devicePixelRatio=dpr;s.quality=quality;resize();assert.equal(W,Math.round(w*dpr));sizes.push(overlay().size)
  }
  assert(Math.max(...sizes)-Math.min(...sizes)<.005,w+': '+sizes)
 }
 [global.innerWidth,global.innerHeight,global.devicePixelRatio,s.quality]=old;resize()
});
