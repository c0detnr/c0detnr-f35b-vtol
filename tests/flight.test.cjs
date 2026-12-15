// Flying by hand: body-axis stick, assists off by default, all 14 starts, hover transitions.
const {assert,noop}=require('./harness.cjs');
const {test}=require('node:test');
const ready=new Promise(setImmediate);
const switches=['assist','level','damper','takeoff','hover','hold','guide','parkAuto'];
// Assist choices are settings and survive a reset, so each flight states what it wants.
const press=(code,shiftKey=false)=>{onkeydown({code,shiftKey,preventDefault:noop});onkeyup({code})};
const fly=(seconds,pilot)=>{for(let i=0;i<seconds*10&&!s.crash;i++){pilot?.();advanceClock(.1)}};
const launch=(id,assist=false)=>{
 action('desk:pick-'+id);action('desk:launch');
 if(s.assist!==assist)action('assist')
};
const unassisted=()=>switches.every(k=>!s[k]);
const nose=()=>vec(0,0,-1).applyQuaternion(s.orientation);
// A person at the mouse: ten gentle corrections a second, watching the flight path marker and the horizon.
const steer=(climb,bank)=>{
 s.stickY=clamp((climb-Math.atan2(s.vy,Math.max(20,s.v)))*.8,-.25,.25);
 s.stickX=clamp((bank-s.bank)*.7,-.3,.3)
};
const climbTo=(height,bank=0)=>()=>steer(clamp((height-s.y)*.001,-.15,.35),bank);
const rollTo=deg=>fly(4,()=>{s.stickX=clamp((deg*rad-s.bank)*.5,-.6,.6)});

test('assists stay off until the pilot switches them on',async()=>{
 await ready;
 assert(unassisted(),'first load');
 press('KeyK');advanceClock(11);assert(s.engine&&s.rpm===1);assert(unassisted(),'quick start');
 launch('road');press('KeyL');assert(s.hold);
 launch('roof');press('KeyH',true);assert(s.hover);
 launch('roof');assert(unassisted(),'choice of a hold does not survive a new flight')
});

test('a pull at 90 degrees of bank turns the nose toward the turn, not the sky',async()=>{
 await ready;
 for(const assist of [false,true])for(const deg of [90,-90]){
  launch('high',assist);s.windOn=false;
  rollTo(deg);s.stickX=0;assert(Math.abs(s.bank/rad-deg)<12,'bank '+s.bank/rad);
  const before=nose(),lift=vec(0,1,0).applyQuaternion(s.orientation);
  keys.ArrowDown=true;advanceClock(.8);keys={};
  const moved=nose().sub(before);
  assert(moved.dot(lift)>.3,'toward the turn '+moved.dot(lift));
  assert(moved.y<.1,'skyward '+moved.y);
  assert(Math.sign(deg)*Math.atan2(nose().x,-nose().z)>.25,'heading follows the bank')
 }
});

test('stick and pedals act on the body axes at every bank angle',async()=>{
 await ready;
 for(const assist of [false,true])for(const deg of [0,45,100,135,180,-45,-120])for(const [key,axis,sign] of [['ArrowDown','x',1],['ArrowUp','x',-1],['ArrowRight','z',-1],['KeyD','y',-1]]){
  const rotation=stick=>{
   launch('high',assist);s.windOn=false;
   s.orientation.multiply(new T.Quaternion().setFromAxisAngle(vec(0,0,1),-deg*rad));attitude();
   const start=s.orientation.clone().invert();
   keys={[key]:stick};advanceClock(.4);keys={};
   return start.multiply(s.orientation)
  };
  // The stick's own share, without gravity and coordination.
  const change=rotation(false).invert().multiply(rotation(true)),other=['x','y','z'].filter(a=>a!==axis);
  const name=[assist?'assist':'direct',deg,key].join(' ');
  assert(change[axis]*sign>.01,name+' responds '+change[axis]);
  assert(other.every(a=>Math.abs(change[a])<Math.abs(change[axis])*.35),name+' stays on its axis '+change.toArray())
 }
});

test('ASSIST holds a coordinated turn up to 60 degrees and leaves steeper bank to the pilot',async()=>{
 await ready;
 const drop=deg=>{
  launch('high',true);s.windOn=false;s.power=.8;
  rollTo(deg);const y=s.y,h=s.heading;fly(12,()=>{s.stickX=clamp((deg*rad-s.bank)*2,-.4,.4)});
  assert(!s.crash);return [y-s.y,Math.abs(Math.atan2(Math.sin(s.heading-h),Math.cos(s.heading-h)))]
 };
 for(const deg of [30,-45,55]){const [lost,turned]=drop(deg);assert(Math.abs(lost)<25,deg+' lost '+lost);assert(turned>.15,deg+' turned '+turned)}
 assert(drop(80)[0]>100)
});

