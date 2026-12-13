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
function pfd(){
 const mode=s.stall?'STALL':s.hover?'HOVER':s.hold?'ALT HOLD':s.vector>.01?'VTOL':s.ground?'GROUND':s.assist?'ASSIST':'DIRECT';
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
 if(s.sortie&&!s.sortie.done){
  const a=t.angle-dir,d=Math.min(r-17,t.d/s.range*.14),X=m+Math.sin(a)*d,Y=y-Math.cos(a)*d;
  line(m,y,X,Y,amber,2);arc(X,Y,10,amber,0,7,2)
 }else for(let i=0;i<ships.length;i++){let b=target(i);if(i!==s.target&&b.d>s.range*1000)continue;let a=b.angle-dir,d=Math.min(r-17,b.d/s.range*.14),X=m+Math.sin(a)*d,Y=y-Math.cos(a)*d;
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
 if(s.guide&&!s.recovery&&(s.hover||s.ground))return worldAtlasV5.padNear(s.x,s.z)
}
function hudDestination(){
 if(s.sortie&&!s.sortie.done)return operations.destination();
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
 const hint=landed?(s.brake?'PARKED':'P  /  BRAKE'):s.gear<.98?'G   /   GEAR':!inside?'ARROWS   /   MOVE':s.y-pad.y<12?'SHIFT + S   /   FINE':'S   /   DESCEND';
 digits(hint,108,81,14,s.gear<.98?amber:dim,'left');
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
 if(s.recovery&&(!s.recovery.complete||s.ground)&&!reading&&!inspection){
  const r=s.recovery,x=25,y=(s.cam?90:72)+(perfVisible?42:0)+(stores.mode||stores.open?54:0)+(stores.flareWait?34:0);
  const remaining=s.fuel/Math.max(.001,fuelBurn());
  bevelUI(x,y,330,99,ink8,r.complete?good:line8);
  digits(r.complete?'03   /   FLIGHT COMPLETE':s.ground&&surface(s.x,s.z)===0?'02   /   GROUND CREW':'01   /   RETURN TO FORD',x+16,y+20,16,ice,'left');
  digits(r.complete?r.score+' / 100     '+stamp(r.time):recoveryTask(),x+16,y+49,17,lite,'left');
  digits(r.complete?'TOUCHDOWN   '+r.impact.toFixed(1)+' M/S':
   s.ground?'PARK  ·  IDLE  ·  SERVICE':stamp(remaining)+' FUEL     F5 / SYS',x+16,y+77,15,r.complete?good:amber,'left')
 }else if(h.service){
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
   digits('V8.9   /   MFD 0'+(pane+1),38,48,22,gray,'left');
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
const skins=['ADAPTIVE','FULL','MINIMAL','CINEMATIC'];
const ice='#90dfed',lite='#eef7f6',dim='#adc4c8',ink8='#06151dd9',line8='#bedce850',good='#8ce3ba';
function bevelUI(x,y,w,h,bg=ink8,edge=line8,r=9){
 path([[x+r,y],[x+w,y],[x+w,y+h-r],[x+w-r,y+h],[x,y+h],[x,y+r]]);
 c.fillStyle=bg;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke()}
}
function flightOverlay(){
 c.save();c.scale(U,U);
 const w=W/U,h=H/U,mid=w/2,full=s.instruments===1,mini=s.instruments===2;
 const hover=s.hover,vertical=s.vector>.44,land=s.down&&!s.ground,agl=s.y-s.floor;
 const phase=hover?holdMode():s.ground?s.brake?'PARKED':'TAXI':vectorMoving()?'TRANSITION':s.vector>.01?liftMode():land?'APPROACH':s.mach>1?'SUPERSONIC':'CRUISE';
 const targetShip=hudDestination(),toDeg=targetShip.angle/rad;
 const top=perfVisible?65:31;
 c.shadowColor='#031018b0';c.shadowBlur=3*U;
 // Two short chevrons form the airframe identification mark.
 for(let i=0;i<2;i++){let x=32+i*10;poly([[x,top+4],[x+10,top-12],[x+17,top-12],[x+7,top+4]],i?ice:lite)}
 text('M.E.T.',70,top-3,21,lite,'left',800);
 line(144,top-14,144,top+7,line8,2);digits(phase,160,top-2,17,good,'left');
 if(!mini&&!s.sortie)digits(targetShip.name+'   /   '+(targetShip.d/1000).toFixed(1)+' KM',32,top+24,15,lite,'left');
 // Heading ribbon and bearing bug.
 const sh=heading(),z=mid;
 c.save();c.translate(z,40);
 const fade=c.createLinearGradient(-275,0,275,0);
 for(const [pos,col] of [[0,'#06121800'],[.25,'#0612189c'],[.75,'#0612189c'],[1,'#06121800']])fade.addColorStop(pos,col);
 box2(-275,-40,550,70,fade);
 line(-243,7,243,7,'#e1f8fb88');
 for(let d=Math.floor(sh/5)*5-40;d<=sh+40;d+=5){
  const a=(360+d)%360,x=(d-sh)*6;
  if(Math.abs(x)<42||Math.abs(x)>237)continue;
  line(x,7,x,a%10?1:-4,lite,1.4);
  if(a%10===0)digits(a%90?String(a).padStart(3,'0'):'NESW'[a/90],x,-16,14,a%90?lite:ice)
 }
 const dx=clamp(((toDeg-sh+540)%360-180)*6,-239,239);
 poly([[dx,9],[dx+6,16],[dx,23],[dx-6,16]],amber);
 bevelUI(-38,-29,76,38,ink8,ice,6);digits(String(sh).padStart(3,'0')+'°',1,-9,23,lite);
 c.restore();
 function tape(left,value,unit,caption,step){
  const x=left?37:w-37,sign=left?1:-1,y=h*.478;
  c.save();c.translate(x,y);
  const a=left?0:-132;
  if(!mini){
   box2(a,-155,132,310,grad(-155,310,'#07161b00','#09182296','#09182296','#07161b00'));
   for(let i=-7;i<=8;i++){
    const d=Math.floor(value/step)+i,dy=(value/step-d)*19;
    if(d<0||Math.abs(dy)>142||Math.abs(dy)<24)continue;
    line(0,dy,sign*(d%2?9:20),dy,'#e8fbfcd9',1.5);
    if(d%2===0)digits(Math.round(d*step),sign*27,dy,14,lite,left?'left':'right')
   }
   line(0,-137,0,137,line8,1.5)
  }
  bevelUI(a,-24,132,48,ink8,ice);
  digits(value<100&&hover?value.toFixed(1):Math.round(value),a+66,2,31,lite);
  digits(caption+'  '+unit,a+66,mini?-39:-164,15,ice);
  digits(left?'M '+s.mach.toFixed(2):((s.vy>0?'+':'')+s.vy.toFixed(1)+' M/S'),a+66,mini?41:164,16,lite);
  c.restore()
 }
 tape(true,hover?Math.hypot(s.velocity.x,s.velocity.z):s.v*1.944,hover?'M/S':'KT',hover?'DRIFT':'SPD',hover?1:10);
 tape(false,vertical||land?Math.max(0,agl):feet(),vertical||land?'M':'FT',vertical||land?'AGL':'ALT',vertical||land?(agl<70?2:10):100);
 if(!mini){
  c.save();c.translate(116,h-108);
  const a=-PI*1.23,end=PI*.23;
  const dial=v=>a+(end-a)*v;
  circle(0,0,91,'#06151dbd');arc(0,0,90,line8,0,2*PI,1.5);
  arc(0,0,74,'#7c929a88',a,end,6);arc(0,0,74,burn>.08?amber:ice,a,dial(s.rpm),6);
  arc(0,0,63,good,a,dial(s.thrust),3);
  for(let i=0;i<=20;i++){
   const r=i%5?79:74,u=Math.cos(dial(i/20)),v=Math.sin(dial(i/20));
   line(r*u,r*v,84*u,84*v,lite,i%5?1:2)
  }
  c.save();c.rotate(dial(s.power));poly([[59,0],[86,-5],[86,5]],amber);c.restore();
  digits('RPM',0,-30,14,dim);digits(Math.round(s.rpm*100)+'%',0,-3,29,lite);
  digits(Math.round(s.temp)+'°C',0,23,16,dim);
  digits((burn>.08?'A/B ':'THR ')+pct(s.power),0,58,17,burn>.08?amber:lite);
  c.restore();
  c.save();c.translate(w-296,h-165);
  bevelUI(0,0,267,137,'#06151dc9');
  const dn=s.gear>.99,trans=s.gear>.01&&!dn;
  digits('FUEL',17,23,15,dim,'left');digits(pct(s.fuel/100),249,23,18,s.fuel<12?amber:lite,'right');
  for(let i=0;i<20;i++)box2(68+i*5.6,17,4,11,i*100/20<s.fuel?s.fuel<12?amber:good:'#364b51');
  line(15,42,250,42,line8);
  c.save();c.translate(57,87);airIcon(0,0,'#b7d3d9',2.44);
  for(const i of [-1,0,1])circle(i*20,i?14:-11,4,trans?amber:dn?good:ink8);
  for(const i of [-1,1])line(i*11,10,i*31,10+s.flaps*12,s.flaps?amber:ice,3);
  c.restore();
  const flags=[['GEAR',trans?'…':dn?'DN':'UP'],['FLAP',['UP','1','2','FULL'][s.flap]],['VEC',Math.round(s.vector*90)+'°']];
  flags.forEach(([name,v],i)=>{digits(name,113,63+i*26,14,dim,'left');digits(v,246,63+i*26,17,i===2&&vectorMoving()?amber:lite,'right')});
  c.restore();
  if(full||vertical||vectorMoving()||s.down||s.airbrake){
   const desc=vectorMoving()?'VEC  '+Math.round(s.vector*90)+'°  →  '+s.vectorGoal+'°':s.airbrake?'SPD BRK   EXT':s.brake&&s.ground?'PARK BRAKE':s.load.toFixed(1)+' G   /   '+Math.round(agl)+' M AGL';
   digits(desc,w-160,h-184,16,lite)
  }
 }
 if(hover){
  if(agl<90&&!mini){
   const dot=vec(s.x,s.floor+.13,s.z).project(camera);
   if(Math.abs(dot.x)<.94&&dot.y>-.76&&dot.y<.8&&dot.z<1&&dot.z>0){
    const x=(dot.x+1)*mid,y=(1-dot.y)*h/2;
    if(Math.abs(dot.x)>.12||Math.abs(dot.y)>.16){
     c.save();c.translate(x,y);c.scale(1,.53);
     for(let i=0;i<4;i++)arc(0,0,23,ice,i*PI/2+.16,(i+1)*PI/2-.16,2);
     circle(0,0,3,lite);c.restore()
    }
   }
  }
  // Velocities relative to the nose, unaffected by chase camera orbit.
  const fwd=s.velocity.x*Math.sin(s.heading)-s.velocity.z*Math.cos(s.heading);
  const right=s.velocity.x*Math.cos(s.heading)+s.velocity.z*Math.sin(s.heading);
  c.save();c.translate(mid,h-143);
  circle(0,0,69,'#07161db5');
  for(const r of [22,44,65])arc(0,0,r,line8);
  line(-64,0,64,0,line8);line(0,-64,0,64,line8);
  poly([[-5,-59],[0,-67],[5,-59]],ice);
  const m=60/Math.max(6,Math.hypot(right,fwd));
  line(0,0,right*m,-fwd*m,good,2.5);circle(right*m,-fwd*m,5,good);
  digits((right<0?'L ':'R ')+Math.abs(right).toFixed(1),-79,0,17,lite,'right');
  digits((fwd<0?'AFT ':'FWD ')+Math.abs(fwd).toFixed(1),79,0,17,lite,'left');
  digits(fineHold()?'PRECISION':'SHIFT   /   FINE',0,85,14,ice);
  c.restore()
 }else if(full||!mini&&s.mach>.8)digits('M '+s.mach.toFixed(2)+'   /   '+s.load.toFixed(1)+' G',mid,h-92,17,lite);
 c.restore();
 if(!mini&&!(pointer.y<56*U&&pointer.x>W-367*U))miniNav()
}
// V8.9 • Missions use simulation time and world coordinates. No wall-clock timers.
const operations=(()=>{
 const fmt=n=>String(n).padStart(2,'0');
 const rescue=[
  [-1160,1850,74],[-1320,1300,38],[-570,850,72],[490,1070,38],
  [1080,280,72],[630,-610,38],[-300,-1030,72],[-850,-2060,38],[-900,-3258,26]
 ].map(([x,z,y],i)=>({x,z,y,kind:i===8?'deck':i%2?'winch':'scan',
  name:i===8?'H4':(i%2?'RAFT ':'BUOY ')+fmt(Math.ceil(i/2))}));
 function circuit(sign,count,radius){
  return Array.from({length:count+1},(_,i)=>{
   const a=i*2*PI/count,r=radius+Math.sin(3*a)*radius*.095;
   const x=sign*(radius-r*Math.cos(a)),z=-7168-r*Math.sin(a);
   const y=sign>0?3650:3650+Math.round((460*Math.sin(3*a)+240*Math.sin(5*a))/25)*25;
   return {x,z,y,kind:'gate',name:'GATE '+fmt(i),speed:[260,290,240,275][Math.floor(i/3)%4]}
  })
 }
 const freight=[
  [-450,-530,56],[-540,-775,38],[-1210,-1030,46],[-940,-1500,42],
  [-390,-1750,50],[-740,-2080,38],[-1150,-2480,48],[-900,-3258,26]
 ].map(([x,z,y],i)=>({x,z,y,kind:i===7?'deck':i%2?'lift':'drop',
  name:i===7?'H4':(i%2?'PICKUP ':'BARGE ')+fmt(Math.ceil(i/2))}));
 const list=[
  {id:'refuel',title:'Air Bridge',type:'AIR REFUEL',duration:'1–3',color:'#86e6ff',
   brief:'Join the tanker and refill with a Turkish F-16 escort.',
   guide:['W closes the gap. S moves you back.','Center the dot with arrows. SHIFT moves slowly.','Tap SPACE for the probe. Hold near zero gap.','Stay centered to fill up. S to leave. F8 for detail.'],
   route:['START','RENDEZVOUS','CONNECT','REFUEL','SEPARATE'].map((name,i)=>({name,kind:'fuel',x:i?0:10,z:[8420,7000,5550,2700,1900][i],y:i?3650:3645}))},
  {id:'hook',title:'Skyhook',type:'VTOL CARGO',duration:'7–10',color:'#ffc56b',route:freight,
   brief:'Deliver three loads to moving barges, then land on H4.',
   guide:['Arrows move. W / S adjust height. SHIFT slows.','Center the dot and match ALT. Hold SPACE.','Brake early. Let the sling settle over the barge.','F8 looks down. Finish with a landing on H4.']},
  {id:'blackout',title:'Blackout',type:'AIR DEFENCE',duration:'22–26',color:'#ffae66',route:circuit(1,24,56100),
   brief:'Keep the grid online through four drone sectors.',
   guide:['Follow the cyan gates. Altitude hold is on.','Tap SPACE in the green pulse window.','Each missed wave costs one shield cell.','Clear a sector to recover two cells.']},
  {id:'signal',title:'Lost Signal',type:'SEA RESCUE',duration:'12–16',color:'#64e4ca',route:rescue,
   brief:'Reconnect three buoys and airlift four crews to H4.',
   guide:['Arrows move. W / S control hover height.','Hold SPACE inside each marked zone.','Match the height. Use SHIFT for fine control.','F8 looks down. Land on H4 with gear down.']},
  {id:'stream',title:'Jet Stream',type:'TIME TRIAL',duration:'20–25',color:'#94caff',route:circuit(-1,28,58400),
   brief:'Race the western circuit and chain precise passes.',
   guide:['Turn with ← →. Set height with ↑ ↓ in ALT hold.','W / S change thrust. Match speed within 15 m/s.','Chain inner rings at speed for streak points.','Finish under 25 minutes for a time bonus.']}
 ];
 for(const def of list){
  def.distance=0;
  def.route.forEach((p,i)=>{
   if(i){
    const prev=def.route[i-1],dx=p.x-prev.x,dz=p.z-prev.z;
    p.course=Math.atan2(dx,-dz);
    def.distance+=Math.hypot(dx,dz)
   }
  })
 }
 const find=id=>list.find(d=>d.id===id);
 const def=()=>find(s.sortie?.id);
 function marker(p){
  if(p.kind!=='drop')return p;
  const t=s.time*.075+p.z;
  return {...p,x:p.x+13*Math.sin(t),z:p.z+6*Math.cos(t)}
 }
 // Formation assist uses a moving game frame. All distances are game units.
 function basketAt(m){
  const t=s.time;
  return {x:1.45+1.45*Math.sin(t*.37),y:3652.55+.86*Math.sin(t*.51),z:8200-148*t-9.7}
 }
 function errorAt(m){
  const p=basketAt(m);
  return {x:s.x+1.45-p.x,y:s.y+2.55-p.y,z:s.z-9.7-p.z}
 }
 function refuelView(close=false){
  viewPreset(5);distance=close?17:32;elev=close?.23:.18;orbit=close?-.72:-.21
 }
 function callCrew(line){
  if(window.speechSynthesis?.getVoices().some(v=>v.localService&&/^en/i.test(v.lang)))audio?.speak(line)
 }
 function probe(){
  const m=s.sortie;
  if(m.index===4)return;
  m.probe=!m.probe;cue(m.probe?630:380,true)
 }
 function flyFuel(dt){
  const m=s.sortie;
  const {z}=errorAt(m),axis=(a,b)=>+!!keys[a]- +!!keys[b];
  const fine=fineHold(),blend=1-Math.exp(-dt*5);
  const approach=clamp(z*.64,1.7,26),returnSpeed=m.index===4?20:clamp(z*.55,3,19);
  const along=axis('KeyW','KeyS');
  m.closing=mix(m.closing,along*(fine?.92:along>0?approach:returnSpeed),blend);
  const lateral=fine?.86:z>35?6:3;
  s.velocity.x=mix(s.velocity.x,lateral*axis('ArrowRight','ArrowLeft'),blend);
  s.vy=s.velocity.y=mix(s.velocity.y,lateral*axis('ArrowUp','ArrowDown'),blend);
  s.velocity.z=-148-m.closing;
  s.time+=dt;s.airTime+=dt;
  s.x+=s.velocity.x*dt;s.y+=s.vy*dt;s.z+=s.velocity.z*dt;
  s.v=s.travel=s.velocity.length();s.mach=s.v/326;s.holdAlt=s.y;
  s.thrust=s.power=.49+m.closing*.007;
  s.floor=worldAtlasV5.contact(s.x,s.z,s.y).y;
  m.extension=clamp(m.extension+(m.probe?1:-1)*dt*1.8);
  flightLog.sample(m);
  const e=errorAt(m),r=Math.hypot(e.x,e.y);
  if(e.z< -6||e.z>430||r>95){s.crash=e.z< -6?'Overrun':'Lost formation';return}
  if(m.index===1){
   if(e.z<42&&r<20){complete(150);callCrew('Falcon, we have you in sight.')}
  }else if(m.index===4){
   if(e.z>=70){callCrew('Good flight. See you back at the bay.');complete(250)}
  }else{
   const ready=m.probe&&m.extension===1&&Math.abs(e.z)<(m.link?1.6:1)&&r<(m.link?1.42:.96);
   if(!ready){
    if(m.link){m.breaks++;cue(275,true);callCrew('Contact lost.')}
    m.link=false;m.settle=0;return
   }
   m.settle+=dt;
   if(m.settle<.45)return;
   if(!m.link){
    m.link=true;
    if(m.index===2)complete(300);
    callCrew('Connected. Fuel is flowing.')
   }
   s.fuel=Math.min(100,s.fuel+dt*4);
   if(s.fuel===100){
    m.probe=m.link=false;complete(600);callCrew('Transfer complete. Thank you, Falcon.')
   }
  }
 }
 const goal=()=>{
  const p=def().route[s.sortie.index];
  return p.kind==='fuel'?{...p,...basketAt(s.sortie)}:marker(p)
 };
 const records=new Map();
 function best(id){
  if(!records.has(id)){
   let saved=0;
   try{saved=Number(localStorage.getItem('cfs85.points.'+id))||0}catch{}
   records.set(id,saved)
  }
  return records.get(id)
 }
 function cue(hz,repeat=false){
  if(!audio||!s.vol)return;
  audio.tap(hz,.15,.075);if(repeat)audio.tap(hz*1.45,.17,.065,.14)
 }
 function note(line){s.sortie.note=line;s.sortie.noteEnd=s.time+5}
 // One durable slot per route. A fresh launch only replaces it after stage one.
 const slots=new Map(),times=new Map();
 const slotKey=id=>'cfs86.slot.'+id;
 const paceKey=id=>'cfs86.pace.'+id;
 const vectors=['orientation','velocity','wind','rates','momentum'];
 function validTimes(a,n){
  return Array.isArray(a)&&a.length===n&&a.every((t,i)=>Number.isFinite(t)&&t>(a[i-1]||0))
 }
 function fastest(id){
  if(!times.has(id)){
   let a;
   try{a=JSON.parse(localStorage.getItem(paceKey(id)))}catch{}
   times.set(id,validTimes(a,find(id).route.length-1)?a:null)
  }
  return times.get(id)
 }
 function saved(id){
  if(!slots.has(id)){
   slots.set(id,null);
   try{
    const cp=JSON.parse(localStorage.getItem(slotKey(id)));
    if(!cp)return null;
    const {air,health,stats:m}=cp;
    if(m.id!==id||m.done||!Number.isInteger(m.index)||m.index<2||m.index>=find(id).route.length||
       !validTimes(m.splits,m.index-1)||air.time!==m.splits.at(-1)||!Number.isFinite(m.score)||
       !Number.isInteger(m.retries)||m.retries<0||!Array.isArray(air.pages)||air.pages.length!==3||
       !Array.isArray(health.history)||!Array.isArray(health.faults))return null;
    if(id==='refuel'&&(![m.closing,m.extension,m.breaks,m.settle].every(Number.isFinite)||
       typeof m.link!=='boolean'||typeof m.probe!=='boolean'))return null;
    if(id==='hook'&&(![m.sx,m.sz,m.svx,m.svz].every(Number.isFinite)||
       m.attached!==(m.index%2===0)||m.loads!==Math.floor((m.index-1)/2)))return null;
    if(!Array.isArray(m.trace)||m.trace.length>1200||!m.trace.every((p,i,a)=>
       Array.isArray(p)&&p.length===6&&p.every(Number.isFinite)&&p[0]>(a[i-1]?.[0]??-1)&&p[0]<=air.time))m.trace=[];
    const base=fresh();
    for(const [k,v] of Object.entries(base)){
     if(typeof v==='number'&&!Number.isFinite(air[k])||typeof v==='boolean'&&typeof air[k]!=='boolean')return null
    }
    for(const k of vectors){
     const a=air[k];
     if(!Array.isArray(a)||a.length!==(k==='orientation'?4:3)||!a.every(Number.isFinite))return null;
     air[k]=base[k].fromArray(a)
    }
    health.faults=new Map(health.faults);
    health.active=[...health.faults.values()].sort((a,b)=>b.level-a.level||a.serial-b.serial);
    slots.set(id,cp)
   }catch{}
  }
  return slots.get(id)
 }
 function persist(cp,retries){
  if(cp.stats.index<2)return;
  const id=cp.stats.id,air={...cp.air};
  for(const k of vectors)air[k]=air[k].toArray();
  const health={...cp.health,faults:[...cp.health.faults]};
  try{
   localStorage.setItem(slotKey(id),JSON.stringify({air,health,stats:{...cp.stats,retries}}));
   slots.delete(id)
  }catch{say('STORAGE UNAVAILABLE   /   SESSION ONLY')}
 }
 function continueFlight(id){
  const cp=saved(id);
  if(cp)restore(cp,cp.stats.retries)
 }
 function makeCheckpoint(){
  const m=s.sortie;
  // Preserve the actual aircraft state, including fault acknowledgements.
  const {sortie,health,...air}=s;
  for(const [k,v] of Object.entries(air))if(v?.clone)air[k]=v.clone();
  air.pages=s.pages.slice();
  const {checkpoint,...stats}=m;
  stats.trace=m.trace.slice();
  m.checkpoint={air,health:structuredClone(health),stats};
  persist(m.checkpoint,m.retries)
 }
 function resume(){
  const m=s.sortie,cp=m?.checkpoint;
  if(!cp||m.done)return;
  restore(cp,m.retries+1);
  persist(cp,m.retries+1)
 }
 function restore(cp,retries){
  const m=cp.stats;
  action('reset');
  Object.assign(s,cp.air);
  for(const [k,v] of Object.entries(cp.air))if(v?.clone)s[k]=v.clone();
  s.pages=cp.air.pages.slice();s.health=structuredClone(cp.health);
  s.sortie={...cp.stats,checkpoint:cp,retries,trace:(cp.stats.trace||[]).slice()};
  if(!s.sortie.trace.length)flightLog.sample(s.sortie);
  s.stickX=s.stickY=0;s.mouse=false;
  viewPreset(5);distance=m.id==='hook'?46:30;elev=m.id==='hook'?.68:m.id==='signal'?.45:.17;orbit=0;
  if(m.id==='refuel')refuelView(m.detail);
  note('CHECKPOINT RESTORED');radio.syncPause()
 }
 function start(id){
  const plan=find(id),sea=id==='signal'||id==='hook';
  if(!plan)return;
  const p=plan.route[0],a=sea?0:plan.route[1].course;
  Object.assign(s,{x:p.x,z:p.z,y:p.y,ground:false,engine:true,open:false,canopy:0,bat:true,bus:true,
   avionics:true,fuelOn:true,live:true,charge:100,rpm:1,boot:3,airTime:4,brake:false,
   down:sea,gear:+sea,power:sea?.5:.535,thrust:sea?.5:.535,hold:!sea,holdAlt:p.y,
   hover:sea,vtol:sea,vectorGoal:sea?90:0,actuator:+sea,vector:+sea,door:+sea,fan:+sea,
   heading:a,range:sea?2:32,pages:[1,0,7],compression:0,clean:false});
  if(s.instruments===3)s.instruments=0;
  s.orientation.setFromAxisAngle(vec(0,1,0),-a);
  s.velocity.set(260*Math.sin(a),0,-260*Math.cos(a)).multiplyScalar(sea?0:1);
  s.travel=s.v=s.velocity.length();s.floor=worldAtlasV5.contact(s.x,s.z,s.y).y;
  s.sortie={id,index:1,trace:[],interval:2,loads:0,attached:false,sx:0,sz:0,svx:0,svz:0,splits:[],score:0,progress:0,retries:0,done:false,rescued:0,chain:0,longest:0,
   shield:8,blocked:0,legBlocks:0,hits:0,pulseAt:22,cooldown:0,lastBurst:-10,flash:-10,early:false,
   note:'',noteEnd:0,precision:0,bonus:0,sector:0};
  viewPreset(5);distance=id==='hook'?46:30;elev=id==='hook'?.68:sea?.45:.17;orbit=0;
  if(id==='refuel'){
   Object.assign(s.sortie,{closing:0,link:false,probe:false,extension:0,breaks:0,settle:0,detail:false});
   s.fuel=25;s.heading=0;s.orientation.identity();s.velocity.set(0,0,-148);s.travel=s.v=148;
   refuelView()
  }
  flightLog.sample(s.sortie);
  note(id==='refuel'?'W / S   GAP   •   ARROWS   ALIGN':sea?'ARROWS   MOVE     W / S   HEIGHT':id==='stream'?'← →   TURN      ↑ ↓   SET ALTITUDE':'ALT HOLD   /   STEER WITH ← →');
  makeCheckpoint()
 }
 function destination(){
  const p=goal(),dx=p.x-s.x,dz=p.z-s.z;
  return {...p,dx,dz,d:Math.hypot(dx,dz),angle:Math.atan2(dx,-dz)}
 }
 function wave(){
  const m=s.sortie,left=m.pulseAt-s.time,open=5.2-.5*m.sector;
  return {left,open,ready:left<=open&&left>0,visible:left<11}
 }
 function resolvePulse(hit){
  const m=s.sortie;
  if(hit){
   const earned=m.legBlocks++<3?75:0;
   m.blocked++;m.score+=earned;m.lastBurst=s.time;cue(630,true);note('WAVE CLEARED   +'+earned)
  }else{
   m.hits++;m.shield--;m.flash=s.time;cue(158);note('GRID HIT   /   SHIELD −1');
   if(!m.shield){s.crash='Grid offline';return}
  }
  m.pulseAt=s.time+35-m.sector*4+4*Math.sin((m.blocked+m.hits)*3.72);m.early=false
 }
 function pulse(){
  const m=s.sortie;
  if(!m||m.done||m.id!=='blackout'||pause||help||s.crash||s.time<m.cooldown)return;
  if(wave().ready)resolvePulse(true);
  else{m.cooldown=s.time+2.5;note('EARLY   /   RECHARGING');cue(220)}
 }
 // The sling moves in world space. Integrate once per fixed physics step.
 function sling(m,dt){
  const damp=keys.Space?.95:.43;
  m.svx+=dt*(-G/12*m.sx-damp*m.svx-acc.x);
  m.svz+=dt*(-G/12*m.sz-damp*m.svz-acc.z);
  m.sx+=dt*m.svx;m.sz+=dt*m.svz;
  const r=Math.hypot(m.sx,m.sz);
  if(r>9){m.sx*=9/r;m.sz*=9/r}
 }
 function envelope(p,d){
  if(p.kind==='lift'||p.kind==='drop'){
   const r=p.kind==='drop'?11:14;
   const hint=!s.hover||!s.engine?'H  /  HOVER REQUIRED':d>r?'ARROWS  /  CLOSE IN':
    Math.abs(s.y-p.y)>5?(s.y<p.y?'W  /  CLIMB':'S  /  DESCEND'):
    Math.hypot(s.velocity.x,s.velocity.z)>1.55||Math.abs(s.vy)>1?'STABILIZE':
    Math.hypot(s.sortie.sx,s.sortie.sz)>1.8?'SWING  /  HOLD SPACE':'HOLD SPACE';
   return {r,hint,ready:hint==='HOLD SPACE'}
  }
  const scan=p.kind==='scan',height=Math.abs(s.y-p.y),r=scan?40:23,v=scan?3:1.8;
  const speed=Math.hypot(s.velocity.x,s.velocity.z);
  return {r,ready:s.hover&&s.engine&&d<=r&&height<=(scan?15:10)&&speed<=v&&Math.abs(s.vy)<1.3,
   hint:!s.hover?'H  /  HOVER REQUIRED':d>r?'ARROWS  /  CLOSE IN':height>(scan?15:10)?
    (s.y<p.y?'W  /  CLIMB':'S  /  DESCEND'):speed>v||Math.abs(s.vy)>=1.3?'STABILIZE':'HOLD SPACE'}
 }
 function finish(){
  const m=s.sortie;
  m.done=true;m.bonus=m.id==='refuel'?Math.max(0,400-80*m.breaks):m.id==='stream'?Math.round(clamp((1500-s.time)/280)*750):m.id==='blackout'?m.shield*60:Math.round(clamp(1-s.touchSpeed/6.1)*500);
  m.score=Math.max(0,m.score+m.bonus-m.retries*100);
  m.record=m.score>best(m.id);
  if(m.record){
   records.set(m.id,m.score);
   try{localStorage.setItem('cfs85.points.'+m.id,String(m.score))}catch{}
  }
  const prev=fastest(m.id);
  m.timeRecord=!prev||s.time<prev.at(-1);
  if(m.timeRecord){
   times.set(m.id,m.splits);
   try{localStorage.setItem(paceKey(m.id),JSON.stringify(m.splits))}catch{}
  }
  slots.set(m.id,null);
  try{localStorage.removeItem(slotKey(m.id))}catch{}
  m.checkpoint=null;cue(840,true);pause=true;keys={};help=false;desk.handle('Flight')
 }
 function complete(points){
  const m=s.sortie,p=goal();
  const ref=fastest(m.id);
  m.splits=[...m.splits,s.time];
  m.delta=ref?s.time-ref[m.index-1]:null;
  m.score+=points;m.progress=0;m.legBlocks=0;
  if(p.kind==='winch')m.rescued++;
  if(m.index===def().route.length-1){finish();return}
  let news=p.kind==='fuel'?p.name:p.kind==='lift'?'CARGO SECURE':p.kind==='drop'?'DELIVERED '+m.loads+'/3':p.kind==='winch'?'CREW ABOARD':p.kind==='scan'?'LINK ONLINE':'GATE '+fmt(m.index);
  if(m.id==='blackout'&&m.index%6===0){
   m.shield=Math.min(8,m.shield+2);m.sector++;news='SECTOR '+fmt(m.sector)+' CLEAR'
  }
  m.index++;note(news+'    +'+points);cue(735,true);makeCheckpoint()
 }
 function tick(dt){
  const m=s.sortie;
  if(!m||m.done||s.crash)return;
  flightLog.sample(m);
  if(m.id==='blackout'){
   const w=wave();
   if(w.ready&&!m.early){m.early=true;cue(1160,true)}
   if(w.left<=0)resolvePulse(false);
   if(s.crash)return
  }
  const p=goal(),dx=p.x-s.x,dz=p.z-s.z;
  if(m.id==='hook'){
   if(m.attached){
    sling(m,dt);
    if(s.y<16){s.crash='Load lost';return}
   }
   for(let i=1;i<7;i++){
    const point=freight[i];
    const q=marker(point);
    if(Math.abs(s.x-q.x)<17&&Math.abs(s.z-q.z)<24&&s.y<(m.attached?21:7)){
     s.crash=m.attached?'Load impact':'Platform impact';return
    }
   }
  }
  if(p.kind==='lift'||p.kind==='drop'){
   const d=Math.hypot(dx,dz),zone=envelope(p,d),lift=p.kind==='lift';
   m.progress=clamp(m.progress+dt*(keys.Space&&zone.ready?1/(lift?5:6):-.22));
   if(m.progress>=1){
    m.attached=lift;m.sx=m.sz=m.svx=m.svz=0;
    if(!lift)m.loads++;
    const precision=d<=5&&Math.abs(p.y-s.y)<=2.5;
    if(precision)m.precision++;
    complete((lift?300:650)+(precision?150:0))
   }
  }else if(p.kind==='gate'){
   const sine=Math.sin(p.course),cosine=Math.cos(p.course);
   const cross=dx*cosine+dz*sine,along=dx*sine-dz*cosine;
   const error=Math.hypot(cross,(s.y-p.y)*2);
   if(Math.abs(along)>32||error>1650||s.ground||!s.engine)return;
   const precise=error<540,pace=Math.abs(s.v-p.speed)<=15;
   if(precise)m.precision++;
   m.chain=precise&&pace?m.chain+1:0;m.longest=Math.max(m.longest,m.chain);
   complete(100+(precise?100:0)+(m.id==='stream'?(pace?100:0)+Math.min(5,m.chain)*20:0))
  }else if(p.kind==='deck'){
   if(s.ground&&Math.hypot(dx,dz)<=26&&Math.abs(s.y-p.y)<.1&&s.landings)complete(500)
  }else{
   const zone=envelope(p,Math.hypot(dx,dz));
   m.progress=clamp(m.progress+dt*(zone.ready&&keys.Space?1/(p.kind==='winch'?8:5):-.13));
   if(m.progress>=1)complete(p.kind==='winch'?600:350)
  }
 }
 return {flyFuel,probe,basketAt,errorAt,refuelView,list,find,def,goal,marker,fmt,start,resume,saved,fastest,continueFlight,tick,pulse,wave,destination,envelope,best}
})();

// A single reusable set of meshes. Nothing accumulates across retries or routes.
// Skyhook uses reusable vessels and one shared suspended crate.
const freightScene=(()=>{
 let root,sites,load,wire;
 function build(parent){
  root=group(parent);
  const lamp=color=>new T.MeshBasicMaterial({color});
  const amber=lamp(0xffbc4d),mint=lamp(0x52ffdb),pale=lamp(0xfff7d7);
  function crate(g){
   const o=group(g);
   box(o,0xd06824,0,0,0,4.4,2.5,2.8);
   for(const x of [-1.55,1.55])box(o,0x323e49,x,0,0,.28,2.65,2.94);
   for(const z of [-1.42,1.42])box(o,pale,0,0,z,1.45,.46,.04);
   box(o,pale,0,0,0,.46,2.58,2.92);
   return o
  }
  sites=operations.find('hook').route.slice(1,7).map(p=>{
   const o=group(root),drop=p.kind==='drop',light=drop?mint:amber;
   slab(o,0x192e40,[[-14,3,21],[14,3,21],[14,3,-14],[9,3,-21],[-9,3,-21],[-14,3,-14]],5);
   box(o,0xa74a30,0,.7,0,28.2,.86,28);
   box(o,0x445565,0,3.2,0,27.8,.35,29);
   for(const side of [-1,1]){
    box(o,light,side*13,3.5,0,.19,.1,28);
    for(const z of [-13,13]){
     cyl(o,0x243445,side*13,4,z,.36,2.2);
     cyl(o,light,side*13,5.3,z,.37,.43)
    }
   }
   box(o,0xced4ca,0,5.2,17,12,4,5);
   box(o,0x1b3343,0,6.1,17,12.2,1.1,5.2);
   box(o,0xec7338,0,7.4,17,13,.45,6);
   cyl(o,0x334350,0,9,17,.18,4);
   ball(o,light,0,11,17,.38);
   const ring=mesh(o,new T.TorusGeometry(10,.21,4,48),light,0,3.48,0);
   ring.rotation.x=PI/2;
   for(const a of [-1,1])box(o,pale,a*6,3.45,0,4,.08,.38);
   const cargo=crate(o);cargo.position.y=4.75;
   return {o,cargo,p,ring}
  });
  load=crate(root);wire=box(root,0xffcc69,0,0,0,.105,1,.105)
 }
 return (parent,m,p)=>{
  if(m.id!=='hook'){if(root)root.visible=false;return}
  if(!root)build(parent);
  root.visible=true;
  let dock;
  sites.forEach(({o,cargo,p:q,ring},i)=>{
   const pos=operations.marker(q),current=i+1===m.index;
   o.visible=current||Math.hypot(pos.x-s.x,pos.z-s.z)<260;
   if(!o.visible)return;
   o.position.set(pos.x,.18*Math.sin(s.time*1.23+i),pos.z);
   ring.visible=current&&!s.clean;
   cargo.visible=q.kind==='lift'?m.index<i+1||current&&m.progress===0:m.index>i+1;
   if(current)dock=vec(pos.x,o.position.y+4.75,pos.z)
  });
  const lift=p.kind==='lift';
  load.visible=wire.visible=m.attached||lift&&m.progress>0;
  if(!wire.visible)return;
  if(view===16)wire.visible=false;
  const start=vec(s.x,s.y-1.2,s.z);
  const dy=Math.sqrt(Math.max(0,144-m.sx*m.sx-m.sz*m.sz));
  const end=vec(s.x+m.sx,start.y-dy,s.z+m.sz);
  if(dock)end.lerp(dock,smooth(lift?1-m.progress:m.progress));
  load.position.copy(end);
  load.rotation.z=.42*Math.atan2(m.sx,dy);load.rotation.x=-.42*Math.atan2(m.sz,dy);
  end.y+=1.25;
  wire.position.copy(start).lerp(end,.5);wire.scale.y=start.distanceTo(end);
  wire.quaternion.setFromUnitVectors(vec(0,1,0),end.sub(start).normalize())
 }
})();
// Original low-poly traffic, allocated only for formation flights.
const formationScene=(()=>{
 let escort,tanker,hose,probe,drogue,ring;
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
 function transport(){
  tanker=group(scene);tanker.name='C-130 tanker';
  hull(tanker,skin,[[-15.5,.2,.025,.025],[-14.8,.26,1.21,1.22],[-13.05,.68,1.9,1.94],[-11,1,2.17,2.28],[5.3,1,2.17,2.28],[10,2.32,1.32,1.31],[15.6,3.15,.15,.19]]);
  ball(tanker,glass,0,1.91,-13.28,1.71,.59,1.27);
  fin(tanker,skin,[[3,4.2],[4.55,9.3],[10.67,13.12],[10.67,15.47],[3,15.08]],.18);
  markings(tanker,8.87,13.69,1.84);
  for(const sign of [-1,1]){
   slab(tanker,alloy,[[1,3.16,-4.8],[9,3.16,-4.8],[20.1,3.45,-2.5],[20.1,3.45,-.25],[1,3.16,.81]].map(([x,y,z])=>[sign*x,y,z]),.62);
   slab(tanker,skin,[[0,3.58,9],[8.1,3.58,12.4],[8.1,3.58,14.4],[0,3.58,14.25]].map(([x,y,z])=>[sign*x,y,z]),.34);
   ball(tanker,glow(sign>0?0x60ff90:0xff4837),sign*20,3.28,-1.3,.15);
   ball(tanker,skin,sign*2,-.25,1,.7,.87,4.9);
   for(let j=0;j<6;j++)ball(tanker,glass,sign*2.09,1.5,j*2.5-10,.09,.24,.24);
   for(const x of [5.4,10.7]){
    ball(tanker,skin,x*sign,2.28,-3.87,.98,1.01,3.46);
    ball(tanker,coal,x*sign,1.76,-6.76,.62,.34,.57);
    const hub=group(tanker,x*sign,2.5,-7.1);rotors.push(hub);
    ball(hub,belly,0,0,0,.33,.33,.67);
    for(let i=0;i<3;i++){
     const blade=group(hub);blade.rotation.z=i*PI/3;
     box(blade,coal,0,0,0,.27,4.7,.08);
     for(const end of [-1,1])box(blade,0xffc450,0,2.28*end,0,.28,.14,.09)
    }
   }
  }
  ball(tanker,belly,14,2.1,-.6,.51,.56,2.81);
  hose=group(scene);
  const curve=new T.CatmullRomCurve3([vec(),vec(0,-.92,8),vec(0,-1.27,15),vec(0,0,26)]);
  mesh(hose,new T.TubeGeometry(curve,28,.085,7,false),coal);
  drogue=group(scene);drogue.name='Refuel basket';
  mesh(drogue,new T.CylinderGeometry(1,.19,1.18,20,1,true),new T.MeshStandardMaterial({side:T.DoubleSide,color:0xcccaba,transparent:true,opacity:.44}),0,0,-.59).rotation.x=PI/2;
  for(let i=0;i<16;i++){
   const rib=group(drogue);rib.rotation.z=i*PI/8;
   box(rib,belly,0,.58,-.59,.035,1.45,.035).rotation.x=.965
  }
  ring=mesh(drogue,new T.TorusGeometry(1,.055,6,32),glow(0xffbc60));
  probe=group(scene);probe.name='M.E.T. probe';
  box(probe,alloy,1.12,0,.08,.77,.19,.27);
  cyl(probe,belly,1.45,0,-2.35,.093,4.7).rotation.x=PI/2;
  cyl(probe,coal,1.45,0,-4.52,.15,.34).rotation.x=PI/2
 }
 const fwd=vec(0,0,1),delta=vec();
 return m=>{
  const active=m?.id==='refuel'&&!m.done&&!s.crash&&!desk.home;
  const accompany=active||(s.formation&&!s.crash&&!desk.home&&!s.ground);
  if(accompany&&!escort)jet();
  if(escort)escort.visible=!!accompany;
  if(accompany){
   escort.quaternion.copy(s.orientation);
   escort.position.set(-16+.62*Math.cos(s.time*.4),4+.73*Math.sin(s.time*.9),-11+2*Math.sin(s.time*.25)).applyQuaternion(s.orientation).add(aircraft.position);
   escort.rotateZ(.066*Math.cos(s.time*.72))
  }
  if(active&&!tanker)transport();
  if(tanker)for(const p of [tanker,hose,probe,drogue])p.visible=active;
  if(!active)return;
  const b=operations.basketAt(m);
  tanker.position.set(-12.55,3658,8200-148*s.time-39.7);
  for(const rotor of rotors)rotor.rotation.z=25*s.time;
  drogue.position.set(b.x,b.y,b.z);
  if(m.link)drogue.position.set(s.x+1.45,s.y+2.55,s.z-9.7);
  ring.material.color.setHex(m.link?0x75ffb2:0xffba58);
  hose.position.copy(tanker.position).add(delta.set(14,2.1,1.8));
  delta.copy(drogue.position).sub(hose.position);delta.z-=1.18;
  hose.scale.z=delta.length()/26;hose.quaternion.setFromUnitVectors(fwd,delta.normalize());
  probe.position.set(s.x,s.y+2.55,s.z-5);
  probe.visible=m.extension>.01;probe.scale.set(m.extension,1,m.extension)
 }
})();
const missionScene=(()=>{
 let root,rings,wing,pulse,boat,buoy,cable,beacon,basket;
 const lamp=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,side:T.DoubleSide});
 function build(){
  root=group(scene);
  rings=[0,1].map(i=>{
   const node=group(root),glow=lamp(0x50f5ff,i?.29:.86);
   mesh(node,new T.TorusGeometry(1650,14,6,84),glow).scale.y=.5;
   mesh(node,new T.TorusGeometry(540,6,5,64),lamp(0xbff7de,i?.28:.72)).scale.y=.5;
   for(let j=0;j<8;j++){
    const a=j*PI/4,marker=box(node,glow,1650*Math.sin(a),825*Math.cos(a),0,30,144,24);
    marker.rotation.z=-Math.atan2(2*Math.sin(a),Math.cos(a))
   }
   return node
  });
  wing=group(root);
  const shell=lamp(0x252434),edge=lamp(0xff563d),core=lamp(0xffd090);
  for(let j=0;j<5;j++){
   const o=group(wing);
   mesh(o,new T.OctahedronGeometry(2),shell).scale.set(1,.7,1.25);
   const blade=mesh(o,new T.TorusGeometry(2.35,.15,5,6),edge);blade.scale.y=.74;
   ball(o,core,0,0,1.62,1,.65,.85);
   for(const a of [-1,1])box(o,edge,a*2.65,.06,0,2,.28,.72).rotation.z=a*.37
  }
  pulse=mesh(root,new T.TorusGeometry(1,.023,6,68),lamp(0x76faff,.9));
  boat=group(root);
  mesh(boat,new T.TorusGeometry(4.2,.79,7,10),lamp(0xff6928)).rotation.x=PI/2;
  cyl(boat,0x403331,0,0,0,4.15,.48,4,10);
  const vest=lamp(0xffbd4b);
  for(let i=-1;i<=1;i++){
   cyl(boat,vest,i*1.65,1,0,.54,1.45,.51,8);
   ball(boat,0x323942,i*1.65,1.96,0,.37,.41,.37)
  }
  buoy=group(root);
  cyl(buoy,0xe0a428,0,0,0,3.5,2.7,4.5,10);
  cyl(buoy,0xf4efe8,0,4,0,.6,6,1,8);
  cyl(buoy,lamp(0x76fff4),0,7,0,1.1,1.8,1.1,8);
  basket=group(root);
  box(basket,0x505961,0,-.45,0,3.8,.34,1.6);
  for(let j=-1;j<=1;j++){
   cyl(basket,vest,j*1.08,.03,0,.39,.93,.38,8);
   ball(basket,0x303841,j*1.08,.72,0,.31,.32,.31)
  }
  cable=box(root,0xd6cec1,0,0,0,.12,1,.12);
  beacon=group(root);
  cyl(beacon,lamp(0x78ffcf,.15),0,50,0,1.8,98,3,10);
  mesh(beacon,new T.TorusGeometry(1,.018,4,52),lamp(0x6dffdc,.8)).rotation.x=PI/2;
 }
 return ()=>{
  const m=s.sortie;
  formationScene(m);
  if(!m||m.id==='refuel'){if(root)root.visible=false;return}
  if(!root)build();
  root.visible=!m.done&&!s.crash&&!desk.home;
  if(!root.visible)return;
  const route=operations.def().route,p=operations.goal();
  freightScene(root,m,p);
  const air=p.kind==='gate',sea=p.kind==='winch'||p.kind==='scan';
  for(let i=0;i<2;i++){
   const r=rings[i],q=route[m.index+i];
   r.visible=!!q&&air&&!s.clean;
   if(r.visible){r.position.set(q.x,q.y,q.z);r.rotation.y=-q.course}
  }
  boat.visible=sea&&p.kind==='winch';buoy.visible=sea&&!boat.visible;
  basket.visible=false;beacon.visible=sea&&!s.clean;cable.visible=boat.visible&&m.progress>0;
  if(sea){
   const bob=.56+.33*Math.sin(s.time*1.35),o=boat.visible?boat:buoy;
   o.position.set(p.x,bob,p.z);o.rotation.z=.067*Math.sin(s.time*1.64);
   beacon.position.set(p.x,1,p.z);beacon.children[1].scale.setScalar(boat.visible?23:40);
   basket.visible=cable.visible&&m.progress>=.5;
   for(let i=2;i<boat.children.length;i++)boat.children[i].visible=!basket.visible;
   if(cable.visible){
    const t=1-Math.abs(m.progress*2-1),start=vec(s.x,s.y-1,s.z),end=start.clone().lerp(vec(p.x,1,p.z),t);
    basket.position.copy(end);
    if(view===16)cable.visible=false;
    cable.position.copy(start).lerp(end,.5);cable.scale.y=start.distanceTo(end);
    cable.quaternion.setFromUnitVectors(vec(0,1,0),end.sub(start).normalize())
   }
  }
  const w=operations.wave(),burst=s.time-m.lastBurst;
  wing.visible=m.id==='blackout'&&(w.visible||burst<.8);
  pulse.visible=m.id==='blackout'&&burst<.8;
  if(wing.visible){
   wing.position.set(s.x,s.y,s.z);wing.rotation.y=-s.heading;
   const radius=burst<.7?32+burst*165:22+w.left**2*2.6;
   wing.children.forEach((o,i)=>{
    const a=2*PI*i/5+s.time*.66;
    o.position.set(Math.cos(a)*radius*.47,Math.sin(a)*radius*.26+radius*.11,-radius);
    o.rotation.z=-a;o.scale.setScalar(burst<.8?Math.max(0,1-burst/.7):1)
   });
   if(pulse.visible){
    pulse.position.set(s.x,s.y,s.z).add(vec(0,0,-32-burst*36).applyQuaternion(wing.quaternion));
    pulse.rotation.copy(wing.rotation);pulse.scale.setScalar(2+burst*112);pulse.material.opacity=.93*(1-burst/.8)
   }
  }
 }
})();

