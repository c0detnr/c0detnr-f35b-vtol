// Browser shortcuts, held reset and the shared key table.
const {assert,noop}=require('./harness.cjs');
const {test}=require('node:test');
const ready=new Promise(setImmediate);
const down=(code,extra={})=>{let blocked=false;onkeydown({code,key:'',preventDefault(){blocked=true},...extra});return blocked};
const up=code=>onkeyup({code});
const press=(code,extra)=>{const blocked=down(code,extra);up(code);return blocked};
const wait=seconds=>{for(let i=0;i<seconds*20;i++)frame(last+50)};
const shown=()=>{const labels=[];const ctx=document.createElement('canvas').getContext();ctx.fillText=t=>labels.push(String(t));frame(last+10);ctx.fillText=noop;return labels};

test('browser shortcuts stay with the browser',async()=>{
 await ready;startFlight({start:'road'});
 const before=JSON.stringify([s.pages,s.down,view,s.power,pause,help]);
 for(const code of ['F5','F6','F11','F12'])assert(!press(code),code);
 for(const modifier of ['ctrlKey','metaKey','altKey'])
  for(const code of ['KeyR','KeyS','KeyW','KeyT','KeyG','KeyF','KeyP','KeyC','KeyI','Digit1','F5','Space','ArrowLeft','Tab'])
   assert(!press(code,{[modifier]:true}),modifier+' '+code);
 wait(1.2);
 assert.equal(JSON.stringify([s.pages,s.down,view,s.power,pause,help]),before);assert(s.time>1)
});

test('arrows, Space and Tab never reach the page in flight',async()=>{
 await ready;startFlight({start:'road'});
 for(const id of [1,5])for(const code of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Tab']){
  viewPreset(id);
  assert(down(code),code);assert(down(code,{repeat:true}),code+' repeat');assert(down(code,{shiftKey:true}),'Shift '+code);up(code)
 }
});

test('SYS, service and checklist moved to Shift, plain letters unchanged',async()=>{
 await ready;action('reset');press('KeyK');wait(11);assert(s.engine);
 press('KeyI',{shiftKey:true});assert.equal(s.pages[2],7);assert(reading);press('KeyI',{shiftKey:true});assert(!reading);
 press('KeyI');assert.equal(s.pages[2],10);
 press('KeyC',{shiftKey:true});assert.equal(s.pages[0],6);assert.equal(view,1);press('KeyC');assert(s.cam);press('KeyC');
 s.charge=5;press('KeyG',{shiftKey:true});assert(s.health.service>0);
 startFlight({start:'road'});press('KeyG');assert(s.down);assert(!s.health.service)
});

test('R resets only after a one second hold and shows progress',async()=>{
 await ready;startFlight({start:'road'});
 down('KeyR');assert(shown().includes('HOLD TO RESET'));wait(.8);up('KeyR');
 assert(!shown().includes('HOLD TO RESET'));wait(1);assert(!s.ground,'a short press keeps the flight');
 down('KeyR');wait(.6);window.onblur();pause=false;wait(.6);assert(!s.ground,'losing focus cancels');
 assert(s.time>2);
 down('KeyR');wait(1.1);assert(s.time<.3&&!s.ground&&s.engine,'the same flight begins again');
 for(let i=0;i<30;i++){down('KeyR',{repeat:true});wait(.05)}
 up('KeyR');assert(s.time>1.5,'key repeat does not reset again');
 s.crash='Sea impact';down('KeyR');wait(1.1);up('KeyR');assert(!s.crash&&!s.ground&&s.time<.3);
 startFlight({});press('KeyK');wait(11);assert(s.engine);
 down('KeyR');wait(1.1);up('KeyR');assert(s.ground&&!s.engine&&!s.bat&&surface(s.x,s.z)===0)
});

test('the key table documents every binding once',async()=>{
 await ready;
 const codes=keyTable.flatMap(row=>Object.keys(row.bind));
 assert.equal(new Set(codes).size,codes.length);
 assert(keyTable.every(row=>row.label&&row.description&&row.group));
 for(const [label,action] of [['SHIFT + I','status'],['SHIFT + G','service'],['SHIFT + C','checklistPage'],['G','down'],['V','vtol'],['K','quick'],['R','reset']])
  assert(Object.values(keyTable.find(row=>row.label===label).bind).includes(action),label);
 assert(!codes.some(code=>/F5|F6|F11|F12/.test(code)))
});
