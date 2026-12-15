// Aircraft state. All simulation time is in seconds, rates and angles in radians.
const defaults={instruments:0,body:true,windOn:true,assist:false,level:false,damper:false,takeoff:false,parkAuto:false,labels:true,freeFuel:(new URLSearchParams(location.search).get('fuel')||'free')==='free',lookFollow:true,motion:window.ASTRA_CONFIG?.cameraShake!==false,speedFov:true,vol:true,volume:.72,voices:true,invert:false,sensitivity:1,fov:72,autoQuality:false,quality:2,hudBright:.96,hudSize:140,hudAuto:true,brightness:1,lightMode:1,panelLevel:.8,floodLevel:.66,guide:false};
const fresh=()=>({
 ...defaults,health:newAirframe(),timerStart:null,elapsed:0,orientation:new T.Quaternion(),velocity:vec(),rates:vec(),wind:vec(),momentum:vec(),
 mach:0,sonicAt:-9,sonicReady:true,wheelSpeed:0,travel:0,load:1,compression:.043,springV:0,headG:0,headSide:0,touchSpeed:0,alpha:0,slip:0,flaps:0,spoiler:0,yawInput:0,rollInput:0,pitchInput:0,
 time:0,airTime:0,autoClimb:0,impact:0,stall:false,clean:false,x:0,z:84,y:deck,floor:deck,heading:0,pitch:0,bank:0,v:0,vy:0,drift:0,
 engine:false,bat:false,bus:false,avionics:false,aux:false,auxRPM:0,charge:100,watts:0,live:false,boot:0,quick:false,phase:0,
 fuelOn:false,flow:0,temp:21,vtol:false,vectorGoal:0,hover:false,settle:0,lockX:null,lockZ:null,hold:false,flap:0,airbrake:false,power:0,rpm:0,fuel:100,vector:0,actuator:0,door:0,fan:0,
 gear:1,canopy:1,ground:true,brake:true,down:true,open:true,cam:false,mouse:false,nav:true,strobe:false,landing:false,hud:true,display:true,light:true,
 vent:true,demist:false,cabinTemp:23,fog:0,labels:true,north:true,range:4,pages:[1,0,2],target:0,
 trim:0,thrust:0,stickX:0,stickY:0,landings:0,test:0,ack:'',guardFuel:false,guardMax:false,quickTime:0,windOn:true
});
let s=fresh(),keys={},pause=false,help=false,msg='',until=0,audio;
const say=t=>{msg=t;until=performance.now()+2000};
const names=['Ford','Bora','Delta','Ege','Lodos'];
const knots=()=>Math.round(s.v*1.944),feet=()=>Math.round(s.y*3.281),heading=()=>((Math.round(s.heading/rad)%360)+360)%360;
function target(i=s.target){let [x,z]=ships[i],dx=x-s.x,dz=z-s.z;return {dx,dz,d:Math.hypot(dx,dz),angle:Math.atan2(dx,-dz)}}
function surface(x,z){return ships.findIndex(([a,b],i)=>i?x>=a-21&&x<=a+33&&Math.abs(z-b)<112:ford.on(x-a,z-b))}
// Fictional wear model. Integrate stress on the fixed physics clock.
// Acknowledgement belongs to an occurrence, not to its position in the list.
function newAirframe(){
 return {heat:0,engine:0,gear:0,hyd:0,flap:0,vector:0,bus:0,leak:0,glass:0,
  faults:new Map(),active:[],history:[],sequence:0,service:0,screen:'AIR',offset:0}
}
const warningRed='#ff6258';
const severityNames=['INFO','CAUTION','WARNING'];
const severityColor=n=>[cyan,amber,warningRed][n];
const stamp=t=>[Math.floor(t/60),Math.floor(t%60)].map(v=>String(v).padStart(2,'0')).join(':');
function journal(msg){
 const h=s.health.history;h.unshift({time:s.time,msg});if(h.length>32)h.pop()
}
function evaluateAlerts(){
 const h=s.health;
 let changed=false;
 function check(id,level,on,hint){
  const previous=h.faults.get(id);
  if(on){
   if(previous&&previous.level===level)return;
   h.faults.set(id,{id,level,hint,serial:++h.sequence,ack:false});
   journal(id);changed=true
  }else if(previous){
   h.faults.delete(id);journal('CLR  '+id);changed=true
  }
 }
 check('STALL',2,s.stall,'AIRSPEED LOW');
 check('ENGINE OFF',2,!s.ground&&!s.engine,'THRUST LOST');
 check('GEAR UP',2,!s.ground&&s.gear<.98&&s.y-s.floor<18&&s.vy<-.8,'LANDING GEAR');
 check('FUEL LEAK',2,h.leak>0,'FUEL LOSS');
 check('LOW FUEL',s.fuel<5?2:1,s.fuel<12,'FUEL RESERVE');
 check('BATTERY LOW',1,s.charge<12,'BUS VOLTAGE');
 check('ENG OVERHEAT',h.heat>.91?2:1,h.heat>=.68,'REDUCE THRUST');
 check('ENG LIMIT',1,h.engine>=.05,'THRUST LIMITED');
 check('GEAR UNSAFE',1,h.gear>=.42,'SLOW ACTUATOR');
 check('HYD PRESS LOW',1,h.hyd>=.4,'SLOW CONTROLS');
 check('FLAP ASYM',1,h.flap>=.45,'ROLL BIAS');
 check('VECTOR FAULT',1,h.vector>=.5,'LIMITED TRAVEL');
 check('BUS FAULT',1,h.bus>=.45,'MFD 1 OFFLINE');
 check('CANOPY DAMAGE',1,h.glass>.05,'CABIN NOISE');
 check('ENG HOT',0,h.heat>.42&&h.heat<.68,'THERMAL LOAD');
 check('GEAR LOAD',0,!s.ground&&s.v>167&&s.gear>.25&&h.gear<.42,'GEAR STRESS');
 check('FLAP LOAD',0,s.v>142&&s.flaps>.12&&h.flap<.45,'FLAP STRESS');
 check('LIFT LOAD',0,s.v>158&&s.vector>.47&&h.vector<.5,'VECTOR STRESS');
 check('HIGH G',0,!s.ground&&Math.abs(s.load)>6.5&&h.hyd<.4,'HYD STRESS');
 check('SERVICE',0,h.service>0,'ON DECK');
 if(changed){
  h.active=Array.from(h.faults.values()).sort((a,b)=>b.level-a.level||a.serial-b.serial);
  h.offset=0
 }
 const first=h.active[0];
 s.ack=first?.ack?first.id:'';
 return h.active
}
function caution(){return evaluateAlerts().find(a=>a.level>0)?.id||''}
function nextAlarm(){return evaluateAlerts().find(a=>a.level&&!a.ack)}
function confirmAlert(level){
 const r=evaluateAlerts().find(a=>!a.ack&&a.level>0&&(!level||a.level===level));
 if(!r)return say('NO NEW ALERTS');
 r.ack=true;s.ack=r.id;journal('ACK  '+r.id);say('ACK   /   '+r.id);
 window.speechSynthesis?.cancel()
}
function impactDamage(v){
 // Soft touchdowns do not cause wear. Only survivable impacts enter this branch.
 if(v<3.4)return;
 const h=s.health,q=clamp((v-3.4)/2.7);
 h.gear=clamp(h.gear+q*.98);h.hyd=clamp(h.hyd+q*.63);
 if(v>=5.1){h.glass=clamp(h.glass+q*.59);h.leak=.046}
 if(v>=5.65)h.bus=clamp(h.bus+.55);
 journal('IMPACT '+v.toFixed(1)+' M/S')
}
function parked(){return s.ground&&s.brake&&s.velocity.length()<.35&&s.power<.04}
function startService(){
 const h=s.health;
 if(h.service)return;
 if(!parked())return say('SERVICE   /   STOP · PARK · IDLE');
 if(s.charge>=12&&!(h.engine+h.gear+h.hyd+h.flap+h.bus+h.glass+h.leak+h.vector+h.heat))return say('NO REPAIR NEEDED');
 h.service=8;journal('CREW ON SITE');say('GROUND CREW   /   8 SEC')
}
function wearTick(dt){
 const h=s.health;
 if(h.service>0){
  if(!parked()){h.service=0;journal('SERVICE ABORT');say('SERVICE CANCELLED')}
  else if((h.service-=dt)<1e-6){
   const next=newAirframe();next.history=h.history;next.sequence=h.sequence;s.health=next;
   s.ack='';s.fuel=s.charge=100;journal('SERVICE DONE');say('GROUND CREW  /  COMPLETE');
   return
  }
 }
 const hot=s.engine&&s.power>.935&&s.rpm>.94;
 h.heat=clamp(h.heat+dt*(hot?1/82:s.power>.83?-.005:-.036));
 if(h.heat>.87&&hot)h.engine=clamp(h.engine+dt*.012);
 if(!s.ground){
  h.gear=clamp(h.gear+dt*clamp((s.v-167)/90)*s.gear*.06);
  h.flap=clamp(h.flap+dt*clamp((s.v-142)/85)*s.flaps*.064);
  h.hyd=clamp(h.hyd+dt*clamp((Math.abs(s.load)-6.5)/3)*.052);
  h.vector=clamp(h.vector+dt*clamp((s.v-158)/74)*clamp((s.vector-.47)*3)*.049);
 }
 if(s.live&&s.charge<8&&s.watts>500)h.bus=clamp(h.bus+.035*dt);
 if(h.engine>=1&&s.engine){shutdown();journal('ENGINE TRIP')}
}
function maxVector(){return s.health.vector>=.5?72:90}
function vectorTarget(){return s.live?Math.min(s.vectorGoal,maxVector()):0}
function fuelBurn(){return s.freeFuel?0:s.flow+s.health.leak}
function approachStart(){
 Object.assign(s,{engine:true,open:false,canopy:0,bat:true,bus:true,avionics:true,
  fuelOn:true,live:true,charge:100,rpm:1,boot:3,ground:false,brake:false,airTime:3,flow:.0385,
  x:0,y:deck+61,z:640,floor:0,down:true,gear:1,vtol:true,vectorGoal:90,
  actuator:1,vector:1,door:1,fan:1,power:.5,thrust:.5,
  target:0,range:1});
 viewPreset(1)
}
// Level attitude and balanced power for an airborne start. Initial state only, no controller stays active.
function trimStart(){
 if(s.ground)return;
 s.hold=s.hover=false;
 const mass=.89+.11*s.fuel/100,rho=Math.exp(-Math.max(0,s.y)/9400),speed=s.velocity.length();
 if(s.vector===1)s.power=G*mass/(19.62*rho**.43);
 else{
  const pressure=.00337*rho*speed*speed,cl=G*mass/pressure;
  s.orientation.multiply(tmpQ.setFromAxisAngle(omega.set(1,0,0),(cl-.414)/5.34));attitude();
  s.power=pressure*(.049+.066*cl*cl)/(18.87*rho**.54)
 }
 s.thrust=s.power
}
const powered=()=>s.bat&&(s.charge>0||s.auxRPM>.94||s.rpm>.93);
const checklist=[
 ['open','Canopy locked',()=>!s.open&&s.canopy<.01],
 ['bat','Battery',powered],['bus','Main bus',()=>s.live],
 ['avionics','Avionics',()=>s.avionics&&s.boot>=2.6],
 ['fuelOn','Fuel feed',()=>s.fuelOn&&s.fuel>0],
 ['aux','Auxiliary power',()=>s.auxRPM>.96||s.rpm>.97],
 ['engine','Engine stable',()=>s.engine&&s.rpm>.97],
 ['brake','Parking brake off',()=>!s.brake]
];
function shutdown(){s.engine=false;s.power=0;s.hold=s.quick=s.hover=false}
function startup(){
 if(s.health.engine>=1){s.quick=false;return say('ENGINE   /   SERVICE REQUIRED')}
 if(!checklist.slice(0,6).every(a=>a[2]()))return say('START INHIBIT  /  '+checklist.find(a=>!a[2]())[1]);
 s.engine=true
}
function step(){
 if(s.crash)return ['reset','Flight ended • R to restart'];
 if(s.stall)return ['','STALL  /  LOW AIRSPEED'];
 if(s.health.service)return ['','Crew working  /  Keep brake on and power idle'];
 if(s.ground&&s.health.engine>=1)return ['','SHIFT + G   Ground crew required'];
 if(s.ground&&s.health.active.some(a=>a.level>0)&&parked())return ['','SHIFT + I   Inspect systems    /    SHIFT + G   Ground crew'];
 if(!s.engine||s.rpm<.97){
  for(let i=0;i<7;i++){
   const [k,l,ok]=checklist[i];if(ok())continue;
   const pending=k==='open'?!s.open:s[k];
   return [pending?'':k,pending?({open:'Canopy closing',aux:'APU starting',avionics:'Avionics self-test',engine:'Engine accelerating'}[k]||l)+'…':(k==='open'?'SHIFT + 2':'9')+'    /    '+left.find(item=>item[0]===k)[1]]
  }
 }
 if(vectorMoving())return ['','VTOL TRANSITION   '+Math.round(s.vector*90)+'°'];
 if(s.brake&&s.ground)return ['brake','P   Release parking brake'];
 return ['',s.ground?(s.vtol?'W   Increase power above 50%':'W   Advance throttle to full'):'']
}
function adjust(k,d){
 const settings={lightMode:[1,0,3],panelLevel:[.1,0,1],floodLevel:[.1,0,1],volume:[.05,0,1],sensitivity:[.1,.3,2],brightness:[.05,.2,1],hudBright:[.05,.1,1],hudSize:[10,100,180],fov:[2,48,88]};
 if(k==='instruments'){s.instruments=1-s.instruments;return}
 if(k==='range'){s.range=clamp(s.range*2**d,.5,32);return}
 if(k==='quality'){const option=((s.autoQuality?3:s.quality)+d+4)%4;
  s.autoQuality=option===3;s.quality=s.autoQuality?1:option;
  flightPerf.reset();resize();say(flightPerf.name);return}
 const [step,min,max]=settings[k];s[k]=clamp(s[k]+step*d,min,max);
 if(k==='lightMode')s.light=s.lightMode!==0;
 if(k==='fov'&&!s.cam)zoom=s.fov
}
const fineHold=()=>!!(keys.ShiftLeft||keys.ShiftRight);
function holdMode(){
 return fineHold()?'PRECISION':Math.abs(s.pitchInput)+Math.abs(s.rollInput)>.012?'TRANSLATE':'POS HOLD'
}
function vectorMoving(){return Math.abs(s.vector*90-vectorTarget())>.05}
function liftMode(){
 return ['CRUISE','ASSIST','SHORT','HYBRID','APPROACH','TRANSIT','VERTICAL'][Math.round(s.vector*6)]
}
function selectVector(angle){
 if(!powered()&&!s.quick)return say('BATTERY OFF');
 const next=clamp(Math.round(angle),0,90);
 if(next===s.vectorGoal)return;
 if(s.hover&&next<90){
  s.hover=false;s.lockX=s.lockZ=null;
  if(next===0&&s.assist){s.power=1;say('TRANSITION  /  MAX POWER')}
 }
 s.vtol=next>0;s.vectorGoal=next;s.hold=false
}
// Anchor in world space, stick in heading space. Release captures a short stopping path.
const hoverRates={cruise:12,vertical:5,fine:1.05,fineVertical:.45};
function translateHold(right,pitch){
 const sn=Math.sin(s.heading),cs=Math.cos(s.heading),v=s.velocity;
 const speed=(fineHold()?hoverRates.fine:hoverRates.cruise)/Math.max(1,Math.hypot(right,pitch));
 const vx=(right*cs-pitch*sn)*speed,vz=(right*sn+pitch*cs)*speed;
 // Brake first, then anchor. An anchor set at speed would pull the aircraft past it and back.
 if(Math.abs(right)+Math.abs(pitch)>.0001||s.lockX===null&&Math.hypot(v.x,v.z)>3){
  s.lockX=s.lockZ=null;
  const dx=vx-v.x,dz=vz-v.z;
  const braking=v.x*dx+v.z*dz<0;
  const gain=Math.min(3,(braking?12:9)/Math.max(.001,Math.hypot(dx,dz)));
  acc.x=dx*gain;acc.z=dz*gain;
 }else{
  if(s.lockX===null){
   const stop=Math.max(.32,Math.hypot(v.x,v.z)/24+.08);
   s.lockX=s.x+v.x*stop;s.lockZ=s.z+v.z*stop
  }
  acc.x=clamp((s.lockX-s.x)*9-v.x*6,-12,12);
  acc.z=clamp((s.lockZ-s.z)*9-v.z*6,-12,12)
 }
}