// Briefing, live status and debrief use the same route and saved progress.
// [simulation time, east, south, altitude, speed, heading]. Replay owns no physics state.
const flightLog=(()=>{
 let panel=null,mission=null,clock=-1,playing=false,cursor=0,lastTick=0;
 function point(){return [s.time,Math.round(s.x),Math.round(s.z),Math.round(s.y),Math.round(s.v*10)/10,Math.round(s.heading*1000)/1000]}
 function sample(m){
  const track=m.trace;
  if(track.length&&s.time-track.at(-1)[0]+1e-6<(m.interval||2))return;
  if(track.length>=1200){
   m.trace=track.filter((_,i)=>i%2===0);m.interval=(m.interval||2)*2
  }
  m.trace.push(point())
 }
 function prepare(m){
  if(mission===m&&s.time===clock)return panel;
  mission=m;clock=s.time;cursor=clock;playing=false;
  const rows=m.trace.slice();
  if(!rows.length||rows.at(-1)[0]<clock)rows.push(point());
  const start=rows[0][0],span=Math.max(.001,clock-start),tx=t=>26+483*(t-start)/span;
  const lo=Math.min(...rows.map(p=>p[3])),hi=Math.max(...rows.map(p=>p[3]));
  const height=Math.max(10,hi-lo),ty=y=>438-50*(y-(lo+hi)/2)/height;
  panel={rows,start,span,tx,ty};return panel
 }
 function command(k){
  if(!panel)return;
  if(k==='log-play'){
   if(cursor>=clock)cursor=panel.start;
   playing=!playing;lastTick=performance.now()
  }else{
   playing=false;
   cursor=k==='log-end'?clock:panel.start+panel.span*clamp(Number(k.slice(9))/100)
  }
 }
 function render(m,xy,key){
  const {rows,start,tx,ty}=prepare(m);
  if(playing){
   const now=performance.now();cursor=Math.min(clock,cursor+(now-lastTick)*.03);lastTick=now;
   if(cursor>=clock)playing=false
  }
  const idx=rows.findIndex(p=>p[0]>=cursor);
  const b=rows[idx<0?rows.length-1:idx],a=idx>0?rows[idx-1]:b;
  const f=a===b?0:(cursor-a[0])/(b[0]-a[0]);
  const [t,x,z,alt,spd]=a.map((v,i)=>mix(v,b[i],f));
  const turn=b[5]-a[5],yaw=a[5]+f*Math.atan2(Math.sin(turn),Math.cos(turn));
  const pos=xy({x,z});
  const path=(fn,color,width)=>{
   c.beginPath();
   rows.forEach((p,i)=>{const [x,y]=fn(p);if(i)c.lineTo(x,y);else c.moveTo(x,y)});
   c.strokeStyle=color;c.lineWidth=width;c.stroke()
  };
  path(p=>xy({x:p[1],z:p[2]}),good,2.4);
  c.save();c.translate(...pos);c.rotate(yaw);
  circle(0,0,13,'#021018e8');airIcon(0,0,white,1.3);c.restore();
  line(23,329,512,329,line8);
  digits('FLIGHT RECORDER',25,353,16,good,'left');
  digits(stamp(t)+'   /   '+stamp(clock),510,353,16,lite,'right');
  digits('ALT   '+Math.round(alt)+' M',25,384,16,ice,'left');
  digits('SPEED   '+spd.toFixed(1)+' M/S',510,384,16,lite,'right');
  box2(25,403,485,70,'#07131b');
  for(const v of [409,438,467])line(25,v,510,v,line8);
  for(const v of m.splits)if(v>=start)line(tx(v),404,tx(v),472,'#d5efff45');
  path(p=>[tx(p[0]),ty(p[3])],ice,1.8);
  line(tx(t),401,tx(t),475,amber,2);circle(tx(t),ty(alt),4,amber);
  digits('CLICK ALTITUDE TRACE TO SEEK',25,493,13,dim,'left');
  digits('30×',510,493,14,dim,'right');
  for(let i=0;i<=100;i++)hit('desk:log-seek-'+i,23.58+4.83*i,400,4.84,76,'');
  key('desk:log-play',playing?'PAUSE REPLAY':'PLAY ROUTE',24,514,235,42,playing);
  key('desk:log-end','LATEST',272,514,238,42)
 }
 return {sample,prepare,command,render,get cursor(){return cursor},get playing(){return playing}}
})();
function routePlot(def,m,key){
 const route=def.route,col=def.color;
 const xs=route.map(p=>p.x),zs=route.map(p=>p.z);
 if(m)for(const p of flightLog.prepare(m).rows){xs.push(p[1]);zs.push(p[2])}
 const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
 const scale=Math.min(380/(maxX-minX),240/(maxZ-minZ));
 const xy=p=>[267+(p.x-(minX+maxX)/2)*scale,173+(p.z-(minZ+maxZ)/2)*scale];
 c.save();c.translate(634,61);
 bevelUI(0,0,535,577,'#051620ef','#5a828f',14);
 for(let i=0;i<13;i++)line(27+40*i,45,27+40*i,315,'#6d99aa23');
 for(let i=0;i<7;i++)line(27,53+40*i,507,53+40*i,'#6d99aa23');
 digits((m?'TRACK   /   ':'FLIGHT PLAN   /   ')+def.title.toUpperCase(),24,25,15,col,'left');
 digits(def.id==='refuel'?'MOVING':(def.distance/1000).toFixed(1)+' KM',510,25,16,lite,'right');
 for(let i=1;i<route.length;i++){
  const a=xy(route[i-1]),b=xy(route[i]);
  line(...a,...b,m?'#69838e':col,m?1.5:2)
 }
 route.forEach((p,i)=>{
  const [x,y]=xy(p),hot=m?.index===i&&!m.done;
  circle(x,y,hot?8:5,hot?col:ink8);
  arc(x,y,hot?12:4,i<m?.index?good:col,0,PI*2,1.6);
  if(i&&(i%6===0||def.id==='refuel'||def.id==='hook'||def.id==='signal'||i===route.length-1)){
   digits(p.kind==='deck'?'H4':operations.fmt(i),x+(x<267?-14:14),y,13,lite,x<267?'right':'left')
  }
 });
 if(m){flightLog.render(m,xy,key);c.restore();return}
 {
  const [x,y]=xy(route[0]);digits('START',x,y+21,13,col)
 }
 line(23,329,512,329,line8);
 digits('BRIEFING',25,354,17,col,'left');
 def.guide.forEach((t,i)=>{
  digits(operations.fmt(i+1),26,390+38*i,14,dim,'left');
  text(t,63,390+38*i,17,lite,'left',500)
 });
 line(24,526,511,526,line8);
 digits('F7   /   PAUSE + ROUTE',25,551,14,dim,'left');
 digits('AUTO CHECKPOINT',510,551,14,good,'right');
 c.restore()
}
function missionSelect(key,id){
 const def=operations.find(id)||operations.list[0];
 operations.list.forEach((p,i)=>{
  const k='desk:pick-'+p.id,active=p===def,y=220+67*i;
  bevelUI(0,y,594,61,active?'#142e3c':hovered===k?'#152733':'#07151ded',active?p.color:line8);
  box2(0,y+7,4,47,p.color);
  digits('0'+(i+1),23,y+20,17,p.color,'left');
  text(p.title,72,y+20,22,lite,'left',700);
  digits(p.type,72,y+44,14,p.color,'left');
  const slot=operations.saved(p.id),fast=operations.fastest(p.id);
  digits(slot?'SAVED  '+operations.fmt(slot.stats.index-1)+'/'+(p.route.length-1):p.duration+' MIN',567,y+20,17,slot?good:lite,'right');
  const pb=operations.best(p.id);
  digits(fast?stamp(fast.at(-1))+'  /  '+pb+' PTS':pb?'BEST   '+pb:(p.route.length-1)+' STAGES',567,y+44,14,dim,'right');
  hit(k,0,y,594,61,'')
 });
 text(def.brief,2,580,19,lite,'left',600);
 const slot=operations.saved(def.id);
 if(slot)key('desk:continue','CONTINUE    /    STAGE '+operations.fmt(slot.stats.index)+'    •    '+stamp(slot.air.time)+'    ›',0,602,594,46,true);
 else digits('ENTER   LAUNCH      /      FLIGHT   FREE FLIGHT',2,622,15,dim,'left');
 routePlot(def)
}
function sortieReport(key){
 const m=s.sortie,def=operations.def(),lost=!!s.crash,over=lost||m.done;
 const rows=[
  ['Flight time',stamp(s.time)],['Stages cleared',(m.index-1+(m.done?1:0))+' / '+(def.route.length-1)],
  ...(m.id==='refuel'?[['Fuel',Math.floor(s.fuel)+'%'],['Disconnects',m.breaks]]:m.id==='hook'?[['Cargo delivered',m.loads+' / 3'],['Precision transfers',m.precision+' / 6']]:m.id==='signal'?[['Crews rescued',m.rescued+' / 4'],['Touchdown',s.landings?s.touchSpeed.toFixed(2)+' M/S':'—']]:
     m.id==='blackout'?[['Waves blocked',m.blocked],['Shield cells',m.shield+' / 8']]:
     [['Precision passes',m.precision],['Longest speed streak',m.longest]]),
  ['Checkpoint restarts',m.retries+'   /   −'+100*m.retries],
  [m.done?'Completion bonus':'Next objective',m.done?'+'+m.bonus:operations.goal().name]
 ];
 digits(def.title.toUpperCase()+'   /   '+(lost?s.crash.toUpperCase():m.done?'DEBRIEF':def.type),0,over?190:248,19,lost?warningRed:def.color,'left');
 rows.forEach(([k,v],i)=>{
  const y=(over?241:293)+i*40;
  text(k,0,y,18,dim,'left',500);digits(String(v),590,y,18,lite,'right');line(0,y+18,590,y+18,line8)
 });
 const y=over?510:552;
 digits(m.record?'PERSONAL BEST':m.done?'FINAL SCORE':'SCORE SO FAR',0,y,16,def.color,'left');
 digits(String(m.score)+' PTS',590,y,26,lite,'right');
 if(m.done)digits(m.timeRecord?'NEW FASTEST TIME    '+stamp(s.time):'FASTEST    '+stamp(operations.fastest(m.id).at(-1)),0,550,16,good,'left');
 if(!m.done)key('desk:checkpoint','LAST CHECKPOINT',0,586,282,49,false,lost);
 key('desk:again','RESTART MISSION',m.done?0:300,586,m.done?594:294,49);
 if(m.done&&m.id==='refuel'){
  key('desk:egress','FREE FLIGHT   /   100%',300,586,294,49,false,true)
 }
 if(over)key('desk:board','MISSION SELECT',0,659,594,58,false,m.done&&m.id!=='refuel');
 routePlot(def,m,key)
}
function refuelHUD(m){
 const e=operations.errorAt(m),r=Math.hypot(e.x,e.y);
 const mode=m.index===4?'S   /   FALL BACK 70 M':m.index===1?(r>=20?'ARROWS   /   ALIGN DOT':'W   /   CLOSE THE GAP'):
  !m.probe?'SPACE   /   EXTEND PROBE':m.link?'TRANSFERRING':r>.96?'ARROWS   /   ALIGN DOT':Math.abs(e.z)>=1?(e.z>0?'W   /   CLOSER':'S   /   BACK'):'HOLD POSITION';
 const col=m.link||m.index===4?good:m.breaks&&m.index===3?amber:ice;
 c.save();c.scale(U,U);c.translate(24,perfVisible?103:65);
 bevelUI(0,0,336,262,'#03131de0',line8);
 digits('AIR BRIDGE   0'+m.index+'/04',16,21,17,col,'left');
 digits(stamp(s.time),320,21,15,lite,'right');
 line(16,40,320,40,line8);
 c.save();c.translate(86,117);
 for(const radius of [19,59])arc(0,0,radius,radius===19?good:line8,0,2*PI,1.5);
 line(-62,0,62,0,line8);line(0,-62,0,62,line8);
 const scale=Math.min(19,56/Math.max(.001,r));
 circle(e.x*scale,-e.y*scale,5.5,col);c.restore();
 digits('GAP',170,63,14,dim,'left');digits(e.z.toFixed(1)+' M',318,63,16,lite,'right');
 digits('X',170,91,14,dim,'left');digits((e.x>0?'← ':'→ ')+Math.abs(e.x).toFixed(1),318,91,16,lite,'right');
 digits('Y',170,119,14,dim,'left');digits((e.y>0?'↓ ':'↑ ')+Math.abs(e.y).toFixed(1),318,119,16,lite,'right');
 digits('FUEL',170,150,14,dim,'left');digits(Math.floor(s.fuel)+'%',318,150,17,col,'right');
 box2(170,165,148,5,line8);box2(170,165,1.48*s.fuel,5,col);
 digits(mode,168,205,17,col);
 digits('SHIFT   FINE    /    F8   CAMERA',168,238,14,dim);
 c.restore()
}
function sortieHUD(){
 const m=s.sortie,def=operations.def(),p=operations.destination();
 if(m.done||reading||inspection||(!s.cam&&view!==1))return;
 if(m.id==='refuel')return refuelHUD(m);
 const air=p.kind==='gate',col=def.color,delta=p.angle-s.heading;
 const turn=Math.atan2(Math.sin(delta),Math.cos(delta))/rad;
 const n=def.route.length-1;
 const y=(s.cam?56:64)+(perfVisible?36:0)+(stores.mode||stores.open?54:0)+(stores.flareWait?34:0);
 c.save();c.scale(U,U);
 const mid=W/U/2;
 c.save();c.translate(24,y);
 bevelUI(0,0,350,151,'#06131de6',line8);
 box2(0,12,3,126,col);
 digits(def.title.toUpperCase()+'   '+operations.fmt(m.index)+'/'+n,15,21,16,col,'left');
 digits(stamp(s.time),333,21,16,lite,'right');
 for(let i=0;i<n;i++)box2(15+i*320/n,39,320/n-2,3,i<m.index-1?good:i===m.index-1?col:'#3a5361');
 digits(p.name,15,64,19,lite,'left');
 digits(air?(p.d/1000).toFixed(1)+' KM':Math.round(p.d)+' M',333,64,18,lite,'right');
 if(air){
  const deltaY=p.y-s.y;
  const course=Math.abs(turn)<2?'ON COURSE':(turn<0?'← LEFT  ':'RIGHT →  ')+Math.round(Math.abs(turn))+'°';
  digits(course,15,96,17,Math.abs(turn)<2?good:ice,'left');
  digits(m.id==='stream'&&s.hold?'ALT '+Math.round(s.holdAlt)+' / '+p.y:Math.abs(deltaY)<180?'ALT OK':(deltaY>0?'↑ ':'↓ ')+Math.abs(Math.round(deltaY))+' M',333,96,15,Math.abs(deltaY)<180?dim:amber,'right');
  if(m.id==='blackout'){
   digits('GRID',15,130,14,dim,'left');
   for(let i=0;i<8;i++)box2(66+i*19,123,15,13,i>=m.shield?'#36444b':m.shield<=3?warningRed:good);
   digits(m.blocked+' SAVES',333,130,14,dim,'right')
  }else{
   digits(Math.round(s.v)+' / '+p.speed+' M/S',15,130,16,Math.abs(s.v-p.speed)<=15?good:amber,'left');
   digits('STREAK '+m.chain,333,130,14,dim,'right')
  }
 }else{
  const tabY=m.id==='hook'&&p.kind!=='deck'?196:155;
  bevelUI(188,tabY,162,26,'#06131de6',line8,4);
  digits(view===16?'F8   /   CHASE':'F8   /   DOWN CAM',269,tabY+13,13,lite);
  const dx=p.dx*Math.cos(s.heading)+p.dz*Math.sin(s.heading);
  const fwd=p.dx*Math.sin(s.heading)-p.dz*Math.cos(s.heading);
  const zone=operations.envelope(p,p.d),r=p.kind==='deck'?26:zone.r;
  const scale=29/Math.max(r*1.7,p.d);
  arc(49,110,31,line8);arc(49,110,r*scale,good);
  line(49,81,49,139,line8);line(19,110,79,110,line8);
  circle(49+scale*dx,110-scale*fwd,4.5,col);
  const hint=p.kind==='deck'?(p.d>26?'ARROWS  /  H4':s.gear<.98?'G  /  GEAR DOWN':s.y<40?'SHIFT + S  /  FINE':'S  /  DESCEND'):zone.hint;
  digits(hint,98,94,16,zone.ready?good:ice,'left');
  digits('ALT '+Math.round(s.y)+' / '+p.y+' M',98,123,15,lite,'left');
  digits(m.id==='hook'?m.loads+'/3':m.rescued+'/4',333,123,15,col,'right');
  if(m.id==='hook'&&p.kind!=='deck'){
   const sway=Math.hypot(m.sx,m.sz),alert=m.attached&&s.y<26;
   bevelUI(0,156,350,36,'#06131de6',line8);
   digits(alert?'W  /  LOAD LOW':m.attached?'SLING   '+sway.toFixed(1)+' M':'HOOK OPEN',15,174,14,alert?warningRed:sway>1.8?amber:good,'left');
   digits((m.attached?'LOWER  ':'LIFT  ')+Math.floor(100*m.progress)+'%',333,174,14,lite,'right');
   if(m.attached)circle(49+scale*(m.sx*Math.cos(s.heading)+m.sz*Math.sin(s.heading)),110+scale*(m.sz*Math.cos(s.heading)-m.sx*Math.sin(s.heading)),2.4,white)
  }
  box2(97,138,236,4,'#41535a');box2(97,138,m.progress*236,4,good)
 }
 c.restore();
 if(m.id==='blackout'){
  const w=operations.wave(),v=clamp(1-w.left/11);
  if(w.visible){
   const hot=w.ready&&s.time>=m.cooldown,tint=hot?good:amber;
   c.save();c.translate(mid,H/U*.693);
   bevelUI(-188,-26,376,59,'#04111bec',tint);
   digits(s.time<m.cooldown?'RECHARGING':hot?'SPACE   /   PULSE NOW':'DRONE WAVE   /   WAIT',-168,-3,17,tint,'left');
   digits(w.left.toFixed(1)+' S',167,-3,16,lite,'right');
   box2(-167,15,334,5,'#4e4945');box2(167-334*w.open/11,15,334*w.open/11,5,'#35795e');
   box2(-167+334*v,10,3,15,lite);c.restore()
  }
  if(s.time-m.flash<.65){
   c.globalAlpha=clamp(1-(s.time-m.flash)/.65);box2(0,0,W/U,H/U,'#ff352322');c.globalAlpha=1
  }
 }
 if(s.time<m.noteEnd){
  bevelUI(mid-201,165,402,36,'#03121eea',line8);
  digits(m.note,mid,184,15,col);
  if(m.delta!=null){
   const tint=m.delta<=0?good:amber;
   bevelUI(mid-140,204,280,32,'#03121eea',line8);
   digits('VS FASTEST    '+(m.delta>0?'+':'')+m.delta.toFixed(2)+' S',mid,221,15,tint)
  }
 }
 c.restore()
}

