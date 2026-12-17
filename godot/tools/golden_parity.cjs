'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ref = process.argv[2] || process.env.REF || '/tmp/f35-ref';
let seed = 3517;
Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
Object.defineProperty(global, 'performance', {value: {now: () => 0}});
const runScript = vm.runInThisContext;
vm.runInThisContext = (code, options) => {
  if (options?.filename === 'v91/game.js') {
    code = code.replace('renderFull,get full()', 'renderFull,get parity(){return {mode,stable,wantZoom,gain,contrast,wantYaw,wantPitch}},get full()');
  }
  if (options?.filename === 'src/stores/stores.js') {
    code = code.replace('get mode(){return mode}', 'get manual(){return manual},get mode(){return mode}');
  }
  return runScript(code, options);
};
require(path.resolve(ref, 'tests/harness.cjs'));
vm.runInThisContext = runScript;

const data = vm.runInThisContext(`{
 const fields = ('bat bus fuelOn engine quick open down brake flap airbrake vectorGoal vtol hover hold ' +
   'mouse clean cam instruments pages target range power light nav strobe landing hud display labels north ' +
   'vol volume voices vent demist assist level damper takeoff guardMax guardFuel trim lampTime test fuel ' +
   'aux avionics live boot guide stickX stickY brightness hudBright panelLevel floodLevel lightMode ' +
   'timerStart elapsed pitchInput rollInput yawInput holdAlt quality autoQuality time x y z floor heading ' +
   'velocity crash').split(' ');
 const snapshot = () => {
   const result = Object.fromEntries(fields.map(k => [k, s[k] ?? null]));
   Object.assign(result, {keys:Object.keys(keys).filter(k => keys[k]).sort(), view, pause, help, perfVisible,
     reading:!!reading, inspection:!!inspection, drag, resetHeld, lastPress,
     health:s.health.screen, healthOffset:s.health.offset, service:s.health.service, store:stores.mode, bay:stores.manual,
     full:optics.full, pulse:pulseGame.active, weather:weather.mode, rain:weather.rain,
     eoMode:optics.parity.mode, eoStable:optics.parity.stable, eoZoom:optics.parity.wantZoom,
     eoGain:optics.parity.gain, eoContrast:optics.parity.contrast,
     eoYaw:optics.parity.wantYaw, eoPitch:optics.parity.wantPitch,
     radioVolume, radioMuted:radio.muted, radioListing:radio.listing, radioLoop:radio.video.loop || false,
     lean:[leanOffset.x,leanOffset.y,leanOffset.z], headRoll, lookX, lookY, zoom});
   return JSON.parse(JSON.stringify(result));
 };
 const delta = (a,b) => Object.fromEntries(Object.entries(b).filter(([k,v]) => JSON.stringify(v) !== JSON.stringify(a[k])));
 let sounds = [];
 sound = (key = '') => {if (key && s.vol) sounds.push(key)};
 let radioVolume = .7;
 const slider = radio.slider;
 radio.slider = (key,fraction) => {
   if (key === 'rd:volume') radioVolume = fraction;
   slider(key,fraction);
 };
 const setRadio = listing => {
   radio.slider('rd:volume',.7);
   radio.video.loop = false;
   if (radio.listing !== listing) radio.command('list');
 };
 const reset = (start, setup) => {
   for (const k in defaults) s[k] = defaults[k];
   startFlight({start});
   lastPress = ''; perfVisible = false;
   setRadio(false);
   sounds = [];
   if (setup === 'outside') viewPreset(5);
   if (setup === 'service') {s.charge = 5; s.fuel = 50}
   if (setup === 'controls') Object.assign(s,{guardMax:true,guardFuel:true});
 };
 const press = (spec, pressed) => {
   const [modifier, key] = spec.split('+');
   const event = {code:key || modifier, shiftKey:!!key, preventDefault(){}};
   if (pressed) window.onkeydown(event); else window.onkeyup(event);
 };
 const context = {
   KeyB:'deck',KeyE:'deck',KeyK:'deck',KeyO:'deck',KeyP:'deck',Enter:'deck',KeyH:'approach',
   'Shift+KeyG':'deck', 'Shift+KeyH':'approach', ShiftLeft:'approach', ShiftRight:'approach',
   Space:'deck',
 };
 const extraKeys = ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyS','KeyA','KeyD',
   'ShiftLeft','ShiftRight','Space','KeyZ','Tab','F9'];
 resize();
 const keyRuns = [...Object.keys(bindings), ...extraKeys, 'KeyH/outside', 'F9/cold'].map(spec => {
   const [key,mode] = spec.split('/');
   const start = mode === 'cold' ? 'deck' : context[key] || 'road';
   const setup = key === 'Shift+KeyG' ? 'service' : mode || '';
   reset(start,setup);
   if (key.startsWith('Shift') && !key.includes('+')) keys.ArrowUp = true;
   const before = snapshot();
   press(key,true);
   const down = delta(before,snapshot());
   const during = snapshot();
   const ticks = extraKeys.slice(0,11).includes(key) ? 12 : key === 'KeyR' ? 121 : 0;
   for (let i=0;i<ticks;i++) {
     if (key === 'KeyR') holdReset(1/120);
     else if (!pause&&!help) simulate(1/120);
   }
   const afterHeld = snapshot();
   press(key,false);
   return {key,start,setup,down,up:delta(afterHeld,snapshot()),ticks,sounds,
     held:ticks ? delta(during,afterHeld) : {}};
 });
 const starts = flightStarts.map(({id}) => {
   reset(id,'');
   const all = snapshot();
   return {id,state:Object.fromEntries(['view','cam','x','y','z','floor','heading','velocity','engine','power','vtol','hover','hold','down','brake','pages'].map(k => [k,all[k]]))};
 });
 const views = Array.from({length:17},(_,id) => {
   reset('road','');
   const before = snapshot();
   run('view'+id);
   return {id,state:delta(before,snapshot())};
 });
 ui.setPointerCapture = () => {};
 const click = (hit, k) => {
   const old = pick;
   try {
     pick = () => hit;
     ui.onpointerdown({button:0,clientX:800,clientY:450,preventDefault(){}});
     if (k === 'throttle') ui.onpointermove({clientX:800,clientY:403,movementX:0,movementY:-47});
     ui.onpointerup();
   } finally {pick=old}
 };
 const physical = [...new Set(clickable.map(o => o.userData.k).filter(Boolean))].map(k => {
   const start = ['open','quick','refuel','engine'].includes(k) ? 'deck' : k === 'hover' ? 'approach' : 'road';
   reset(start, 'controls');
   const before = snapshot();
   click({k},k);
   return {k,start,state:delta(before,snapshot()),sounds};
 });
 const pages = [0,1,2,3,4,5,6,7,8,10,11].map(page => [page,false,''])
   .concat([[8,true,''],[6,false,'checklist'],[7,false,'log'],[1,false,'ships']]);
 const setMfd = (page, listing, variant) => {
   reset(variant === 'checklist' ? 'deck' : 'road','');
   s.pages = [page,page,page];
   setRadio(listing);
   if (variant === 'checklist') Object.assign(s,{live:true,avionics:true,boot:3});
   if (variant === 'log') {
     s.health.screen='LOG';
     s.health.offset=1;
     s.health.history=Array.from({length:12},(_,i) => ({time:i,msg:'SYSTEM CHECK'}));
   }
   if (variant === 'ships') Object.assign(s,{x:0,z:0,range:4});
 };
 const mfd = pages.flatMap(([page,listing,variant]) => {
   setMfd(page,listing,variant);
   renderPanels();
   return zones.flatMap((items,panel) => items.filter(hit => !variant ||
     (variant === 'checklist' && ['open','bat','fuelOn','aux','engine'].includes(hit.k)) ||
     (variant === 'log' && ['health:prev','health:next'].includes(hit.k)) ||
     (variant === 'ships' && hit.k.startsWith('ship:'))).map(hit => {
     setMfd(page,listing,variant);
     const before = snapshot();
     click({...hit,touch:true,panel,ratio:.5});
     return {page,panel,listing,variant,k:hit.k,at:[hit.x+hit.w/2,hit.y+hit.h/2],state:delta(before,snapshot()),sounds};
   }));
 });
 const gestures = ['look','lean','depth','roll','focus'].map(kind => {
   reset('road','');
   viewPreset(1);
   const before = snapshot();
   const event = {clientX:800,clientY:450,preventDefault(){}};
   if (kind === 'focus') {
     viewPreset(3);
     render3d(s,1);
     ui.onpointerdown({...event,button:1});
     ui.onpointerup();
   } else if (kind === 'look' || kind === 'lean') {
     ui.onpointerdown({...event,button:2,clientX:90,clientY:90});
     ui.onpointermove({...event,clientX:130,clientY:110,movementX:40,movementY:20,shiftKey:kind==='lean'});
     ui.onpointerup();
   } else {
     ui.onwheel({...event,deltaY:100,shiftKey:kind==='depth',altKey:kind==='roll'});
   }
   return {kind,state:delta(before,snapshot())};
 });
 reset('road','');
 const weatherRuns = [...Object.keys(skies), 'RAIN', 'RAIN'].map(key => {
   weather.command(key);
   weather.tick(0);
   return {key,mode:weather.mode,rain:weather.rain};
 });
 reset('road','');
 const arcade = ['F9','Tab','Space','Escape'].map(key => {
   press(key,true);
   press(key,false);
   if (key === 'Tab') pulseGame.advance(1);
   const round = pulseGame.status;
   return {key,active:pulseGame.active,full:optics.full,selected:round?.selected ?? -1,score:round?.score ?? 0};
 });
 reset('road','');
 s.pages[2] = 11;
 optics.command('full');
 hits.length = 0;
 optics.overlay();
 const opticsRuns = [...hits].map(({k}) => {
   reset('road','');
   s.pages[2] = 11;
   optics.command('full');
   if (k === 'eo:home') optics.pan(80,40);
   if (k === 'eo:out') optics.command('in');
   const before = snapshot();
   click({k},k);
   if (k === 'eo:pan') {
     const old = pick;
     pick = () => ({k});
     ui.onpointerdown({button:0,clientX:800,clientY:450});
     ui.onpointermove({clientX:840,clientY:470});
     ui.onpointerup();
     pick = old;
   }
   return {k,state:delta(before,snapshot()),sounds};
 });
 const systemsRuns = [
   {key:'KeyK',setup:'',ticks:[360,960,1320]},
   {key:'Shift+KeyG',setup:'service',ticks:[240,1080]},
   {key:'KeyH',start:'approach',setup:'',ticks:[240,600]},
 ].map(run => {
   run.start ||= 'deck';
   reset(run.start,run.setup);
   press(run.key,true);
   press(run.key,false);
   let at = 0;
   const samples = run.ticks.map(tick => {
     while (at++ < tick) simulate(1/120);
     at--;
     const all = snapshot();
     const fields = ['bat','bus','aux','quick','engine','avionics','live','boot','fuel','power','hover','service','time'];
     if (s.hover || s.hold) fields.push('holdAlt');
     return {tick,state:Object.fromEntries(fields.map(k => [k,all[k]]))};
   });
   return {...run,samples};
 });
 ({keyTable,keyRuns,starts,views,physical,mfd,gestures,weatherRuns,arcade,opticsRuns,systemsRuns});
}`);

fs.writeFileSync(path.join(__dirname, '../tests/golden/parity.json'), JSON.stringify(data) + '\n');
