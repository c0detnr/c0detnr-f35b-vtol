const ui=document.querySelector('#ui'),ctx=ui.getContext('2d');
let W,H,U,c=ctx,hits=[],hovered='',pointer={x:-1,y:-1};
const white='#e6edf0',gray='#93a6b1',mint='#65ffc1',cyan='#60defa',amber='#ffc458',blackInk='#070c10';
const font='Arial, sans-serif',mono='"Liberation Mono",monospace';
function path(pts){c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath()}
function poly(p,col){path(p);c.fillStyle=col;c.fill()}
function line(x,y,X,Y,col,w=1){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
function box2(x,y,w,h,col,r=0,border='',lw=1){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=col;c.fill();if(border){c.strokeStyle=border;c.lineWidth=lw;c.stroke()}}
function text(t,x,y,size=14,col=white,align='center',bold=600,f=font){c.fillStyle=col;c.font=bold+' '+size+'px '+f;c.textBaseline='middle';c.textAlign=align;c.fillText(t,x,y)}
function digits(t,x,y,size,color=white,align='center'){text(t,x,y,size,color,align,600,mono)}
function arc(x,y,r,col,a=0,b=PI*2,w=1){c.beginPath();c.arc(x,y,r,a,b);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
function circle(x,y,r,col){c.beginPath();c.arc(x,y,r,0,PI*2);c.fillStyle=col;c.fill()}
function grad(y,h,...colors){let g=c.createLinearGradient(0,y,0,y+h);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g}
function screw(x,y,r=5){circle(x,y+1,r+2,'#090c0f');circle(x,y,r,grad(y-r,r*2,'#77818a','#343b43','#15191e'));let a=Math.sin(x+y)*r*.69,b=Math.cos(x+y)*r*.69;line(x-a,y-b,x+a,y+b,'#101416',1.7)}
function hit(k,x,y,w,h,label){
 let t=c.getTransform(),px=x*t.a+t.e,py=y*t.d+t.f,pw=w*t.a,ph=h*t.d;
 hits.push({k,x:px,y:py,w:pw,h:ph,label})
}
const left=[
 ['open','CANOPY','Canopy  /  O'],['bat','BAT','Battery  /  B'],['bus','BUS','Main bus'],['avionics','AVION','Avionics'],
 ['fuelOn','FUEL','Fuel feed'],['aux','APU','Auxiliary power'],['engine','START','Start or stop engine  /  E'],['quick','QUICK','Quick start  /  K'],
 ['brake','PARK','Parking brake  /  P'],['down','GEAR','Landing gear  /  G'],['flap','FLAPS','Landing flaps'],['airbrake','SPD BRK','Speed brake  /  X'],
 ['vtol','VTOL','Vector thrust  /  V'],['hover','HOVER','Hover hold  /  H'],['hold','ALT','Altitude hold  /  L'],['idle','IDLE','Idle thrust'],
 ['assist','ASSIST','Flight assistance'],['level','LEVEL','Bank leveling'],['damper','DAMP','Rate stabilization'],['takeoff','T/O','Assisted takeoff']
];
const right=[
 ['nav','NAV','Position lights'],['strobe','STROBE','Strobe lights'],['landing','LAND','Landing lights'],['light','PANEL','Panel lights'],
 ['hud','HUD','Head-up display'],['display','MFD','Main displays'],['labels','MARK','Carrier marker'],['north','N UP','North up'],
 ['prev','PREV','Previous carrier'],['target','NEXT','Next carrier  /  N'],['near','NEAR','Nearest carrier'],['range','RANGE','Map range'],
 ['vent','AIR','Ventilation'],['demist','DEFOG','Windshield heat'],['vol','AUDIO','Master audio'],['voices','VOICE','Voice warnings'],
 ['dn','TRIM −','Pitch trim down'],['up','TRIM +','Pitch trim up'],['center','ZERO','Center controls'],['test','TEST','Instrument self-test']
];
function airIcon(x,y,col,w=1){c.save();c.translate(x,y);c.scale(w,w);poly([[0,-14],[3,-7],[3,-2],[13,6],[13,8],[2,5],[2,10],[6,13],[6,15],[0,13],[-6,15],[-6,13],[-2,10],[-2,5],[-13,8],[-13,6],[-3,-2],[-3,-7]],col);c.restore()}
// 3 × 512 by 568 display atlas. Touch zones use the same coordinates as the ink.
const pageNames=['PFD','NAV','ENG','FUEL','ELEC','VTOL','CHECK','SYS','RD',null,'STORES','EOTS'];
const zones=[[],[],[]],panelLine='#314d59',panelBg='#050e14';
let pane=0;
const pct=v=>Math.round(v*100)+'%',deg=v=>Math.round(v/rad)+'°';
function zone(k,label,x,y,w,h){zones[pane].push({k,label,x,y,w,h})}
function touch(k,label,x,y,w,h,on=false,size=20){
 const focus=k===hovered;
 if(k.startsWith('page:')){
  box2(x,y,w,h,on?cyan:focus?'#254655':'#12242e',2);
  if(!on)box2(x,y<100?y+h-3:y,w,3,focus?cyan:panelLine);
  digits(label,x+w/2,y+h/2+1,size,on?blackInk:focus?white:'#c1d4de');
  zone(k,label,x,y,w,h);return
 }
 box2(x,y,w,h,on?'#174554':focus?'#203740':'#0f222c',3,on||focus?cyan:panelLine,2);
 digits(label,x+w/2,y+h/2+1,size,on?mint:focus?white:'#b6cdd6');
 zone(k,label,x,y,w,h)
}
function bar(label,value,v,y,col=mint){
 digits(label,28,y,22,gray,'left');box2(177,y-7,175,14,'#203846');
 box2(177,y-7,175*clamp(v),14,col);digits(value,484,y,22,white,'right')
}
function header(a,b,col=mint){
 box2(12,58,486,48,'#0c1a23');box2(12,58,5,48,cyan);
 digits(a,27,83,24,white,'left');digits(b,486,83,24,col,'right')
}
function field(k,v,x,y,col=mint){
 digits(k,x,y,21,gray);digits(v,x,y+30,28,col)
}
// Both read the moving parts. The lever and the selected angle only show the command.
const gearState=()=>s.gear===1?'DN':s.gear===0?'UP':'TRANS';
const vectorState=()=>vectorMoving()?'TRANS':s.vector>0?'VTOL':'';
function pfd(){
 const mode=s.stall?'STALL':s.hover?'HOVER':s.hold?'ALT HOLD':vectorState()||(s.ground?'GROUND':s.assist?'ASSIST':'DIRECT');
 header('HDG  '+String(heading()).padStart(3,'0')+'°',mode,s.stall?'#ff6947':mint);
 c.save();c.beginPath();c.rect(19,117,474,244);c.clip();c.translate(256,239);c.rotate(s.bank);c.translate(0,s.pitch*289);
 box2(-550,-850,1100,850,grad(-180,180,'#11406a','#206c9d','#66a5c8'));box2(-550,0,1100,850,grad(0,177,'#966f48','#67492f','#362b27'));line(-510,0,510,0,white,3);
 for(let j=-18;j<=18;j++)if(j){let w=j%2?26:49;line(-w,25.22*j,w,25.22*j,white,2);if(!(j%2))digits(-j*5,74,25.22*j,17)}
 c.restore();
 for(let i of [-1,1]){
  line(256+i*14,239,256+i*65,239,'#ffdd68',5);line(256+i*14,239,256+i*14,250,'#ffdd68',5);
  const x=i<0?80:432,value=i<0?knots():feet(),step=i<0?10:100;
  box2(x-61,117,122,244,'#05131dcc');
  for(let t=-5;t<=5;t++){
   const n=Math.floor(value/step)+t,y=239+(value/step-n)*26;
   if(y<151||y>350||n<0||Math.abs(y-239)<36)continue;
   line(x-i*60,y,x-i*(n%2?48:40),y,white,2);
   if(!(n%2))digits(n*step,x+i*7,y,22,'#c2d8df')
  }
  box2(x-61,206,122,66,blackInk,2,white,3);
  digits(value,x,241,String(value).length>4?34:41,mint);
  box2(x-43,118,86,29,'#102832');digits(i<0?'KTS':'FT',x,133,22,white)
 }
 circle(256,239,5,amber);
 for(let j=-6;j<=6;j++){let a=j*PI/18;line(256+Math.sin(a)*109,239-Math.cos(a)*109,256+Math.sin(a)*(j%3?102:96),239-Math.cos(a)*(j%3?102:96),white,2)}
 c.save();c.translate(256,239);c.rotate(s.bank);poly([[0,-102],[-7,-88],[7,-88]],amber);c.restore();
 for(let j=0;j<6;j++)box2(15+j%3*162,j<3?367:435,158,65,'#0c1b24');
 [['PITCH',deg(s.pitch)],['BANK',deg(s.bank)],['AOA',s.v<6?'—':deg(s.alpha)],['V/S M/S',s.vy.toFixed(1)],['LOAD',s.load.toFixed(2)+' G'],['TRIM',pct(s.trim)]].forEach(([a,b],i)=>field(a,b,92+164*(i%3),384+66*(i>=3?1:0)))
}
function mapDisplay(){
 const t=hudDestination(),dir=s.north?0:s.heading,r=140,m=177,y=269,gs=Math.hypot(s.velocity.x,s.velocity.z);
 header('NAV  /  '+t.name,s.range+' KM');
 worldAtlasV5.map(c,s,m,y,r,dir);for(let i=1;i<=3;i++)arc(m,y,i*r/3,i===3?'#92c6d8':'#b4dbea4d',0,7,i===3?2:1);
 for(let i=0;i<36;i++){let a=i*PI/18-dir;line(m+Math.sin(a)*r,y-Math.cos(a)*r,m+Math.sin(a)*(i%3?134:129),y-Math.cos(a)*(i%3?134:129),gray,2)}
 for(let j=0;j<4;j++){
  const a=j*PI/2-dir;
  circle(m+Math.sin(a)*114,y-Math.cos(a)*114,13,'#041524d9');digits('NESW'[j],m+Math.sin(a)*114,y-Math.cos(a)*114,22,j?white:cyan)
 }
 line(322,123,322,401,panelLine,2);
 for(let i=0;i<3;i++)line(340,191+69*i,485,191+69*i,panelLine,2);
 for(let i=0;i<ships.length;i++){let b=target(i);if(i!==s.target&&b.d>s.range*1000)continue;let a=b.angle-dir,d=Math.min(r-17,b.d/s.range*.14),X=m+Math.sin(a)*d,Y=y-Math.cos(a)*d;
  if(i===s.target){c.setLineDash([6,6]);line(m,y,X,Y,amber,2);c.setLineDash([]);arc(X,Y,17,amber,0,7,2)}
  c.save();c.translate(X,Y);c.rotate(-dir);box2(-5,-11,10,22,i===s.target?amber:cyan,2);c.restore();
  if(b.d<s.range*1000)digits(i+1,X+15,Y-9,20);zone('ship:'+i,names[i],X-19,Y-19,38,38)
 }
 c.save();c.translate(m,y);c.rotate(s.heading-dir);airIcon(0,0,blackInk,1.48);airIcon(0,0,white,1.14);c.restore();
 field('DISTANCE',(t.d/1000).toFixed(2)+' KM',409,141);
 field('BEARING',Math.round((t.angle/rad+360)%360)%360+'°',409,210);
 field('ETE',gs>1?Math.floor(t.d/gs/60)+':'+String(Math.floor(t.d/gs)%60).padStart(2,'0'):'—',409,279);
 field('HDG',heading()+'°',409,348);
 digits(s.x.toFixed(0)+' E   '+(-s.z).toFixed(0)+' N   /   M',256,429,21,gray);
 ['−','+','NEXT','NEAR',s.north?'N UP':'HDG'].forEach((l,i)=>touch(['adj:range:-1','adj:range:1','target','near','north'][i],l,18+i*96,455,92,46,i===4))
}
function enginePage(){
 const active=burn>.1,accent=active?'#bcacff':mint;
 header('ENGINE',active?'AFTERBURNER':s.engine?s.rpm<.98?'SPOOL':'RUN':s.rpm?'COAST':'OFF',accent);
 for(let i=0;i<2;i++){
  let x=136+i*240,y=219,v=i?s.power:engineSpeed();
  circle(x,y,83,'#0d1f29');
  arc(x,y,86,'#243f4b',2.42,7,14);if(v)arc(x,y,86,i?cyan:mint,2.42,2.42+4.58*v,14);
  for(let j=0;j<=20;j++){let b=2.42+j*.229;line(x+Math.cos(b)*(j%5?68:62),y+Math.sin(b)*(j%5?68:62),x+Math.cos(b)*74,y+Math.sin(b)*74,gray,2)}
  const a=2.42+4.58*v;
  line(x+Math.cos(a)*60,y+Math.sin(a)*60,x+Math.cos(a)*98,y+Math.sin(a)*98,white,4);
  digits(Math.round(v*100),x,y,49);digits(i?'THR %':'RPM %',x,y+58,24,i?cyan:mint)
 }
 for(let i=0;i<4;i++)box2(17,314+45*i,478,42,i%2?'#0a161e':'#10212b');
 bar('EGT',Math.round(s.temp)+' °C',s.temp/800,335,s.temp>690?amber:mint);
 bar('FLOW KG/H',Math.round(s.flow*36*3600),s.flow/.072,380);
 bar('APU',pct(s.auxRPM),s.auxRPM,425,cyan);
 bar('THRUST',pct(s.thrust),s.thrust,470,accent);
 // White line marks the lever position. The fill follows delivered thrust.
 const marker=177+175*s.power;
 line(marker,458,marker,482,white,3);
 for(let i=0;i<18;i++)box2(178+i*9.8,489,7,5,burn*18>i?'#baabff':panelLine)
}
function fuelPage(){
 header('FUEL  /  KG',s.health.leak?'LEAK':s.fuelOn?'FEED ON':'FEED OFF',s.health.leak?warningRed:mint);
 digits(Math.round(s.fuel*36)+' KG',256,168,49,white);
 bar('TOTAL',s.fuel.toFixed(1)+'%',s.fuel/100,227,s.fuel<12?amber:mint);
 const reserve=Math.min(20,s.fuel),wing=(s.fuel-reserve)/2;
 for(let i=0;i<3;i++){
  let x=36+i*153,d=i===1?reserve:wing,v=d/(i===1?20:40);
  digits(['LEFT','CENTRE','RIGHT'][i],x+66,282,19,gray);box2(x,302,132,72,'#173140',4,panelLine);
  box2(x+4,370-64*v,124,64*v,'#15665f');digits(Math.round(d*36),x+66,340,26)
 }
 field('FLOW KG/H',Math.round((s.flow+s.health.leak)*129600),133,430);
 field('ENDURANCE',fuelBurn()?(s.fuel/fuelBurn()/60).toFixed(1)+' MIN':'—',379,430)
}
function electricPage(){
 header('DC BUS',s.auxRPM>.96?'APU':s.rpm>.94?'GENERATOR':'BATTERY');
 bar('CHARGE',pct(s.charge/100),s.charge/100,150);
 bar('LOAD',s.watts.toFixed(0)+' W',s.watts/1800,201,cyan);
 line(256,230,256,259,cyan,2);line(93,259,419,259,cyan,2);
 [93,256,419].forEach(x=>line(x,259,x,280,cyan,2));
 ['nav','strobe','landing','light','hud','vent','demist','aux','avionics'].forEach((k,i)=>touch(k,['NAV','STROBE','LAND','PANEL','HUD','AIR','DEFOG','APU','AVION'][i],20+159*(i%3),281+56*Math.floor(i/3),154,50,s[k]));
 digits('CABIN   '+s.cabinTemp.toFixed(1)+' °C',256,476,21,gray)
}
function vtolPage(){
 header('LIFT SYSTEM',s.hover?holdMode():liftMode());
 poly([[31,221],[91,193],[116,167],[180,155],[207,186],[331,187],[389,121],[412,121],[407,203],[412,234],[104,234]],'#3d5660');
 poly([[105,190],[127,169],[176,164],[195,190]],'#142734');
 c.save();c.translate(215,186);c.rotate(-s.door*1.328);box2(0,-5,66,8,mint);c.restore();
 c.save();c.translate(397,219);c.rotate(s.vector*PI/2);box2(0,-15,52,30,gray);for(let j=-1;j<=1;j++)line(54,j*8,54+s.thrust*36,j*8,amber,4);c.restore();
 for(let j=-1;j<=1;j++)line(248+j*13,236,248+j*13,236+42*s.fan,cyan,3);
 bar('NOZZLE',Math.round(90*s.vector)+'°',s.vector,304);bar('FAN',pct(s.fan),s.fan,345,cyan);bar('HATCH',pct(s.door),s.door,386);
 digits('AGL  '+(s.y-s.floor).toFixed(1)+' M    V/S  '+s.vy.toFixed(1)+' M/S',256,426,21);
 touch('angleDn','−',19,456,55,45,false);
 touch('vtol',maxVector()<s.vectorGoal?'LIM':s.vectorGoal+'°',79,456,95,45,s.vtol);
 touch('angleUp','+',179,456,55,45,false);
 touch('hover',s.hover?holdMode():'HOVER',244,456,247,45,s.hover)
}
function checklistPage(){
 const count=checklist.filter(v=>v[2]()).length;
 header('START CHECK',count+' / '+checklist.length);
 checklist.forEach(([k,l,ok],i)=>{
  const y=116+i*48,done=ok(),pending=!done&&(k==='open'?!s.open:s[k]);
  box2(19,y,474,44,done?'#0d2829':'#22262a',2);
  digits('0'+(i+1),34,y+23,18,gray,'left');text(l.toUpperCase(),81,y+23,20,white,'left');
  digits(done?'✓':pending?'WAIT':'SET',461,y+23,20,done?mint:amber,'right');
  if(!done&&!pending)zone(k,l,19,y,474,44)
 })
}
function airframePage(){
 const h=s.health,alerts=evaluateAlerts(),n=alerts.length;
 const col=n?severityColor(alerts[0].level):mint;
 header('SYS  /  M.E.T.',n?n+' ACTIVE':'NOMINAL',col);
 ['AIR','ALERTS','LOG'].forEach((tab,i)=>touch('health:'+tab,tab,20+158*i,114,154,40,tab===h.screen));
 if(h.screen==='AIR'){
  // Top-down status schematic. Links and station dots use the same color as the readouts.
  const marks=[[0,-126],[12,-86],[21,-57],[25,-12],[88,38],[86,56],[32,41],[28,73],[49,100],[47,111],[12,96],[8,115]];
  c.save();c.translate(256,295);
  const shape=marks.concat([...marks].reverse().map(([x,y])=>[-x,y]));
  poly(shape,'#193044');c.strokeStyle='#80a9b8';c.lineWidth=2;c.stroke();
  line(0,-105,0,104,'#809da6',1);
  for(const sign of [-1,1]){
   line(21*sign,-54,11*sign,72,'#51748a',2);
   line(18*sign,13,76*sign,39,'#51748a',2)
  }
  c.restore();
  const rows=[
   ['GLASS',h.glass,0,-72],['ELEC',h.bus,17,-53],
   ['HYD',h.hyd,-16,-20],['FUEL',h.leak?1:0,22,-10],
   ['FLAPS',h.flap,-54,35],['GEAR',h.gear,25,44],
   ['ENGINE',h.engine,-10,70],['VECTOR',h.vector,0,100]
  ];
  rows.forEach(([key,damage,dx,dy],i)=>{
   const right=i%2,x=right?364:19,y=180+65*Math.floor(i/2);
   const color=damage>=.85?warningRed:damage>.035?amber:mint;
   const v=key==='FUEL'?(h.leak?'LEAK':s.fuel.toFixed(0)+'%'):pct(1-damage);
   const edge=right?x-7:x+137;
   digits(key,x,y,17,gray,'left');digits(v,x+129,y+23,21,color,'right');
   box2(x,y+40,128,4,'#273846');box2(x,y+40,128*(key==='FUEL'?s.fuel/100:1-damage),4,color);
   line(edge,y+18,256+dx,295+dy,color,1);circle(256+dx,295+dy,4,color)
  })
 }else{
  const log=h.screen==='LOG',list=log?h.history:alerts;
  const index=Math.min(h.offset,Math.max(0,Math.ceil(list.length/5)-1));
  const offset=index*5;
  if(!list.length)digits(log?'NO EVENTS':'ALL SYSTEMS CLEAR',256,280,22,mint);
  for(let j=0;j<5&&offset+j<list.length;j++){
   const a=list[offset+j],y=165+j*47;
   box2(20,y,472,43,j%2?'#0b1923':'#102331');
   if(log){
    digits(stamp(a.time),32,y+22,18,gray,'left');
    digits(a.msg,124,y+22,20,white,'left')
   }else{
    const color=severityColor(a.level);
    box2(20,y,5,43,color);
    digits(a.id,35,y+14,19,color,'left');
    digits(a.hint,35,y+32,15,gray,'left');
    digits(a.ack?'ACK':severityNames[a.level],473,y+22,17,a.ack?gray:color,'right')
   }
  }
  touch('health:prev','‹',20,404,68,39);touch('health:next','›',424,404,68,39);
  digits((index+1)+' / '+Math.max(1,Math.ceil(list.length/5)),256,424,17,gray)
 }
 touch('ack','ACK',20,455,125,46,!!nextAlarm());
 touch('service',h.service?'CREW '+Math.ceil(h.service)+'s':'SERVICE',154,455,170,46,parked());
 touch('health:ALERTS',n+' MSG',333,455,159,46,n>0);
 if(h.screen==='AIR'){
  digits('HEAT',159,439,15,gray,'left');box2(210,434,125,9,'#263543');
  box2(210,434,125*h.heat,9,h.heat>.68?warningRed:h.heat>.42?amber:mint)
 }
}
function healthCommand(k){
 const h=s.health;
 if(k==='next'||k==='prev'){
  const list=h.screen==='LOG'?h.history:h.active;
  h.offset=clamp(h.offset+(k==='next'?1:-1),0,Math.max(0,Math.ceil(list.length/5)-1))
 }else{h.screen=k;h.offset=0}
}
// The deck cue is nose-relative even if the chase camera is looking sideways.
function approachPad(){
 if(s.guide&&(s.hover||s.ground))return worldAtlasV5.padNear(s.x,s.z)
}
function hudDestination(){
 const pad=approachPad();
 if(!pad)return {...target(),name:names[s.target].toUpperCase(),x:ships[s.target][0],y:deck+24,z:ships[s.target][1]};
 return {...pad,name:pad.id,d:pad.distance,angle:Math.atan2(pad.x-s.x,s.z-pad.z)}
}
function padCue(){
 if(reading||inspection||(!s.cam&&view!==1))return;
 const pad=approachPad();
 if(!pad)return;
 const landed=s.ground&&pad.distance<=26,inside=pad.distance<=26;
 const dx=pad.x-s.x,dz=pad.z-s.z,sn=Math.sin(s.heading),cs=Math.cos(s.heading);
 const right=dx*cs+dz*sn,forward=dx*sn-dz*cs;
 const color=inside?good:ice;
 c.save();c.scale(U,U);
 const y=(s.cam?88:72)+(perfVisible?42:0)+(stores.mode||stores.open?54:0)+(stores.flareWait?34:0);
 c.translate(26,y);
 bevelUI(0,0,308,105,ink8,line8);
 const scale=37/Math.max(52,pad.distance);
 circle(53,52,26*scale,'#68f1ca27');
 arc(53,52,40,line8);arc(53,52,26*scale,good);
 line(13,52,93,52,line8);line(53,12,53,92,line8);
 poly([[48,14],[53,7],[58,14]],ice);
 circle(53+right*scale,52-forward*scale,5,color);
 digits(pad.id+'    /    '+(landed?'ON DECK':inside?'ALIGNED':'APPROACH'),108,22,16,color,'left');
 digits(Math.round(pad.distance)+' M    Δ '+Math.round(s.y-pad.y)+' M',108,51,17,lite,'left');
 const hint=landed?(s.brake?'PARKED':'P  /  BRAKE'):s.gear<1?(s.down?'GEAR TRANS':'G   /   GEAR'):!inside?'ARROWS   /   MOVE':s.y-pad.y<12?'SHIFT + S   /   FINE':'S   /   DESCEND';
 digits(hint,108,81,14,s.gear<1?amber:dim,'left');
 c.restore()
}
function healthOverlay(){
 const h=s.health,alarm=nextAlarm(),first=alarm||h.active[0];
 c.save();c.scale(U,U);const mid=W/U/2;
 if(first&&(s.cam||view===1)&&!reading&&!inspection){
  const color=first.ack?dim:severityColor(first.level),y=s.cam?132:94;
  const x=mid-170;
  bevelUI(x,y-16,340,36,ink8,color);
  box2(x+9,y-7,4,18,alarm&&s.time%1>.68?ink8:color);
  digits(first.id,x+24,y+2,17,color,'left');
  digits(first.ack?'ACK':first.level?'ENTER':'INFO',x+310,y+2,14,color,'right');
  if(h.active.length>1)digits('+'+(h.active.length-1),x+333,y+2,13,white,'right')
 }
 if(h.service){
  bevelUI(mid-117,176,234,36,ink8,line8);
  digits('GROUND CREW    '+Math.ceil(h.service)+' S',mid,194,16,ice)
 }
 c.restore()
}
function canopyDamage(){
 if(!s.health.glass||s.cam||view!==1||reading||inspection)return;
 c.save();c.translate(W*.815,H*.29);c.scale(H/850,H/850);
 c.globalAlpha=clamp(.18+s.health.glass);
 for(let j=0;j<8;j++){
  let x=0,y=0;
  for(let i=1;i<7;i++){
   const a=j*.785+.26*Math.sin(j*18+i*1.74),r=i*(9+7*Math.sin(j+4)**2);
   const u=Math.cos(a)*r,v=Math.sin(a)*r;
   line(x+1,y+1,u+1,v+1,'#15202b88',1.4);line(x,y,u,v,'#d8fdffac',1.3);
   if(i===3)line(u,v,u+Math.cos(a+.8)*31,v+Math.sin(a+.8)*31,'#e5fafc99',1);
   x=u;y=v
  }
 }
 c.restore()
}

// ID 9 reserved for compatibility with the V8.2 display map.
const pages=[pfd,mapDisplay,enginePage,fuelPage,electricPage,vtolPage,checklistPage,airframePage,()=>radio.draw(),null,()=>storesPanel(),()=>optics.panel()];
function renderPanels(){
 c=screenImage.image.getContext('2d');c.save();c.setTransform(1,0,0,1,0,0);
 c.fillStyle='#010608';c.fillRect(0,0,1536,568);
 for(pane=0;pane<3;pane++){
  zones[pane].length=0;
  const delay=[.32,0,.64][pane],progress=s.test>s.time?(2.6+s.time-s.test)/1.85:s.boot/1.85;
  if(!s.display||!s.live||!s.avionics||progress<delay/1.85)continue;
  c.save();c.translate(512*pane,0);c.beginPath();c.rect(6,0,500,568);c.clip();
  box2(6,0,500,568,panelBg,0,panelLine,2);
  const v=clamp(progress-delay/1.85);
  if(v<1){
   box2(16,15,480,538,'#081620',1,panelLine,2);
   digits('V9.1   /   MFD 0'+(pane+1),38,48,22,gray,'left');
   digits('BIT',472,48,22,cyan,'right');
   line(37,78,474,78,panelLine,2);
   for(let j=0;j<3;j++)poly([[213+j*30,153],[229+j*30,124],[248+j*30,124],[232+j*30,153]],v*4>j?cyan:panelLine);
   text('c0detnr',256,207,73,white,'center',800);
   digits('Flight Systems',256,270,26,cyan);
   for(let i=0;i<32;i++)box2(66+12*i,317,9,10,i<32*v?mint:panelLine);
   digits(['DC BUS','MEMORY','SENSORS','DISPLAY'][Math.floor(v*4)]+'   '+pct(v),256,372,23,white);
   for(let j=0;j<4;j++){
    const x=82+116*j;
    digits(['BUS','MEM','SNS','MFD'][j],x,478,21,v*4>j?white:gray);
    box2(x-43,501,86,5,v*4>j+1?mint:v*4>j?cyan:panelLine)
   }
  }else{
   if(pane===0&&s.health.bus>=.45){
    box2(6,0,500,568,'#030607');digits('MFD 1   /   BUS FAULT',256,290,22,'#883d2e');
    c.restore();continue
   }
   const current=s.pages[pane];
   pageNames.forEach((l,n)=>{
    if(!l)return;
    const top=n<4||n===7||n===8,col=top?(n<4?n:n-3):n===11?4:n===10?3:n-4;
    const step=top?81:97;
    touch('page:'+pane+':'+n,l,12+col*step,top?6:516,step-3,46,n===current,n>=10?22:l.length>4?20:24);
    if(n===7&&s.health.active.length)box2(14+col*step,47,step-7,4,severityColor(s.health.active[0].level))
   });
   pages[current]()
  }
  c.restore()
 }
 c.restore();screenImage.needsUpdate=true;screenMaterial.color.setScalar(s.brightness**2.2)
}
const smoke='#09151feb',rim='#cedff442';
// Flight overlay. All lengths below use the same logical units as the pointer map.
const skins=['PFD + NAV','OFF'];
const ice='#90dfed',lite='#eef7f6',dim='#adc4c8',ink8='#06151dd9',line8='#bedce850',good='#8ce3ba';
function bevelUI(x,y,w,h,bg=ink8,edge=line8,r=9){
 path([[x+r,y],[x+w,y],[x+w,y+h-r],[x+w-r,y+h],[x,y+h],[x,y+r]]);
 c.fillStyle=bg;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke()}
}
// All exterior symbology shares a single lower-left reference frame.
function flightOverlay(){
 // Sized in CSS pixels, then scaled to the canvas, so its density never changes the layout.
 const px=W/innerWidth,scale=px*Math.min(innerHeight/530,Math.max(innerWidth/1650,Math.min(innerWidth/1180,1.04)));
 const green='#88ffad',ink='#031e17',nav=target(),bearing=nav.angle-s.heading;
 c.save();c.translate(151*scale,H-132*scale);c.scale(scale,scale);
 c.globalAlpha=.99-.17*weather.dark;
 c.shadowColor='#002418';c.shadowBlur=2*scale;
 function mark(x,y,X,Y,w=1.4){
  line(x,y,X,Y,ink,w+1.25);line(x,y,X,Y,green,w)
 }
 function label(v,x,y,size=13,align='center',color=green){
  c.font='600 '+size+'px Consolas, "Liberation Mono", monospace';c.textAlign=align;c.textBaseline='middle';
  c.lineWidth=2.2;c.lineJoin='round';c.strokeStyle=ink;c.strokeText(v,x,y);
  c.fillStyle=color;c.fillText(v,x,y)
 }
 function ringAt(x,y,r,a=0,b=2*PI){arc(x,y,r,ink,a,b,2.7);arc(x,y,r,green,a,b,1.25)}
 const pad=n=>String(n).padStart(3,'0');
 const alarm=nextAlarm(),toast=performance.now()<until;
 const note=alarm?alarm.id:toast?msg:s.quick?'AUTO START':!s.engine&&s.guide?'K  QUICK START':'';
 const top=note?-168:-132;box2(-140,top,280,118-top,'#03140f70');
 if(note)label(note.toUpperCase(),-128,-151,14,'left');
 const mode=s.hover?'HOV':s.ground?s.brake?'PARK':'TAXI':vectorState()||'FLY',gear=gearState();
 label(mode,-128,-116,15,'left',mode==='TRANS'?amber:green);
 label('T '+Math.round(s.power*100)+'%',-128,-96,13,'left');
 label('GEAR '+gear,128,-116,13,'right',gear==='TRANS'?amber:green);
 label('VEC '+Math.round(s.vector*90)+'°',128,-96,13,'right');
 c.save();c.translate(0,-47);
 for(const deg of [-60,-45,-30,-20,-10,0,10,20,30,45,60]){
  c.save();c.rotate(deg*rad);mark(0,-61,0,deg%30?-66:-71);c.restore()
 }
 c.save();c.rotate(s.bank);
 mark(-4,-54,0,-60);mark(4,-54,0,-60);c.restore();
 c.save();c.beginPath();c.arc(0,0,56,0,PI*2);c.clip();c.rotate(s.bank);
 for(let deg=-90;deg<=90;deg+=5){
  const y=(s.pitch/rad-deg)*2.8;if(Math.abs(y)>54)continue;
  for(const d of [-1,1]){
   const end=d*(deg===0?55:deg%10?19:29);
   if(deg<0)c.setLineDash([4,3]);
   mark(d*9,y,end,y,deg?1:1.8);c.setLineDash([]);
   if(deg&&deg%10===0){mark(end,y,end,y+Math.sign(deg)*4);if(Math.abs(y)<29)label(Math.abs(deg),d*37,y)}
  }
 }
 c.restore();
 for(const d of [-1,1]){mark(0,4,d*6,-2,2);mark(d*6,-2,d*21,-2,2)}
 if(s.v>6){
  const v=s.velocity.clone().applyQuaternion(s.orientation.clone().invert());
  const x=clamp(Math.atan2(v.x,-v.z)*145,-46,46),y=clamp(-Math.atan2(v.y,-v.z)*145,-43,43);
  ringAt(x,y,4);mark(x-10,y,x-4,y);mark(x+4,y,x+10,y);mark(x,y-4,x,y-8)
 }
 c.restore();
 for(const d of [-1,1]){
  const x=94*d;
  label(d<0?'KT':'FT',x,-72);label(d<0?knots():feet(),x,-48,20);
  mark(x-32,-34,x+32,-34);mark(x-32,-34,x-32,-39);mark(x+32,-34,x+32,-39);
  label(d<0?'M '+s.mach.toFixed(2):(s.vy>0?'+':'')+Math.round(s.vy*196.85),x,-20);
  label(d<0?s.load.toFixed(1)+' G':'FPM',x,-3)
 }
 label(pad(heading())+'°',0,16,18);
 mark(-4,29,0,34);mark(4,29,0,34);
 c.save();c.translate(0,143);
 ringAt(0,0,105,-2.38,-.76);
 for(let i=0;i<360;i+=5){
  const a=i*rad-s.heading;if(Math.cos(a)<.695)continue;
  c.save();c.rotate(a);mark(0,-105,0,i%15?-99:-95);
  if(!(i%30))label(i%90?i:'NESW'[i/90],0,-84);
  c.restore()
 }
 const delta=Math.atan2(Math.sin(bearing),Math.cos(bearing));
 c.rotate(clamp(delta,-.79,.79));
 mark(0,-105,-4,-113,2);mark(0,-105,4,-113,2);mark(-4,-113,4,-113,2);c.restore();
 const wind=Math.hypot(s.wind.x,s.wind.z);
 if(wind>.2){
  label(Math.round(wind*1.944)+' KT',127,46,13,'right');
  c.save();c.translate(110,24);c.rotate(Math.atan2(s.wind.x,-s.wind.z)-s.heading);
  mark(0,8,0,-8);mark(0,-8,-4,-3);mark(0,-8,4,-3);c.restore()
 }
 const distance=nav.d<1000?Math.round(nav.d)+' M':(nav.d/1000).toFixed(1)+' KM';
 label(names[s.target].toUpperCase(),-128,102,15,'left');
 label(pad((Math.round(nav.angle/rad)+360)%360)+'°',0,102,15);
 label(distance,128,102,15,'right');
 c.restore()
}
const formationScene=(()=>{
 let escort;
 const rotors=[],alloy=0x88939a,skin=0x606f78,belly=0xb3bcbf,glass=0x213043,coal=0x252a31;
 const glow=color=>new T.MeshBasicMaterial({color});
 function hull(parent,color,stations){
  const points=[],indices=[],n=24;
  stations.forEach(([z,y,w,h],i)=>{
   for(let k=0;k<n;k++){
    const a=k*2*PI/n;
    points.push([w*Math.cos(a),y+h*Math.sin(a),z]);
    const p=i*n+k,q=i*n+(k+1)%n;
    if(i)indices.push(p-n,q-n,p,p,q-n,q)
   }
  });
  face(parent,color,points,indices)
 }
 function fin(parent,color,profile,w){
  const pts=profile.map(([y,z])=>[w,y,z]),n=pts.length,idx=[];
  for(let i=1;i<n-1;i++)idx.push(0,i,i+1,n,n+i+1,n+i);
  for(let i=0;i<n;i++){let j=(i+1)%n;idx.push(i,j,j+n,i,j+n,i+n)}
  face(parent,color,pts.concat(profile.map(([y,z])=>[-w,y,z])),idx)
 }
 function markings(p,y,z,w){
  const map=canvasTex(192,128,c=>{
   c.fillStyle='#c30c24';c.fillRect(0,0,192,128);
   const disk=(x,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,64,r,0,2*PI);c.fill()};
   disk(69,39,'white');disk(79,31,'#c30c24');
   c.fillStyle='white';c.beginPath();
   for(let i=0;i<10;i++){
    const a=PI+i*PI/5,r=i%2?8:19;c.lineTo(123+r*Math.cos(a),64+r*Math.sin(a))
   }
   c.closePath();c.fill()
  });
  const flag=new T.MeshBasicMaterial({map});
  for(let sign of [-1,1])mesh(p,new T.PlaneGeometry(w,w/1.5),flag,sign*(w>.95?.185:.086),y,z).rotation.y=sign*PI/2
 }
 function jet(){
  escort=group(scene);escort.name='Turkish F-16';
  hull(escort,alloy,[[-7.8,.08,.01,.01],[-6,.11,.48,.43],[-4,.13,.69,.68],[-1,.18,.85,.74],[2,.15,1.07,.8],[4.9,0,.81,.79],[6.5,0,.63,.66]]);
  hull(escort,skin,[[-7.84,.08,.012,.012],[-6,.11,.49,.44],[-5.62,.11,.536,.485]]);
  ball(escort,new T.MeshStandardMaterial({color:0x644c30,metalness:.65,roughness:.19}),0,.74,-3.41,.56,.61,1.56);
  hull(escort,belly,[[-3.34,-.52,.63,.39],[-2.35,-.56,.78,.53],[.7,-.23,.94,.73],[4,.02,.77,.79]]);
  ball(escort,coal,0,-.54,-3.34,.595,.35,.04);
  for(const sign of [-1,1]){
   const panel=(c,pts,y,h)=>slab(escort,c,pts.map(([x,z])=>[x*sign,y,z]),h);
   panel(skin,[[.45,-3.6],[1.42,-1.2],[4.81,2.1],[4.81,3.24],[.4,3.45]],.28,.16);
   panel(alloy,[[.66,-1.6],[4.71,2.16],[4.71,2.84],[.7,2.5]],.303,.026);
   panel(skin,[[.6,3.5],[3.1,5.38],[3,6.94],[.64,6.25]],.09,.14);
   for(const [r,h,c] of [[.34,.32,0xc61a2b],[.25,.337,0xffffff],[.17,.35,0xbc1228]])cyl(escort,c,3*sign,h,1.8,r,.012);
   ball(escort,glow(sign>0?0x61ff96:0xff4837),sign*4.79,.26,2.26,.065);
   box(escort,skin,.57*sign,-.87,3.7,.07,.47,1.6).rotation.z=.3*sign
  }
  fin(escort,skin,[[.41,1.55],[1.24,3.1],[3.62,5.1],[3.56,6.12],[.48,5.8]],.08);
  markings(escort,2.84,5.31,.88);
  cyl(escort,coal,0,0,6.4,.58,1.2,.73,24).rotation.x=PI/2;
  cyl(escort,glow(0xbd673e),0,0,7.01,.432,.02).rotation.x=PI/2
 }
 return ()=>{
  const accompany=s.formation&&!s.crash&&!desk.home&&!s.ground;
  if(accompany&&!escort)jet();
  if(escort)escort.visible=!!accompany;
  if(accompany){
   escort.quaternion.copy(s.orientation);
   escort.position.set(-16+.62*Math.cos(s.time*.4),4+.73*Math.sin(s.time*.9),-11+2*Math.sin(s.time*.25)).applyQuaternion(s.orientation).add(aircraft.position);
   escort.rotateZ(.066*Math.cos(s.time*.72))
  }
 }
})();