const desk=(()=>{
 let home=false,section='Missions',selection='refuel';
 const flights=[['rift','RED STRAIT','Canyon  /  Low pass'],['ember','EMBER ISLAND','Volcanic lake'],['runway','KÖRFEZ AIRPORT','Runway flyover'],['formation','F-16 FLIGHT','Wingman  /  Free flight'],['port','HARBOUR','Körfez  /  Offshore deck H4'],['isles','ISLANDS','South channel  /  Flyover'],['return','RETURN TO FORD','Fuel leak  /  Land & service'],['deck','CARRIER','Ford  /  Cold start'],['roof','ROOFTOP','Hover  /  Precision landing'],['road','HIGHWAY','Low flight  /  Cruise'],['bay','GULF','Coastline  /  Approach'],['snow','HIGHLANDS','Snow  /  Mountain flight'],['high','HIGH ALTITUDE','Cruise  /  10 600 m'],['river','VALLEY','River  /  Low flight']];
 const cats=['Missions','Flight','Interface','Environment','Controls'];
 function start(){
  const mode=new URLSearchParams(location.search).get('start');
  if(mode==='pulse'){home=true;pause=true;optics.command('arcade');return}
  if(operations.find(mode)){selection=mode;operations.start(mode);return}
  if(location.hash==='#test'||new URLSearchParams(location.search).has('start')){worldAtlasV5.start(s);return}
  home=true;pause=true;viewPreset(5);orbit=-2.18;distance=24;elev=.27
 }
 function handle(k){
  if(k==='egress'&&s.sortie?.done&&s.sortie.id==='refuel'){
   s.sortie=null;s.formation=true;keys={};pause=help=false;viewPreset(5);distance=30;
   s.power=s.thrust=.515;radio.syncPause();return
  }
  if(k==='arcade'){optics.command('arcade');return}
  if(k==='back'){home=false;section='Flight';pause=false;help=false;radio.syncPause();return}
  if(k.startsWith('log-')){flightLog.command(k);return}
  if(k==='continue'){operations.continueFlight(selection);return}
  if(k==='checkpoint'){operations.resume();return}
  if(k==='again'){selection=s.sortie.id;handle('launch');return}
  if(k==='board'){home=true;keys={};pause=true;help=false;section='Missions';selection=s.sortie?.id||'refuel';return}
  if(k==='Missions'&&!home){handle('board');return}
  if(home&&k==='Missions'&&!operations.find(selection))selection='refuel';
  if(home&&k==='Flight'&&operations.find(selection))selection='port';
  if(k==='retry'){selection='return';handle('launch');return}
  if(k.startsWith('pick-'))selection=k.slice(5);
  else if(k==='launch'){
   const wind=s.windOn;
   action('reset');
   if(operations.find(selection))operations.start(selection);else worldAtlasV5.start(s,selection);
   s.windOn=wind;
   if(selection==='roof'){viewPreset(1);s.pages=[1,0,5]}
   radio.syncPause()
  }else if(k==='home'){home=true;pause=true;help=false;section='Flight';if(operations.find(selection))selection='port'}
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
  text('c0detnr',64,20,30,lite,'left',800);text('Flight Systems',185,21,23,dim,'left',500);
  digits('V8.9',591,23,16,ice,'right');line(0,56,594,56,line8);
  const debrief=!home&&s.sortie&&(s.sortie.done||s.crash);
  const incident=s.crash&&!home;
  text(debrief?s.sortie.done?'Mission complete':'Mission failed':incident?'Flight ended':help?'Flight guide':home?current==='Missions'?'Mission select':'Flight select':s.recovery?.complete?'Flight complete':'Flight paused',0,113,54,lite,'left',700);
  function key(id,label,l,t,width,height,active=false,primary=false){
   const hot=hovered===id;
   bevelUI(l,t,width,height,hot?'#d9f8ff':primary?ice:active?'#204150':'#08181fdb',hot||primary?ice:active?'#6abec9':line8,7);
   digits(label,l+width/2,t+height/2+1,16,hot||primary?blackInk:active?ice:lite);hit(id,l,t,width,height,'')
  }
  if(debrief){
   sortieReport(key);
  }else if(incident){
   digits(s.crash.toUpperCase(),1,212,24,amber,'left');
   key(s.recovery?'desk:retry':'reset',s.recovery?'RETRY FLIGHT':'RETURN TO DECK',0,296,271,58,true,true);key('desk:home','FLIGHT SELECT',284,296,286,58)
  }else{
   if(!help)cats.forEach((name,i)=>key('desk:'+name,name==='Flight'?'FLIGHT':name.toUpperCase(),i*120,167,115,42,current===name));
   if(current==='Missions'){
    missionSelect(key,selection)
   }else if(current==='Flight'){
    if(home){
     flights.forEach(([id,name,desc],i)=>{
      const yy=220+Math.floor(i/2)*61,xx=(i%2)*300,k='desk:pick-'+id,active=id===selection;
      bevelUI(xx,yy,293,56,active?'#183743':hovered===k?'#132a39':'#07151ded',active?ice:line8,5);
      if(active)box2(xx,yy+7,3,42,ice);
      digits(name,xx+14,yy+17,16,active?ice:lite,'left');
      text(desc,xx+14,yy+39,14,dim,'left',500);hit(k,xx,yy,293,56,'')
     })
    }else if(s.sortie){
     sortieReport(key)
    }else{
     digits('M.E.T.   /   '+(s.ground?'GROUND':s.hover?holdMode():liftMode()),0,262,20,ice,'left');
     [['Flight time',Math.floor(s.time/60)+' MIN'],['Fuel remaining',pct(s.fuel/100)],['Vertical speed',s.vy.toFixed(1)+' M/S'],['Airframe',caution()||'NOMINAL'],['Landings',s.landings]].forEach(([l,v],i)=>{
      text(l,0,320+i*52,19,dim,'left');digits(String(v),590,320+i*52,19,lite,'right');line(0,344+i*52,590,344+i*52,line8)
     });
     key('desk:home','FLIGHT SELECT',0,576,289,46);key(s.recovery?'desk:retry':'reset',s.recovery?'RETRY FLIGHT':'RESET TO DECK',304,576,289,46)
    }
   }else if(current==='Controls'){
    const rows=[['K  /  9','Quick start  /  engine console'],['M  /  TAB','Mouse flight  /  hold to interact'],['RMB  /  MMB','Look around  /  focus panel'],['1 – 4  /  C','Cameras  /  cockpit or exterior'],['SHIFT + 2, 3, 4, 8','Landing, screens, utilities, pilot'],['W S  /  A D','Thrust or hover height  /  yaw'],['V  /  PG UP · DN','Vector preset  /  adjust 5°'],['H  /  SHIFT','Position hold  /  fine movement'],['ARROWS  /  MOUSE','Steer or translate in hover'],['G  /  [ ]  /  X','Gear  /  flaps  /  speed brake'],['P  /  SPACE  /  L','Park  /  brakes  /  altitude hold'],['O  /  B  /  E','Canopy  /  battery  /  engine'],['F  /  F2  /  F3','UI  /  performance  /  map'],['0  /  N  /  R','Radio  /  next ship  /  deck reset'],['F5  /  ENTER  /  F6','Systems  /  acknowledge  /  ground crew']];
    rows.forEach(([k,l],i)=>{digits(k,0,232+i*28,16,ice,'left');text(l,239,232+i*28,17,lite,'left',500)})
   }else{
    const setting=current==='Interface';
    const entries=setting?[
     ['instruments','Exterior HUD',skins[s.instruments]],['quality','Graphics',['LOW','MED','HIGH'][s.quality]],['fov','Field of view',s.fov+'°'],['sensitivity','Mouse gain',s.sensitivity.toFixed(1)],['hudSize','HUD scale',s.hudSize+'%'],['hudBright','HUD light',pct(s.hudBright)],['brightness','Screens',pct(s.brightness)],['volume','Master audio',pct(s.volume)]
    ]:[];
    entries.forEach(([k,l,v],i)=>{
     const yy=226+i*39;
     text(l,5,yy+17,18,lite,'left');digits(v,426,yy+17,17,ice);
     key('menu:'+k+':-1','−',262,yy,47,34);key('menu:'+k+':1','+',547,yy,47,34)
    });
    if(!setting){
     if((home&&selection==='return')||(!home&&s.recovery&&!s.recovery.complete))digits('RETURN TO FORD   /   LIMITED FUEL',0,605,16,amber,'left');
     digits('LIGHTING    /    '+cfg.dayDurationSeconds+' SEC CYCLE',0,260,16,ice,'left');
     ['AUTO','DAY','PINK','SUNSET','NIGHT'].forEach((m,i)=>key('desk:wx-'+m,m,120*i,287,112,45,weather.mode===m));
     key('desk:wx-RAIN','RAIN    '+(weather.rain?'ON':'OFF'),0,355,190,46,weather.rain)
    }
    const flags=setting?[['body','PILOT'],['motion','MOTION'],['speedFov','SPEED FOV'],['invert','INVERT Y'],['hudAuto','AUTO BRT'],['miniNav','MAP']]:[['windOn','WIND'],['freeFuel','FREE FUEL'],['guide','GUIDE'],['assist','ASSIST'],['labels','MARKERS'],['voices','VOICES']];
    flags.forEach(([k,l],i)=>{
     const x=201*(i%3),y=(setting?548:435)+Math.floor(i/3)*45;
     if(k==='freeFuel'&&(home?selection==='return':s.recovery&&!s.recovery.complete)){
      digits('FUEL  /  LIMITED',x+96,y+20,16,amber);return
     }
     key('menu:'+k,l+' '+(s[k]?'ON':'OFF'),x,y,192,40,s[k])
    })
   }
   key(help?'help':home?'desk:launch':'pause',help?'BACK':home?(operations.find(selection)?'START MISSION':'START FLIGHT')+'    /    '+(operations.find(selection)?.title||selection).toUpperCase()+'     ›':'RESUME FLIGHT     /     ESC',0,661,594,60,true,true)
  }
  if(home&&!s.sortie&&!help&&current==='Missions')key('desk:arcade','F9    /    EOTS     •     PULSE ARCADE',634,661,535,60);
  if(home&&(s.sortie||s.engine)&&!s.crash&&!s.sortie?.done&&!help)key('desk:back','ESC   /   BACK TO ACTIVE FLIGHT',0,728,594,39);
  c.restore()
 }
 return {render,start,handle,get home(){return home},set home(v){home=v}}
})();

