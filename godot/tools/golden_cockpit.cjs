'use strict';
// Golden values of the web version's VX35 cockpit for tests/cockpit_test.gd. Usage: node tools/golden_cockpit.cjs [folder with v91.html]
const fs=require('node:fs'),path=require('node:path');
const out=path.resolve(__dirname,'../tests/golden/cockpit.json');
const manifest=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../assets/models/manifest.json')));
const ref=process.argv[2]||process.env.REF||path.resolve(__dirname,'../..');
let seed=3517;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
Object.defineProperty(global,'performance',{value:{now:()=>0}});
const {vm}=require(path.resolve(ref,'tests/harness.cjs'));
global.registries=manifest.registries;
const result=vm.runInThisContext(`{
const names=registries,r5=x=>Math.round(x*1e5)/1e5;
const at=o=>{o.updateWorldMatrix(true,false);return o.matrixWorld.elements.filter((_,i)=>i%4<3).map(r5)};
const glowing=o=>Math.max(0,...o.children.map(m=>m.material?.emissive?.getHex()??0));
const parts=()=>{
 const p={};
 for(const o of names.controls)p[o.node]=at(vx35.nodes[o.node]);
 names.gauges.forEach((o,i)=>p[o.needle]=at(needles[i]));
 for(const k of names.pedals)p[k]=at(vx35.nodes[k]);
 Object.assign(p,{bow:at(bow),HUD:at(hudGlass)});
 return Object.assign(p,crew())
};
const crew=()=>{
 const p={crew_chest:at(crewRig.rig.children[0])};
 crewRig.limbs.forEach((a,i)=>{
  const n=names.limbs[i];
  for(const k of ['upper','sleeve','hand','thigh','shin','boot'])p[n[k]]=at(a[k]);
  a.fingers.forEach((f,j)=>{p[n.fingers[j].f]=at(f.f);p[n.fingers[j].tip]=at(f.tip)})
 });
 return p
};
const toggles=['bat','bus','avionics','aux','quick','fuelOn','engine','down','airbrake','brake','open','vtol','hover','nav','strobe','landing','light','hud','display','hold','vent','demist','parkAuto','assist','level','damper','takeoff','guardFuel','guardMax','hudAuto','voices','north','labels','guide','live'];
const all=v=>Object.fromEntries(toggles.map(k=>[k,v]));
const base={time:100,body:true,quality:2,boot:3,test:0,lampTime:0,load:1,hudSize:100,brightness:.8,range:4,pages:[1,0,2],cam:false,crash:null,ground:true,gear:1,canopy:0,charge:80,fuel:70,power:0,thrust:0,rpm:0,flap:0,vectorGoal:0,yawInput:0,pitchInput:0,rollInput:0,v:0,y:17,floor:17,vy:0,volume:.72,panelLevel:.8,floodLevel:.66,hudBright:.96,lightMode:1,timerStart:null,elapsed:0,vector:0,stall:false,drift:0,travel:0,mach:0,heading:0};
const states=[
 {...base,...all(false)},
 {...base,...all(true),ground:false,canopy:.4,power:.63,thrust:.55,rpm:1,flap:3,vectorGoal:90,vector:1,yawInput:.7,pitchInput:.5,rollInput:-.4,v:130,y:1800,vy:-6,load:2.4,fuel:43,range:16,hudBright:.5,volume:.2,panelLevel:.3,floodLevel:1,lightMode:3,brightness:.35,time:100.2,timerStart:40,gear:.5},
 {...base,...all(true),engine:true,rpm:.6,power:.2,thrust:.9,v:310,y:9000,vy:22,load:-1.2,fuel:4,flap:1,vectorGoal:30,test:101.1,lampTime:101,open:false,guide:false},
 {...base,...all(true),boot:1.1,v:60,y:300,vy:-29,load:9,fuel:100,hudSize:140,down:false,gear:0,ground:false},
 {...base,...all(true),body:false,v:700,y:20000,vy:99,load:20,fuel:0,rpm:1,thrust:1,power:1,flap:2,pages:[1,0,10]}
];
startFlight({start:'deck'});weather.begin('DAY');
const set=o=>{Object.assign(s,structuredClone(o));focusWeight=0;head.position.set(0,0,0);head.rotation.set(-.259,0,0,'YXZ');head.aspect=16/9;head.fov=72;head.updateProjectionMatrix();head.updateMatrixWorld()};
const settled=states.map(o=>{set(o);for(let i=0;i<20;i++)updateCabin(5);return {state:o,parts:parts(),glow:Object.fromEntries(names.controls.map(o=>[o.node,glowing(vx35.nodes[o.node])])),lamps:r5(vx35.materials.Lights.color.r),gearLamp:vx35.nodes.LeftRamp.userData.gear.color.getHex()}});
// Hands: press, and look at the arms on the way.
const presses=[];
for(const [k,body] of [['down',0],['bat',0],['pfd',0],['brightness',0],['page:2:7',0],['vectorDial',0],['rd:play',0],['engine',0]]){
 set({...base,...all(false),time:200+presses.length*9,live:true,bat:true,bus:true,avionics:true,display:true});for(let i=0;i<20;i++)updateCabin(5);
 lastDisplay=-1;renderPanels();const begin=s.time,arms=[];crewRig.reach(k);
 for(const dt of [.1,.2,.3,.45]){s.time=begin+dt;updateCabin(.1);arms.push({dt,crew:crew()})}
 presses.push({k,arms})
}
// HUD optics. Here the symbols stand further away than in the web, so the test checks their place against the world instead.
const rnd=(a,b)=>a+(b-a)*Math.random(),optics=[];
for(let i=0;i<24;i++){
 const eye=[rnd(-.15,.15),rnd(-.1,.12),rnd(-.16,.05)],q=new T.Quaternion().setFromEuler(new T.Euler(rnd(-.6,.6),rnd(-3,3),rnd(-1,1),'YXZ')),heading=rnd(0,6);
 const velocity=new T.Vector3(rnd(-9,9),rnd(-9,9),-rnd(0,180)).applyQuaternion(q);
 const o={...base,...all(true),vtol:i%3===0,vector:i%3===0?.8:0,hudSize:[100,140,180][i%3],heading,drift:rnd(-5,5),travel:rnd(-8,8),hudAuto:false};
 set(o);s.orientation.copy(q);s.velocity.copy(velocity);head.position.set(...eye);
 updateHud();
 const u=sym.material.uniforms;
 optics.push({state:o,eye,orientation:q.toArray(),velocity:velocity.toArray(),
  angle:u.angle.value,power:u.power.value,level:u.level.value.elements.map(r5),frame:at(hudGlass)})
}
// What lies under the pointer, from every seated view.
const picks=[];
set({...base,...all(false),live:true,bat:true,bus:true,avionics:true,display:true,guardMax:true,flap:2,canopy:.2});
s.lookFollow=false;s.motion=false;s.speedFov=false;cfg.cameraSmoothing=false;W=1600;H=900;head.aspect=camera.aspect=W/H;
for(const v of [1,2,3,4,8,9,0]){
 viewPreset(v);s.live=true;for(let i=0;i<20;i++)render3d(s,5);
 lastDisplay=-1;renderPanels();cabin.updateMatrixWorld(true);
 const hits=[];
 for(let j=0;j<26;j++)for(let i=0;i<46;i++){const h=pick3D((i+.5)*W/46,(j+.5)*H/26);hits.push(h?h.k+(h.panel>=0?'|'+h.panel+'|'+h.ratio.toFixed(3):''):'')}
 picks.push({view:v,eye:head.position.toArray(),quaternion:head.quaternion.toArray(),fov:head.fov,hits})
}
({clickable:clickable.map(o=>({k:o.userData.k??null,label:o.userData.label??null,at:at(o)})),states:settled,presses,optics,picks,
 pickState:{...base,...all(false),live:true,bat:true,bus:true,avionics:true,display:true,guardMax:true,flap:2,canopy:.2},areas:inspectionAreas.size})
}`);
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(result));
console.log(out,Math.round(fs.statSync(out).size/1024)+' KB',result.clickable.length,'clickables');process.exit(0);
