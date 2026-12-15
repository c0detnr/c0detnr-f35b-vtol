// One flight configuration for the menu, a restart, a saved flight and a lesson. Plain data, safe to store as JSON.
const flightStarts=[
 ['deck','Carrier','COLD START','The aircraft is parked on the flight deck of the Ford. Battery off, engine off, canopy open.','Flight deck, 56 ft','Power up, start the engine and take off.'],
 ['approach','Ford Approach','HOVER','Holding astern of the Ford with the lift fan running and the landing gear down.','640 m south of the ship, 256 ft','Bring the aircraft over the deck and land.'],
 ['port','Harbour','HOVER','The offshore platform at Körfez harbour is clear to receive you.','336 m south of platform H4, 387 ft','Cross the water, hold over the platform and land.'],
 ['roof','Rooftop','HOVER','You are over the centre of Körfez. The landing pad is marked on the roof below.','Directly above pad H1, 814 ft','Descend between the towers and land on the pad.'],
 ['road','Highway','AIR','The motorway leaves Körfez for the towns in the east. Hills close in on both sides.','1,445 ft, 369 kt, heading 120','Follow the road and stay below the ridges.'],
 ['river','Valley','AIR','The river winds through high ground on its way to the bay.','2,409 ft, 369 kt, heading 159','Descend into the valley and follow the water.'],
 ['bay','Gulf','AIR','Open water, with the coast and the city of Körfez ahead.','1,870 ft, 408 kt, heading 000','Cross the coastline. The Ford is 3 km behind you for recovery.'],
 ['isles','Islands','AIR','An island chain lies between you and the Ford.','1,558 ft, 408 kt, heading 000','Run north up the channel to the ship, 8 km ahead.'],
 ['formation','F-16 Flight','AIR','A Turkish F-16 is holding station off your left wing.','1,558 ft, 408 kt, heading 000','Lead the pair north over the islands. Fly smoothly.'],
 ['runway','Körfez Airport','AIR','The runway is straight ahead and free of traffic.','705 ft, 408 kt, heading 000','Make a low pass, or slow down, turn back and land.'],
 ['rift','Red Strait','AIR','You are low over the water between cliffs. A bridge spans the strait ahead.','341 ft, 408 kt, heading 000','Pass under the bridge, then climb clear of the walls.'],
 ['ember','Ember Island','AIR','A dead volcano rises ahead, with a lake inside the crater.','6,464 ft, 408 kt, heading 000','Cross the rim and circle the lake.'],
 ['snow','Highlands','AIR','Snow covers the northern mountains. The terrain ahead keeps rising.','2,034 ft, 408 kt, heading 000','Follow the valleys north. Watch your height above ground.'],
 ['high','High Altitude','AIR','You are above the weather in thin air. The aircraft answers slowly here.','34,779 ft, 593 kt, heading 000','Hold speed and level flight, then plan your descent.'],
].map(([id,name,kind,situation,position,task])=>({id,name,kind,situation,position,task}));
const skies={AUTO:'Auto',PINK:'Dawn',DAY:'Day',SUNSET:'Dusk',NIGHT:'Night'},flightTimes=['DAY','AUTO','NIGHT'],flightFailures=['OFF','LOW','MEDIUM','HIGH'];
const flightAssists=[
 ['assist','Assist','Holds the flight path and coordinates turns'],
 ['level','Level','Stick sets the bank, release to level. Needs Assist'],
 ['damper','Damp','Steadies the nose and stops rolls sooner'],
 ['takeoff','T/O','Raises the nose at takeoff speed. Needs Assist'],
 ['guide','Guide','Lights the next start switch and points to the pad'],
 ['parkAuto','Auto brake','Sets the parking brake on touchdown'],
];
// Set to true once failures happen in flight. Until then New Flight does not offer them.
const failuresReady=false;

// Anything missing or wrong falls back to its own default, so a damaged save costs one field and not the flight.
function flightConfig(from){
 const c=Object(from),assists=Object(c.assists);
 const pick=(list,v,fallback=list[0])=>list.includes(v)?v:fallback;
 return {
  start:pick(flightStarts.map(f=>f.id),c.start),
  time:pick(flightTimes,c.time),
  weapon:pick(stores.definitions.map(d=>d.id),c.weapon),
  fuel:c.fuel>=25&&c.fuel<=100?+c.fuel:100,
  freeFuel:c.freeFuel===true,
  flag:pick(tailFlags.map(f=>f.id),c.flag),
  assists:Object.fromEntries(flightAssists.map(([k])=>[k,assists[k]===true])),
  failures:pick(flightFailures,c.failures)
 }
}
let flight=flightConfig();
// With a configuration this is a new flight in dry weather. Without one it repeats the current flight under the same sky.
function startFlight(config){
 if(config){flight=flightConfig(config);weather.begin(flight.time)}
 const wind=s.windOn;
 stores.setStart(flight.weapon);setTailFlag(flight.flag);
 action('reset');
 Object.assign(s,flight.assists,{fuel:flight.fuel,freeFuel:flight.freeFuel,failures:flight.failures});
 worldAtlasV5.start(s,flight.start);
 s.windOn=wind;
 if(flight.start==='roof'){viewPreset(1);s.pages=[1,0,5]}
 radio.syncPause()
}
const flightPlan=()=>flightStarts.find(f=>f.id===flight.start);
const flightReport=()=>[['Flight time',stamp(s.time)],['Altitude',feet().toLocaleString('en')+' ft'],['Airspeed',knots()+' kt'],
 ['Fuel',s.freeFuel?'Unlimited':pct(s.fuel/100)],['Landings',s.landings],['Airframe',s.crash?'Lost':caution()||'No faults']];

