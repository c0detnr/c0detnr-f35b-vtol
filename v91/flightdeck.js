'use strict';
// All positions are in pilot space. The flight model is read-only here.
const lightModes=['OFF','WHITE','GREEN','RED'];
const deckColours=[0x000000,0xe1efff,0x78ffac,0xff4939];
const deckShortcuts={
 sysFuel:[2,3],sysElec:[2,4],sysLift:[2,5],sysEngine:[2,2],
 checklistPage:[0,6],radioPage:[2,8]
};
function deckAction(k){
 if(Object.hasOwn(deckShortcuts,k)){
  const [i,j]=deckShortcuts[k];action('page:'+i+':'+j);return true
 }
 switch(k){
  case 'homePanels':s.pages=[1,0,2];break;
  case 'guide':s.guide=!s.guide;say('START GUIDE  /  '+(s.guide?'ON':'OFF'));break;
  case 'timer':
   if(s.timerStart==null)s.timerStart=s.time;
   else{s.elapsed+=s.time-s.timerStart;s.timerStart=null}
   break;
  case 'zeroTimer':s.elapsed=0;if(s.timerStart!=null)s.timerStart=s.time;break;
  case 'zoomIn':adjust('range',-1);showDial('range');break;
  case 'zoomOut':adjust('range',1);showDial('range');break;
  case 'playlist':{
   const visible=s.pages[2]===8;
   action('page:2:8');if(visible||!radio.listing)radio.command('list');break
  }
  default:return false
 }
 return true
}
function deckActive(k){
 if(Object.hasOwn(deckShortcuts,k)){
  const [i,j]=deckShortcuts[k];return s.display&&s.avionics&&s.pages[i]===j
 }
 if(k==='timer')return s.timerStart!=null;
 if(k==='rd:play')return !radio.video.paused;
 if(k==='rd:mute')return radio.muted;
 if(k==='playlist')return s.pages[2]===8&&radio.listing;
 if(k==='rd:loop')return radio.video.loop;
 return s[k]===true
}
function elapsedText(){
 const t=Math.floor(s.elapsed+(s.timerStart==null?0:s.time-s.timerStart));
 return [Math.floor(t/60)%100,t%60].map(n=>String(n).padStart(2,'0')).join(':')
}
function buildMotor(board,base){
 plate(base,-.148,-.008,.203,.169,'DC POWER');
 for(let i=0;i<3;i++)addControl(board,base,left[1+i],-.148+(i-1)*.061,-.019,.014,.057,.087);
 plate(base,.105,-.008,.293,.169,'POWERPLANT',0x2c302d);
 addControl(board,base,left[5],.068,-.027,.014,.055,.075);
 addControl(board,base,left[7],.211,-.026,.014,.063,.075,true);
 for(const [x,k,txt] of [[.001,'fuelOn','FUEL'],[.137,'engine','START']]){
  const r=movingHandle(board,k,k==='fuelOn'?'Fuel feed':'Engine starter  /  E',x,-.027,.067,.077);
  label(base,txt,x,.028,.015,.065,.023);
  ring(base,rubber,x,-.027,.017,.032,.003);
  for(let i=-3;i<=3;i++)box(base,0xbcbdac,x+.035*Math.sin(i*.39),-.027+.035*Math.cos(i*.39),.019,.002,.006,.002).rotation.z=-i*.39;
  strut(r,cap,[0,0,-.007],[0,0,.016],.028,.025,18);
  bevel(r,k==='fuelOn'?graphite:0x973d2a,0,0,.021,.021,.053,.024,.004);
  box(r,0xe8dfcf,0,.015,.034,.004,.014,.002);finish(r,false)
 }
}