const desk=(()=>{
 let home=false,section='Flight',selection='deck';
 const flights=[['rift','RED STRAIT','Canyon  /  Low pass'],['ember','EMBER ISLAND','Volcanic lake'],['runway','KÖRFEZ AIRPORT','Runway flyover'],['formation','F-16 FLIGHT','Wingman  /  Free flight'],['port','HARBOUR','Körfez  /  Offshore deck H4'],['isles','ISLANDS','South channel  /  Flyover'],['approach','FORD APPROACH','Hover  /  Flight deck'],['deck','CARRIER','Ford  /  Cold start'],['roof','ROOFTOP','Hover  /  Precision landing'],['road','HIGHWAY','Low flight  /  Cruise'],['bay','GULF','Coastline  /  Approach'],['snow','HIGHLANDS','Snow  /  Mountain flight'],['high','HIGH ALTITUDE','Cruise  /  10 600 m'],['river','VALLEY','River  /  Low flight']];
 const cats=['Flight','Interface','Environment','Controls'];
 function start(){
  const mode=new URLSearchParams(location.search).get('start');
  if(mode==='pulse'){home=true;pause=true;optics.command('arcade');return}
  action('reset');
  if(mode||location.hash==='#test')worldAtlasV5.start(s);
 }
 function handle(k){
  if(k==='arcade'){optics.command('arcade');return}
  if(k==='back'){home=false;section='Flight';pause=false;help=false;radio.syncPause();return}
  if(k.startsWith('pick-')){if(flights.some(([id])=>id===k.slice(5)))selection=k.slice(5)}
  else if(k==='launch'){
   const wind=s.windOn;
   action('reset');
   worldAtlasV5.start(s,selection);
   s.windOn=wind;
   if(selection==='roof'){viewPreset(1);s.pages=[1,0,5]}
   radio.syncPause()
  }else if(k==='home'){home=true;pause=true;help=false;section='Flight'}
  else if(k.startsWith('wx-')){weather.command(k.slice(3));weather.tick(0)}
  else section=k
 }
 function render(w,h){
  hits=[];c.save();
  const g=c.createLinearGradient(0,0,w,0);
  g.addColorStop(0,'#040c12fc');g.addColorStop(.33,'#07151be8');g.addColorStop(.69,'#06141a69');g.addColorStop(1,'#06141a1f');
  box2(0,0,w,h,g);
  const current=help?'Controls':section;
  c.translate(62,(h-750)*.5);
  for(let i=0;i<3;i++)poly([[i*12,34],[i*12+17,6],[i*12+25,6],[i*12+8,34]],i===2?amber:ice);
  text('c0detnr',64,20,30,lite,'left',800);text('Flight Systems',211,21,23,dim,'left',500);
  digits('V9.1',591,23,16,ice,'right');line(0,56,594,56,line8);
  const incident=s.crash&&!home;
  text(incident?'Flight ended':help?'Flight guide':home?'Free flight':'Flight paused',0,113,54,lite,'left',700);
  function key(id,label,l,t,width,height,active=false,primary=false){
   const hot=hovered===id;
   bevelUI(l,t,width,height,hot?'#d9f8ff':primary?ice:active?'#204150':'#08181fdb',hot||primary?ice:active?'#6abec9':line8,7);
   digits(label,l+width/2,t+height/2+1,16,hot||primary?blackInk:active?ice:lite);hit(id,l,t,width,height,'')
  }
  if(incident){
   digits(s.crash.toUpperCase(),1,212,24,amber,'left');
   key('reset','RETURN TO DECK',0,296,271,58,true,true);key('desk:home','FLIGHT SELECT',284,296,286,58)
  }else{
   if(!help)cats.forEach((name,i)=>key('desk:'+name,name==='Flight'?'FLIGHT':name.toUpperCase(),i*150,167,144,42,current===name));
   if(current==='Flight'){
    if(home){
     flights.forEach(([id,name,desc],i)=>{
      const yy=220+Math.floor(i/2)*61,xx=(i%2)*300,k='desk:pick-'+id,active=id===selection;
      bevelUI(xx,yy,293,56,active?'#183743':hovered===k?'#132a39':'#07151ded',active?ice:line8,5);
      if(active)box2(xx,yy+7,3,42,ice);
      digits(name,xx+14,yy+17,16,active?ice:lite,'left');
      text(desc,xx+14,yy+39,14,dim,'left',500);hit(k,xx,yy,293,56,'')
     })
    }else{
     digits('M.E.T.   /   '+(s.ground?'GROUND':s.hover?holdMode():liftMode()),0,262,20,ice,'left');
     [['Flight time',Math.floor(s.time/60)+' MIN'],['Fuel remaining',pct(s.fuel/100)],['Vertical speed',s.vy.toFixed(1)+' M/S'],['Airframe',caution()||'NOMINAL'],['Landings',s.landings]].forEach(([l,v],i)=>{
      text(l,0,320+i*52,19,dim,'left');digits(String(v),590,320+i*52,19,lite,'right');line(0,344+i*52,590,344+i*52,line8)
     });
     key('desk:home','FLIGHT SELECT',0,576,289,46);key('reset','RESET TO DECK',304,576,289,46)
    }
   }else if(current==='Controls'){
    const rows=[['K  /  9','Quick start  /  engine console'],['M  /  TAB','Mouse flight  /  hold to interact'],['RMB  /  MMB','Free look  /  focus or centre'],['1 – 4  /  C','Cameras  /  cockpit or exterior'],['SHIFT + 2, 3, 4, 8','Landing, screens, utilities, pilot'],['W S  /  A D','Thrust or hover height  /  yaw'],['V  /  PG UP · DN','Vector preset  /  adjust 5°'],['H  /  SHIFT H','Outside HUD  /  hover hold'],['ARROWS  /  MOUSE','Steer or translate in hover'],['G  /  [ ]  /  X','Gear  /  flaps  /  speed brake'],['P  /  SPACE  /  L','Park  /  brakes  /  altitude hold'],['O  /  B  /  E','Canopy  /  battery  /  engine'],['F  /  F2  /  F3','UI  /  performance  /  map'],['0  /  N  /  R','Radio  /  next ship  /  deck reset'],['F5  /  ENTER  /  F6','Systems  /  acknowledge  /  ground crew'],['SHIFT RMB / WHEEL','Lean  /  depth     ALT wheel  /  tilt'],['M + LEFT CLICK','Centre stick in mouse flight']];
    rows.forEach(([k,l],i)=>{digits(k,0,226+i*25,16,ice,'left');text(l,239,226+i*25,17,lite,'left',500)})
   }else{
    const setting=current==='Interface';
    const entries=setting?[
     ['instruments','Exterior HUD',skins[s.instruments]],['quality','Graphics',flightPerf.name],['fov','Field of view',s.fov+'°'],['sensitivity','Mouse gain',s.sensitivity.toFixed(1)],['hudSize','HUD scale',s.hudSize+'%'],['hudBright','HUD light',pct(s.hudBright)],['brightness','Screens',pct(s.brightness)],['volume','Master audio',pct(s.volume)]
    ]:[];
    entries.forEach(([k,l,v],i)=>{
     const yy=226+i*39;
     text(l,5,yy+17,18,lite,'left');digits(v,426,yy+17,17,ice);
     key('menu:'+k+':-1','−',262,yy,47,34);key('menu:'+k+':1','+',547,yy,47,34)
    });
    if(!setting){
     digits('LIGHTING    /    '+cfg.dayDurationSeconds+' SEC CYCLE',0,260,16,ice,'left');
     ['AUTO','DAY','PINK','SUNSET','NIGHT'].forEach((m,i)=>key('desk:wx-'+m,m,120*i,287,112,45,weather.mode===m));
     key('desk:wx-RAIN','RAIN    '+(weather.rain?'ON':'OFF'),0,355,190,46,weather.rain)
    }
    const flags=setting?[['body','PILOT'],['motion','MOTION'],['speedFov','SPEED FOV'],['invert','INVERT Y'],['hudAuto','AUTO BRT'],['lookFollow','HEAD TRACK']]:[['windOn','WIND'],['freeFuel','FREE FUEL'],['guide','GUIDE'],['assist','ASSIST'],['labels','MARKERS'],['voices','VOICES']];
    flags.forEach(([k,l],i)=>{
     const x=201*(i%3),y=(setting?548:435)+Math.floor(i/3)*45;
     key('menu:'+k,l+' '+(s[k]?'ON':'OFF'),x,y,192,40,s[k])
    })
   }
   key(help?'help':home?'desk:launch':'pause',help?'BACK':home?'START FLIGHT    /    '+flights.find(([id])=>id===selection)[1]+'     >':'RESUME FLIGHT     /     ESC',0,661,594,60,true,true)
  }
  if(home&&!s.crash&&!help)key('desk:back','ESC   /   BACK TO ACTIVE FLIGHT',0,728,594,39);
  c.restore()
 }
 return {render,start,handle,get home(){return home},set home(v){home=v}}
})();

