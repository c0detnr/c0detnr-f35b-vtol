// Main menu, shown over a deck photograph while the simulation stands still.
// Other modules add or replace an entry with menu.register(id,{label,note,available,open}).
// An entry either acts and calls menu.close(), or fills the pane with menu.screen(title,...nodes).
const menu=(()=>{
 const version='9.1',storeKey='cfs.settings';
 const order=['new','resume','tutorial','settings','about'],entries={};
 const el=(tag,props,...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids);return n};
 let root,rail,pane,opened=false,current='';

 // [key, label] is a switch, a list of names is a choice, [min,max,step,format] a slider.
 const percent=v=>Math.round(v*100)+'%';
 const settings={
  Graphics:[['quality','Quality',['Low','Medium','High','Auto']],['fov','Field of view',[48,88,2,v=>v+'°']],['speedFov','Widen view with speed'],['motion','Camera shake'],['body','Show pilot']],
  Controls:[['sensitivity','Mouse sensitivity',[.3,2,.1,v=>v.toFixed(1)]],['invert','Invert mouse Y'],['lookFollow','Head follows pointer']],
  Displays:[['exterior','Exterior HUD'],['labels','Carrier marker'],['hudSize','HUD size',[100,180,10,v=>v+'%']],['hudBright','HUD brightness',[.1,1,.05,percent]],['hudAuto','Dim HUD at night'],['brightness','Cockpit screens',[.2,1,.05,percent]]],
  Sound:[['vol','Sound'],['volume','Master volume',[0,1,.05,percent]],['voices','Voice warnings']]
 };
 const rows=Object.values(settings).flat();
 const read=(o,k)=>k==='quality'?o.autoQuality?3:o.quality:k==='exterior'?!o.instruments:o[k];
 // Stored values pass through here too, so every type is checked and adjust() applies the game's own limits.
 function write(k,v){
  if(typeof v!==typeof read(defaults,k))return;
  if(k==='quality'){
   if(![0,1,2,3].includes(v))return;
   s.autoQuality=v===3;s.quality=v===3?1:v
  }else if(k==='exterior')s.instruments=+!v;
  else s[k]=v;
  if(typeof v==='number'){adjust(k,0);until=0}
 }
 function load(){
  let saved=null;
  try{saved=JSON.parse(localStorage.getItem(storeKey))}catch{}
  if(saved)for(const [k] of rows)if(Object.hasOwn(saved,k))write(k,saved[k])
 }
 // Only departures from the defaults are kept, so a better default still reaches existing players.
 function save(){
  const changed=rows.filter(([k])=>read(s,k)!==read(defaults,k)).map(([k])=>[k,read(s,k)]);
  try{localStorage.setItem(storeKey,JSON.stringify(Object.fromEntries(changed)))}catch{}
 }

 function settingRow([k,label,kind]){
  const id='set-'+k,value=read(s,k),set=v=>{write(k,v);save()};
  if(!kind){
   const input=el('input',{type:'checkbox',id,checked:value,role:'switch',onchange(){set(input.checked)}});
   return el('div',{className:'menu-row'},el('label',{htmlFor:id,textContent:label}),input)
  }
  if(typeof kind[0]==='string')return el('div',{className:'menu-row',role:'radiogroup',ariaLabel:label},
   el('span',{textContent:label}),
   el('div',{className:'menu-choice'},...kind.map((name,i)=>el('label',{},
    el('input',{type:'radio',name:id,id:id+'-'+i,checked:i===value,onchange(){set(i)}}),el('span',{textContent:name})))));
  const [min,max,step,format]=kind,out=el('output',{htmlFor:id});
  const input=el('input',{type:'range',id,min,max,step,value,oninput(){set(+input.value);paint()}});
  const paint=()=>{
   out.textContent=input.ariaValueText=format(read(s,k));
   input.style.setProperty('--fill',(read(s,k)-min)/(max-min)*100+'%')
  };
  paint();
  return el('div',{className:'menu-row'},el('label',{htmlFor:id,textContent:label}),input,out)
 }

 function register(id,entry){entries[id]=entry;if(opened&&!current)render()}
 register('new',{label:'New Flight',note:'Carrier deck, cold start',open(){close();desk.handle('pick-deck');run('desk:launch')}});
 register('settings',{label:'Settings',note:'Graphics, controls, displays, sound',open(){
  screen('Settings',el('div',{className:'menu-settings'},...Object.entries(settings).map(([name,list])=>
   el('fieldset',{},el('legend',{textContent:name}),...list.map(settingRow)))))
 }});
 register('about',{label:'About',note:'Version, credits, licences',open(){
  const facts=[['Version',version],['Author','c0detnr'],
   ['Aircraft','Fictional. Flight physics are simplified and instrument values belong to the game.'],
   ['Notice','Fan-made game, not a training simulator. Not affiliated with or endorsed by any aircraft manufacturer or armed force.'],
   ['Rendering','three.js, © 2010–2026 three.js authors. MIT License, see vendor/THREE-LICENSE.'],
   ['Typeface','Barlow Condensed, © 2017 The Barlow Project Authors. SIL Open Font License 1.1.']];
  screen('About',el('dl',{},...facts.flatMap(([k,v])=>[el('dt',{textContent:k}),el('dd',{textContent:v})])))
 }});

 const stops=part=>[...part.querySelectorAll('button,input')].filter(n=>n.type!=='radio'||n.checked);
 function render(){
  rail.replaceChildren(...order.filter(id=>entries[id]&&(entries[id].available?.()??true)).map(id=>{
   const {label,note,open}=entries[id];
   const button=el('button',{className:'menu-entry',type:'button',onclick(){current=id;open();mark()},onpointerenter(){if(!current)button.focus()}},
    el('b',{textContent:label}),el('small',{textContent:note}));
   button.entry=id;
   return button
  }));
  mark();stops(rail)[0].focus()
 }
 function mark(){for(const b of stops(rail))b.ariaCurrent=b.entry===current?'page':null}
 function screen(title,...nodes){
  pane.replaceChildren(el('h2',{textContent:title}),el('div',{className:'menu-body'},...nodes),
   el('button',{className:'menu-back',type:'button',onclick:back},el('kbd',{textContent:'Esc'}),'Back'));
  pane.ariaLabel=title;pane.hidden=false;stops(pane)[0].focus()
 }
 function back(){
  const from=stops(rail).find(b=>b.entry===current);
  current='';pane.hidden=true;mark();from?.focus()
 }
 // Runs in the capture phase ahead of window.onkeydown, so no key reaches the aircraft.
 function key(e){
  if(!opened)return;
  e.stopImmediatePropagation();
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const at=document.activeElement,dir={ArrowUp:-1,ArrowDown:1}[e.code],list=stops(current?pane:rail);
  if(e.code==='Escape'){e.preventDefault();if(current&&!e.repeat)back()}
  else if(!root.contains(at)&&(dir||e.code==='Enter'))list[0].focus()
  else if(dir){e.preventDefault();list[(list.indexOf(at)+dir+list.length)%list.length].focus()}
  else if(at.type==='checkbox'){
   const on={ArrowLeft:false,ArrowRight:true,Enter:!at.checked}[e.code];
   if(on!==undefined){e.preventDefault();if(!e.repeat&&on!==at.checked)at.click()}
  }
 }
 function show(){
  opened=pause=true;help=false;keys={};neutralStick();
  if(document.pointerLockElement===ui)document.exitPointerLock();
  current='';root.hidden=false;pane.hidden=true;render()
 }
 function close(){opened=false;root.hidden=true;document.activeElement?.blur();save()}
 function start(){
  load();
  if(!root){
   rail=el('nav',{ariaLabel:'Main menu'});pane=el('section',{className:'menu-pane',hidden:true});
   root=el('main',{id:'menu',hidden:true},
    el('div',{className:'menu-rail'},el('h1',{},el('small',{textContent:'c0detnr'}),'Flight Systems'),rail,
     el('footer',{},el('span',{textContent:'V'+version}),...[['↑ ↓','Select'],['Enter','Open']].map(([k,label])=>el('span',{},el('kbd',{textContent:k}),label)))),
    pane);
   document.body.append(root);
   window.addEventListener('keydown',key,true);
   // Covers changes made in the cockpit or the pause menu.
   window.addEventListener('pagehide',save)
  }
  // ?start= and #test links go straight to their flight.
  if(new URLSearchParams(location.search).has('start')||location.hash==='#test')return;
  show()
 }
 // After every module script has run and registered its entry.
 document.addEventListener?.('DOMContentLoaded',start);
 return {register,screen,show,close,start,get open(){return opened}}
})();