test('all 14 starts begin balanced and can be flown by hand',async()=>{
 await ready;
 action('desk:home');draw();
 const ids=hits.filter(o=>o.k.startsWith('desk:pick-')).map(o=>o.k.slice(10));
 assert.equal(ids.length,14);
 for(const id of ids){
  launch(id);s.windOn=true;assert(unassisted(),id);
  const name=id+': ',y=s.y;
  if(id==='deck'){
   press('KeyK');advanceClock(11);press('KeyP');
   keys.KeyW=true;fly(12,()=>{if(s.v>75)steer(.1,0)});keys={};
   assert(!s.crash&&!s.ground&&s.y>deck+10,name+(s.crash||s.y));
   press('KeyG');fly(15,climbTo(250));
   assert(!s.crash&&s.gear===0&&Math.abs(s.y-250)<40,name+(s.crash||s.y))
  }else if(s.vtol){
   fly(4);assert(!s.crash&&Math.abs(s.y-y)<2&&s.v<6,name+'drifts hands off');
   // W and S taps around the starting power against the vertical speed, stick against the drift.
   const balance=s.power;
   const hover=height=>()=>{
    const power=balance+.06*(clamp((height-s.y)*.3,-2,2)-s.vy);
    keys.KeyW=s.power<power-.02;keys.KeyS=s.power>power+.02;
    const tilt=(now,goal)=>clamp((goal-now)*1.2,-.3,.3);
   s.stickY=tilt(s.pitch,clamp(s.travel*.04,-.12,.12));s.stickX=tilt(s.bank,clamp(-s.drift*.04,-.12,.12))
   };
   fly(25,hover(y+12));keys={};
   assert(!s.crash&&Math.abs(s.y-y-12)<3&&Math.hypot(s.velocity.x,s.velocity.z)<2,name+[s.crash,s.y-y,s.travel,s.drift])
  }else{
   // RED STRAIT passes under its bridge first. Every flight then climbs clear of the hills before turning.
   const top=y+900;
   fly(id==='rift'?14:8);assert(!s.crash&&Math.abs(s.y-y)<12&&Math.abs(s.bank)<.1,name+'drifts hands off '+(s.y-y));
   s.power=.9;fly(22,climbTo(top));s.power=.45;assert(!s.crash&&Math.abs(s.y-top)<100,name+(s.crash||s.y-top));
   for(const side of [1,-1]){
    const h=s.heading;fly(8,climbTo(top,side*.6));
    assert((s.heading-h)*side>.08,name+'turn '+[s.crash,s.heading-h])
   }
   fly(6,climbTo(top));
   assert(!s.crash&&!s.stall&&Math.abs(s.bank)<.1&&Math.abs(s.y-top)<100,name+[s.crash,s.bank,s.y-top])
  }
  assert(unassisted(),name+'an assist came on')
 }
});

test('hover and wingborne flight blend without a jolt',async()=>{
 await ready;
 for(const assist of [false,true])for(const hold of [false,true]){
  launch('roof',assist);s.windOn=false;s.y+=150;if(hold)press('KeyH',true);fly(1);
  const velocity=s.velocity.clone(),last=vec(),change=vec(),y=s.y;
  let low=y,jolt=0;
  const smoothly=(seconds,pilot)=>{
   for(let i=0;i<seconds*120&&!s.crash;i++){
    if(i%12===0)pilot?.();
    simulate(1/120);
    change.copy(s.velocity).sub(velocity).multiplyScalar(120);velocity.copy(s.velocity);
    jolt=Math.max(jolt,change.distanceTo(last));last.copy(change);low=Math.min(low,s.y)
   }
  };
  press('KeyV');keys.KeyW=true;smoothly(3);keys={};smoothly(12,climbTo(y+60));
  assert(!s.crash&&s.vector===0&&s.v>90&&low>y-5,'to wingborne '+[s.crash,s.v,low-y]);
  s.power=0;if(!s.airbrake)press('KeyX');
  for(let i=0;i<30&&s.v>62;i++)smoothly(1,climbTo(y+60));
  press('KeyX');press('KeyV');
  smoothly(16,()=>{
   climbTo(y+60)();
   s.power=clamp(.45+(y+60-s.y)*.01-s.vy*.05)
  });
  assert(!s.crash&&s.vector===1&&low>y-5,'to hover '+[s.crash,s.vector,low-y]);
  press('KeyH',true);assert(s.hover);smoothly(12);
  assert(Math.abs(s.vy)<.2&&s.v<3,'settled '+[s.vy,s.v]);
  assert(jolt<4,'largest acceleration step '+jolt)
 }
 action('reset')
});
