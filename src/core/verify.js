// Optional offline regression suite. Open index.html#test for a report.
// The same code can run with the project's headless Three.js test harness.
function verifySimulator(){
 const results=[],assists=['assist','level','damper','takeoff','parkAuto'],before=assists.map(k=>s[k]);
 const setAssists=f=>assists.forEach((k,i)=>s[k]=f(i));
 function check(ok,msg){if(!ok)throw Error(msg)}
 function advance(t){
  for(let i=0;i<Math.round(t*120);i++)simulate(1/120);
  check([s.x,s.y,s.z,s.v,s.vy,s.alpha,s.load].every(Number.isFinite)&&Math.abs(s.orientation.length()-1)<1e-6,'Invalid physics state')
 }
 function start(vtol=false){
  action('reset');setAssists(()=>true);action('quick');if(vtol)action('vtol');advance(11);
  check(s.engine&&s.rpm===1&&s.brake&&s.ground&&!s.quick,'Quick start');action('brake')
 }
 function cameraAt(n){
  viewPreset(n);updateAirframe(s,.01);render3d(s,1);draw()
 }
 try{
  action('reset');
  check(s.open&&s.brake&&!s.live&&!s.engine&&!s.boot,'Cold state');
  action('engine');check(!s.engine,'Starter interlock');
  for(let k of ['open','bat','bus','fuelOn','avionics'])action(k);
  advance(1);action('aux');advance(3);action('engine');advance(5);
  check(s.engine&&s.rpm===1&&!s.canopy&&s.temp>270,'Manual start');
  action('engine');advance(9);check(!s.rpm,'Shutdown');
  action('reset');action('quick');advance(1.1);check(s.bat&&s.live&&!s.avionics,'Power sequence');
  advance(1);check(s.boot>0&&!s.engine,'Display boot');advance(9);check(s.engine&&s.rpm===1&&!s.aux,'Online');
  results.push('Manual start, shutdown, staged quick start');
  cameraAt(3);
  for(let i=0;i<3;i++)for(let j=0;j<pageNames.length;j++){
   if(!pageNames[j])continue;
   const k='page:'+i+':'+j,z=zones[i].find(b=>b.k===k);
   check(z,'Missing MFD tab');
   const pos=screenPlane.localToWorld(vec(((512*i+z.x+z.w/2)/1536-.5)*.773,(.5-(z.y+z.h/2)/568)*.284,0)).project(head);
   const hit=pick3D((pos.x+1)*W/2,(1-pos.y)*H/2);
   check(hit?.k===k,'UV '+k);
   const pages=[...s.pages];action(hit.k);refreshDisplays();pages[i]=j;
   check(pages.every((v,n)=>s.pages[n]===v),'Page isolation')
  }
  results.push(pageNames.filter(Boolean).length*3+' MFD page selections via raycast and UV');
  const buttons=clickable.filter(o=>o!==screenPlane),seen=new Set();
  for(const state of [false,true]){
   s.guardMax=s.guardFuel=state;
   for(const n of [1,2,3,4,8,9,0]){
    cameraAt(n);
    for(const o of buttons){
     const p=o.getWorldPosition(vec()).project(head);
     if(Math.abs(p.x)>.99||Math.abs(p.y)>.99||p.z>1||p.z<0)continue;
     if(pick3D((p.x+1)*W/2,(1-p.y)*H/2)===o.userData)seen.add(o)
    }
   }
  }
  check(seen.size===buttons.length,'Unreached controls — '+buttons.filter(o=>!seen.has(o)).map(o=>o.userData.k).join(', '));
  results.push(seen.size+' physical hotspots reached');
  setAssists(()=>true);action('vtol');advance(3);check(s.vector>.4&&s.vector<.6,'Vector ramp');
  advance(3.2);cameraAt(6);check(s.vector===1&&hatch.rotation.x>1.1&&s.fan>.4,'Hatch and fan');
  action('brake');keys.KeyW=true;advance(5.7);keys.KeyW=false;
  check(!s.ground&&s.y>deck+8,'Vertical takeoff');
  action('hover');advance(7);check(Math.abs(s.vy)<.2&&Math.abs(s.y-s.holdAlt)<.3,'Hover');
  s.hover=false;s.power=.423;advance(14);check(s.ground&&s.landings===1&&!s.crash,'Vertical landing');
  start(true);keys.KeyW=true;advance(6.6);keys.KeyW=false;action('hover');advance(6);action('vtol');advance(10);
  check(!s.crash&&s.vector===0&&s.y>deck&&s.v>79,'Transition');
  results.push('VTOL, hover, vertical landing, forward transition');
  start();keys.KeyW=true;advance(7);keys.KeyW=false;
  check(!s.ground&&s.z< -112&&s.y>deck&&!s.crash,'Takeoff');action('down');advance(3);check(s.gear===0,'Gear');
  let prev=s.heading;s.stickX=.48;advance(3.5);check(s.bank>.38&&s.heading>prev+.05,'Turn');
  s.stickX=0;action('idle');advance(1.3);let v0=s.v;action('airbrake');advance(1.8);check(s.v<v0,'Speed brake');
  for(const [x,z] of ships){
   start();s.x=x;s.z=z+172;s.y=deck+5.6;s.ground=false;
   s.velocity.set(0,-2,-45);s.power=.14;s.thrust=.14;s.stickY=-.077;
   s.orientation.setFromAxisAngle(vec(1,0,0),.109);advance(8);
   check(s.ground&&s.landings===1&&s.brake&&!s.crash&&s.v<.1,'Deck landing')
  }
  results.push('Deck roll, gear, turn, drag, five forward landings');
  start();s.ground=false;s.airTime=2;s.gear=0;s.down=false;s.y=deck+1.3;s.velocity.set(0,-2,-40);advance(1.5);check(s.crash,'Gear contact');
  start();s.ground=false;s.y=190;s.velocity.set(0,-5,-13);advance(1);check(s.stall,'Stall');
  start();s.x=700;s.ground=false;s.y=4;advance(2);check(s.crash,'Sea contact');
  results.push('Gear contact, stall and sea contact');
  const traces=[30,60,75,144].map(fps=>{
   start();keys.KeyW=true;accumulator=0;
   for(let i=0;i<fps*9;i++)advanceClock(1/fps);
   return [s.x,s.y,s.z,s.pitch,s.fuel]
  });
  check(traces.every(v=>v.every((n,i)=>Math.abs(n-traces[0][i])<1e-7)),'Fixed step consistency');
  results.push('Identical 30 / 60 / 75 / 144 Hz simulation traces');
  return results
 }finally{action('reset');setAssists(i=>before[i]);lastDisplay=-1;accumulator=0;last=performance.now()}
}
if(window.location?.hash==='#test'){
 const report=document.createElement('pre');
 report.style.cssText='position:fixed;z-index:5;left:3vw;top:5vh;background:#08151a;color:#afffdb;padding:22px;font:15px/1.8 monospace;white-space:pre-wrap';
 document.body.appendChild(report);
 try{report.textContent='F35B VTOL    /    SYSTEM TEST\n\n'+verifySimulator().map(t=>'PASS    '+t).join('\n')}
 catch(error){report.textContent='FAIL    '+error.message;console.error(error)}
 report.textContent+='\n\nClick to return';report.onclick=()=>{report.remove();location.hash=''}
}
