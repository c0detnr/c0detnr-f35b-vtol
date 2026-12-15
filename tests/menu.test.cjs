// The main menu driven the way a player does: keys first, then what the aircraft and the page show.
const {assert,ctxStub}=require('./harness.cjs');
const {test}=require('node:test');
// Just enough DOM for the menu: a tree, focus, clicks and checked radios.
class Node{
 constructor(tag){this.tag=tag;this.children=[];this.style={setProperty(){}}}
 append(...kids){for(const k of kids){if(k instanceof Node)k.parent=this;this.children.push(k)}}
 replaceChildren(...kids){this.children=[];this.append(...kids)}
 get all(){return this.children.flatMap(k=>k instanceof Node?[k,...k.all]:[])}
 querySelectorAll(list){return this.all.filter(n=>list.split(',').includes(n.tag))}
 contains(n){return n===this||this.all.includes(n)}
 getContext(){return ctxStub}
 focus(){document.activeElement=this}
 blur(){document.activeElement=document.body}
 click(){
  if(this.type==='checkbox'){this.checked=!this.checked;this.onchange?.()}
  if(this.type==='radio'){for(const n of document.body.all)if(n.name===this.name)n.checked=n===this;this.onchange?.()}
  this.onclick?.()
 }
 get text(){return this.textContent??this.children.map(k=>k.text??k).join(' ')}
}
const listeners={};
window.addEventListener=(type,fn)=>(listeners[type]??=[]).push(fn);
document.addEventListener=window.addEventListener;
document.createElement=tag=>new Node(tag);
document.body=new Node('body');
const disk={};
const storage=value=>Object.defineProperty(global,'localStorage',{configurable:true,value});
storage({getItem:k=>disk[k]??null,setItem(k,v){disk[k]=v}});
menu.start();

function press(code){
 let stopped=false;
 const e={code,key:code,preventDefault(){this.defaultPrevented=true},stopImmediatePropagation(){stopped=true}};
 for(const fn of listeners.keydown)fn(e);
 if(!stopped)window.onkeydown(e);
 else if(code==='Enter'&&!e.defaultPrevented&&document.activeElement.tag==='button')document.activeElement.click();
 window.onkeyup({code})
}
let clock=performance.now();
function fly(seconds){for(let t=0;t<seconds;t+=.1)frame(clock+=100)}
const entries=()=>document.body.all.filter(n=>n.className==='menu-entry').map(n=>n.children[0].text);
const focused=()=>document.activeElement.text;
const control=id=>document.body.all.find(n=>n.id==='set-'+id);
// A page reload: new aircraft state, same disk.
function reload(){s=fresh();menu.start()}
function open(label){
 while(!focused().startsWith(label))press('ArrowDown');
 press('Enter')
}

// New Flight, then Enter again on the preselected start.
const launch=()=>{open('New Flight');press('Enter')};