function buildSideDecks(){
 const decks=[],rotaries=[];
 const lighting=[
  ['lightMode','MODE','Panel colour'],['panelLevel','PANEL','Engraving brightness'],
  ['floodLevel','FLOOD','Cabin flood brightness'],['hudAuto','AUTO','Automatic HUD brightness'],
  ['voices','VOICE','Voice alerts'],['radioPage','RD','Radio display']
 ];
 const player=[
  ['rd:prev','PREV','Previous track'],['rd:play','PLAY','Play or pause'],['rd:next','NEXT','Next track'],
  ['rd:loop','LOOP','Loop track'],['playlist','LIST','Radio playlist'],['rd:mute','MUTE','Mute or unmute radio']
 ];
 const readout=canvasTex(768,64,()=>{});
 for(const side of [-1,1]){
  const board=group(cabin,side*.648,side<0?-.334:-.359,side<0?.087:.147),base=group(board);
  board.rotation.set(-.68,-side*PI/2,0,'YXZ');
  decks.push(board);inspectPanel(board,.526,.205,.014,.52);
  bevel(base,rubber,0,0,-.053,.55,.226,.112,.016);
  bevel(base,lipMetal,0,0,-.009,.534,.211,.024,.009);
  if(side<0)buildMotor(board,base);
  const rows=side<0?[]:[lighting,player];
  rows.forEach((items,j)=>{
   const y=.038-j*.093;
   bevel(base,instrument,0,y,.003,.523,.09,.011,.006);
   for(const sign of [-1,1]){
    bolt(base,.25*sign,y+.03,.011,.004);bolt(base,.25*sign,y-.031,.011,.004)
   }
   if(j){
    label(base,side<0?'GUIDANCE    /    CHRONO    /    MAP':'RD     /     MEDIA TRANSPORT',0,y+.031,.01,.289,.018,'#c4d7db','',72);
   }
   items.forEach((item,i)=>{
    const [k,l,tip]=item,x=(i-2.5)*.08;
    if(side>0&&!j&&i<3){
     label(base,l,x,y+.031,.011,.054,.018,'#d4e3e8','',70);
     for(let ix=0;ix<9;ix++){
      const a=2.30-ix*.575;
      box(base,ix%2?edge:alloy,x-.031*Math.sin(a),y-.009+.031*Math.cos(a),.011,.0016,.004,.001).rotation.z=a
     }
     rotaries.push({key:k,g:dial(board,x,y-.009,.012,.025,k,tip)});
    }else addControl(board,base,item,x,y-.009,.01,.07,j?.054:.063,!!j)
   })
  });
  const display=flat(base,new T.MeshBasicMaterial({map:readout}),0,.092,.013,.468,.022);
  const uv=display.geometry.attributes.uv;
  for(let j=0;j<uv.count;j++)uv.setY(j,(uv.getY(j)+(side<0?1:0))*.5);
  finish(base,false)
 }
 let previous='';
 function update(){
  for(const {key,g} of rotaries)g.rotation.z=2.30-4.6*(key==='lightMode'?s.lightMode/3:s[key]);
  const a=powered()?'ENGINE    /    ELECTRICAL                         '+elapsedText():'ENGINE    /    ELECTRICAL';
  const b='LIGHT MODE   '+lightModes[s.lightMode]+'     '+(s.live&&s.light?'BUS ON':'BUS OFF')+'      AUDIO';
  if(a+b===previous)return;
  previous=a+b;
  const ink=readout.image.getContext('2d');
  ink.fillStyle='#0a1117';ink.fillRect(0,0,768,64);
  ink.font='bold 24px monospace';ink.textAlign='center';ink.textBaseline='middle';
  ink.fillStyle=powered()?'#87edce':'#9aabb4';ink.fillText(a,384,16);
  ink.fillStyle=s.live&&s.light?['#8496a0','#eef9ff','#80ffb8','#ff8278'][s.lightMode]:'#9aabb4';
  ink.fillText(b,384,48);readout.needsUpdate=true
 }
 return {update,decks}
}

