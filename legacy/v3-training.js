'use strict';
// Cosmetic rehearsal clips, in aircraft-local space. They never interact with the world.
const training=(()=>{
 const names=['OFF','25 MM  /  SIM','COMET  /  SIM','CAPSULE  /  SIM'];
 const rig=group(scene);
 const pulse=box(rig,new T.MeshBasicMaterial({color:0xffd49c}),0,0,0,.068,.068,2.3);
 const streak=ball(rig,new T.MeshBasicMaterial({color:0xb2e7ff}),0,0,0,.12,.12,1.1);
 const marker=ball(rig,0xe39840,0,0,0,.19,.18,.46);
 const trail=box(rig,new T.MeshBasicMaterial({transparent:true,depthWrite:false,color:0xe2f3ff}),0,0,0,.12,.12,1);
 let mode,playing,remaining,start,side;
 function reset(){
  mode=playing=0;remaining=[0,60,4,4];start=-5;rig.visible=false
 }
 reset();
 function cycle(){
  mode=(mode+1)%names.length;playing=0;rig.visible=false;
  if(!mode)say('SIM  /  OFF')
 }
 function play(){
  if(!mode||!remaining[mode]||pause||help||s.crash||inspection||reading)return;
  if(playing&&s.time-start<(mode===1?.1:.85))return;
  playing=mode;start=s.time;side=remaining[mode]--%2?1:-1;
  if(s.vol&&audio){
   audio.tap([0,190,890,260][mode],mode===1?.13:.32,.13);
   audio.tap(mode===1?1450:640,mode===1?.075:.44,.18,0,true)
  }
 }
 function update(){
  if(keys.KeyY&&mode===1)play();
  const t=s.time-start;
  if(!playing||t>(playing===1?.16:1.25)){rig.visible=false;return}
  rig.visible=true;rig.position.copy(aircraft.position);rig.quaternion.copy(aircraft.quaternion);
  pulse.visible=playing===1;streak.visible=trail.visible=playing===2;marker.visible=playing===3;
  if(pulse.visible)pulse.position.set(.48,-1,-6-255*t);
  if(streak.visible){
   streak.position.set(side*2.6,-.49-t,-2-42*t*t);
   trail.scale.z=18*t;trail.position.copy(streak.position);trail.position.z+=trail.scale.z/2;
   trail.material.opacity=Math.max(0,.65-.54*t)
  }
  if(marker.visible){
   marker.position.set(side*2.24,-.65-14*t*t,1+t*3);marker.rotation.x=-t
  }
 }
 function overlay(){
  if(!mode||pause||help||s.crash||s.clean)return;
  c.save();c.scale(U,U);
  const y=perfVisible?60:18;
  box2(22,y,284,68,smoke,3,rim);digits(names[mode],37,y+20,18,mint,'left');
  digits(remaining[mode],284,y+20,19,white,'right');
  digits('T  SELECT    Y  PREVIEW',37,y+48,15,cyan,'left');
  if(playing&&s.time-start<.1)box2(22,y+65,284,3,amber);
  c.restore()
 }
 return {reset,cycle,play,update,overlay,get mode(){return mode},get count(){return remaining[mode]},get visible(){return rig.visible}}
})();