test('the page opens on a menu with only the entries that work',()=>{
 assert(menu.open);
 assert.deepEqual(entries(),['New Flight','Settings','About'])
});
test('flight keys and time stand still while the menu is open',()=>{
 for(const code of ['KeyK','KeyB','KeyO','KeyW','KeyC','F1','Escape','KeyR'])press(code);
 fly(3);
 assert(menu.open&&s.time===0&&!s.bat&&!s.quick&&s.open&&!s.cam&&!help)
});
test('New Flight hands over a cold aircraft on the carrier',()=>{
 open('New Flight');
 assert(menu.open);assert.equal(document.activeElement.id,'fly-deck');press('Enter');
 assert(!menu.open&&!pause);
 fly(1);
 assert(s.time>.5&&s.ground&&s.brake&&!s.engine&&!s.bat);
 press('KeyB');fly(.5);assert(s.bat)
});
test('settings change by keyboard, survive a flight reset and a page reload',()=>{
 menu.show();open('Settings');
 control('volume').value='0.3';control('volume').oninput();
 control('invert').focus();press('Enter');
 control('voices').focus();press('ArrowLeft');
 control('quality-0').click();
 assert(s.volume===.3&&s.invert&&!s.voices&&s.quality===0&&!s.autoQuality);
 press('Escape');assert.equal(focused().split(' ')[0],'Settings');
 launch();run('reset');
 assert(s.volume===.3&&s.invert);
 reload();
 assert(s.volume===.3&&s.invert&&!s.voices&&s.quality===0&&!s.autoQuality)
});
test('settings changed in flight are stored when the page closes',()=>{
 launch();adjust('fov',2);
 for(const fn of listeners.pagehide)fn();
 reload();assert.equal(s.fov,76)
});
test('damaged or blocked storage never stops the game',()=>{
 for(const bad of ['{oops','null','7','[]','{"volume":"loud","fov":null,"invert":1,"quality":9,"sensitivity":1e9,"gear":0,"power":1}']){
  for(const k of ['cfs.settings','cfs.flight'])disk[k]=bad;
  reload();
  assert(menu.open);
  const {volume,fov,invert,quality,autoQuality}=defaults;
  assert.deepEqual({volume:s.volume,fov:s.fov,invert:s.invert,quality:s.quality,autoQuality:s.autoQuality},{volume,fov,invert,quality,autoQuality});
  assert(s.sensitivity<=2&&s.gear===1&&s.power===0)
 }
 storage({getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}});
 reload();open('Settings');control('invert').click();press('Escape');launch();
 assert(s.invert&&!menu.open)
});
test('a later module can bring an entry to life',()=>{
 let saved=false,resumed=false;
 menu.register('resume',{label:'Resume Flight',note:'Saved',available:()=>saved,open(){resumed=true}});
 menu.show();assert(!entries().includes('Resume Flight'));
 saved=true;menu.show();
 assert.deepEqual(entries(),['New Flight','Resume Flight','Settings','About']);
 open('Resume Flight');assert(resumed)
});
test('New Flight is chosen by keyboard alone and remembered',()=>{
 storage({getItem:k=>disk[k]??null,setItem(k,v){disk[k]=v}});delete disk['cfs.flight'];
 menu.show();open('New Flight');
 const at=()=>document.activeElement.id,seen=new Set();
 press('ArrowRight');assert.equal(at(),'fly-approach');press('ArrowLeft');press('ArrowLeft');assert.equal(at(),'fly-deck');
 press('ArrowDown');assert.equal(at(),'fly-port');press('ArrowUp');assert.equal(at(),'fly-deck');
 press('ArrowDown');press('ArrowRight');press('ArrowDown');assert.equal(at(),'fly-bay');
 const page=document.body.text;assert(page.includes('Cross the coastline')&&page.includes('GAU-22/A')&&!page.includes('Failures'));
 for(const [id,key] of [['time-2'],['weapon-5'],['flag-1'],['assist','ArrowRight'],['damper','Enter']]){
  const input=document.body.all.find(n=>n.id==='fly-'+id);input.focus();if(key)press(key);else input.click()
 }
 const fuel=document.body.all.find(n=>n.id==='fly-fuel');fuel.value='60';fuel.oninput();
 // Down from the last row of starts passes every control and comes round again.
 for(let i=0;i<40&&at()!=='fly-bay';i++){seen.add(at()||focused());press('ArrowDown')}
 for(const id of ['takeoff','guide','parkAuto'])assert(seen.has('fly-'+id),id);
 assert(seen.has('Start Flight')&&seen.has('Esc Back'));
 press('Enter');assert(!menu.open&&!s.ground);
 assert.deepEqual({...flight,assists:0},{start:'bay',time:'NIGHT',weapon:5,fuel:60,freeFuel:false,flag:'ua',assists:0,failures:'OFF'});
 assert(s.assist&&s.damper&&!s.level&&weather.dark===1&&s.fuel>59&&s.fuel<=60);
 menu.show();open('New Flight');assert.equal(at(),'fly-bay');press('Escape');assert(menu.open)
});
test('Escape pauses flight and radio, and the same key resumes',()=>{
 startFlight({start:'high'});menu.close();fly(1);
 press('Escape');fly(.1);assert(menu.open&&pause);
 assert.deepEqual(entries(),['Resume','Restart Flight','Conditions','Settings','Controls','Main Menu']);
 const t=s.time;press('KeyG');press('KeyV');fly(2);assert(s.time===t&&!s.down&&!s.vtol);
 press('Escape');fly(1);assert(!menu.open&&!pause&&s.time>t);
 window.onblur();fly(.1);assert(menu.open,'a page without focus shows the menu');press('Enter');assert(!menu.open)
});
test('rain, time, wind, fuel and assists change from the pause menu and hold after a restart',()=>{
 startFlight({start:'high'});press('Escape');fly(.1);open('Conditions');
 const now=id=>document.body.all.find(n=>n.id==='now-'+id);
 now('time-4').click();now('rain').click();now('wind').focus();press('Enter');now('assist').focus();press('ArrowRight');now('fuel').click();
 press('Escape');press('Escape');fly(1);
 const check=()=>assert(weather.rain&&weather.wet>.2&&weather.dark===1&&!s.windOn&&s.assist&&s.freeFuel);
 check();press('Escape');fly(.1);open('Restart Flight');assert(!menu.open&&s.time===0);fly(1);check();
 s.windOn=true
});
test('F1 shows every key and returns straight to the flight',()=>{
 startFlight({start:'high'});press('F1');fly(.2);assert(menu.open);
 const page=document.body.text;
 for(const row of keyTable)assert(page.includes(row.label)&&page.includes(row.description),row.label);
 press('F1');fly(.5);assert(!menu.open&&!help&&!pause&&s.time>0);
 press('Escape');fly(.1);press('F1');press('Escape');assert(menu.open,'inside the pause menu it only goes back');press('Escape')
});
test('a crash ends in a report with a way back',()=>{
 startFlight({start:'rift'});s.y=1;s.velocity.y=-60;fly(1);assert(s.crash);
 assert(menu.open);assert(document.body.text.includes(s.crash));assert.deepEqual(entries(),['Restart Flight','New Flight','Main Menu']);
 press('Escape');assert(menu.open);press('Enter');assert(!menu.open&&!s.crash&&!s.ground);fly(1);assert(s.time>.5)
});
test('the main menu keeps the paused flight',()=>{
 startFlight({start:'high'});fly(1);press('Escape');fly(.1);open('Main Menu');
 const t=s.time;fly(1);assert.equal(s.time,t);assert(entries().includes('New Flight'))
});
test('losing the captured mouse pauses, letting go of it does not',()=>{
 startFlight({start:'high'});menu.close();
 const steer=()=>{s.mouse=true;document.pointerLockElement=ui;document.onpointerlockchange()};
 document.exitPointerLock=()=>{document.pointerLockElement=null;document.onpointerlockchange()};
 steer();run('mouse');fly(.1);assert(!s.mouse&&!document.pointerLockElement&&!menu.open);
 steer();document.pointerLockElement=null;document.onpointerlockchange();fly(.1);assert(menu.open);
 press('Escape');s.mouse=false
});
