// The main menu, the pause menu and the end of a flight. The simulation stands still behind all three.
// Other modules add or replace an entry with menu.register(id,{label,note,available,open}). note may be a function.
// An entry either acts and calls menu.close(), or fills the pane with menu.screen(title,...nodes).
// The game only sets pause, help or s.crash. sync() then brings up the matching menu.
const menu=(()=>{
 const version='9.1',storeKey='cfs.settings';
 const lists={
  main:['new','resume','tutorial','settings','about'],
  pause:['continue','restart','conditions','settings','controls','leave'],
  crash:['restart','new','leave']
 },entries={};
 const el=(tag,props,...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids);return n};
 let root,heading,rail,pane,body,opened=false,current='',mode='main',helpOnly=false;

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

 // kind as in the settings table above, but a choice can also list elements such as flag images.
 function control({id,label,note='',kind,get,set,className=''}){
  const value=get(),name=note?el('span',{},label,el('small',{textContent:note})):label;
  className='menu-row '+className;
  if(!kind){
   const input=el('input',{type:'checkbox',id,checked:value,role:'switch',onchange(){set(input.checked)}});
   return el('div',{className},el('label',{htmlFor:id},name),input)
  }
  if(typeof kind[0]!=='number')return el('div',{className,role:'radiogroup',ariaLabel:label},
   el('span',{textContent:label}),
   el('div',{className:'menu-choice'},...kind.map((option,i)=>el('label',{},
    el('input',{type:'radio',name:id,id:id+'-'+i,ariaLabel:option.title||option,checked:i===value,onchange(){set(i)}}),el('span',{},option)))));
  const [min,max,step,format]=kind,out=el('output',{htmlFor:id});
  const input=el('input',{type:'range',id,min,max,step,value,oninput(){set(+input.value);paint()}});
  const paint=()=>{
   out.textContent=input.ariaValueText=format(get());
   input.style.setProperty('--fill',(get()-min)/(max-min)*100+'%')
  };
  paint();
  return el('div',{className},el('label',{htmlFor:id},name),input,out)
 }

 function register(id,entry){entries[id]=entry;if(opened&&!current)render()}
 const plan=()=>{const {name,kind}=flightPlan();return name+', '+kind.toLowerCase()};
 register('new',{label:'New Flight',note:'Start, aircraft, assists',open:flightScreen});
 register('resume',{label:'Resume Flight',note:plan,available:()=>s.time>0&&!s.crash,open:close});
 register('continue',{label:'Resume',note:plan,open:close});
 register('restart',{label:'Restart Flight',note:'From the beginning',open(){close();startFlight()}});
 register('conditions',{label:'Conditions',note:()=>skies[weather.mode]+', '+(weather.rain?'rain':'dry'),open:conditionsScreen});
 register('leave',{label:'Main Menu',note:()=>s.crash?'Settings and credits':'This flight stays paused',open(){show()}});
 register('controls',{label:'Controls',note:'Keyboard and mouse',open(){
  screen('Controls',el('div',{className:'menu-keys menu-wide'},...[...new Set(keyTable.map(row=>row.group))].map(name=>
   el('section',{},el('h3',{textContent:name}),el('dl',{},...keyTable.filter(row=>row.group===name).flatMap(row=>[el('dt',{textContent:row.label}),el('dd',{textContent:row.description})]))))))
 }});
 register('settings',{label:'Settings',note:'Graphics, controls, displays, sound',open(){
  screen('Settings',el('div',{className:'menu-settings'},...Object.entries(settings).map(([name,list])=>
   el('fieldset',{},el('legend',{textContent:name}),...list.map(([k,label,kind])=>control({id:'set-'+k,label,kind,get:()=>read(s,k),set(v){write(k,v);save()}}))))))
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
  rail.replaceChildren(...lists[mode].filter(id=>entries[id]&&(entries[id].available?.()??true)).map(id=>{
   const {label,note}=entries[id];
   const button=el('button',{className:'menu-entry',type:'button',onclick(){enter(id)},onpointerenter(){if(!current)button.focus()}},
    el('b',{textContent:label}),el('small',{textContent:note?.call?note():note}));
   button.entry=id;
   return button
  }));
  mark();stops(rail)[0].focus()
 }
 function enter(id){current=id;entries[id].open();mark()}
 function mark(){for(const b of stops(rail))b.ariaCurrent=b.entry===current?'page':null}
 // Returns the row of buttons below the page, so that a page can add its own beside Back.
 function screen(title,...nodes){
  const actions=el('footer',{className:'menu-actions'},el('button',{className:'menu-back',type:'button',onclick:back},el('kbd',{textContent:'Esc'}),helpOnly?'Resume':'Back'));
  body=el('div',{className:'menu-body'},...nodes);
  pane.replaceChildren(el('h2',{textContent:title}),body,actions);
  pane.className='menu-pane';pane.ariaLabel=title;pane.hidden=false;stops(pane)[0].focus();
  return actions
 }
 // Beside the entries: nothing in the main menu, the state of the flight otherwise.
 function rest(){
  current='';pane.hidden=mode==='main';pane.replaceChildren();
  if(pane.hidden)return;
  pane.className='menu-pane menu-report';pane.ariaLabel='Flight report';
  pane.append(el('div',{},...s.crash?[el('h2',{textContent:s.crash})]:[],el('dl',{},...flightReport().flatMap(([k,v])=>[el('dt',{textContent:k}),el('dd',{textContent:v})]))))
 }
 function back(){
  if(helpOnly){close();return}
  const from=current;
  rest();render();stops(rail).find(b=>b.entry===from)?.focus()
 }
 // Runs in the capture phase ahead of window.onkeydown, so no key reaches the aircraft.
 function key(e){
  if(!opened)return;
  e.stopImmediatePropagation();
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const at=document.activeElement,helpKey=e.code==='F1'||e.key==='?',dir={ArrowUp:-1,ArrowDown:1}[e.code],list=stops(current?pane:rail);
  if(e.code==='Escape'||helpKey&&current==='controls'){
   e.preventDefault();
   if(e.repeat)return;
   if(current)back();else if(mode==='pause')close()
  }
  else if(helpKey){e.preventDefault();enter('controls')}
  else if(!root.contains(at)&&(dir||e.code==='Enter'))list[0].focus()
  // A control can take over its own keys, like the grid of starts.
  else if(at.steer?.(e.code))e.preventDefault()
  else if(dir&&list.length<2&&current){e.preventDefault();body.scrollBy(0,dir*60)}
  else if(dir){e.preventDefault();list[(list.indexOf(at)+dir+list.length)%list.length].focus()}
  else if(at.type==='checkbox'){
   const on={ArrowLeft:false,ArrowRight:true,Enter:!at.checked}[e.code];
   if(on!==undefined){e.preventDefault();if(!e.repeat&&on!==at.checked)at.click()}
  }
 }
 function show(where='main'){
  mode=where;opened=pause=true;help=helpOnly=false;keys={};neutralStick();releasePointer();
  root.className='menu-'+mode;
  heading.replaceChildren(el('small',{textContent:mode==='main'?'c0detnr':flightPlan().name}),{main:'Flight Systems',pause:'Flight Paused',crash:'Flight Ended'}[mode]);
  root.hidden=false;rest();render()
 }
 function close(){
  opened=pause=help=helpOnly=false;root.hidden=true;document.activeElement?.blur();save();
  // Enter and clicks inside the menu are the gesture that sound and mouse capture wait for.
  sound();syncFlightPointer(true)
 }
 function sync(){
  if(!root||opened||!(pause||help||s.crash))return;
  const keysOnly=help&&!pause&&!s.crash;
  show(s.crash?'crash':'pause');
  if(keysOnly){helpOnly=true;enter('controls')}
 }
 function start(){
  load();
  if(!root){
   rail=el('nav',{ariaLabel:'Menu'});pane=el('section',{className:'menu-pane',hidden:true});heading=el('h1');
   root=el('main',{id:'menu',hidden:true},
    el('div',{className:'menu-rail'},heading,rail,
     el('footer',{},el('span',{textContent:'V'+version}),...[['↑ ↓','Select'],['Enter','Open']].map(([k,label])=>el('span',{},el('kbd',{textContent:k}),label)))),
    pane);
   document.body.append(root);
   window.addEventListener('keydown',key,true);
   // Covers changes made in the cockpit.
   window.addEventListener('pagehide',save)
  }
  // ?start= and #test links go straight to their flight.
  if(new URLSearchParams(location.search).has('start')||location.hash==='#test')return;
  show()
 }
 // After every module script has run and registered its entry.
 document.addEventListener?.('DOMContentLoaded',start);
 return {register,screen,control,el,show,close,start,sync,get open(){return opened},
  // The photograph hides the world, so there is nothing to draw.
  get covers(){return opened&&mode==='main'}}
})();
