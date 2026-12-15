// The main menu driven the way a player does: keys first, then what the aircraft and the page show.
const {assert}=require('./harness.cjs');
const {test}=require('node:test');
// Just enough DOM for the menu: a tree, focus, clicks and checked radios.
class Node{
 constructor(tag){this.tag=tag;this.children=[];this.style={setProperty(){}}}
 append(...kids){for(const k of kids){if(k instanceof Node)k.parent=this;this.children.push(k)}}
 replaceChildren(...kids){this.children=[];this.append(...kids)}
 get all(){return this.children.flatMap(k=>k instanceof Node?[k,...k.all]:[])}
 querySelectorAll(list){return this.all.filter(n=>list.split(',').includes(n.tag))}
 contains(n){return n===this||this.all.includes(n)}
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
 assert(!menu.open);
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
 open('New Flight');action('reset');
 assert(s.volume===.3&&s.invert);
 reload();
 assert(s.volume===.3&&s.invert&&!s.voices&&s.quality===0&&!s.autoQuality)
});
test('settings changed in flight are stored when the page closes',()=>{
 open('New Flight');adjust('fov',2);
 for(const fn of listeners.pagehide)fn();
 reload();assert.equal(s.fov,76)
});
test('damaged or blocked storage never stops the game',()=>{
 for(const bad of ['{oops','null','7','[]','{"volume":"loud","fov":null,"invert":1,"quality":9,"sensitivity":1e9,"gear":0,"power":1}']){
  for(const k in disk)disk[k]=bad;
  reload();
  assert(menu.open);
  const {volume,fov,invert,quality,autoQuality}=defaults;
  assert.deepEqual({volume:s.volume,fov:s.fov,invert:s.invert,quality:s.quality,autoQuality:s.autoQuality},{volume,fov,invert,quality,autoQuality});
  assert(s.sensitivity<=2&&s.gear===1&&s.power===0)
 }
 storage({getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}});
 reload();open('Settings');control('invert').click();press('Escape');open('New Flight');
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
