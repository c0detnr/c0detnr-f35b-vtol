'use strict';
// These are animation curves only. They never write to the flight model.
const stores=(()=>{
 const definitions=[
  ['OFF',0,0,0,0,0,0,0,0],
  ['GAU-22/A',.085,.114,.34,.34,.096,.006,17,0xffb460],
  ['AGM-88G',1.12,.48,.205,1.96,.29,.008,24,0xff9954],
  ['AIM-9X',.69,.33,.28,1.61,.19,.007,18,0xffb56e],
  ['GBU-32 JDAM',1.88,.71,.19,3.8,.27,.009,0,0xd4d9dc],
  ['AIM-120C',1.46,.59,.22,1.94,.263,.009,27,0x89cfff],
  ['AGM-154 JSOW',.96,.41,.23,2.08,.245,.009,23,0xff9848]
 ].map(([name,wait,load,cool,life,flash,kick,light,color],id)=>
  ({id,name,wait,load,cool,life,flash,kick,light,color:new T.Color(color),internal:id===4||id===5,
   heat:0,readyAt:0,hot:false,side:-1}));
 const model=buildStores(),fx=storesFX(),sound=storesAudio();
 const pool=Array.from({length:20},()=>({active:false,origin:vec(),q:new T.Quaternion(),drift:vec()}));
 const flare={id:7,life:2.68,flash:.28,kick:.002,light:12,color:new T.Color(0xffac51)};
 const local=vec(),point=vec(),anchor=vec(),origin=vec();
 let mode,open,manual,last,holdUntil,pending,opening,cover,coverUntil,flareAt,loadout=0;
 function reset(){
  mode=loadout;last=open=holdUntil=cover=coverUntil=flareAt=0;manual=opening=false;pending=null;
  for(const d of definitions){d.heat=d.readyAt=0;d.hot=false;d.side=-1}
  for(const m of model.mounts)m.used=-100;
  for(const e of pool)e.active=false;
  sound.reset();fx.begin();fx.finish();model.begin(0);model.finishFrame()
 }
 reset();
 // Weapon selected from the next reset on. The id may come from a saved file.
 function setStart(id){loadout=definitions[+id]?+id:0;return loadout}
 function select(id){
  if(!definitions[id])return;
  if(id!==mode){mode=id;manual=false;pending=null}
  lastDisplay=-1
 }
 function cycle(step=1){select((mode+step+definitions.length)%definitions.length)}
 function bay(){
  if(definitions[mode].internal){select(0);return}
  manual=!manual
 }
 function state(d){
  if(!d.id)return 'OFF';
  if(d.hot)return 'COOLING';
  if(d.readyAt>s.time)return 'WAIT';
  if(d.internal&&open<1||d===pending)return 'OPENING';
  return 'READY'
 }
 function start(d,side,at){
  const e=pool.find(item=>!item.active);
  if(!e)return;
  e.active=true;e.start=s.time;e.def=d;e.side=side;
  e.q.copy(s.orientation);e.drift.copy(s.velocity);
  e.origin.copy(at).applyQuaternion(e.q).add(origin.set(s.x,s.y+2.17-s.compression,s.z));
  sound.play(d.id);lastDisplay=-1;
  return e
 }
 function flares(){
  if(pause||help||s.crash||s.time<flareAt)return;
  if(start(flare,0,local.set(0,.03,3.56)))flareAt=s.time+1.55
 }
 function activate(){
  if(pause||help||s.crash||!mode)return;
  const d=definitions[mode];
  if(d.hot||s.time<d.readyAt||d.internal&&!s.live)return;
  if(d.internal&&open<1||mode===1&&cover<1){pending=d;return}
  const mount=model.mounts.find(m=>m.id===mode&&(mode===1||d.internal||m.side===d.side));
  local.copy(mount.at);
  if(d.internal)local.y-=.48;
  if(mode===1)local.z-=.085;
  if(!start(d,mount.side,local))return;
  d.side*=-1;d.heat=clamp(d.heat+d.load);d.hot=d.heat>=.999;
  d.readyAt=s.time+d.wait;
  mount.used=s.time;
  if(mode===1)coverUntil=s.time+.24;
  if(d.internal)holdUntil=s.time+.76
 }
 function clip(e,t){
  const d=e.def,id=d.id,u=t/d.life;
  if(u>=1){e.active=false;return}
  if(id===7){fx.flares(e,t);return}
  const fade=clamp((1-u)*3.6);
  let spin=0;
  if(id===4){
   // World-down drop, even when the aircraft rolls after release.
   point.copy(e.origin).addScaledVector(e.drift,t);
   point.y-=t*(1.38+5.9*t);
   spin=-1.27*smooth(clamp(t/1.85));
  }else{
   if(id===1)local.set(0,.35*t,-201*t);
   if(id===2)local.set(e.side*1.7*t,-.38*clamp(t*4)+4*t*t,-t*(9+44*t));
   if(id===3||id===6){
    const fast=id===3,age=Math.max(0,t-(fast?.073:.12));
    local.set(e.side*(fast?1.2:1.85)*age,-(fast?.36:.55)*smooth(clamp(t/.22))+age*age*1.7,
     -t*(fast?8:5)-age*age*(fast?89:53))
   }
   if(id===5){local.set(e.side*1.95*t,-.39*clamp(t*5)+4.5*t*t,-t*(14+18*t));spin=t*4}
   point.copy(local).applyQuaternion(e.q).add(e.origin).addScaledVector(e.drift,t)
  }
  // Batch 7 is the JSOW with its wings out.
  if(id!==1&&(id!==5||t<.36))model.put(id===6&&t>.3?7:id,point,e.q,fade,spin);
  fx.draw(e,point,t,fade)
 }
 function update(){
  const dt=Math.max(0,s.time-last);last=s.time;
  for(const d of definitions){
   d.heat=Math.max(0,d.heat-d.cool*dt);
   if(d.heat<=.28)d.hot=false
  }
  // A store chosen before the flight leaves the bay shut until the aircraft has power.
  const want=manual||definitions[mode].internal&&s.live||holdUntil>s.time;
  if(want!==opening){opening=want;if(!pause&&!help&&!s.crash)sound.play(0)}
  open=clamp(open+(want?1:-1)*dt/.48);
  cover=clamp(cover+dt*(pending?.id===1||s.time<coverUntil?11:-6));
  if(pending&&(pending.id===1?cover===1:open===1)&&!pause&&!help&&!s.crash){pending=null;activate()}
  if(mode===1&&keys.KeyY&&!inspection&&!reading)activate();
  fx.begin();model.begin(open,cover);sound.update();
  if(s.cam){
   for(const m of model.mounts){
    const age=s.time-m.used,d=definitions[m.id];
    const scale=m.id===1?1:smooth(clamp((age/d.wait-.58)/.36));
    if(!scale||d.internal&&!open||m.id===1&&!cover)continue;
    anchor.copy(m.at);
    if(d.internal)anchor.y+=model.carriage.position.y;
    if(m.id===1)anchor.z+=.038*clamp(1-age/.09)**2;
    anchor.applyQuaternion(aircraft.quaternion).add(aircraft.position);
    model.put(m.id,anchor,aircraft.quaternion,scale)
   }
  }
  for(const e of pool)if(e.active)clip(e,s.time-e.start);
  if(open&&s.cam&&fx.light.intensity<.54*open){
   fx.light.position.set(0,-1.59,-2.38).applyQuaternion(aircraft.quaternion).add(aircraft.position);
   fx.light.color.setHex(0xc3e4ff);fx.light.intensity=.54*open
  }
  model.finishFrame();fx.finish()
 }
 return {reset,setStart,select,cycle,activate,update,state,bay,flares,definitions,model,fx,pool,
  get mode(){return mode},get current(){return definitions[mode]},get open(){return open},
  get cover(){return cover},get flareWait(){return Math.max(0,flareAt-s.time)},
  get shake(){return fx.shake},get active(){return pool.some(e=>e.active)}}
})();
