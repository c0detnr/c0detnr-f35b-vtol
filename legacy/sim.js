const fresh=()=>({
 orientation:new T.Quaternion(),velocity:vec(),rates:vec(),wind:vec(),
 travel:0,load:1,compression:0,alpha:0,slip:0,flaps:0,spoiler:0,yawInput:0,rollInput:0,pitchInput:0,
 engine:false,bat:false,bus:false,vtol:false,fuelOn:false,hover:false,hold:false,flap:false,airbrake:false,
 airTime:0,autoClimb:0,impact:0,stall:false,clean:false,x:0,z:84,y:deck,floor:deck,time:0,heading:0,pitch:0,bank:0,v:0,vy:0,drift:0,power:0,rpm:0,fuel:100,vector:0,gear:1,canopy:1,ground:true,brake:true,down:true,open:true,cam:false,mouse:false,vol:true,nav:true,hud:true,display:true,light:true,assist:true,labels:true,range:4,page:0,target:1,brightness:1,trim:0,thrust:0,stickX:0,stickY:0,landings:0});
let s=fresh(),keys={},pause=false,help=false,msg='',until=0,audio;
const say=t=>{msg=t;until=performance.now()+2500};
const names=['Astra','Bora','Delta','Ege','Lodos'];
const knots=()=>Math.round(s.v*1.944),feet=()=>Math.round(s.y*3.281),heading=()=>((Math.round(s.heading/rad)%360)+360)%360;
function target(i=s.target){let [x,z]=ships[i],dx=x-s.x,dz=z-s.z;return {dx,dz,d:Math.hypot(dx,dz),angle:Math.atan2(dx,-dz)}}
function surface(x,z){return ships.findIndex(([a,b])=>x>=a-21&&x<=a+33&&Math.abs(z-b)<112)}
function shutdown(){s.engine=false;s.power=0;s.hold=s.auto=s.hover=false}
function startup(){
 if(!s.bat||!s.fuelOn||!s.bus||s.open||s.canopy>.01||!s.fuel)return say('Kanopiyi kapat • BAT, BUS ve FUEL aç');
 s.engine=true
}
function step(){
 if(s.crash)return ['reset','Uçuş sonlandı • R ile yeniden başla'];
 if(s.open)return ['open','Kanopiyi kapat'];
 if(!s.bat)return ['bat','Bataryayı aç'];
 if(!s.bus)return ['bus','Aviyonikleri aç'];
 if(!s.fuelOn)return ['fuelOn','Yakıtı aç'];
 if(s.canopy>.01)return ['','Kanopi kapanıyor…'];
 if(!s.engine)return ['engine','Motoru çalıştır'];
 if(s.rpm<.98)return ['','Motor hızlanıyor…'];
 if(s.vtol&&s.vector<.99)return ['','VTOL geçişi  '+Math.round(s.vector*100)+'%'];
 if(s.brake&&s.ground)return ['brake','Park frenini bırak'];
 if(s.ground)return ['',s.vtol?'W ile gücü %50 üzerine çıkar':'W ile tam gaz ver • M ile uçuşa geç'];
 if(s.stall)return ['','Düşük hız • Tutunma kaybı'];
 return ['',s.vtol?'H ile havada sabitle • S ile alçal':'M fare modu   /   C kamera   /   ? yardım']
}
function action(k){
 if(k==='reset'){let vol=s.vol;s=fresh();s.vol=vol;keys={};pause=help=false;viewPreset(1);orbit=0;elev=.21;distance=18;until=0;return}
 if(k==='help'){help=!help;keys={};return}
 if(k==='pause'){if(help)help=false;else pause=!pause;keys={};return}
 if(k==='vol'){s.vol=!s.vol;return}
 if(help||pause)return;
 if(k==='cam'){viewPreset(s.cam?1:5);return}
 if(k==='clean'){s.clean=!s.clean;return}
 if(k.startsWith('view')){viewPreset(+k.slice(4));return}
 if(s.crash)return;
 switch(k){
 case 'mouse':s.mouse=!s.mouse;s.stickX=s.stickY=0;if(s.mouse&&!s.cam)viewPreset(1);break;
 case 'quick':if(s.ground&&!s.engine){s.open=false;s.bat=s.bus=s.fuelOn=s.quick=true}break;
 case 'open':if(!s.ground||s.engine||s.v>1)return say('Kanopi için motoru durdur');s.quick=false;s.open=!s.open;break;
 case 'bat':case 'fuelOn':case 'bus':s[k]=!s[k];if(!s[k]){s.quick=false;shutdown()}break;
 case 'engine':if(!s.engine)startup();else if(s.ground){s.quick=false;shutdown()}else say('Uçuşta motor koruması açık');break;
 case 'vtol':if(!s.bat)return say('Önce BAT aç');s.vtol=!s.vtol;
 if(!s.vtol&&s.hover&&s.assist&&!s.ground){s.power=1;say('Geçiş desteği • Tam gaz')}
 s.hover=false;s.hold=false;break;
 case 'brake':s.brake=!s.brake;break;
 case 'down':if(s.ground)return say('İniş takımı güvertede kilitli');s.down=!s.down;break;
 case 'hover':if(!s.vtol||s.vector<.98||!s.engine)return say('Önce VTOL geçişini tamamla');s.hover=!s.hover;if(s.hover){s.power=.5;s.hold=false;s.holdAlt=s.y+Math.sign(s.vy)*s.vy*s.vy/13;s.trim=0;s.stickX=s.stickY=0}break;
 case 'hold':if(s.ground)return say('İrtifa tutma uçuşta kullanılabilir');s.hold=!s.hold;s.hover=false;s.holdAlt=s.y;break;
 case 'target':case 'prev':s.target=(s.target+(k==='prev'?4:1))%5;say('Hedef  /  '+names[s.target]);break;
 case 'near':s.target=ships.map((_,i)=>i).sort((a,b)=>target(a).d-target(b).d)[0];break;
 case 'range':s.range=s.range>=16?1:s.range*2;break;
 case 'plus':case 'minus':s.brightness=clamp(s.brightness+(k==='plus'?.15:-.15),.25,1);break;
 case 'up':case 'dn':s.trim=clamp(s.trim+(k==='up'?.025:-.025),-.25,.25);say('Trim  '+Math.round(s.trim*100)+'%');break;
 case 'center':s.trim=s.stickX=s.stickY=0;viewPreset(1);break;
 case 'idle':s.power=0;s.hover=s.hold=false;break;
 case 'full':if(s.engine){s.power=1;s.hover=false;s.hold=false}break;
 case 'pfd':case 'map':case 'sys':s.page=['pfd','map','sys'].indexOf(k);break;
 case 'test':s.test=s.time+2;break;
 case 'refuel':if(s.ground&&s.v<.1){s.fuel=100;say('Depo dolu')}else say('İkmal için gemide dur');break;
 default:s[k]=!s[k]
 }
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
 slew('canopy',+s.open,.345);
 if(s.quick&&!s.canopy){startup();s.quick=false}
 slew('rpm',+s.engine,s.engine?.267:.187);slew('gear',+s.down,.41);
 slew('vector',s.vtol&&s.bat?1:0,.169);
 slew('flaps',+s.flap,.55);slew('spoiler',+s.airbrake,1.33);
 let throttleInput=input('KeyW','KeyS');
 if(throttleInput&&s.engine){
  s.power=clamp(s.power+throttleInput*dt*(s.vtol?.226:.412));s.hover=false;
  if(s.vtol)s.hold=false
 }
 damp('thrust',s.rpm**2*s.power,s.power>s.thrust?2.12:3.32);
 s.fuel=Math.max(0,s.fuel-dt*(.009+.059*s.thrust)*s.rpm);if(!s.fuel)shutdown();
 const mass=.89+.11*s.fuel/100,rho=Math.exp(-Math.max(0,s.y)/9400);
 const t=s.time,vel=s.velocity,q=s.orientation;
 let windScale=clamp((s.y-deck)/44);
 s.wind.set(2.6+1.8*Math.sin(t*.38+s.z*.004),.54*Math.sin(t*.93+s.x*.018),1.35*Math.cos(t*.302)).multiplyScalar(windScale);
 rel.copy(vel).sub(s.wind);s.v=rel.length();local.copy(rel).applyQuaternion(tmpQ.copy(q).invert());
 let speed=Math.max(0,-local.z),airspeed=Math.hypot(speed,local.y);
 s.alpha=Math.atan2(-local.y,Math.max(2,speed));s.slip=Math.atan2(local.x,Math.max(4,speed));
 let f=s.vector,tilt=f*PI/2,liftMix=Math.sin(tilt);
 const wingSpeed=clamp((speed-15)/35),vt=liftMix*(1-.74*wingSpeed);
 const throttle=s.thrust,locked=s.brake&&s.ground;
 const dynamic=.00337*rho*airspeed*airspeed/mass;
 const pitch=clamp(s.stickY+input('ArrowDown','ArrowUp')+s.trim,-1,1),roll=clamp(s.stickX+input('ArrowRight','ArrowLeft'),-1,1);
 damp('rollInput',s.hover?0:roll,7);damp('pitchInput',s.hover?0:pitch,7);damp('yawInput',input('KeyD','KeyA'),6);
 let pitchDemand=s.pitchInput,rollDemand=s.rollInput;
 const clBase=.414+.347*s.flaps,clSlope=5.34;
 const required=clamp((G*(1-liftMix)/Math.max(.1,dynamic*Math.max(.48,Math.cos(s.bank)))-clBase)/clSlope,-.093,.225);
 const trimAngle=required*wingSpeed*Math.cos(s.bank);
 const flyPath=Math.atan2(vel.y,Math.max(5,Math.hypot(vel.x,vel.z)));
 const lowSpeed=clamp((speed-8)/30);
 let pitchRate,bankRate,yawRate;
 // Ground steering, assisted attitude control and direct rate mode share the same integrator.
 if(s.ground){
  const auto=s.assist&&throttle>.71;
  let rotation=lowSpeed*(auto?.202:0)*clamp((speed-32)/10)*(1-f);
  rotation+=Math.max(0,pitchDemand)*.223*lowSpeed;
  pitchRate=(clamp(rotation,0,.221)-s.pitch)*6;bankRate=-s.bank*7;
  yawRate=s.yawInput*.465*clamp(speed/3)*clamp(1-speed/66)
 }else{
  let coord=clamp(G*Math.tan(clamp(s.bank,-1.27,1.27))/Math.max(25,speed),-.69,.69);
  const bankGoal=rollDemand*mix(1.28,.348,vt);
  const pathGoal=s.hold?clamp((s.holdAlt-s.y)*.007,-.217,.217):pitchDemand*.608+s.autoClimb;
  let goal=trimAngle+pathGoal+clamp((pathGoal-flyPath)*.27,-.066,.066);
  // At low speed allow the nose to drop. Excessive AoA still stalls the wing.
  if(speed<46&&f<.6&&pitchDemand<.4)goal=Math.min(goal,flyPath+.21);
  goal=mix(goal,pitchDemand*.256,vt);
  const assisted=s.assist||s.hold||s.hover||vt>.5;
  const track=clamp((goal-s.pitch)*2.53,-.89,.89);
  const turn=coord*lowSpeed*(1-vt);
  pitchRate=assisted?track*Math.cos(s.bank)+turn*Math.sin(s.bank):pitchDemand*1.06*lowSpeed;
  bankRate=assisted?clamp((bankGoal-s.bank)*2.8,-2.2,2.2):rollDemand*2.56*lowSpeed;
  yawRate=(assisted?turn*Math.cos(s.bank)-track*Math.sin(s.bank):0)+s.yawInput*mix(.35,.77,vt)+clamp(s.slip*1.41,-.47,.47)*lowSpeed;
  if(!assisted)pitchRate+=clamp((trimAngle-s.alpha)*.9,-.42,.42);
 }
 s.autoClimb*=Math.exp(-dt*.62);
 let rate=s.rates;
 rate.x=mix(rate.x,pitchRate,1-Math.exp(-dt*5.95));
 rate.y=mix(rate.y,-yawRate,1-Math.exp(-dt*5));
 rate.z=mix(rate.z,-bankRate,1-Math.exp(-dt*6.7));
 const r=rate.length();if(r>1e-7)q.multiply(tmpQ.setFromAxisAngle(omega.copy(rate).normalize(),r*dt)).normalize();
 attitude();
 forward.set(0,0,-1).applyQuaternion(q);upAxis.set(0,1,0).applyQuaternion(q);rightAxis.set(1,0,0).applyQuaternion(q);
 // Lift acts perpendicular to the airstream. Parasite drag, induced drag and sideslip
 // share the same air-relative velocity; wheels and brakes use surface velocity.
 const absA=Math.abs(s.alpha),breakaway=clamp((absA-.273-.036*s.flaps)/.345);
 let cl=clamp(clBase+clSlope*s.alpha,-1.36,1.89+.24*s.flaps)*(1-.83*breakaway);
 const cd=.049+.066*cl*cl+.041*s.gear+.077*s.flaps+.32*s.spoiler+.21*f+.55*breakaway;
 const wing=clamp(speed/14),groundBoost=1+.069*clamp(1-(s.y-s.floor)/4);
 let lift=dynamic*cl*wing*groundBoost;
 const drag=.00337*rho*s.v*cd/mass;
 liftDir.crossVectors(rightAxis,rel).normalize();
 const jet=18.87*throttle*rho**.54/mass;
 const vertical=throttle*19.62*liftMix*rho**.43/mass;
 acc.copy(rel).multiplyScalar(-drag).addScaledVector(liftDir,lift)
    .addScaledVector(forward,jet*Math.cos(tilt)).addScaledVector(upAxis,vertical)
    .addScaledVector(rightAxis,-local.x*(.029*speed+.05));
 // Hover augmentation counters drift with limited authority. Power still controls total lift.
 if(f>.001&&!s.ground){
  let fore=vel.dot(forward),side=vel.dot(rightAxis);
  let assist=liftMix*throttle*2;
  acc.addScaledVector(forward,clamp(-fore*(s.hover?1.36:.228),-6.4,6.4)*assist);
  acc.addScaledVector(rightAxis,clamp(-side*(s.hover?1.41:.287),-5,5)*assist);
  if((s.hover||s.hold)&&s.engine){
   let command=clamp((s.holdAlt-s.y)*1.77-vel.y*2.57,-7.5,7.5);
   acc.y+=clamp(command+G-acc.y,-Math.max(vertical,4),9.5)*f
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
 s.floor=i<0?0:deck;
 if(i>=0&&s.y<deck-.20){s.crash='Güverte kenarına çarptın';return}
 if(i>=0){
  let dx=s.x-ships[i][0],dz=s.z-ships[i][1];
  if(Math.abs(dx-23)<10&&Math.abs(dz+15)<21&&s.y<deck+23){s.crash='Gemi kulesine çarptın';return}
  if(i===0&&Math.abs(dx-19)<8.4&&Math.min(Math.abs(dz+68),Math.abs(dz+87))<8&&s.y<deck+3.7){s.crash='Park alanıyla temas';return}
 }
 s.y+=vel.y*dt;
 if(s.y<=s.floor){
  if(i<0)s.crash='Denize düştün';
  else if(!s.ground&&s.airTime>.14){
   if(s.gear<.98)s.crash='İniş takımı kapalı';
   else if(vel.y< -6.1||Math.abs(s.bank)>.298||Math.abs(s.pitch)>.37||s.v>79||Math.abs(s.drift)>12)s.crash='Sert iniş';
   else {
    s.impact=-vel.y;s.compression=clamp(.018+s.impact*.037,0,.19);s.landings++;s.power=0;s.brake=true;
    s.hold=s.hover=false;s.autoClimb=0;say(names[i]+' • İniş '+s.landings+'   /   '+s.impact.toFixed(1)+' m/s')
   }
  }
  s.y=s.floor;vel.y=0;s.ground=true;s.airTime=0;s.load=1
 }else{
  if(s.ground&&s.assist&&f<.15&&speed>30)s.autoClimb=.104;
  s.ground=false;s.airTime+=dt
 }
 damp('compression',s.ground?.043:0,5);s.impact*=Math.exp(-dt*4);s.vy=vel.y
}