// The gauge scales are baked once. Only the physical pointers move per frame.
const instruments=[
 ['KNOTS',0,800,8,()=>knots()],
 ['FT × 1000',0,50,5,()=>feet()/1000],
 ['V/S M/S',-30,30,6,()=>s.vy],
 ['RPM %',0,100,5,()=>engineSpeed()*100],
 ['FUEL %',0,100,5,()=>s.fuel],
 ['LOAD G',-2,10,6,()=>s.load]
];
function buildStandby(){
 const faces=canvasTex(1152,768,ctx=>{
  instruments.forEach(([title,min,max,steps],i)=>{
   ctx.save();ctx.translate(192+384*(i%3),192+384*Math.floor(i/3));
   ctx.fillStyle='#0a1014';ctx.fillRect(-192,-192,384,384);
   ctx.font='bold 25px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
   const angle=t=>2.30+4.825*t;
   for(let j=0;j<=steps*5;j++){
    const t=j/(steps*5),a=angle(t),X=Math.cos(a),Y=Math.sin(a),major=j%5===0;
    ctx.strokeStyle=major?'#f5fbfc':'#98b0bb';ctx.lineWidth=major?5:2.8;
    ctx.beginPath();ctx.moveTo(X*166,Y*166);ctx.lineTo(X*(major?139:153),Y*(major?139:153));ctx.stroke();
    if(major){ctx.fillStyle='#f6fbfc';ctx.fillText(Math.round(min+(max-min)*t),111*X,111*Y)}
   }
   if(i>=3){
    const low=i===4;
    ctx.strokeStyle='#ffac54';ctx.lineWidth=7;ctx.beginPath();
    ctx.arc(0,0,177,angle(low?0:.85),angle(low?.12:1));ctx.stroke()
   }
   ctx.fillStyle='#cfebf1';ctx.font='bold 27px Arial';ctx.fillText(title,0,57,148);
   ctx.fillStyle='#506671';ctx.fillRect(-36,122,72,4);
   ctx.restore()
  })
 });
 const faceInk=new T.MeshBasicMaterial({map:faces});
 const glass=new T.MeshStandardMaterial({color:0xb9e3ef,transparent:true,opacity:.055,roughness:.16,metalness:.22,depthWrite:false});
 const needleInk=new T.MeshBasicMaterial({color:0xfff8d9}),needles=[];
 const fixed=group(cabin),gauges=[];
 for(const side of [-1,1]){
  const rack=group(fixed,side*.266,-.743,-.52);rack.rotation.x=-.74;
  bevel(rack,lipMetal,0,0,-.022,.27,.272,.065,.012);
  bevel(rack,instrument,0,0,.008,.266,.269,.019,.011);
  fasten(rack,.266,.269,.018);
  for(let j=0;j<3;j++){
   const id=j+(side<0?0:3),p=group(rack,side*(j===1?.063:-.063),j===2?-.064:.062,.018);
   strut(p,rubber,[0,0,0],[0,0,.012],.062,.061,48);
   ring(p,cap,0,0,.013,.056,.005,48);
   ring(p,boltColor,0,0,.014,.053,.001,48);
   const disc=mesh(p,new T.CircleGeometry(.053,64),faceInk,0,0,.013);
   const uv=disc.geometry.attributes.uv;
   for(let k=0;k<uv.count;k++)uv.setXY(k,(id%3+uv.getX(k))/3,(1-Math.floor(id/3)+uv.getY(k))/2);
   mesh(p,new T.CircleGeometry(.0525,48),glass,0,0,.019);
   const socket=group(cabin);p.updateWorldMatrix(true,false);
   socket.position.setFromMatrixPosition(p.matrixWorld);socket.rotation.x=rack.rotation.x;
   inspectPanel(socket,.119,.119,.02,.205);
   const n=group(socket,0,0,.016);needles.push(n);gauges.push(socket);
   face(n,needleInk,[[-.012,-.0022,0],[.044,-.00065,0],[.047,0,0],[.044,.00065,0],[-.012,.0022,0]],[0,1,2,0,2,3,0,3,4]);
   strut(p,titanium,[0,0,.013],[0,0,.018],.006,.005,20);
   strut(p,rubber,[0,0,.018],[0,0,.019],.003,.003,16)
  }
  const unit=group(cabin);rack.localToWorld(unit.position.set(side*.064,-.066,.02));unit.rotation.x=rack.rotation.x;
  const key=side<0?'volume':'hudBright';
  label(rack,side<0?'MASTER':'HUD BRT',side*.064,-.023,.02,.086,.024);
  for(let j=0;j<=10;j++){
   const a=2.3-j*.46;box(rack,alloy,side*.064-.034*Math.sin(a),-.071+.034*Math.cos(a),.021,.002,.006,.001).rotation.z=a
  }
  dials.push({g:dial(unit,0,-.005,.002,.027,key,side<0?'Master volume':'HUD luminance'),k:key});
  inspectPanel(unit,.107,.107,.022,.19);
 }
 finish(fixed,false);
 function update(dt,test,sweep){
  const gain=1-Math.exp(-dt*13);
  needles.forEach((n,i)=>{
   const [,lo,hi,,value]=instruments[i];
   const t=test||s.live&&s.boot>0&&s.boot<2.5?sweep:clamp((value()-lo)/(hi-lo));
   const goal=-2.30-t*4.825;
   n.rotation.z=n.userData.ready?mix(n.rotation.z,goal,gain):goal;n.userData.ready=true
  })
  faceInk.color.copy(stencil.color);needleInk.color.copy(stencil.color)
 }
 return {needles,gauges,update}
}