// New Flight, opened by the menu.
function flightScreen(){
 const {el,control}=menu,storeKey='cfs.flight';
 let saved;
 try{saved=JSON.parse(localStorage.getItem(storeKey))}catch{}
 const draft=flightConfig(saved),title=k=>k[0]+k.slice(1).toLowerCase();
 const photo=id=>'v91/assets/start-'+id+'.jpg';
 const field=(key,label,kind,more)=>control({id:'fly-'+key,label,kind,get:()=>draft[key],set:v=>{draft[key]=v},...more});
 const choice=(key,label,list,more)=>field(key,label,list.map(title),{get:()=>list.indexOf(draft[key]),set:i=>{draft[key]=list[i]},...more});
 function launch(){
  try{localStorage.setItem(storeKey,JSON.stringify(draft))}catch{}
  menu.close();startFlight(draft)
 }
 const brief=el('div',{className:'flight-brief',ariaLive:'polite'}),view=el('div',{className:'flight-photo'});
 function show(id){
  const f=flightStarts.find(f=>f.id===id),next=el('img',{src:photo(id),alt:''});
  draft.start=id;
  // The last photograph stays until the next one can cover it.
  next.onload=()=>{next.className='ready';setTimeout(()=>{if(next.parentNode)while(view.firstChild!==next)view.firstChild.remove()},250)};
  view.append(next);
  brief.replaceChildren(el('h3',{textContent:f.name}),
   el('dl',{},...[['Situation',f.situation],['Position',f.position],['Task',f.task]].flatMap(([k,v])=>[el('dt',{textContent:k}),el('dd',{textContent:v})])))
 }
 // Three columns. The first start takes two cells, so cell and index differ by one after it.
 const cards=flightStarts.map(({id},i)=>el('input',{type:'radio',name:'fly-start',id:'fly-'+id,checked:id===draft.start,onchange(){show(id)},
  steer(code){
   if(code==='Enter'){launch();return true}
   const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-3,ArrowDown:3}[code],cell=(i?i+1:0)+step;
   const next=Math.abs(step)===1?i+step:cell<0?-1:Math.max(0,cell-1);
   if(!step||!cards[next])return Math.abs(step)===1;
   cards[next].focus();cards[next].click();return true
  }}));
 const grid=el('div',{className:'flight-starts',role:'radiogroup',ariaLabel:'Start'},...flightStarts.map(({id,name,kind},i)=>
  el('label',{ondblclick:launch},cards[i],el('img',{src:photo(id),alt:'',decoding:'async'}),el('small',{textContent:kind}),el('b',{textContent:name}))));
 const weapons=stores.definitions.map(d=>d.name),flags=tailFlags.map(({name,ratio,draw})=>{
  const image=el('canvas',{width:72,height:48,title:name});
  draw(image.getContext('2d'),72,48);return image
 });
 const options=el('div',{className:'flight-options'},
  el('fieldset',{},el('legend',{textContent:'Aircraft'}),
   choice('time','Time',flightTimes),
   field('fuel','Fuel',[25,100,5,v=>v+'%']),
   field('freeFuel','Unlimited fuel'),
   field('weapon','Weapon',['Off',...weapons.slice(1)],{className:'menu-tall'}),
   field('flag','Tail flag',flags,{className:'menu-tall menu-flags',get:()=>tailFlags.findIndex(f=>f.id===draft.flag),set:i=>{draft.flag=tailFlags[i].id}})),
  el('fieldset',{},el('legend',{textContent:'Assists'}),
   ...flightAssists.map(([k,label,note])=>control({id:'fly-'+k,label,note,get:()=>draft.assists[k],set:v=>{draft.assists[k]=v}})),
   ...failuresReady?[choice('failures','Failures',flightFailures)]:[]));
 menu.screen('New Flight',el('div',{className:'flight menu-wide'},grid,view,brief,options))
  .append(el('button',{className:'menu-go',type:'button',onclick:launch},'Start Flight'));
 show(draft.start)
}
// Everything about the running flight that can change from the pause menu. Assists and fuel also hold for a restart.
function conditionsScreen(){
 const {el,control}=menu,modes=Object.keys(skies);
 const block=(name,...rows)=>el('fieldset',{},el('legend',{textContent:name}),...rows);
 menu.screen('Conditions',el('div',{className:'menu-settings'},
  block('Weather',
   control({id:'now-time',label:'Time',kind:Object.values(skies),get:()=>modes.indexOf(weather.mode),set:i=>{weather.command(modes[i]);weather.tick(0)}}),
   control({id:'now-rain',label:'Rain',get:()=>weather.rain,set:()=>weather.command('RAIN')}),
   control({id:'now-wind',label:'Wind',get:()=>s.windOn,set:v=>{s.windOn=v}})),
  block('Aircraft',
   control({id:'now-fuel',label:'Unlimited fuel',get:()=>s.freeFuel,set:v=>{flight.freeFuel=s.freeFuel=v}})),
  block('Assists',...flightAssists.map(([k,label,note])=>control({id:'now-'+k,label,note,get:()=>s[k],set:v=>{flight.assists[k]=s[k]=v}})))))
}
