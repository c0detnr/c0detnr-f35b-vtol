// One configuration starts every flight: what the player chose is what the aircraft shows, and a restart repeats it.
const {fs,assert,noop}=require('./harness.cjs');
const {test}=require('node:test');
const ready=new Promise(setImmediate);
const defaults14={start:'deck',time:'DAY',weapon:0,fuel:100,freeFuel:false,flag:'tr',
 assists:{assist:false,level:false,damper:false,takeoff:false,guide:false,parkAuto:false},failures:'OFF'};
const holdR=()=>{onkeydown({code:'KeyR',preventDefault:noop});for(let i=0;i<22;i++)frame(last+50);onkeyup({code:'KeyR'})};

test('the page begins with a cold aircraft on the carrier, by day and dry',async()=>{
 await ready;
 assert.deepEqual(flight,defaults14);
 assert(s.ground&&!s.bat&&!s.engine&&s.open&&s.fuel===100&&!s.freeFuel);
 assert(weather.mode==='DAY'&&!weather.rain&&weather.dark===0)
});
test('every choice reaches the flight and a restart repeats it',async()=>{
 await ready;
 const config={start:'port',time:'NIGHT',weapon:3,fuel:40,freeFuel:false,flag:'jp',
  assists:{assist:true,level:true,damper:true,takeoff:false,guide:true,parkAuto:true},failures:'HIGH'};
 startFlight(JSON.parse(JSON.stringify(config)));
 const check=()=>{
  assert(s.vtol&&!s.ground&&s.engine&&Math.abs(s.fuel-40)<.1);
  for(const k in config.assists)assert.equal(s[k],config.assists[k],k);
  assert.equal(stores.current.name,'AIM-9X');assert.equal(s.failures,'HIGH');assert.equal(weather.dark,1);
  assert.deepEqual(flight,config)
 };
 check();
 action('assist');action('store:1');advanceClock(5);
 holdR();assert(s.time<.3);check();
 startFlight({});assert.deepEqual(flight,defaults14);assert(!s.assist&&!s.guide&&!s.parkAuto&&s.fuel===100&&stores.current.name==='OFF')
});
test('wrong values fall back field by field',async()=>{
 await ready;
 for(const bad of [undefined,null,7,'x',[],{}])assert.deepEqual(flightConfig(bad),defaults14);
 for(const [k,list] of Object.entries({start:['moon',1,null],time:['RAIN','day',{}],weapon:[9,-1,'2',1.5,null],fuel:[24,101,NaN,'full',null,1e9],
  freeFuel:[1,'yes'],flag:['xx',3,'__proto__'],assists:[null,'all',{assist:1,wings:true}],failures:['Often',2]}))
  for(const v of list){
   const c=flightConfig({start:'bay',fuel:55,[k]:v});
   assert.deepEqual(c,{...defaults14,start:'bay',fuel:55,[k]:defaults14[k]},k+' '+JSON.stringify(v))
  }
 assert.equal(flightConfig({fuel:25}).fuel,25)
});
test('fuel burns from the chosen amount, or never when unlimited',async()=>{
 await ready;
 const burnt=freeFuel=>{startFlight({start:'high',fuel:30,freeFuel});advanceClock(30);return 30-s.fuel};
 assert.equal(burnt(true),0);assert(burnt(false)>.5)
});
test('a light or full aircraft starts in balance',async()=>{
 await ready;
 for(const fuel of [25,100])for(const start of ['road','high','port','approach']){
  startFlight({start,fuel});const y=s.y;advanceClock(4);assert(!s.crash&&Math.abs(s.y-y)<12,start+' '+fuel+' '+(s.y-y))
 }
});
test('Auto runs one day in five minutes, Day and Night stand still, and rain never comes by itself',async()=>{
 await ready;
 const sky=(time,seconds)=>{startFlight({time});for(let i=0;i<seconds;i++){weather.tick(1);assert(!weather.rain&&!weather.wet)}return weather.dark};
 assert.equal(sky('DAY',600),0);assert.equal(sky('NIGHT',600),1);
 assert.equal(sky('AUTO',0),0);assert.equal(sky('AUTO',150),1);assert.equal(sky('AUTO',300),0);
 weather.command('RAIN');weather.tick(2);startFlight();assert(weather.rain,'a restart keeps the sky');
 startFlight({});assert(!weather.rain&&!weather.wet,'a new flight begins dry')
});
test('14 starts, each with its briefing and photograph, under 2 MB together',()=>{
 assert.equal(flightStarts.length,14);assert.equal(flightStarts[0].id,'deck');
 const count=kind=>flightStarts.filter(f=>f.kind===kind).length;
 assert.deepEqual([count('COLD START'),count('HOVER'),count('AIR')],[1,3,10]);
 let bytes=0;
 for(const f of flightStarts){
  assert(f.situation&&f.position&&f.task,f.id);
  bytes+=fs.statSync('v91/assets/start-'+f.id+'.jpg').size;
  startFlight({start:f.id});
  assert.equal(f.kind,s.ground?'COLD START':s.vtol?'HOVER':'AIR',f.id);
  const height=+f.position.match(/([\d,]+) ft/)[1].replace(',','');assert(Math.abs(height-feet())<2,f.id+' '+feet());
  const speed=f.position.match(/(\d+) kt/);if(speed)assert(Math.abs(speed[1]-knots())<2,f.id+' '+knots());
  const course=f.position.match(/heading (\d+)/);if(course)assert.equal(+course[1],heading(),f.id)
 }
 assert(bytes<2e6,bytes)
});
test('a bay weapon chosen before a cold start leaves the doors shut until there is power',async()=>{
 await ready;
 startFlight({weapon:4});const run=t=>{for(let i=0;i<t*20;i++){advanceClock(.05);render3d(s,.05)}};
 run(2);assert.equal(stores.open,0);action('preview');assert(!stores.active);
 action('bat');action('bus');run(2);assert.equal(stores.open,1);assert(!stores.active,'nothing was released')
});