// A single backlit annunciator strip. No canvas uploads unless a lamp changes.
function buildAnnunciators(){
 const map=canvasTex(1536,80,()=>{});
 const pane=flat(chassis,new T.MeshBasicMaterial({map}),.039,.175,.022,.557,.033);
 pickSolid(dash,'warnAck','Master warning  /  acknowledge',-.167,.175,.023,.132,.032,.009);
 pickSolid(dash,'cautAck','Master caution  /  acknowledge',-.025,.175,.023,.136,.032,.009);
 const lamps=['MASTER WARN','MASTER CAUT','ENG','FUEL','GEAR','ELEC','CAB'];
 let last='';
 return (test,warning)=>{
  const power=powered(),alerts=evaluateAlerts();
  function indicator(level){
   const pending=alerts.some(a=>a.level===level&&!a.ack);
   if(pending&&s.time%1>.61)return 0;
   return alerts.some(a=>a.level===level)?level:0
  }
  const state=[
   indicator(2),indicator(1),
   !s.engine&&!s.ground||s.health.heat>.91?2:s.health.engine>.05?1:s.rpm>.97?3:s.engine?1:0,
   s.health.leak||s.fuel<=5?2:s.fuel<12?1:0,
   s.health.faults.has('GEAR UP')?2:s.health.gear>=.42?1:s.gear>.995?3:s.gear>.005?1:0,
   s.health.bus>=.45?2:s.charge<12?1:s.live?3:0,
   s.health.glass?1:s.canopy<.01?0:s.ground?1:2
  ];
  const code=power?test?'test':state.join(''):'off';
  if(last===code)return;
  last=code;
  const g=map.image.getContext('2d');
  g.fillStyle='#070a0c';g.fillRect(0,0,1536,80);
  g.textAlign='center';g.textBaseline='middle';g.font='bold 47px Arial';
  lamps.forEach((txt,i)=>{
   const x=i<2?i*388:776+152*(i-2),w=i<2?388:152;
   const lit=power?(test?[2,1,1,3,3,1,3][i]:state[i]):0;
   g.fillStyle=['#172329','#ffb139','#ff5140','#70e5b0'][lit];
   g.fillRect(x+5,5,w-10,70);
   g.fillStyle=lit?'#0b1319':'#93a4aa';g.fillText(txt,x+w/2,42,w-28)
  });
  map.needsUpdate=true
 }
}
function buildLighting(){
 const spill=add(cabin,new T.PointLight(0x63caff,0,1.02),0,-.36,-.47);
 const white=new T.Color(0xffffff),tint=new T.Color();
 return ()=>{
  const night=weather.dark,lit=s.live&&s.light&&s.lightMode!==0;
  cabinFill.intensity=1.3-1.14*night;
  tint.setHex(deckColours[s.lightMode]);
  flood.color.copy(tint);
  flood.intensity=lit?s.floodLevel*(.39+.22*night):0;
  spill.intensity=s.live&&s.avionics&&s.display&&s.boot>0?s.brightness*.086*clamp(s.boot/2)*(.16+.84*night):0;
  const ambient=.85-.76*night;
  stencil.color.copy(white).multiplyScalar(ambient);
  if(lit)stencil.color.lerp(tint,.88).multiplyScalar(.38+1.19*s.panelLevel);
 }
}
