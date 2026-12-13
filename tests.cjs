// Run with "node tests.cjs". No browser, network access or third-party test runner required.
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
for(let m of fs.readFileSync('index.html','utf8').matchAll(/<script src="([^"]+)"/g)){
 let code=fs.readFileSync(m[1],'utf8');
 if(m[1]==='scene.js')code=code.replace(/const renderer=new T.WebGLRenderer.*;/,`const renderer={
 shadowMap:{},clear(){},clearDepth(){},capabilities:{getMaxAnisotropy:()=>8},
 render:(root,camera)=>{root.updateMatrixWorld();camera.updateMatrixWorld()},setSize(){},setPixelRatio(){}};`);
 vm.runInThisContext(code,{filename:m[1]})
}
function advance(seconds){
 for(let i=0;i<Math.round(seconds*120);i++)simulate(1/120);
 assert([s.x,s.y,s.z,s.v,s.vy,s.alpha,s.load].every(Number.isFinite));
 assert(Math.abs(s.orientation.length()-1)<1e-6);
 render3d(s,.02);draw()
}
function start(vtol=false){
 action('reset');action('quick');if(vtol)action('vtol');advance(7.2);
 assert(s.engine&&s.rpm===1&&s.brake&&s.ground);action('brake')
}
function visibleHotspots(n){
 viewPreset(n);advance(.02);const opaque=[],found=[];
 cabin.traverseVisible(o=>{if(o.isMesh&&!o.material.transparent)opaque.push(o)});
 for(let o of clickable){
  let pt=o.getWorldPosition(new T.Vector3()),p=pt.clone().project(head);
  if(Math.abs(p.x)>1||Math.abs(p.y)>1||p.z>1)continue;
  let b=pick3D((p.x+1)*W/2,(1-p.y)*H/2),hit=ray.intersectObjects(opaque,false)[0];
  assert.equal(b?.k,o.userData.k);
  const depth=head.position.distanceTo(pt);
  assert(hit&&hit.distance>=depth-(['throttle','mouse'].includes(b.k)?.144:.044),b.k+' obscured in preset '+n);
  found.push(b.k)
 }
 return found
}
assert.equal(controls.length,39);
for(let key of ['open','bat','bus','fuelOn','engine','vtol'])assert(visibleHotspots(1).includes(key));
assert(visibleHotspots(9).includes('throttle'));assert(visibleHotspots(0).includes('mouse'));
for(let n of [2,3,4,8])assert(visibleHotspots(n).length>=18);
for(let n of [5,6,7]){viewPreset(n);advance(.01);assert(s.cam&&body.visible)}
viewPreset(1);assert(!s.cam);
console.log('PASS  3D control visibility, ray hits and ten views');
action('engine');assert(!s.engine);
for(let key of ['open','bat','bus','fuelOn'])action(key);
advance(3.5);action('engine');advance(4.2);
assert(s.engine&&s.rpm===1&&s.canopy===0);
action('vtol');advance(3);assert(s.vector>.4&&s.vector<.6);advance(3.1);assert.equal(s.vector,1);
assert(Math.abs(nozzle.rotation.x-Math.PI/2)<1e-5);
console.log('PASS  cold start, canopy, gradual vectoring');
action('brake');keys.KeyW=true;advance(5.7);keys.KeyW=false;assert(!s.ground&&s.y>deck+8);
action('hover');advance(7);assert(Math.abs(s.vy)<.2&&Math.abs(s.y-s.holdAlt)<.3);
s.hover=false;s.power=.423;advance(14);assert(s.ground&&s.landings===1&&!s.crash);
console.log('PASS  vertical takeoff, hover capture, deck landing');
start(true);keys.KeyW=true;advance(6.6);keys.KeyW=false;action('hover');advance(6);action('vtol');advance(10);
assert(!s.crash&&s.vector===0&&s.y>deck&&s.v>79);
console.log('PASS  hover to forward transition');
start();keys.KeyW=true;advance(7);keys.KeyW=false;
assert(!s.ground&&s.z< -112&&s.y>deck&&!s.crash);action('down');advance(3);assert(s.gear===0);
let heading0=s.heading;s.stickX=.48;advance(3.5);assert(s.bank>.38&&s.heading>heading0+.05);
s.stickX=0;action('idle');advance(1.3);let v0=s.v;action('airbrake');advance(1.8);assert(s.v<v0);
console.log('PASS  deck roll, banked turn, gear retraction, drag');
for(let i=0;i<ships.length;i++){
 start();s.x=ships[i][0];s.z=ships[i][1]+172;s.y=deck+5.6;s.ground=false;
 s.velocity.set(0,-2,-45);s.power=.14;s.thrust=.14;s.stickY=-.077;
 s.orientation.setFromAxisAngle(vec(1,0,0),.109);advance(8);
 assert(s.ground&&s.landings===1&&s.brake&&!s.crash&&s.v<.1)
}
console.log('PASS  forward landings with rollout on all five decks');
start();s.ground=false;s.airTime=2;s.gear=0;s.down=false;s.y=deck+1.3;s.velocity.set(0,-2,-40);advance(1.5);assert(s.crash);
start();s.ground=false;s.y=190;s.velocity.set(0,-5,-13);advance(1);assert(s.stall);
start();s.x=700;s.ground=false;s.y=4;advance(2);assert(s.crash);
action('reset');assert(!s.crash&&s.ground&&s.brake&&s.open);
console.log('PASS  gear-up contact, stall, sea impact and reset');