function overlays(){
 c.save();c.scale(U,U);const w=W/U,h=H/U;
 if(!pause&&!help&&!s.crash&&!s.cam&&(performance.now()<until||s.guide&&view===1&&Math.abs(actualX)<.3&&Math.abs(actualY)<.22&&!reading&&!inspection)){
  const toast=performance.now()<until;
  if(toast||!s.engine){
   c.shadowColor='#00150b';c.shadowBlur=4;
   digits(toast?msg:s.quick?'AUTO START':'K   QUICK START     /     F1   CONTROLS',w/2,toast?36:h*.685,16,'#92ffb9');
  }
 }
 if(help||pause||s.crash)desk.render(w,h);
 c.restore()
}
// The diamond shows the mouse command. The small ring tracks the animated
// cockpit stick, including trim, keyboard input and hover damping.
function drawYoke(){
 const unit=W/innerWidth*Math.min(innerWidth/850,innerHeight/540,Math.max(.86,Math.min(innerWidth/1440,innerHeight/840)));
 const green='#92ffb3',edge='#03251c',r=35;
 c.save();c.translate(W-unit*78,H-unit*79);c.scale(unit,unit);
 c.lineJoin='round';c.lineCap='round';
 function stroke(w=1.3){
  c.strokeStyle=edge;c.lineWidth=w+1.7;c.stroke();
  c.strokeStyle=green;c.lineWidth=w;c.stroke()
 }
 function caption(str,y){
  c.font='600 12px Consolas, monospace';c.textBaseline='middle';c.textAlign='center';
  c.lineWidth=2.6;c.strokeStyle=edge;c.strokeText(str,0,y);c.fillStyle=green;c.fillText(str,0,y)
 }
 c.globalAlpha=.78;
 c.beginPath();
 for(let i=0;i<4;i++){
  c.moveTo(-r,-r+9);c.lineTo(-r,-r);c.lineTo(-r+9,-r);
  c.moveTo(0,-r-3);c.lineTo(0,-r+5);
  c.moveTo(0,-r+10);c.lineTo(0,-6);
  c.moveTo(-2,-r/2);c.lineTo(2,-r/2);
  c.rotate(PI/2)
 }
 stroke(1);
 c.globalAlpha=1;
 const x=s.stickX*r,y=s.stickY*r;
 c.beginPath();c.moveTo(0,0);c.lineTo(x,y);stroke();
 c.beginPath();c.arc(s.rollInput*r,s.pitchInput*r,3,0,2*PI);stroke(1.3);
 c.beginPath();c.moveTo(x,y-6);c.lineTo(x+6,y);c.lineTo(x,y+6);c.lineTo(x-6,y);c.closePath();stroke(1.8);
 const pct=v=>Math.round(Math.abs(v)*100);
 caption('YOKE',-51);
 const roll=pct(s.stickX),pitch=pct(s.stickY);
 const axes=[roll?(s.stickX<0?'L ':'R ')+roll+'%':'',pitch?(s.stickY<0?'FWD ':'AFT ')+pitch+'%':''];
 caption(axes.filter(Boolean).join('  ')||'CENTER',53);
 c.restore()
}
function draw(){
 c.clearRect(0,0,W,H);hits=[];
 if(optics.full&&!pause&&!help&&!s.crash){optics.overlay();return}
 if(!pause&&!help&&!s.crash)canopyDamage();
 if(!s.clean&&!pause&&!help&&!s.crash){
  if(!s.cam&&s.labels&&s.live&&s.boot>2.5&&!reading&&view===1&&actualY>-.16){
   let t=hudDestination(),pos=vec(t.x,t.y,t.z).project(camera);
   let visible=pos.z<1&&pos.z>0&&Math.abs(pos.x)<.94&&pos.y>-.1&&pos.y<.78;
   if(t.d>180&&visible){
    c.save();c.translate((pos.x+1)*.5*W,(1-pos.y)*.5*H-25*U);c.scale(U,U);
    box2(-81,-22,162,27,'#081826c4',5,rim);
    digits(t.name+'  '+(t.d/1000).toFixed(1)+' KM',0,-8,14,white);
    poly([[-6,9],[6,9],[0,16]],amber);c.restore()
   }
  }
  if(s.cam){if(!s.instruments)flightOverlay()}else{padCue();healthOverlay()}
  if(stickActive()&&(!s.cam||!s.instruments))drawYoke()
 }
 if(!s.clean||pause||help||s.crash)overlays();
 if(!s.cam)storesOverlay();
 if(!s.cam&&!s.clean&&!pause&&!help&&!s.crash&&(reading||inspection)){
  const info=inspection?'TAB   RELEASE TO RETURN    •    MIDDLE CLICK   FOCUS':'MIDDLE CLICK   RETURN';
  c.save();c.translate(W/2,66*U);c.scale(U,U);c.shadowColor='#00140b';c.shadowBlur=4;digits(info,0,1,14,'#a0ffbb');c.restore()
 }
 let b=pointer.x>=0?pick(pointer.x,pointer.y):null;hovered=b?.k||'';
 if(!s.clean&&pointer.x>=0&&performance.now()<dialUntil&&!s.cam&&!help&&!pause){
  c.save();c.shadowColor='#00140b';c.shadowBlur=4;digits(dialText,26*U,H-30*U,17*U,'#a0ffbb','left');c.restore()
 }
 ui.style.cursor=b?'pointer':stickActive()?'none':drag?'grabbing':'default';
 if(!s.cam&&!pause&&!help&&!s.clean&&b?.label&&!b.touch&&performance.now()>=dialUntil){
  const key=knobs[b.k],value=b.k==='vectorDial'?s.vectorGoal+'°':b.k==='flap'?['UP','1','2','FULL'][s.flap]:key==='lightMode'?lightModes[s.lightMode]:key==='range'?s.range+' KM':
   key?pct(s[key]):b.k==='down'?gearState():typeof s[b.k]==='boolean'?(s[b.k]?'ON':'OFF'):b.k==='timer'?elapsedText():'';
  c.save();c.scale(U,U);c.shadowColor='#00140b';c.shadowBlur=4;
  const detail=b.label.toUpperCase()+(value?'   /   '+value:'');
  digits(detail,26,H/U-30,16,'#a0ffbb','left');c.restore()

 }
}
function pick(x,y){
 return hits.findLast(a=>x>=a.x&&x<=a.x+a.w&&y>=a.y&&y<=a.y+a.h)||(optics.full?null:pick3D(x,y))
}
