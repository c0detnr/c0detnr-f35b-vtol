// Load the offline mesh buffers. Sculta pivots are already in Three.js pilot space.
function loadVX35(){
 const labels=new T.TextureLoader().load('data:image/png;base64,'+vx35Model.labels);
 labels.flipY=false;labels.colorSpace=T.SRGBColorSpace;labels.anisotropy=4;
 const materials={
  Graphite:metal(0xffffff,.13,.61),Alloy:metal(0xffffff,.53,.39),
  Print:new T.MeshBasicMaterial({map:labels,transparent:true,depthWrite:false}),
  Glazing:new T.MeshStandardMaterial({transparent:true,opacity:.14,roughness:.22,depthWrite:false,side:T.DoubleSide}),
  Lights:new T.MeshBasicMaterial()
 };
 for(const m of Object.values(materials))m.vertexColors=true;
 function decode(text,Type){
  const bytes=atob(text),buffer=new Uint8Array(bytes.length);
  for(let i=0;i<bytes.length;i++)buffer[i]=bytes.charCodeAt(i);
  return new Type(buffer.buffer)
 }
 const nodes={},actions=[],areas=new Map();
 const tips=Object.fromEntries([...left,...right].map(([k,,title])=>[k,title]));
 Object.assign(tips,{mouse:'Flight stick / M',throttle:'Throttle / drag',guardFuel:'Refuel cover',guardMax:'Power cover',
  vectorDial:'Vector / drag',mapScale:'Map scale',panelLevel:'Panel illumination',volume:'Master volume',
  hudBright:'HUD brightness',ack:'Acknowledge',timer:'Chronometer',parkAuto:'Automatic brake',lampTest:'Lamp test'});
 const aliases={vol:'volume',illumination:'panelLevel',rd_list:'playlist',Guard_full:'guardMax',Guard_refuel:'guardFuel',Throttle:'throttle',Stick:'mouse'};
 // Both inclined panels face inward by 20 degrees and rise 32 degrees from the deck.
 const rampControls=new Set(['Handle_down','Handle_flap','Handle_airbrake','Dial_vol',
  'Switch_nav','Switch_strobe','Switch_landing','Switch_light','Switch_hud','Switch_display',
  'Switch_vent','Switch_demist','Switch_hudAuto','Switch_voices']);
 const rampAngle=32-90;
 // Recover panel-local axes so buttons travel into their own mounting surface.
 function axes(name,p){
  if(rampControls.has(name))return new T.Euler(rampAngle*rad,-Math.sign(p.x)*20*rad,0,'YXZ');
  if(name.startsWith('Grip_'))return new T.Euler(-.35,0,0);
  if(name.startsWith('Guard_')||p.y<-.75)return new T.Euler(-42*rad,0,0);
  if(p.y<-.63)return new T.Euler(-PI/2,0,0);
  if(Math.abs(p.x)>.46)return new T.Euler(-13*rad,-Math.sign(p.x)*20*rad,0,'YXZ');
  return new T.Euler(-14*rad,0,0)
 }
 for(const [name,[pos,parts]] of Object.entries(vx35Model.nodes)){
  const kind=name.split('_')[0],isGrip=kind==='Grip';
  const root=nodes[name]=group(isGrip?nodes.Stick:cabin,...pos);
  root.name=name;
  const motion=/^(Key|Switch|Dial|Guard|Handle|Grip)_/.test(name)&&!name.startsWith('Key_prop_');
  if(motion)root.rotation.copy(axes(name,root.position));
  const inverse=root.quaternion.clone().invert(),bounds=new T.Box3();
  for(const [surface,index,positions,normals,colors,uv] of parts){
   if(name==='HUD'&&surface==='Glazing')continue; // buildHud supplies the coated combiner.
   const g=new T.BufferGeometry();
   for(const [key,data] of Object.entries({position:positions,normal:normals,color:colors,uv})){
    if(data)g.setAttribute(key,new T.BufferAttribute(decode(data,Float32Array),key==='uv'?2:3))
   }
   g.setIndex(new T.BufferAttribute(decode(index,Uint16Array),1));
   g.applyQuaternion(inverse);g.computeBoundingBox();bounds.union(g.boundingBox);
   let m=materials[surface];
   if(surface==='Lights'&&name==='LeftRamp'){m=root.userData.gear=m.clone();m.vertexColors=false}
   const part=mesh(root,g,m);
   if(surface==='Print')part.renderOrder=2;
  }
  if(!motion&&!['Throttle','Stick'].includes(name))continue;
  const raw=name.slice(kind.length+1);
  const k=aliases[name]||aliases[raw]||raw.replace('rd_','rd:');
  const center=bounds.getCenter(vec()),size=bounds.getSize(vec());
  if(kind==='Guard'){center.y=-.043;size.y=.016}
  if(name==='Stick'){center.set(-.012,.09,-.035);size.set(.10,.16,.09)}
  if(name==='Throttle'){center.y=.156;size.y=.125}
  const target=pickSolid(root,k,tips[k]||k.replace(/([A-Z])/g,' $1').toUpperCase(),...center.toArray(),
   Math.max(.034,size.x),Math.max(.032,size.y),Math.max(.012,size.z));
  const lit=root.children.find(o=>o.material===materials.Graphite)||root.children.find(o=>o.material===materials.Alloy);
  if(lit)lit.material=lit.material.clone();
  actions.push({root,kind,k,target,lit,home:root.position.clone(),q:root.quaternion.clone()})
 }
 vx35Model.nodes=null;vx35Model.labels=null;
 const {Throttle:throttle,Stick:stick,Canopy:bow}=nodes;
 function area(name,x,y,z,angle,yaw,w,h,depth){
  const a=group(cabin,x,y,z);a.rotation.set(angle*rad,yaw*rad,0,'YXZ');
  inspectPanel(a,w,h,0,depth);areas.set(name,a);return a
 }
 const dash=area('dash',0,-.43,-.795,-14,0,.875,.415,.64);
 for(const side of [-1,1]){
  area('wing'+side,side*.592,-.395,-.874,-13,-side*20,.244,.38,.49);
  const ramp=side<0?nodes.LeftRamp:nodes.RightRamp;
  area('ramp'+side,...ramp.position.toArray(),rampAngle,-side*20,.265,.194,.4);
  if(side<0)area('deck-1',-.57,-.66,-.36,-88,0,.35,.64,.54);
  else area('deck1',.54,-.66,-.515,-81,-8,.35,.34,.48)
 }
 area('assist',0,-.866,-.585,-42,0,.27,.18,.32);
 area('gauges',0,-.725,-.711,-27,0,.59,.16,.46);
 for(const {root,kind,home,target} of actions){
  if(kind==='Grip')continue;
  const zone=rampControls.has(root.name)?'ramp'+Math.sign(home.x):
   home.y<-.75?'assist':home.y<-.63?'deck'+Math.sign(home.x):Math.abs(home.x)>.46?'wing'+Math.sign(home.x):'dash';
  if(!['Throttle','Stick'].includes(kind))Object.defineProperty(target.userData,"panel",{value:areas.get(zone)})
 }
 // Replace the model's sample radio text with live cabin status.
 const info=canvasTex(768,104,()=>{}),ink=info.image.getContext('2d');
 const strip=flat(nodes.RightShelf,new T.MeshBasicMaterial({map:info}),0,.013,-.526,.274,.043);
 strip.rotation.x=-PI/2;
 let lastInfo;
 const axis=vec(),turn=new T.Quaternion();
 function update(dt,test){
  const status=powered()?lightModes[s.lightMode]+'   /   '+elapsedText()+'   /   AUDIO '+(s.vol?pct(s.volume):'OFF'):'';
  if(status!==lastInfo){
   lastInfo=status;ink.fillStyle='#080f13';ink.fillRect(0,0,768,104);
   ink.fillStyle='#83eacb';ink.font='bold 38px monospace';ink.textAlign='center';
   ink.fillText(status,384,66,730);info.needsUpdate=true
  }
  throttle.position.z=-.095-.231*s.power;
  stick.rotation.set(.32*s.pitchInput,0,-.36*s.rollInput);
  nodes.Pedal_L.position.z=-.632+.047*s.yawInput;
  nodes.Pedal_R.position.z=-.632-.047*s.yawInput;
  const guide=s.guide&&!s.quick&&step()[0],now=performance.now();
  const gain=1-Math.exp(-dt*22);
  materials.Lights.color.setScalar(test||s.lampTime>s.time?1:s.live?.78:.045);
  const gear=test?'DN':s.live?gearState():'UP';
  nodes.LeftRamp.userData.gear.color.setHex(gear==='DN'?0x65e7b2:gear==='UP'?0x000000:0xffb139);
  for(const a of actions){
   const {root,kind,k,lit,q,home}=a;
   const pressed=k===lastPress&&now<pressEnd;
   const on=deckActive(k);
   if(lit)lit.material.emissive.setHex(hovered===k?0x226078:guide===k?0x894409:pressed?0x804414:s.live&&on?0x083526:0);
   if(kind==='Throttle'||kind==='Stick')continue;
   let angle=0,tilt=false,travel=0;
   if(kind==='Switch'){
    tilt=true;
    const reversed=['open','aux','strobe','landing','demist'].includes(k);
    angle=on===reversed?(reversed?-.73:.73):0
   }else if(kind==='Dial'){
    angle=k==='engine'?(s.engine?-.78:.38):k==='fuelOn'?(s.fuelOn?-1:.8):
     k==='mapScale'?2.3-Math.log2(s.range*2)*.76:2.3-4.6*(k==='lightMode'?s.lightMode/3:s[k])
   }else if(kind==='Guard'){tilt=true;angle=s[k]?-1.96:0}
   else if(kind==='Handle'){
    // Travel along the slot on the inclined face, including its lateral offset.
    if(k==='down'||k==='flap'){
     const distance=k==='down'?(s.down?0:.078):-.026*s.flap;
     root.position.copy(home).add(axis.set(0,distance,0).applyQuaternion(q))
    }
    if(k==='airbrake'){tilt=true;angle=s.airbrake?-.29:.1}
    if(k==='brake'){angle=s.brake?.3:0;root.position.y=home.y+(s.brake?.013:0)}
    if(k==='vectorDial')root.position.z=-.342+.258*s.vectorGoal/90
   }else travel=pressed?-.005:0;
   if(kind==='Key'||kind==='Grip')root.position.copy(home).add(axis.set(0,0,travel).applyQuaternion(q));
   if(kind==='Switch'||kind==='Dial'||kind==='Guard'||kind==='Handle'){
    turn.setFromAxisAngle(axis.set(tilt?1:0,0,tilt?0:1),angle).premultiply(q);
    root.quaternion.slerp(turn,drag===k?1:gain)
   }
  }
 }
 return {nodes,materials,dash,throttle,stick,bow,update}
}
