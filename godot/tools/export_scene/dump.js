// Runs inside the game page: export.mjs evaluates this function, so every top-level const of the game is in scope.
// cockpit: write only the cockpit and keep the rest of the manifest that is already there.
async (shots,cockpit)=>{
 frame=()=>{}; // No more simulation steps while the scene is read. One frame may already be queued.
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
 const cockpitFiles=/^(shots\/|models\/(cockpit\.glb|manifest\.json)$|textures\/(labels|gauge_faces|hud_sheen|hud_numerals)\.png$)/;
 const put=async(path,body)=>{if(cockpit&&!cockpitFiles.test(path))return;const r=await fetch('/out/'+path,{method:'PUT',body});if(!r.ok)throw Error('Upload failed: '+path)};
 const num=v=>+v.toFixed(7),nums=a=>Array.from(a,num),hex=c=>'#'+c.getHexString();
 const clean=t=>String(t).replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'');
 const reg=new Map(),used=new Set(),skip=new Set();
 const free=n=>{let t=n,i=2;while(used.has(t))t=n+'_'+i++;used.add(t);return t};
 // reg: every object that becomes a node of its own, with its JS origin and the numbers of its animation.
 const name=(o,n,js,info={})=>{
  if(!o?.isObject3D)throw Error('No object for '+n);
  if(reg.has(o)){Object.assign(reg.get(o),info);reg.get(o).js+=' | '+js;return reg.get(o).name}
  const t=free(clean(n));reg.set(o,{name:t,js,...info});return t
 };
 const id=o=>{if(!reg.has(o))throw Error('Unnamed object '+(o.name||o.type));return reg.get(o).name};
 // Absolute assignments of the animation code: [property, expression, value at 0 or false, value at 1 or true].
 const dof=(...a)=>({dof:a.map(([prop,expr,from,to])=>({prop,expr,...(from===undefined?{}:{from,to})}))});

 // ---------------------------------------------------------------- objects that only closures can reach
 s.formation=true;s.ground=false;s.cam=true;formationScene();
 const escort=scene.children.find(o=>o.name==='Turkish F-16');
 const rig=aircraft.children.find(o=>o.name==='c0detnr • observation glass'),lens=rig.children.find(o=>o.isGroup);
 const jet=nozzle.children.find(o=>o.isGroup),jetLayers=jet.children.filter(o=>o.material.isShaderMaterial);
 const jetFlare=jet.children.find(o=>!jetLayers.includes(o));
 const water=bow.children.find(o=>o.name==='Canopy water');
 const tubes=aircraft.children.filter(o=>o.isGroup&&o.children[0]?.material===burnished&&o.children[1]?.material===chrome);
 const [fixedStores]=stores.model.root.children;

 // ---------------------------------------------------------------- names
 name(aircraft,'aircraft','aircraft');
 const part={Hull:'body',Wings:'fixedWings',Canopy:'lid',Hatch:'hatch',Fan:'fan',Socket:'knuckle',Nozzle:'nozzle'};
 const info={
  Canopy:dof(['rotation.x','-s.canopy*.894',0,-.894]),Hatch:dof(['rotation.x','s.door*1.12',0,1.12]),
  Nozzle:dof(['rotation.x','s.vector*PI/2',0,PI/2]),Socket:dof(['rotation.x','s.vector*PI/2*.49',0,PI/2*.49]),
  Fan:dof(['rotation.y','+= s.fan*dt*44'],['visible','s.cam&&s.door>.001'])
 };
 for(const i of [0,1]){
  info['Flap'+i]=dof(['rotation.x',`.34*s.flaps*${i?'(1-.85*s.health.flap)':'1'}${i?'-':'+'}s.rollInput*.289`,0,.34]);
  info['Stab'+i]=dof(['rotation.x',`-s.pitchInput*.279${i?'+':'-'}s.rollInput*.126`]);
  info['Rudder'+i]=dof(['rotation.y','s.yawInput*.332',0,.332]);
  info['Brake'+i]=dof(['rotation.x','-s.spoiler*.93',0,-.93])
 }
 undercarriage.forEach((g,i)=>{
  name(g.o,'gear'+i,`undercarriage[${i}].o`,dof(['position.y','-.65+s.compression+.28*(1-extension)',-.37,-.65],...i?[]:[['rotation.y','-s.yawInput*.37*extension',0,-.37]],['visible','s.cam&&opening>.001']));
  info['Leg'+i]=dof(['rotation.x',(i?'':'-')+'(1-extension)*PI/2',(i?1:-1)*PI/2,0]);
  info['Tyre'+i]={radius:g.r,...dof(['rotation.x','-= s.wheelSpeed/radius*dt'])};
  g.doors.forEach((d,k)=>info['Door'+i+'LR'[k]]=dof(['rotation.z',(k?'':'-')+'opening*1.42',0,(k?1:-1)*1.42]))
 });
 const alias={Leg:'arm',Tyre:'wheel'};
 for(const [k,o] of Object.entries(airParts)){
  const m=k.match(/^(Leg|Tyre|Door|Flap|Rudder|Stab|Brake)(\d)([LR]?)$/);
  const js=part[k]??(!m?k:alias[m[1]]?`undercarriage[${m[2]}].${alias[m[1]]}`:m[1]==='Door'?`undercarriage[${m[2]}].doors[${m[3]==='R'?1:0}]`:
   {Flap:'ailerons',Rudder:'rudders',Stab:'stabilizers',Brake:'spoilers'}[m[1]]+`[${m[2]}]`);
  name(o,k,js,info[k])
 }
 name(cabinDetail,'CabinDetail','cabinDetail');name(landingLamp,'landingLamp','landingLamp');
 flashes.forEach((o,i)=>name(o,'flash'+i,`flashes[${i}]`));navLights.forEach((o,i)=>name(o,'navLight'+i,`navLights[${i}]`));
 if(tubes.length!==2)throw Error('Lift fan door struts not found');
 tubes.forEach((o,i)=>{
  name(o,'HatchStrut'+i,`lifts[${i}] tube`,{pin:[i?.5:-.5,-.09,-.85],...dof(['quaternion','setFromUnitVectors(+Y, end) with end = pin*hatch - base'])});
  name(o.children[1],'HatchStrut'+i+'_rod',`lifts[${i}] rod`,dof(['scale.y','(len-.1)/.52'],['position.y','(len+.1)/2']))
 });
 name(rig,'eoRig','optics rig',dof(['visible','s.cam']));name(lens,'eoLens','optics lens',dof(['quaternion','inverse(s.orientation)*cameraEO.quaternion']));
 name(vapour.cone,'vapourCone','vapour.cone');
 name(jet,'jet','updateEffects jet');jetLayers.forEach((o,i)=>name(o,'jetLayer'+i,`updateEffects layers[${i}]`,{layer:i}));name(jetFlare,'jetFlare','updateEffects flare');
 skip.add(stores.model.root);

 name(stores.model.root,'stores','stores.model.root');name(fixedStores,'fixed','buildStores fixed');
 name(stores.model.carriage,'carriage','stores.model.carriage',dof(['position.y','-.48*smooth(clamp((open-.61)/.39))',0,-.48],['visible','open>0']));
 name(stores.model.shutter,'shutter','stores.model.shutter',dof(['rotation.x','-1.75*smooth(cover)',0,-1.75]));
 stores.model.doors.forEach((o,i)=>name(o,'door'+i,`stores.model.doors[${i}]`,dof(['rotation.z','sign(position.x)*smooth(open)*1.61',0,(i?1:-1)*1.61])));

 name(ford.root,'ford','ford.root');
 for(const [k,o] of Object.entries(ford.parts))if(k!=='Jet')name(o,k,'ford.parts.'+k);
 name(ford.jets,'jets','ford.jets');
 name(escort,'escort','formationScene escort');

 // ---- VX35. Nodes keep the names of model/VX35/VX35.glb, except the canopy: the aircraft has a Canopy too.
 // Motion of a control, in the axes of its own node at rest: turn.x is an angle about its x axis, slide.y a travel along its y axis.
 const motion=({kind,k,node})=>{
  const onOff=(prop,off,on,expr='s.'+k)=>dof([prop,expr,off,on]);
  switch(kind){
   case 'Key':case 'Grip':return onOff('slide.z',0,-.005,'pressed');
   case 'Switch':return ['open','aux','strobe','landing','demist'].includes(k)?onOff('turn.x',0,-.73):onOff('turn.x',.73,0);
   case 'Guard':return onOff('turn.x',0,-1.96);
   case 'Dial':return k==='engine'?onOff('turn.z',.38,-.78):k==='fuelOn'?onOff('turn.z',.8,-1):
    dof(['turn.z',k==='mapScale'?'2.3-log2(s.range*2)*.76':k==='lightMode'?'2.3-4.6*s.lightMode/3':'2.3-4.6*s.'+k,2.3,-2.3]);
   case 'Throttle':return dof(['position.z','-.095-.231*s.power',-.095,-.326]);
   case 'Stick':return dof(['rotation.x','.32*s.pitchInput',0,.32],['rotation.z','-.36*s.rollInput',0,-.36]);
  }
  return {Handle_down:dof(['slide.y','s.down',.078,0]),Handle_flap:dof(['slide.y','-.026*s.flap',0,-.078]),Handle_airbrake:onOff('turn.x',.1,-.29),
   Handle_brake:dof(['turn.z','s.brake',0,.3],['position.y','s.brake',-.662,-.649]),
   Handle_vectorDial:dof(['position.z','-.342+.258*s.vectorGoal/90',-.342,-.084])}[node.name]
 };
 const picks=o=>o.children.find(c=>c.userData.k),parts35=[];
 for(const [k,o] of Object.entries(vx35.nodes)){
  const pick=picks(o),kind=k.split('_')[0];
  o.traverse(c=>{if(c.material===vx35.materials.Print)c.renderOrder=0}); // Transparent, so it is drawn after the solid parts anyway.
  if(!pick){name(o,o===bow?'bow':k,'vx35.nodes.'+k);continue}
  const row={kind,k:pick.userData.k,node:o};parts35.push({...row,pick});
  if(!motion(row))throw Error('No travel for '+k);
  name(o,k,'vx35.nodes.'+k,{kind,k:row.k,...motion(row)})
 }
 Object.assign(reg.get(bow),dof(['rotation.x','-.993*s.canopy',0,-.993]));
 const pedals=[vx35.nodes.Pedal_L,vx35.nodes.Pedal_R];
 pedals.forEach((o,i)=>Object.assign(reg.get(o),dof(['position.z',`-.632${i?'-':'+'}.047*s.yawInput`])));
 const hudMount=sym.parent;
 Object.assign(reg.get(hudGlass),dof(['scale','hudSize/100 on all axes'],['position.y','-.017+.143*cos(9 deg)*(scale-1)'],['position.z','-1.03-.143*sin(9 deg)*(scale-1)']));
 name(hudMount,'hudMount','buildHud mount');name(hudMount.children.find(o=>o!==sym),'hudPane','buildHud glass');
 name(sym,'hudImage','sym',dof(['visible','s.live&&s.boot>2.52&&s.hud']));name(water,'canopyWater','updateEffects glass');
 name(screenPlane,'screenPlane','screenPlane');screenPlane.children.forEach((o,i)=>name(o,'opticsPane'+i,`optics panes[${i}]`));
 [...inspectionAreas.keys()].filter(o=>!o.isMesh).slice(0,9).forEach((o,i)=>name(o,['dash','wingL','rampL','deckL','wingR','rampR','deckR','assistPanel','gaugePanel'][i],'loadVX35 area'));
 if(reg.get(dash).name!=='dash')throw Error('The inspection areas changed order');
 name(cabin.children.find(o=>o.isGroup&&o.children[0]?.children.some(c=>c.material?.map?.image.width===1152)),'gaugeRack','buildStandby rack');
 gauges.forEach((o,i)=>name(o,'gauge'+i,`gauges[${i}]`,{title:instruments[i][0],min:instruments[i][1],max:instruments[i][2]}));
 needles.forEach((o,i)=>name(o,'needle'+i,`needles[${i}]`,{title:instruments[i][0],min:instruments[i][1],max:instruments[i][2],...dof(['rotation.z','-2.30-t*4.825',-2.3,-7.125])}));
 const size=o=>nums(o.scale.toArray());
 clickable.forEach((o,i)=>{if(o!==screenPlane)name(o,'pick_'+o.userData.k,`clickable[${i}]`,{k:o.userData.k,label:o.userData.label,size:size(o),pick:true});else Object.assign(reg.get(o),{size:[.773,.284,0]})});
 [...inspectionAreas].forEach(([o,v],i)=>{
  if(o.isMesh)name(o,'area_'+(reg.get(o.parent)?.name??i),`inspectionAreas key ${i}`,{size:size(o),pick:true,inspect:v});
  else if(reg.has(o))reg.get(o).inspect=v;else name(o,'panel'+i,`inspectionAreas key ${i}`,{inspect:v})
 });
 const crew=crewRig.rig;name(crew,'crew','crewRig.rig',dof(['visible','s.body']));name(crew.children[0],'crew_chest','crewRig chest');
 crewRig.limbs.forEach((a,i)=>{
  const side=i?'R':'L';
  for(const k of ['upper','sleeve','hand','thigh','shin','boot'])name(a[k],`crew_${side}_${k}`,`crewRig.limbs[${i}].${k}`);
  Object.assign(reg.get(a.upper),{limb:{side:a.side,x:num(a.x),hip:nums(a.hip.toArray()),shoulder:[.236*a.side,.193,0],segment:.355,reach:.704}});
  a.fingers.forEach((f,j)=>{name(f.f,`crew_${side}_finger${j}`,`crewRig.limbs[${i}].fingers[${j}].f`);name(f.tip,`crew_${side}_tip${j}`,`crewRig.limbs[${i}].fingers[${j}].tip`)})
 });

 // ---------------------------------------------------------------- probe: everything the game moves must have a name
 const rest=()=>{
  s=fresh();Object.assign(s,{canopy:0,open:false,compression:0,hudSize:100,cam:true,quality:2});
  keys={};hovered='';lastPress='';pressEnd=0;drag='';fan.rotation.y=0;burn=0;
  for(const g of undercarriage)g.wheel.rotation.x=0;
  for(const a of crewRig.limbs)Object.assign(a,{owner:null,object:null,kind:'',start:-1,k:''});
  for(const n of needles)n.userData.ready=false;
  weather.begin('DAY');stores.reset();optics.reset();camera.position.set(0,30,60);
  head.position.set(0,0,0);head.rotation.set(-.259,0,0,'YXZ');head.updateMatrixWorld();
  updateAirframe(s,0);lens.quaternion.identity();updateEffects(0);vapour.update();ford.update();
  for(let i=0;i<40;i++)updateCabin(1);
 };
 const roots=[aircraft,cabin,ford.root,stores.model.root];
 const snap=()=>{const m=new Map();for(const r of roots)r.traverse(o=>{if(!o.isLight){o.updateMatrix();m.set(o,[...o.matrix.elements.map(v=>v.toFixed(5)),o.visible,o.material?.uuid].join())}});return m};
 rest();
 // rand is seeded, so every run is the same.
 const before=snap(),moved=new Set(),dice=rand;
 for(let i=0;i<200;i++){
  for(const {k} of parts35)if(typeof s[k]==='boolean')s[k]=dice()<.5;
  Object.assign(s,{body:dice()<.8,time:s.time+1,canopy:dice(),gear:dice(),vector:dice(),vectorGoal:dice()*90,door:dice(),compression:dice()*.2,wheelSpeed:50*dice(),flaps:dice(),
   rollInput:dice()*2-1,pitchInput:dice()*2-1,yawInput:dice()*2-1,spoiler:dice(),fan:dice(),thrust:1,power:1,rpm:1,engine:dice()<.7,live:dice()<.8,bat:true,charge:50,avionics:true,boot:3,
   strobe:true,nav:dice()<.5,landing:dice()<.5,open:dice()<.5,down:dice()<.5,flap:Math.floor(dice()*4),brake:dice()<.5,airbrake:dice()<.5,fuelOn:dice()<.5,lampTime:dice()<.5?1e9:0,test:dice()<.2?1e9:0,
   guardFuel:dice()<.5,guardMax:dice()<.5,hudSize:60+dice()*100,panelLevel:dice(),floodLevel:dice(),brightness:dice(),volume:dice(),hudBright:dice(),lightMode:Math.floor(dice()*4),range:2**Math.floor(dice()*5),
   v:200,sonicAt:dice()<.5?s.time:-9,bus:dice()<.5,aux:dice()<.5,quality:Math.floor(dice()*3)});
  hovered=parts35[i%parts35.length].k;lastPress=parts35[(i+9)%parts35.length].k;pressEnd=performance.now()+1e4;stores.select(1+i%6);s.pages=[1,0,11];
  weather.begin('DAY',12,i%2===0);s.cam=true;stores.activate();updateAirframe(s,.1);optics.update(.1);updateEffects(.1);stores.update();vapour.update();camera.position.set(i%2*9000,30,0);ford.update();
  for(const [o,v] of snap())if(before.get(o)!==v)moved.add(o);
  s.cam=false;updateCabin(.1);for(const [o,v] of snap())if(before.get(o)!==v)moved.add(o);
  const c=parts35[(i*7+3)%parts35.length].k;crewRig.reach(c);s.time+=.1;
  screenPlane.children.forEach((o,j)=>o.visible=!!(i%2));updateEffects(.1);updateCabin(.1);
  for(const [o,v] of snap())if(before.get(o)!==v)moved.add(o)
 }
 for(const o of moved)if(!reg.has(o))throw Error(`Animated but unnamed: ${o.name||o.type} in ${reg.get(o.parent)?.name??o.parent?.name}`);
 screenPlane.children.forEach(o=>o.visible=false);
 // The written motion must explain every pose: take it out again and the same resting place has to remain.
 const homes=new Map(),unit=a=>vec(+(a==='x'),+(a==='y'),+(a==='z'));
 for(let i=0;i<40;i++){
  for(const {k} of parts35)if(typeof s[k]==='boolean')s[k]=dice()<.5;
  Object.assign(s,{time:s.time+9,canopy:dice(),vectorGoal:dice()*90,rollInput:dice()*2-1,pitchInput:dice()*2-1,yawInput:dice()*2-1,power:dice(),flap:Math.floor(dice()*4),engine:dice()<.5,
   panelLevel:dice(),floodLevel:dice(),brightness:dice(),volume:dice(),hudBright:dice(),lightMode:Math.floor(dice()*4),range:2**Math.floor(dice()*5)});
  lastPress=parts35[Math.floor(dice()*parts35.length)].k;pressEnd=performance.now()+1e4;updateCabin(1);updateCabin(1);
  for(const {node:o,k} of [...parts35,...[bow,...pedals].map(node=>({node}))]){
   const p=o.position.clone(),q=o.quaternion.clone(),list=reg.get(o).dof;
   for(const d of [...list].sort((a,b)=>b.prop.startsWith('turn')-a.prop.startsWith('turn'))){
    const raw=d.expr==='pressed'?k===lastPress:Function('s','with(Math)return '+d.expr)(s),v=typeof raw==='boolean'?raw?d.to:d.from:raw,[how,a]=d.prop.split('.');
    if(how==='turn')q.multiply(new T.Quaternion().setFromAxisAngle(unit(a),-v));
    else if(how==='slide')p.addScaledVector(unit(a).applyQuaternion(q),-v);
    else if(Math.abs(o[how][a]-v)>1e-4)throw Error(`${reg.get(o).name}.${d.prop} is ${o[how][a]}, not ${v}`);
    else if(how==='position')p[a]=0;else q.identity()
   }
   const home=homes.get(o);
   if(!home)homes.set(o,{p,q});
   else if(home.p.distanceTo(p)>1e-4||home.q.angleTo(q)>2e-3)throw Error('Wrong motion for '+reg.get(o).name)
  }
 }
 for(const {node:o} of parts35)if(reg.get(o).dof.some(d=>/^(turn|slide)/.test(d.prop))){const {p,q}=homes.get(o);for(const a of 'xyz')if(reg.get(o).dof.some(d=>d.prop==='position.'+a))p[a]=o.position[a];reg.get(o).home={position:nums(p.toArray()),quaternion:nums(q.toArray())}}
 rest();
 const never=[...reg].filter(([o,r])=>r.dof&&!moved.has(o)).map(([,r])=>r.name);
 if(never.length)throw Error('Declared as animated, but the probe never moved: '+never);

 // ---------------------------------------------------------------- textures
 const textures={},texKeys=new Map();
 const wrap=v=>v===T.RepeatWrapping?'repeat':'clamp';
 async function texture(key,t,note={}){
  const image=t.image??t;texKeys.set(t,key);
  const row={file:note.dynamic?undefined:`../textures/${key}.png`,width:image.width,height:image.height,
   ...t.isTexture?{colorSpace:t.colorSpace||'linear',wrapS:wrap(t.wrapS),wrapT:wrap(t.wrapT),repeat:t.repeat.toArray(),offset:nums(t.offset.toArray()),mipmaps:t.generateMipmaps,anisotropy:t.anisotropy}:{},...note};
  textures[key]=row;
  if(note.initial)row.file=`../textures/${note.initial}.png`;
  else if(!note.dynamic){await put(`textures/${key}.png`,image.toBlob?await new Promise(r=>image.toBlob(r,'image/png')):await (await fetch(image.src)).blob())}
 }
 const find=(root,test)=>{let hit;root.traverse(o=>{for(const m of [o.material].flat())if(!hit&&m&&test(m,o))hit=m});if(!hit)throw Error('Texture not found');return hit};
 const mapOf=(root,w,h)=>find(root,m=>m.map?.image?.width===w&&m.map.image.height===h).map;
 for(const f of tailFlags)await texture('flag_'+f.id,canvasTex(768,512,f.draw),{flag:f.name});
 const list={
  noise,daylight,top:topMap,side:sideMap,belly:bellyMap,ident:ident.map,serial:serial.map,tail_number:tailNumber.map,caution_tag:cautionTag.map,
  distant_deck:deckTex,deck:ford.parts.Deck.children[0].material.map,labels:vx35.materials.Print.map,gauge_faces:mapOf(cabin,1152,768),hud_sheen:mapOf(hudGlass,512,256),hud_numerals:sym.material.uniforms.numerals.value,
  shadow_blob:shadow.material.map,landing_shine:shine.material.map,jet_flare:jetFlare.material.map,dust:find(scene,(m,o)=>o.isPoints&&m.map?.image.width===32).map,
  escort_marking:mapOf(escort,192,128)
 };
 const signs=ford.parts.Signs.children.map(o=>o.material),signKey=m=>m.map.image.width===512?'ford_78':m.map.image.width===494?'ford_ensign':m.map.image.height===96?'ford_name':'ford_blast';
 for(const m of signs)list[signKey(m)]=m.map;
 list.distant_sign=find(distantShips[0].full,m=>m.map&&m.map!==deckTex).map;
 for(const [k,t] of Object.entries(list))await texture(k,t);
 texKeys.set(flagTexture,'flag_tr');
 await texture('tail_flag',tailTexture,{dynamic:'setTailFlag(id) shows flag_<id>',initial:'flag_tr'});
 const grit=ford.parts.Deck.children[0].material.bumpMap;texKeys.set(grit,'noise');
 const dynamic={mfd_front:[screenImage,'renderPanels'],hud_readouts:[hTex,'refreshDisplays'],
  side_readout:[mapOf(cabin,768,104),'loadVX35 update'],annunciators:[mapOf(cabin,1536,80),'buildAnnunciators'],watch:[mapOf(cabin,160,80),'buildCrew update']};
 for(const [k,[t,by]] of Object.entries(dynamic))await texture(k,t,{dynamic:by});

 // ---------------------------------------------------------------- materials
 const materials={},matKeys=new Map(),bySign=new Map(),sources=new Map();
 const blending={[T.NormalBlending]:'mix',[T.AdditiveBlending]:'add',[T.NoBlending]:'none'},sides={[T.FrontSide]:'front',[T.BackSide]:'back',[T.DoubleSide]:'double'};
 const mapName=t=>{if(!t)return;if(!texKeys.has(t))throw Error(`Unlisted texture ${t.image?.width}x${t.image?.height}`);return texKeys.get(t)};
 const describe=m=>({type:m.type.replace(/^Mesh|Material$/g,''),color:m.color?hex(m.color):undefined,linear:m.color?nums(m.color.toArray()):undefined,
  roughness:m.roughness,metalness:m.metalness,opacity:m.opacity,transparent:m.transparent,blending:blending[m.blending],side:sides[m.side],depthWrite:m.depthWrite,depthTest:m.depthTest,
  alphaTest:m.alphaTest,vertexColors:m.vertexColors||undefined,flatShading:m.flatShading||undefined,toneMapped:m.toneMapped,envMapIntensity:m.envMapIntensity,
  emissive:m.emissive?hex(m.emissive):undefined,emissiveLinear:m.emissive?nums(m.emissive.toArray()):undefined,emissiveIntensity:m.emissiveIntensity,
  map:mapName(m.map),emissiveMap:mapName(m.emissiveMap),bumpMap:mapName(m.bumpMap),bumpRepeat:m.bumpMap?m.bumpMap.repeat.toArray():undefined,bumpScale:m.bumpMap?m.bumpScale:undefined,
  polygonOffset:m.polygonOffset?[m.polygonOffsetFactor,m.polygonOffsetUnits]:undefined});
 const sign=m=>m.isShaderMaterial?m.uuid:JSON.stringify(describe(m));
 function keep(m,key,extra){
  while(materials[key])key+='_b';
  materials[key]={...describe(m),...extra};matKeys.set(m,key);sources.set(key,m);if(!bySign.has(sign(m)))bySign.set(sign(m),key);return key
 }
 const film=screenPlane.children[0].material,mine=(root,test)=>find(root,test);
 const named={paint,sidePaint,bellyPaint,plain,flag,tailFlag,ident,serial,tailNumber,cautionTag,glow,ductWall,titanium,chrome,burnished,varnish,headlight,deckLamp,amberBeacon,
  Graphite:vx35.materials.Graphite,Alloy:vx35.materials.Alloy,Print:vx35.materials.Print,Lights:vx35.materials.Lights,gearLamp:vx35.nodes.LeftRamp.userData.gear,mfdScreen:screenMaterial,plexi,
  faceInk:find(cabin,m=>m.map===list.gauge_faces),needleInk:needles[0].children[0].material,gaugeGlass:find(cabin,m=>m.transparent&&m.opacity===.055),
  sideReadout:find(cabin,m=>m.map===dynamic.side_readout[0]),annunciators:find(cabin,m=>m.map===dynamic.annunciators[0]),watch:find(cabin,m=>m.map===dynamic.watch[0]),
  hudPane:hudMount.children.find(o=>o!==sym).material,
  navGreen:navLights[1].material,navRed:navLights[0].material,eoRim:rig.children.find(o=>o.isMesh).material,eoGlass:find(rig,m=>m.transparent),jetFlare:jetFlare.material,
  storesCoat:stores.model.carriage.children[0].material,
  fordShapes:ford.parts.Flat.children[0].material,fordSoft:ford.parts.Soft.children[0].material,fordWindows:ford.parts.Glass.children[0].material,fordLampGlow:ford.parts.FineLamp.children[0].material,
  fordDeck:ford.parts.Deck.children[0].material,jetDark:find(ford.jets,m=>m.roughness===.5&&!m.map),...Object.fromEntries(signs.map(m=>[signKey(m).replace('ford_','ford').replace(/d([a-z])/,(_,c)=>'d'+c.toUpperCase()),m])),
  distantDeck:find(distantShips[0].full,m=>m.map===deckTex),distantSign:find(distantShips[0].full,m=>m.map===list.distant_sign)};
 const changes={Print:'color, buildLighting',Lights:'color, loadVX35 update',gearLamp:'color, loadVX35 update',mfdScreen:'map, renderPanels',faceInk:'color = Print.color',needleInk:'color = Print.color, 0xfff8d9 only before the first update',plexi:'opacity .049+s.fog',glow:'color and opacity, updateAirframe and updateEffects',
  tailFlag:'map, setTailFlag',ford78:'emissiveIntensity weather.dark*.8',fordName:'emissiveIntensity weather.dark*.8',fordWindows:'emissiveIntensity weather.dark*.3',jetFlare:'opacity, updateEffects',hudPane:'map offset .5-eye*1.4, buildHud update'};
 for(const [k,m] of Object.entries(named))keep(m,k,changes[k]?{animated:changes[k]}:{});
 for(const k of Object.keys(changes))if(!materials[k])throw Error('No material '+k);
 const shaders={hudImage:[sym.material,'buildHud look'],canopyWater:[water.material,'updateEffects glass'],opticsFilm:[film,'optics film'],vapourCone:[vapour.cone.material,'vapour veil'],
  jetLayer0:[jetLayers[0].material,'updateEffects layers'],jetLayer1:[jetLayers[1].material,'updateEffects layers'],jetLayer2:[jetLayers[2].material,'updateEffects layers']};
 for(const [k,[m,js]] of Object.entries(shaders))keep(m,k,{shader:js,uniforms:Object.keys(m.uniforms)});
 for(const [c,m] of mats)keep(m,'c'+c.toString(16).padStart(6,'0'));
 // All plain coloured mat(hex) surfaces of one node share a material: their colour moves to the vertices.
 const painted=new Set(mats.values()),tint=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,side:T.DoubleSide});keep(tint,'mats');
 const matKey=m=>{
  if(matKeys.has(m))return matKeys.get(m);
  const same=bySign.get(sign(m));if(same){matKeys.set(m,same);return same}
  const two=v=>String(Math.round(v*100)).padStart(2,'0');
  return keep(m,(m.isMeshBasicMaterial?'glow_':'m_')+m.color.getHexString()+(m.metalness===undefined?'':`_m${two(m.metalness)}r${two(m.roughness)}`)+(m.opacity<1?'a'+two(m.opacity):''))
 };

 // ---------------------------------------------------------------- geometry
 const normalMatrix=new T.Matrix3(),A=vec(),B=vec(),C=vec();
 function soup(g,matrix,m,colour){
  const index=g.index,count=index?index.count:g.attributes.position.count,tri=Math.floor(count/3)*3;
  const out={p:new Float32Array(tri*3),n:new Float32Array(tri*3)},{position,normal,uv,color}=g.attributes;
  const needUv=(m.map||m.isShaderMaterial)&&uv,flip=matrix.determinant()<0;
  if(needUv)out.t=new Float32Array(tri*2);
  if(m.vertexColors||colour)out.c=new Float32Array(tri*3);
  normalMatrix.getNormalMatrix(matrix);const flat=m.flatShading||!normal,c=new T.Color();
  for(let i=0;i<tri;i++){
   const j=flip?i-i%3+[0,2,1][i%3]:i,v=index?index.getX(j):j;
   A.fromBufferAttribute(position,v).applyMatrix4(matrix).toArray(out.p,i*3);
   if(!flat)A.fromBufferAttribute(normal,v).applyMatrix3(normalMatrix).normalize().toArray(out.n,i*3);
   if(needUv){out.t[i*2]=uv.getX(v);out.t[i*2+1]=m.map&&!m.map.flipY?uv.getY(v):1-uv.getY(v)}
   // COLOR_0 holds sRGB, not linear: Godot keeps 8 bits per channel and the palette is dark.
   if(out.c)(colour?c.copy(colour):c.fromBufferAttribute(color,v)).convertLinearToSRGB().toArray(out.c,i*3)
  }
  if(flat)for(let i=0;i<tri*3;i+=9){
   A.fromArray(out.p,i);B.fromArray(out.p,i+3).sub(A);C.fromArray(out.p,i+6).sub(A);B.cross(C).normalize();
   for(let k=0;k<3;k++)B.toArray(out.n,i+k*3)
  }
  return out
 }
 const join=list=>{const out={};for(const k of Object.keys(list[0])){const n=list.reduce((a,o)=>a+o[k].length,0),a=new Float32Array(n);let at=0;for(const o of list){a.set(o[k],at);at+=o[k].length}out[k]=a}return out};
 const close={p:2e-5,n:3e-3,t:1e-6,c:1e-3};
 const equal=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>b[k]?.length===a[k].length&&a[k].every((v,i)=>Math.abs(v-b[k][i])<close[k]));
 function weld(g){
  const n=g.p.length/3,seen=new Map(),index=new Uint32Array(n),pick=[];
  const grid={p:1e6,n:2e3,t:1e6,c:1e3},width={p:3,n:3,t:2,c:3};
  for(let i=0;i<n;i++){
   let key='';for(const k in g)for(let j=0;j<width[k];j++)key+=Math.round(g[k][i*width[k]+j]*grid[k])+',';
   let v=seen.get(key);if(v===undefined){v=pick.length;seen.set(key,v);pick.push(i)}
   index[i]=v
  }
  const out={index,count:pick.length};
  for(const k in g){const w=width[k],a=new Float32Array(pick.length*w);pick.forEach((s,i)=>{for(let j=0;j<w;j++)a[i*w+j]=g[k][s*w+j]});out[k]=a}
  return out
 }

 // ---------------------------------------------------------------- GLB
 async function writeModel(file,tops){
  const gltf={asset:{version:'2.0',generator:'f35-astra export_scene'},extensionsUsed:['GODOT_single_root','KHR_materials_unlit','KHR_texture_transform'],scene:0,scenes:[{nodes:[0]}],nodes:[],meshes:[],materials:[],textures:[],images:[],samplers:[],accessors:[],bufferViews:[],buffers:[]};
  const chunks=[],meshes=[],nodes={},matIndex=new Map(),texIndex=new Map();let length=0,triangles=0,drawCalls=0,unique=0;
  const view=(a,target)=>{chunks.push(new Uint8Array(a.buffer,a.byteOffset,a.byteLength));gltf.bufferViews.push({buffer:0,byteOffset:length,byteLength:a.byteLength,target});length+=a.byteLength;const pad=-length&3;if(pad){chunks.push(new Uint8Array(pad));length+=pad}return gltf.bufferViews.length-1};
  const accessor=(a,type,componentType,count,extra)=>gltf.accessors.push({bufferView:view(a,type==='SCALAR'?34963:34962),componentType,count,type,...extra})-1;
  const image=key=>{
   if(!texIndex.has(key)){
    const r=textures[key];gltf.images.push({uri:r.file});gltf.samplers.push({magFilter:9729,minFilter:r.mipmaps?9987:9729,wrapS:r.wrapS==='repeat'?10497:33071,wrapT:r.wrapT==='repeat'?10497:33071});
    gltf.textures.push({source:gltf.images.length-1,sampler:gltf.samplers.length-1});texIndex.set(key,gltf.textures.length-1)
   }
   return texIndex.get(key)
  };
  function material(key){
   if(matIndex.has(key))return matIndex.get(key);
   const m=sources.get(key),r=materials[key],o={name:key,doubleSided:r.side==='double'};
   if(m.isShaderMaterial)Object.assign(o,{pbrMetallicRoughness:{},extensions:{KHR_materials_unlit:{}}});
   else{
    o.pbrMetallicRoughness={baseColorFactor:[...r.linear,num(m.opacity)],metallicFactor:m.metalness??0,roughnessFactor:m.roughness??1};
    if(r.map&&textures[r.map].file){
     const {repeat:[u,v],offset:[x,y]}=textures[r.map],t=o.pbrMetallicRoughness.baseColorTexture={index:image(r.map)};
     if(u!==1||v!==1||x||y)t.extensions={KHR_texture_transform:{offset:[x,num(1-y-v)],scale:[u,v]}}
    }
    if(m.isMeshBasicMaterial)o.extensions={KHR_materials_unlit:{}};
    if(m.emissive&&m.emissive.getHex()){o.emissiveFactor=nums(m.emissive.clone().multiplyScalar(m.emissiveIntensity).toArray());if(r.emissiveMap)o.emissiveTexture={index:image(r.emissiveMap)}}
   }
   if(m.transparent)o.alphaMode='BLEND';else if(m.alphaTest)Object.assign(o,{alphaMode:'MASK',alphaCutoff:m.alphaTest});
   gltf.materials.push(o);matIndex.set(key,gltf.materials.length-1);return gltf.materials.length-1
  }
  function addMesh(label,parts){
   const groups=new Map(),plain=new Set(parts.filter(p=>painted.has(p.m)).map(p=>p.m)).size>1;
   for(const {g,matrix,m} of parts){const bake=plain&&painted.has(m),key=bake?'mats':matKey(m);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(soup(g,matrix,bake?tint:m,bake&&m.color))}
   const surfaces=[...groups].map(([key,l])=>{if(l.some(o=>Object.keys(o).length!==Object.keys(l[0]).length))throw Error('Mixed attributes in '+label);return [key,join(l)]});
   let hit=meshes.findIndex(old=>old.length===surfaces.length&&old.every(([k,g],i)=>k===surfaces[i][0]&&equal(g,surfaces[i][1])));
   if(hit<0){
    const primitives=surfaces.map(([key,raw])=>{
     const g=weld(raw),min=[1e9,1e9,1e9],max=[-1e9,-1e9,-1e9];
     g.p.forEach((v,i)=>{min[i%3]=Math.min(min[i%3],v);max[i%3]=Math.max(max[i%3],v)});
     if(!g.p.every(Number.isFinite)||!g.n.every(Number.isFinite))throw Error('Broken numbers in '+label);
     const attributes={POSITION:accessor(g.p,'VEC3',5126,g.count,{min,max}),NORMAL:accessor(g.n,'VEC3',5126,g.count)};
     if(g.t)attributes.TEXCOORD_0=accessor(g.t,'VEC2',5126,g.count);
     if(g.c)attributes.COLOR_0=accessor(g.c,'VEC3',5126,g.count);
     const small=g.count<65536;
     return {attributes,indices:accessor(small?new Uint16Array(g.index):g.index,'SCALAR',small?5123:5125,g.index.length),material:material(key)}
    });
    hit=meshes.push(surfaces)-1;gltf.meshes.push({name:label,primitives});unique+=surfaces.length
   }
   const tris=surfaces.reduce((a,[,g])=>a+g.p.length/9,0);triangles+=tris;drawCalls+=surfaces.length;
   return {mesh:hit,surfaces:surfaces.map(([k])=>k),triangles:tris}
  }
  const local=o=>{o.updateMatrix();return o.matrix};
  const foldable=o=>!reg.has(o)&&!o.isPoints&&!o.isLine&&!o.isInstancedMesh&&o.renderOrder===0&&!o.material?.isShaderMaterial&&o.children.every(foldable);
  function collect(o,matrix,parts){
   if(o.isMesh)parts.push({g:o.geometry,matrix,m:o.material});
   for(const c of o.children)collect(c,matrix.clone().multiply(local(c)),parts)
  }
  function add(o,path,depth){
   if(skip.has(o)&&depth||o.isLight||o.isCamera)return;
   if(!reg.has(o))name(o,(o.name||path.split('/').at(-1)+'_g'),'unnamed group');
   const r=reg.get(o),at=gltf.nodes.length,node={name:r.name},here=depth?(path?path+'/':'')+r.name:'.';gltf.nodes.push(node);
   o.updateMatrix();
   if(o.position.lengthSq())node.translation=o.position.toArray();
   if(!o.quaternion.equals(new T.Quaternion()))node.rotation=o.quaternion.toArray();
   if(!r.pick&&(o.scale.x!==1||o.scale.y!==1||o.scale.z!==1))node.scale=o.scale.toArray();
   const {name:_,...rest}=r;
   const row=nodes[r.name]={path:here,...rest,position:nums(o.position.toArray()),rotation:nums(o.rotation.toArray().slice(0,3)),order:o.rotation.order,scale:r.pick?[1,1,1]:nums(o.scale.toArray()),visible:r.pick||o.visible};
   if(row.dof)for(const d of row.dof)if(/^(position|rotation)\./.test(d.prop)||d.prop==='scale.y'){const [k,a]=d.prop.split('.');d.rest=num(o[k][a])}
   if(o.renderOrder)row.renderOrder=o.renderOrder;
   const parts=[],kids=[];
   if(o.isMesh&&!r.pick)parts.push({g:o.geometry,matrix:new T.Matrix4(),m:o.material});
   for(const c of o.children){if(c.isLight)continue;if(foldable(c))collect(c,local(c).clone(),parts);else kids.push(c)}
   for(const extra of r.parts??[])parts.push(extra);delete row.parts;
   if(parts.length){const m=addMesh(r.name,parts);node.mesh=m.mesh;row.surfaces=m.surfaces;row.triangles=m.triangles}
   const children=kids.map(c=>add(c,depth?here:'',depth+1)).filter(i=>i!==undefined);
   if(children.length)node.children=children;
   return at
  }
  if(tops.length!==1)throw Error('One root per file');
  add(tops[0],'',0);
  const total=length,bin=new Uint8Array(total);let o=0;for(const c of chunks){bin.set(c,o);o+=c.length}
  gltf.buffers.push({byteLength:total});for(const k of ['textures','images','samplers'])if(!gltf[k].length)delete gltf[k];
  let json=new TextEncoder().encode(JSON.stringify(gltf));const pad=-json.length&3,head=new Uint8Array(json.length+pad).fill(32);head.set(json);json=head;
  const out=new Uint8Array(28+json.length+total),d=new DataView(out.buffer);
  d.setUint32(0,0x46546c67,true);d.setUint32(4,2,true);d.setUint32(8,out.length,true);d.setUint32(12,json.length,true);d.setUint32(16,0x4e4f534a,true);out.set(json,20);
  d.setUint32(20+json.length,total,true);d.setUint32(24+json.length,0x004e4942,true);out.set(bin,28+json.length);
  await put('models/'+file+'.glb',out);
  return {file:file+'.glb',triangles,drawCalls,uniqueSurfaces:unique,meshes:gltf.meshes.length,nodeCount:gltf.nodes.length,nodes}
 }

 // Virtual nodes: repeated things become ordinary nodes that share one mesh.
 const pose=new T.Matrix4(),holder=n=>{const g=new T.Group();g.name=n;return g};
 const shipRoot=holder('ship');name(shipRoot,'ship','ships[0], origin of the fleet');
 const jetHome=ford.jets.parent;
 const jetCopies=fordParked.map((p,i)=>{
  const g=new T.Group();ford.jets.children[0].getMatrixAt(i,pose);pose.decompose(g.position,g.quaternion,g.scale);
  name(g,'parked'+i,`fordParked[${i}]`,{parts:ford.jets.children.map(c=>({g:c.geometry,matrix:new T.Matrix4(),m:c.material}))});return g
 });
 const jetBatches=[...ford.jets.children];ford.jets.clear();ford.jets.add(...jetCopies);
 shipRoot.add(ford.root);
 distantShips.forEach((d,i)=>{const g=new T.Group();name(g,'ship'+(i+1),`distantShips[${i}]`,{x:d.x,z:d.z});for(const k of ['full','simple']){name(d[k],`ship${i+1}_${k}`,`distantShips[${i}].${k}`);d[k].visible=k==='full';g.add(d[k])}shipRoot.add(g)});
 const storesRoot=holder('storesModel');name(storesRoot,'storesModel','stores.model');storesRoot.add(stores.model.root);skip.delete(stores.model.root);
 const weapons=holder('weapons');name(weapons,'weapons','stores.model.batches');storesRoot.add(weapons);
 stores.model.batches.forEach((b,i)=>{if(!b)return;const g=new T.Group();name(g,'weapon'+i,`stores.model.batches[${i}]`,{title:stores.definitions[i]?.name??'AGM-154 JSOW, wings out',parts:[{g:b.geometry,matrix:new T.Matrix4(),m:b.material}]});weapons.add(g)});
 cabin.name='cabin';name(cabin,'cabin','cabin');
 const models={},all=!cockpit;
 aircraft.position.set(0,0,0);aircraft.quaternion.identity(); // The world position belongs to the flight, not to the model.
 if(all)models.aircraft=await writeModel('aircraft',[aircraft]);
 models.cockpit=await writeModel('cockpit',[cabin]);
 if(all)models.ship=await writeModel('ship',[shipRoot]);
 if(all)models.stores=await writeModel('stores',[storesRoot]);
 escort.visible=true;escort.position.set(0,0,0);escort.quaternion.identity();if(all)models.escort=await writeModel('escort',[escort]);

 // ---------------------------------------------------------------- manifest
 const light=o=>({type:o.type,color:hex(o.color),groundColor:o.groundColor?hex(o.groundColor):undefined,intensity:num(o.intensity),distance:o.distance,decay:o.decay,position:nums((o===sun?sunDir:o.position).toArray())});
 const plane=(o,js)=>({js,size:[o.geometry.parameters.width,o.geometry.parameters.height],renderOrder:o.renderOrder,material:describe(o.material)});
 const spill=find(scene,m=>m.map===list.jet_flare&&m!==jetFlare.material),spillMesh=(()=>{let r;scene.traverse(o=>{if(o.material===spill)r=o});return r})();
 const reference=JSON.parse(JSON.stringify(s,(k,v)=>v instanceof Set?[...v]:v));
 const manifest={
  about:'Written by tools/export_scene. See its README.md.',three:T.REVISION,
  rest:{about:'Flight state s at export. Every node has the transform that updateAirframe, updateCabin and updateGauges give for it.',state:reference},
  models,materials,textures,
  registries:{
   clickable:clickable.map(o=>({node:id(o),k:o.userData.k,label:o.userData.label,size:reg.get(o).size})),
   // Everything the pilot operates. The surface that glows when it is on, hovered or pressed is Graphite, or Alloy where there is none.
   controls:parts35.map(o=>({node:id(o.node),kind:o.kind,k:o.k,pick:id(o.pick),area:o.pick.userData.panel?id(o.pick.userData.panel):undefined})),
   gauges:gauges.map((o,i)=>({socket:id(o),needle:id(needles[i]),title:instruments[i][0],min:instruments[i][1],max:instruments[i][2],steps:instruments[i][3]})),
   pedals:pedals.map(id),
   inspectionAreas:[...inspectionAreas].map(([o,[height,depth,width]])=>({node:id(o),height,depth,width})),
   undercarriage:undercarriage.map(g=>({o:id(g.o),arm:id(g.arm),wheel:id(g.wheel),doors:g.doors.map(id),r:g.r})),
   externalOnly:externalOnly.filter(o=>reg.has(o)).map(id),visibleFromCabin:visibleFromCabin.map(id),
   limbs:crewRig.limbs.map(a=>({side:a.side,x:num(a.x),hip:nums(a.hip.toArray()),...Object.fromEntries(['upper','sleeve','hand','thigh','shin','boot'].map(k=>[k,id(a[k])])),fingers:a.fingers.map(f=>({f:id(f.f),tip:id(f.tip)}))})),
   mounts:stores.model.mounts.map(m=>({id:m.id,side:m.side,at:nums(m.at.toArray())}))
  },
  lights:{scene:scene.children.filter(o=>o.isLight&&!o.isPointLight).map(light),cabin:cabin.children.filter(o=>o.isLight).map(light),environmentIntensity:scene.environmentIntensity,cabinEnvironmentIntensity:cabin.environmentIntensity},
  planes:{shadow:plane(shadow,'shadow'),plume:{...plane(plume,'plume'),shader:'hotMat'},shine:plane(shine,'shine'),spill:plane(spillMesh,'updateEffects spill')},
  data:{hudGlassTilt:num(hudMount.rotation.x),cabinOffset:nums(vec(0,1.585,-3.89).add(CREW).toArray()),head:{fov:72,near:head.near,far:head.far,rotation:[-.259,0,0],order:'YXZ'},mfdSize:[.773,.284],hudUnits,hudPane,hudAngle:-hudGlass.position.z*hudUnits,deck,ships,fordParked,fordDeck,fordLights:ford.lights.map(nums)}
 };
 const unnamed=Object.values(models).flatMap(m=>Object.entries(m.nodes)).filter(([,n])=>n.js==='unnamed group').map(([k,n])=>`${n.path} with ${Object.entries(models).flatMap(([,m])=>Object.values(m.nodes)).filter(o=>o.path.startsWith(n.path+'/')).map(o=>o.path)}`);
 if(unnamed.length)throw Error('Unnamed groups: '+unnamed.join('; '));
 if(cockpit){
  const old=await (await fetch('/out/models/manifest.json')).json();
  for(const [k,m] of Object.entries(old.models))if(k!=='cockpit')models[k]=m;
  const rows=Object.values(models).flatMap(m=>Object.values(m.nodes).flatMap(n=>n.surfaces??[])),own=new Set(Object.values(models.cockpit.nodes).flatMap(n=>n.surfaces??[]));
  manifest.materials=Object.fromEntries([...new Set(rows)].map(k=>[k,own.has(k)?materials[k]:old.materials[k]]));
  for(const [k,r] of Object.entries(old.textures))if(textures[k]&&!/^(gauge_faces|hud_|mfd_|side_readout|annunciators|watch)/.test(k))textures[k]=r;
  for(const k of ['lights','planes'])manifest[k]={...old[k],...k==='lights'?{cabin:manifest.lights.cabin}:{}}
 }
 await put('models/manifest.json',JSON.stringify(manifest,null,1));

 // ---------------------------------------------------------------- reference pictures for check.gd
 if(shots){
  const studio=new T.Scene(),eye=new T.PerspectiveCamera();studio.background=new T.Color(0x8fa6b8);studio.environment=daylight;studio.environmentIntensity=.36;
  const lamp=new T.DirectionalLight(0xffefdc,2.7);lamp.position.set(-.74,.68,-.48);studio.add(lamp,new T.HemisphereLight(0xe3f2ff,0x958980,1.26));
  renderer.setPixelRatio(1);renderer.setSize(1280,720,false);renderer.shadowMap.enabled=false;renderer.autoClear=true;
  stores.model.batches.forEach((b,i)=>{if(b)weapons.children[i-1].add(new T.Mesh(b.geometry,b.material))});
  ford.jets.clear();ford.jets.add(...jetBatches);jetHome.add(ford.jets);
  const list=[
   ['aircraft','front',aircraft,[-9,4,-13],[0,0,0],45],['aircraft','rear',aircraft,[9,5,14],[0,0,0],45],['aircraft','below',aircraft,[-7,-9,3],[0,0,0],45],['aircraft','top',aircraft,[.01,21,0],[0,0,0],45],
   ['cockpit','eye',cabin,[0,0,0],[0,-Math.tan(.259),-1],72],['cockpit','left',cabin,[0,.05,.05],[-.55,-.5,-.35],60],['cockpit','right',cabin,[0,.05,.05],[.6,-.5,-.35],60],['cockpit','knees',cabin,[0,.05,.1],[0,-.75,-.5],60],
   ['ship','ford',shipRoot,[-150,90,230],[0,10,0],45],['ship','island',shipRoot,[-25,30,20],[25,12,85],45],['ship','parked',shipRoot,[6,25,8],[26,19,24],45],['ship','distant',shipRoot,[180,60,-2150],[286,0,-2350],45],
   ['stores','below',stores.model.root,[-4,-5,-6],[0,-.6,0],45],['stores','weapons',weapons,[-6,.8,0],[0,0,0],45],['escort','front',escort,[-9,4,-13],[0,0,0],45]
  ];
  // Godot shows no shader material, so those surfaces stay out of both pictures.
  scene.traverse(o=>{if(o.material?.isShaderMaterial)o.visible=false});
  for(const r of [cabin,aircraft])r.traverse(o=>{if(o.material?.isShaderMaterial)o.visible=false});
  for(const [model,view,root,from,to,fov] of list){
   const was=root.parent;Object.assign(eye,{fov,aspect:16/9,near:model==='cockpit'?.018:.1,far:5000});eye.updateProjectionMatrix();eye.position.set(...from);eye.lookAt(...to);
   if(root===weapons)weapons.children.forEach((o,i)=>o.position.set(0,0,0).setY((i-3)*-.5));
   if(root===cabin){cabin.background=studio.background;const l=[...cabin.children].filter(o=>o.isLight);l.forEach(o=>cabin.remove(o));cabin.environmentIntensity=.36;cabin.add(lamp,studio.children.find(o=>o.isHemisphereLight)??l[1]);renderer.render(cabin,eye);studio.add(lamp,...cabin.children.filter(o=>o.isHemisphereLight))}
   else{root.position.set(0,0,0);root.quaternion.identity();studio.add(root);studio.updateMatrixWorld(true);renderer.render(studio,eye);was?was.add(root):studio.remove(root)}
   const blob=await new Promise(r=>{renderer.domElement.toBlob(r,'image/png')});
   await put(`shots/${model}_${view}_js.png`,blob)
  }
  await put('shots/shots.json',JSON.stringify(list.map(([model,view,root,from,to,fov])=>({model,view,from,to,fov,weapons:root===weapons,root:root===stores.model.root?'stores':''}))))
 }
 return Object.entries(models).map(([k,m])=>`${k}: ${m.triangles} triangles, ${m.drawCalls} surfaces drawn (${m.uniqueSurfaces} distinct), ${m.nodeCount} nodes, ${m.meshes} meshes`).join('\n')
}
