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

 const gauges=[],rack=group(cabin,0,-.725,-.711);
 rack.rotation.x=-27*rad;
 for(const [id,x] of [-.202,-.071,.071,.202].entries()){
   const p=group(rack,x,Math.abs(x)<.1?.01:.024,.012);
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
 const pane=flat(dash,new T.MeshBasicMaterial({map}),.024,.174,.013,.532,.028);
 pickSolid(dash,'warnAck','Master warning  /  acknowledge',-.174,.174,.016,.132,.032,.009);
 pickSolid(dash,'cautAck','Master caution  /  acknowledge',-.041,.174,.016,.132,.032,.009);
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
   s.health.faults.has('GEAR UP')?2:s.health.gear>=.42?1:gearState()==='DN'?3:gearState()==='UP'?0:1,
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