function overlays(){
 c.save();c.scale(U,U);const w=W/U,h=H/U;
 const chip=(k,l,x,width,on=false)=>{
  box2(x,18,width,32,hovered===k?'#294052':smoke,2,on?cyan:rim);
  digits(l,x+width/2,35,14,on?mint:white);hit(k,x,18,width,32,'')
 };
 if(!pause&&!help&&!s.crash&&s.cam&&pointer.y<56*U&&pointer.x>W-367*U){
  chip('cam','C  COCKPIT',w-311,123);
  chip('help','F1',w-183,64);chip('pause','ESC',w-114,87)
 }
 if(!s.cam&&(!s.engine||s.ground||pointer.y<62*U)&&!pause&&!help){
  chip('mouse',inspection?'TAB  INSPECT':flyingMouse()?'M  FLIGHT':'M  COCKPIT',w-384,129,flyingMouse());
  chip('cam',s.cam?'C  INSIDE':'C  OUTSIDE',w-250,124);chip('help','?',w-121,43);chip('pause',pause?'▶':'Ⅱ',w-73,48)
 }
 if(flyingMouse()&&!pause&&!help&&!s.crash){let x=w/2,y=h*.45;arc(x,y,67,'#ffffff38');line(x,y,x+s.stickX*67,y+s.stickY*67,white,1.4);circle(x+s.stickX*67,y+s.stickY*67,5,cyan)}
 let [k,hint]=step(),toast=performance.now()<until;
 let y=h-58;
 if((toast||s.guide&&(view===1||s.cam||(view===2||view===9)&&!s.engine))&&(s.ground||toast||s.crash||!s.engine)&&!help&&!pause){
 bevelUI(w/2-374,y,748,46,ink8,line8);circle(w/2-351,y+23,4.5,s.engine?mint:amber);
 digits(s.crash?'RESET':s.quick?'AUTO START':!s.engine?'COLD START':s.rpm<.95?'STARTING':s.ground?'DECK':s.vtol?'VTOL':'FLIGHT',w/2-335,y+24,14,s.engine?mint:amber,'left');
 line(w/2-212,y+10,w/2-212,y+36,rim);
 text(toast?msg:hint,w/2-189,y+24,(toast?msg:hint).length>40?14:16,toast?cyan:white,'left');
 if(!s.engine&&!s.crash){box2(w/2+198,y+6,168,34,hovered==='quick'?'#335566':'#213b48',6,'#4d8796');text(s.quick?'AUTO  /  START':'K   QUICK START',w/2+282,y+24,15,cyan);hit('quick',w/2+198,y+6,168,34,'')}
 else if(!s.crash)digits(Math.round(s.fuel)+'%   /   '+heading()+'°',w/2+350,y+24,14,gray,'right');
 }
 if(help||pause||s.crash)desk.render(w,h);
 c.restore()
}
function draw(){
 c.clearRect(0,0,W,H);hits=[];
 if(optics.full&&!pause&&!help&&!s.crash){optics.overlay();return}
 if(!pause&&!help&&!s.crash)canopyDamage();
 if(!s.clean&&!pause&&!help&&!s.crash){
  if((!s.cam||s.instruments!==2)&&s.labels&&s.live&&s.boot>2.5&&!reading&&(s.cam||view===1&&actualY>-.16)){
   let t=hudDestination(),pos=vec(t.x,t.y,t.z).project(camera);
   let visible=pos.z<1&&pos.z>0&&Math.abs(pos.x)<.94&&pos.y>-.1&&pos.y<.78;
   if(t.d>180&&visible){
    c.save();c.translate((pos.x+1)*.5*W,(1-pos.y)*.5*H-25*U);c.scale(U,U);
    box2(-81,-22,162,27,'#081826c4',5,rim);
    digits(t.name+'  '+(t.d/1000).toFixed(1)+' KM',0,-8,14,white);
    poly([[-6,9],[6,9],[0,16]],amber);c.restore()
   }
  }
  if(view===16){
   c.save();c.scale(U,U);c.translate(W/(2*U),H/(2*U));
   arc(0,0,22,'#d7fff5b8',0,PI*2,1.7);
   for(const side of [-1,1]){
    line(0,side*28,0,side*51,lite,2);line(side*28,0,side*51,0,lite,2)
   }
   bevelUI(-200,264,400,40,ink8,line8);
   digits('F8   /   DOWN CAM     V/S  '+s.vy.toFixed(1)+' M/S',0,284,16,ice);
   c.restore()
  }else if(s.cam&&s.sortie?.id!=='refuel')flightOverlay();
  if(s.sortie)sortieHUD();else padCue();healthOverlay()
 }
 if(!s.clean||pause||help||s.crash)overlays();
 if(!audio&&s.cam&&s.engine&&window.AudioContext&&!s.clean&&!pause&&!help&&!s.crash){
  c.save();c.scale(U,U);const x=W/U/2;bevelUI(x-145,82,290,32);digits('CLICK FOR AUDIO   /   F1 HELP',x,99,15,ice);c.restore()
 }
 storesOverlay();
 if(!s.clean&&!pause&&!help&&!s.crash&&(reading||inspection||stickGuard&&flyingMouse())){
  const info=inspection?'TAB   RELEASE TO RETURN    •    MIDDLE CLICK   FOCUS':reading?'MIDDLE CLICK   RETURN':'CENTER MOUSE TO STEER';
  c.save();c.translate(W/2,38*U);c.scale(U,U);box2(-233,-17,466,34,smoke,3,rim);digits(info,0,1,14,cyan);c.restore()
 }
 let b=pointer.x>=0?pick(pointer.x,pointer.y):null;hovered=b?.k||'';
 if(!s.clean&&pointer.x>=0&&performance.now()<dialUntil&&!s.cam&&!help&&!pause){
  const dx=clamp(pointer.x,103*U,W-103*U),dy=clamp(pointer.y-47*U,28*U,H-24*U);
  box2(dx-98*U,dy-19*U,196*U,38*U,smoke,4,rim);digits(dialText,dx,dy,17*U,cyan)
 }
 ui.style.cursor=b?'pointer':flyingMouse()?'crosshair':drag?'grabbing':'default';
 if(!pause&&!help&&!s.clean&&b?.label&&!b.touch&&performance.now()>=dialUntil){
  const key=knobs[b.k],value=b.k==='vectorDial'?s.vectorGoal+'°':b.k==='flap'?['UP','1','2','FULL'][s.flap]:key==='lightMode'?lightModes[s.lightMode]:key==='range'?s.range+' KM':
   key?pct(s[key]):typeof s[b.k]==='boolean'?(s[b.k]?'ON':'OFF'):b.k==='timer'?elapsedText():'';
  const width=Math.max(266,Math.min(456,b.label.length*9+(value?107:40)));
  c.save();c.scale(U,U);
  const x=clamp(pointer.x/U,width/2+4,W/U-width/2-4),y=pointer.y/U<58?pointer.y/U+16:pointer.y/U-50;
  box2(x-width/2,y,width,36,smoke,3,rim);text(b.label,x-width/2+12,y+19,16,white,'left');
  if(value)digits(value,x+width/2-12,y+19,16,value==='OFF'?gray:mint,'right');c.restore()
 }
}
function pick(x,y){
 return hits.findLast(a=>x>=a.x&&x<=a.x+a.w&&y>=a.y&&y<=a.y+a.h)||(optics.full?null:pick3D(x,y))
}