function action(k){
 if(k==='reset'){
  desk.home=false;desk.handle('Flight');
  burn=0;optics.reset();stores.reset();inspection=reading=rightClick=null;drag='';
  const old=s;s=fresh();for(const key in defaults)s[key]=old[key];s.light=s.lightMode!==0;
  keys={};accumulator=0;lastView=-1;focusWeight=0;hits=[];hovered='';pause=help=false;viewPreset(1);orbit=0;elev=.21;distance=18;until=0;return
 }
 if(k==='help'){help=!help;keys={};return}
 if(k==='pause'){if(desk.home&&!help){desk.handle(!s.crash?'back':'Flight');return}if(help)help=false;else pause=!pause;keys={};return}
 if(k.startsWith('desk:')){desk.handle(k.slice(5));return}
 if(pause&&!help&&k.startsWith('menu:')){
  const [,name,dir]=k.split(':');
  if(dir)adjust(name,+dir);else s[name]=!s[name];
  return
 }
 if(help||pause)return;
 if(k==='cam'){viewPreset(s.cam?1:5);return}
 if(k==='clean'){s.clean=!s.clean;return}
 if(k.startsWith('view')){viewPreset(+k.slice(4));return}
 if(s.crash)return;
 if(k==='status'){
  if(!s.live||!s.avionics||!s.display)return say('SYS   /   NO DISPLAY POWER');
  if(reading&&focusedPane===2&&s.pages[2]===7){closeFocus();return}
  const previous=reading||saveCamera();
  action('page:2:7');s.health.screen=evaluateAlerts().length?'ALERTS':'AIR';s.health.offset=0;
  viewPreset(3);focusDisplay(2);reading=previous;return
 }
 if(k.startsWith('health:')){healthCommand(k.slice(7));return}
 if(k.startsWith('eo:')){optics.command(k.slice(3));return}
 if(deckAction(k))return;
 if(k==='light'&&!s.light&&s.lightMode===0)s.lightMode=1;
 if(k==='training'||k==='previousStore'){stores.cycle(k==='training'?1:-1);return}
 if(k==='preview'){stores.activate();return}
 if(k==='stores'){action('page:2:10');return}
 if(k==='flares'){stores.flares();return}
 if(k==='bay'){stores.bay();return}
 if(k.startsWith('store:')){stores.select(+k.slice(6));return}
 if(k.startsWith('wx:')){weather.command(k.slice(3));weather.tick(0);return}
 if(k.startsWith('rd:focus:')){focusDisplay(+k.slice(9));return}
 if(k.startsWith('rd:')){radio.command(k.slice(3));return}
 if(k.startsWith('page:')){
  const [,i,j]=k.split(':');if(!pageNames[j])return;
  optics.pageChange(+i,+j);
  if(+j===8)radio.scan();
  lastDisplay=-1;
  s.pages[i]=+j;return
 }
 if(k.startsWith('ship:')){s.target=+k.slice(5);return}
 if(k.startsWith('adj:')){const [,key,d]=k.split(':');adjust(key,+d);return}
 if(['bat','bus','fuelOn','aux','avionics','engine','open'].includes(k))s.quick=false;
 switch(k){
 case 'mouse':s.mouse=!s.mouse;neutralStick();if(s.mouse&&!s.cam)viewPreset(1);break;
 case 'quick':if(s.ground&&!s.engine&&!s.quick){
   if(!s.fuel)return say('REFUEL REQUIRED');
   if(s.charge<=0)return say('BATTERY EMPTY   /   RESET');
   s.brake=true;s.open=false;s.quick=true;s.quickTime=0;s.phase=0;s.power=0
  }break;
 case 'open':if(!s.ground||s.engine||s.v>1)return say('STOP ENGINE FIRST');s.open=!s.open;break;
 case 'bat':case 'fuelOn':case 'bus':s[k]=!s[k];if(!s[k]){s.aux=false;shutdown()}break;
 case 'aux':if(!s.aux&&!(s.live&&s.fuelOn&&s.fuel))return say('CHECK MAIN BUS AND FUEL');s.aux=!s.aux;break;
 case 'engine':if(!s.engine)startup();else if(s.ground)shutdown();else say('ENGINE STOP INHIBITED');break;
 case 'vtol':selectVector(s.vectorGoal===90?0:90);break;
 case 'angleUp':case 'angleDn':selectVector(s.vectorGoal+(k==='angleUp'?5:-5));break;
 case 'flap':s.flap=(s.flap+1)%4;break;
 case 'flapUp':case 'flapDn':s.flap=clamp(s.flap+(k==='flapDn'?1:-1),0,3);break;
 case 'brake':s.brake=!s.brake;break;
 case 'down':if(s.ground)return say('GEAR LOCKED ON DECK');s.down=!s.down;break;
 case 'hover':if(maxVector()<90||s.vectorGoal!==90||s.vector<.98||!s.engine||!s.live||s.ground)return say('VTOL NOT READY');s.hover=!s.hover;s.lockX=s.lockZ=null;if(s.hover){s.power=.5;s.hold=false;s.holdAlt=s.y+Math.sign(s.vy)*s.vy*s.vy/13;s.trim=0;neutralStick()}break;
 case 'hold':if(s.ground||!s.engine)return say('AIRBORNE ONLY');s.hold=!s.hold;s.hover=false;s.holdAlt=s.y;break;
 case 'target':case 'prev':s.target=(s.target+(k==='prev'?4:1))%5;say('NAV  /  '+names[s.target]);break;
 case 'near':s.target=ships.map((_,i)=>i).sort((a,b)=>target(a).d-target(b).d)[0];break;
 case 'range':s.range=s.range>=32?.5:s.range*2;break;
 case 'plus':case 'minus':adjust('brightness',k==='plus'?1:-1);break;
 case 'up':case 'dn':s.trim=clamp(s.trim+(k==='up'?.025:-.025),-.25,.25);say('TRIM  '+Math.round(s.trim*100)+'%');break;
 case 'center':s.trim=s.stickX=s.stickY=0;viewPreset(1);break;
 case 'idle':s.power=0;s.hover=s.hold=false;break;
 case 'full':if(s.engine){s.power=1;s.hover=false;s.hold=false}break;
 case 'pfd':case 'map':case 'sys':s.pages[1]=['pfd','map','sys'].indexOf(k);break;
 case 'lampTest':s.lampTime=s.time+1.25;break;
 case 'test':if(s.live)s.test=s.time+2.6;else say('BUS OFF');break;
 case 'ack':confirmAlert();break;
 case 'warnAck':confirmAlert(2);break;
 case 'cautAck':confirmAlert(1);break;
 case 'service':startService();break;
 case 'refuel':if(s.ground&&s.v<.1){s.fuel=100;say('TANKS FULL')}else say('STOP ON DECK FIRST');break;
 case 'quality':adjust(k,1);break;
 default:if(typeof s[k]==='boolean')s[k]=!s[k]
 }
}
const smooth=t=>t*t*(3-2*t);
const engineSpeed=()=>s.rpm*(.57+.43*s.thrust);
const startupSteps=[[.36,'bat'],[.89,'bus'],[1.4,'avionics'],[1.85,'fuelOn'],[2.25,'aux'],[2.7,'light'],[3.1,'nav']];
function systemsTick(dt,slew,damp){
 wearTick(dt);
 if(s.hover&&maxVector()<90){s.hover=false;s.lockX=s.lockZ=null}
 if(s.quick){
  s.quickTime+=dt;
  const next=startupSteps[s.phase];
  if(next&&s.quickTime>=next[0]){s[next[1]]=next[1]!=='light'||s.lightMode!==0;s.phase++}
  if(!next&&!s.engine&&s.auxRPM>=.99&&s.boot>=2.6&&s.canopy===0)startup();
  if(s.engine&&s.rpm>=.99){s.aux=false;s.quick=false;say('c0detnr   /   ENGINE STABLE')}
 }
 slew('canopy',+s.open,.318);
 s.live=powered()&&s.bus;
 s.boot=s.live&&s.avionics?Math.min(3,s.boot+dt):0;
 if(!s.live||!s.fuel){s.aux=false;if(s.engine)shutdown()}
 slew('auxRPM',+s.aux,s.aux?.39:.34);
 slew('rpm',+s.engine,s.engine?.219:.134);
 s.watts=powered()?40+(s.live?110+220*s.avionics+135*s.display*s.avionics*s.brightness+72*s.vent+96*s.demist+90*s.landing+48*s.light+38*s.nav+60*s.hud+27*s.strobe+350*(s.aux&&s.auxRPM<.96):0):0;
 s.charge=clamp(s.charge+dt*((s.live&&(s.rpm>.94||s.auxRPM>.96)?1550:0)-s.watts)/7800,0,100);
 damp('cabinTemp',s.open?29:s.live&&s.vent?21:32, .07);
 damp('fog',!s.open&&(!s.vent||!s.live)&&!(s.demist&&s.live)?.14:0,s.demist?.55:.085);
 slew('gear',+s.down,.41*(1-.79*s.health.gear));
 slew('actuator',vectorTarget()/90,.165*(1-.67*s.health.vector));
 s.vector=s.actuator;s.door=smooth(clamp(s.actuator*2.35));
 damp('fan',engineSpeed()*s.door,3);if(s.fan<1e-5)s.fan=0;
 damp('temp',21+340*s.rpm+385*s.thrust+17*s.auxRPM+165*s.health.heat,s.engine?.69:.116);
 s.flow=(.009+.059*s.thrust)*s.rpm+.0021*s.auxRPM;
 s.fuel=Math.max(0,s.fuel-dt*fuelBurn());if(!s.fuel){s.aux=false;shutdown()}
}
// Simplified force-based flight model. SI units. Local right/up/aft axes.
// The controller requests angular rates; forces, not the camera, determine the trajectory.
const G=9.81, tmpQ=new T.Quaternion(), euler=new T.Euler(0,0,0,'YXZ');
const rel=vec(),local=vec(),forward=vec(),upAxis=vec(),rightAxis=vec(),liftDir=vec(),acc=vec(),omega=vec();
function attitude(){
 euler.setFromQuaternion(s.orientation,'YXZ');s.heading=-euler.y;s.pitch=euler.x;s.bank=-euler.z
}
function simulate(dt){
 if(s.crash)return;
 s.time+=dt;
 const slew=(key,goal,rate)=>s[key]+=clamp(goal-s[key],-rate*dt,rate*dt);
 const damp=(key,goal,k)=>s[key]=mix(s[key],goal,1-Math.exp(-dt*k));
 const input=(a,b)=>+!!keys[a]- +!!keys[b];
 systemsTick(dt,slew,damp);
 slew('flaps',s.flap/3,.55*(1-.6*s.health.hyd));slew('spoiler',+s.airbrake,1.33);
 // Hover and hold forces fade in, so engaging them at speed does not jolt the aircraft.
 s.settle=s.hover||s.hold?Math.min(1,s.settle+dt*1.25):0;
 let throttleInput=input('KeyW','KeyS');
 if(s.hover&&s.engine){
  if(throttleInput){
   const rate=fineHold()?hoverRates.fineVertical:hoverRates.vertical;
   s.holdAlt=clamp(s.holdAlt+throttleInput*dt*rate,s.y-5.8,s.y+5.8)
  }
 }else if(throttleInput&&s.engine){
  s.power=clamp(s.power+throttleInput*dt*(s.vtol?.226:.412));s.hover=false;
  if(s.vtol)s.hold=false
 }
 damp('thrust',s.rpm**2*s.power*(1-.52*s.health.engine),s.power>s.thrust?2.12:3.32);

 const mass=.89+.11*s.fuel/100,rho=Math.exp(-Math.max(0,s.y)/9400);
 const t=s.time,vel=s.velocity,q=s.orientation;
 let windScale=+s.windOn*clamp((s.y-deck)/44);
 s.wind.set(2.6+1.8*Math.sin(t*.38+s.z*.004),.54*Math.sin(t*.93+s.x*.018)+.19*Math.sin(t*4.12+s.z*.054)+.08*Math.sin(t*7.2),1.35*Math.cos(t*.302)).multiplyScalar(windScale);
 rel.copy(vel).sub(s.wind);s.v=rel.length();
 // Altitude-dependent approximation for the game. Re-arm below the transition band.
 s.mach=s.v/Math.sqrt(1.4*287.05*(288.15-.0065*clamp(s.y,0,11000)));
 if(s.mach<.97)s.sonicReady=true;
 if(s.sonicReady&&s.mach>=1&&!s.ground){s.sonicAt=s.time;s.sonicReady=false}
 local.copy(rel).applyQuaternion(tmpQ.copy(q).invert());
 let speed=Math.max(0,-local.z),airspeed=Math.hypot(speed,local.y);
 s.alpha=Math.atan2(-local.y,Math.max(2,speed));s.slip=Math.atan2(local.x,Math.max(4,speed));
 let f=s.vector,tilt=f*PI/2,liftMix=Math.sin(tilt);
 const wingSpeed=clamp((speed-15)/35),vt=liftMix*(1-.74*wingSpeed);
 const throttle=s.thrust,locked=s.brake&&s.ground;
 const dynamic=.00337*rho*airspeed*airspeed/mass;
 const pitch=clamp(s.stickY+input('ArrowDown','ArrowUp')+s.trim,-1,1),roll=clamp(s.stickX+input('ArrowRight','ArrowLeft'),-1,1);
 damp('rollInput',s.hover?roll*(fineHold()?.055:.18):roll,7);damp('pitchInput',s.hover?pitch*(fineHold()?.05:.19):pitch,7);damp('yawInput',input('KeyD','KeyA'),6);
 let pitchDemand=s.pitchInput,rollDemand=s.rollInput;
 const clBase=.414+.347*s.flaps,clSlope=5.34;
 const required=clamp((G*(1-liftMix)/Math.max(.1,dynamic*Math.max(.48,Math.cos(s.bank)))-clBase)/clSlope,-.093,.225);
 const trimAngle=required*wingSpeed*Math.cos(s.bank);
 const flyPath=Math.atan2(vel.y,Math.max(5,Math.hypot(vel.x,vel.z)));
 const lowSpeed=clamp((speed-8)/30);
 let pitchRate,bankRate,yawRate;
 // Ground steering, assisted attitude control and direct rate mode share the same integrator.
 if(s.ground){
  const auto=s.assist&&s.takeoff&&throttle>.71;
  let rotation=lowSpeed*(auto?.202:0)*clamp((speed-32)/10)*(1-f);
  rotation+=Math.max(0,pitchDemand)*.223*lowSpeed;
  pitchRate=(clamp(rotation,0,.221)-s.pitch)*6;bankRate=-s.bank*7;
  yawRate=s.yawInput*.465*clamp(speed/3)*clamp(1-speed/66)
 }else{
  let coord=clamp(G*Math.tan(clamp(s.bank,-1.27,1.27))/Math.max(25,speed),-.69,.69);
  const bankGoal=rollDemand*mix(1.28,.348,vt);
  // A deliberate pitch command overrides altitude hold on an airborne start.
  if(s.hold&&!s.hover&&Math.abs(pitch-s.trim)>.12)s.hold=false;
  const stickPitch=pitchDemand-s.trim;
  const pathGoal=s.hold?clamp((s.holdAlt-s.y)*.007,-.217,.217):s.trim*.608+s.autoClimb;
  let goal=trimAngle+pathGoal+clamp((pathGoal-flyPath)*.27,-.066,.066);
  // At low speed allow the nose to drop. Excessive AoA still stalls the wing.
  if(speed<46&&f<.6)goal=Math.min(goal,flyPath+.21);
  const assisted=s.assist||s.hold||s.hover;
  // ASSIST coordinates up to about 60 degrees of bank. Beyond that, and under a deliberate pull, the pilot flies.
  const aid=assisted?smooth(clamp((1.22-Math.abs(s.bank))/.17)):0;
  const path=clamp((goal-s.pitch)*2.53,-.89,.89)*(1-clamp(Math.abs(stickPitch)/.2));
  const lean=clamp((pitchDemand*.256-s.pitch)*2.53,-.89,.89);
  const track=mix(path,lean,vt)*aid,turn=coord*lowSpeed*(1-vt)*aid;
  // The stick always commands a rate about the wing axis, never a world heading.
  const limit=assisted?clamp((.27-s.alpha*Math.sign(stickPitch))/.09):1;
  const pull=(assisted?stickPitch*limit:pitchDemand)*mix(1.06*lowSpeed,.73,vt)*(1-vt*aid);
  pitchRate=pull+track+turn*Math.sin(s.bank);
  bankRate=assisted&&(s.level||s.hover||s.hold)?clamp((bankGoal-s.bank)*2.8,-2.2,2.2):rollDemand*mix(2.56*lowSpeed,.78,vt);
  // The fin keeps the nose in the airstream while gravity bends a banked flight path.
  const weathercock=G*Math.sin(s.bank)*Math.cos(s.pitch)/Math.max(25,speed)*lowSpeed*(1-vt);
  yawRate=weathercock+s.yawInput*mix(.35,.77,vt)+clamp(s.slip*1.41,-.47,.47)*lowSpeed;
  // Hover translation must not weathercock into a crosswind.
  if(s.hover)yawRate=s.yawInput*.77-track*Math.sin(s.bank);
  if(!assisted&&s.damper&&vt<.5)pitchRate+=clamp((trimAngle-s.alpha)*.9,-.42,.42);
 }
 s.autoClimb*=Math.exp(-dt*.62);
 let rate=s.rates;
 // Principal moments, body torque and transport of angular momentum (Euler equations).
 const ix=3.1*mass,iy=3.65*mass,iz=1.46*mass,authority=(s.ground||s.damper||s.hover?1:.56)*(1-.64*s.health.hyd);
 bankRate+=s.flaps*s.health.flap*.39;
 const L=s.momentum.set(ix*rate.x,iy*rate.y,iz*rate.z);
 omega.crossVectors(rate,L);
 rate.x+=dt*(5.95*(pitchRate-rate.x)*authority-omega.x/ix);
 rate.y+=dt*(5*(-yawRate-rate.y)*authority-omega.y/iy);
 rate.z+=dt*(6.7*(-bankRate-rate.z)*authority-omega.z/iz);
 const r=rate.length();if(r>1e-7)q.multiply(tmpQ.setFromAxisAngle(omega.copy(rate).normalize(),r*dt)).normalize();
 attitude();
 forward.set(0,0,-1).applyQuaternion(q);upAxis.set(0,1,0).applyQuaternion(q);rightAxis.set(1,0,0).applyQuaternion(q);
 // Lift acts perpendicular to the airstream. Parasite drag, induced drag and sideslip
 // share the same air-relative velocity; wheels and brakes use surface velocity.
 const absA=Math.abs(s.alpha),breakaway=clamp((absA-.273-.036*s.flaps)/.345);
 let cl=clamp(clBase+clSlope*s.alpha,-1.36,1.89+.24*s.flaps)*(1-.83*breakaway);
 const cd=.049+.066*cl*cl+.041*s.gear+.077*s.flaps+.32*s.spoiler+.21*f+.55*breakaway;
 const wing=clamp(speed/14),groundBoost=1+.069*clamp(1-(s.y-s.floor)/4);
 let lift=dynamic*cl*wing*groundBoost*(1-s.health.flap*s.flaps*.17);
 const drag=.00337*rho*s.v*cd/mass;
 liftDir.crossVectors(rightAxis,rel).normalize();
 const jet=18.87*throttle*rho**.54/mass;
 const vertical=throttle*19.62*liftMix*rho**.43/mass;
 acc.copy(rel).multiplyScalar(-drag).addScaledVector(liftDir,lift)
    .addScaledVector(forward,jet*Math.cos(tilt)).addScaledVector(upAxis,vertical)
    .addScaledVector(rightAxis,-local.x*(.029*speed+.05));
 // Hover augmentation counters drift with limited authority. Power still controls total lift.
 if(f>.001&&!s.ground&&(s.assist||s.hold||s.hover)){
  let fore=vel.dot(forward),side=vel.dot(rightAxis);
  let assist=liftMix*throttle*2;
  if(s.hover){const {x,z}=acc;translateHold(roll,pitch);acc.x=mix(x,acc.x,s.settle);acc.z=mix(z,acc.z,s.settle)}
  else{
   acc.addScaledVector(forward,clamp(-fore*.228,-6.4,6.4)*assist);
   acc.addScaledVector(rightAxis,clamp(-side*.287,-5,5)*assist)
  }
  if((s.hover||s.hold)&&s.engine){
   let command=s.hover?clamp((s.holdAlt-s.y)*3.6-vel.y*3.8,-9,9):
    clamp((s.holdAlt-s.y)*1.77-vel.y*2.57,-7.5,7.5);
   acc.y+=clamp(command+G-acc.y,-Math.max(vertical,4),9.5)*f*s.settle
  }else acc.y-=clamp(vel.y*.525,-8,8)*liftMix;
 }
 s.load=mix(s.load,acc.dot(upAxis)/G,1-Math.exp(-dt*5));acc.y-=G;
 s.stall=!!(!s.ground&&f<.51&&s.airTime>.66&&(breakaway>.1||speed<31));
 if(s.ground){
  let sin=Math.sin(s.heading),cos=Math.cos(s.heading);
  let sideways=vel.x*cos+vel.z*sin,travel=vel.x*sin-vel.z*cos;
  let friction=Math.min(Math.abs(travel)/dt,keys.Space||s.brake?16.8:.32);
  acc.x-=sin*Math.sign(travel)*friction+cos*sideways*10;
  acc.z+=cos*Math.sign(travel)*friction-sin*sideways*10;
  if(locked&&Math.abs(travel)<.28){vel.set(0,0,0);acc.set(0,0,0)}
  if(acc.y<.01||locked)acc.y=Math.min(0,acc.y);
 }
 vel.addScaledVector(acc,dt);s.travel=vel.dot(forward);s.drift=vel.dot(rightAxis);
 s.x+=vel.x*dt;s.z+=vel.z*dt;
 const i=surface(s.x,s.z);
 const groundV5=i<0?worldAtlasV5.contact(s.x,s.z,s.y):null;
 s.floor=i<0?groundV5.y:deck;
 if(i<0 && s.y<s.floor-.2){s.crash=groundV5.reason;return}
 if(i>=0&&s.y<deck-.20){s.crash='Deck edge impact';return}
 if(i>=0){
  let dx=s.x-ships[i][0],dz=s.z-ships[i][1];
  const hit=i?Math.abs(dx-23)<10&&Math.abs(dz+15)<21&&s.y<deck+23&&'Tower impact':ford.hit(dx,dz,s.y-deck);
  if(hit){s.crash=hit;return}
 }
 s.y+=vel.y*dt;
 if(s.y<=s.floor){
  if(i<0&&(!groundV5.landable||(!s.ground&&groundV5.pad&&s.v>9)))s.crash=groundV5.reason;
  else if(!s.ground&&s.airTime>.14){
   if(s.gear<.98)s.crash='Gear up on landing';
   else if(vel.y< -6.1||Math.abs(s.bank)>.298||Math.abs(s.pitch)>.37||s.v>79||Math.abs(s.drift)>12)s.crash='Hard landing';
   else {
    s.touchSpeed=s.impact=Math.max(0,-vel.y);impactDamage(s.touchSpeed);s.springV=.83*s.touchSpeed;s.landings++;s.power=0;s.brake||=s.parkAuto;
    s.hold=s.hover=false;s.autoClimb=0;say((i<0?groundV5.name:names[i])+' • Landing '+s.landings+'   /   '+s.impact.toFixed(1)+' m/s')
   }
  }
  s.y=s.floor;vel.y=0;s.ground=true;s.airTime=0;s.load=1
 }else{
  if(s.ground&&s.assist&&s.takeoff&&f<.15&&speed>30)s.autoClimb=.104;
  s.ground=false;s.airTime+=dt
 }
 damp('wheelSpeed',s.ground?s.travel:0,s.ground?25:s.gear<.91?4:.5);
 s.springV+=dt*(190*((s.ground?.043:0)-s.compression)-17*s.springV);
 s.compression=clamp(s.compression+s.springV*dt,0,.19);
 if(s.compression===0&&s.springV<0||s.compression===.19&&s.springV>0)s.springV=0;
 s.impact*=Math.exp(-dt*4);s.vy=vel.y;
 // Fixed-step pilot inertia stays independent of rendering and never feeds back into flight.
 damp('headG',clamp(s.load-1,-2.5,5),8);
 damp('headSide',clamp(-rate.z*.007+s.slip*.018,-.022,.022),10);
 evaluateAlerts()
}
