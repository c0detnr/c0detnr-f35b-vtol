// Cockpit shell lives in pilot space. The second depth pass keeps close instruments sharp at altitude.
const cabin=new T.Scene(),head=new T.PerspectiveCamera(72,1,.018,7),shell=group(cabin),bow=group(cabin,0,-.28,-1.23);
const cabinSun=new T.DirectionalLight(0xfff5e2,2.4);
const cabinFill=new T.HemisphereLight(0xdceeff,0x77899c,1.3);
cabin.add(cabinSun,cabinFill);
const flood=add(cabin,new T.PointLight(0x9edfff,.14,1.88),0,.18,-.12);
cabin.background=null;cabin.environment=daylight;cabin.environmentIntensity=.31;
const enamel=metal(0x242a30,.22,.66),instrument=metal(0x171d23,.13,.65),cap=metal(0x383f43,.19,.48);
const rubber=0x0e1215,lipMetal=0x414952,boltColor=0x797f82,warn=0xe9aa3e;
const offLamp=new T.MeshBasicMaterial({color:0x0e1819}),greenLamp=new T.MeshBasicMaterial({color:0x52fbb5}),amberLamp=new T.MeshBasicMaterial({color:0xffb248}),focusLamp=new T.MeshBasicMaterial({color:0x8ceaff});
const clickable=[],controls=[],switchKeys=new Set(['hudAuto','avionics','aux','landing','vent','demist','voices','level','damper','takeoff','open','bat','bus','fuelOn','brake','down','flap','nav','strobe','light','hud','north','assist','vol','labels','airbrake']);
let lastPress='',pressEnd=0;
function pickSolid(p,k,label,x,y,z,w,h,d){
 const o=box(p,black,x,y,z,w,h,d);o.visible=false;o.userData={k,label};Object.defineProperty(o.userData,'object',{value:o});clickable.push(o);return o
}
// One atlas for the engraved text on all controls.
const atlas=canvasTex(2048,2048,()=>{}),ink=atlas.image.getContext('2d');
const stencil=new T.MeshBasicMaterial({map:atlas,alphaTest:.25,side:T.DoubleSide});
let nextMark=0;
function label(p,txt,x,y,z,w,h,color='#d5dadb',bg='',sz=56){
 let i=nextMark++,u=i%8*256,v=(i>>3)*96;
 if(bg){ink.fillStyle=bg;ink.fillRect(u,v,256,96)}
 ink.fillStyle=color;ink.textAlign='center';ink.textBaseline='middle';ink.font='bold '+sz+'px Arial,sans-serif';
 ink.fillText(txt,u+128,v+49,242);
 let o=flat(p,stencil,x,y,z,w,h),uv=o.geometry.attributes.uv;
 for(let j=0;j<4;j++)uv.setXY(j,(u+1+uv.getX(j)*254)/2048,1-(v+95-uv.getY(j)*94)/2048);return o
}
function bolt(p,x,y,z,r=.005){
 strut(p,rubber,[x,y,z],[x,y,z+.001],r*1.29,r*1.29);
 strut(p,boltColor,[x,y,z+.001],[x,y,z+.0028],r,r*.82,8);
 box(p,rubber,x,y,z+.0029,r*1.35,r*.26,.00045).rotation.z=Math.sin(x*347+y*185)*2
}
function fasten(p,w,h,z){
 for(let x of [-1,1])for(let y of [-1,1])bolt(p,x*(w*.5-.014),y*(h*.5-.015),z)
}
function dial(p,x,y,z,r,id,tip){
 let g=group(p,x,y,z);
 strut(g,black,[0,0,0],[0,0,.017],r,r);
 strut(g,cap,[0,0,.014],[0,0,.033],r*.91,r*.8,24);
 for(let j=0;j<18;j++){let [a,b]=polar(j*PI/9,r*.905);strut(g,lipMetal,[a,b,.009],[a*.88,b*.88,.03],.0017)}
 box(g,0xd3d8d4,0,r*.41,.033,.003,r*.7,.002);
 pickSolid(p,id,tip,x,y,z+.02,2*r,2*r,.039);
 finish(g,false);return g
}
function addControl(frame,base,item,x,y,z,w,h,asButton=false){
 const [k,l,tip]=item,lever=switchKeys.has(k)&&!asButton;
 let p=group(base,x,y,z),socket=group(frame,x,y,z);
 bevel(p,rubber,0,0,.001,w,h,.008,.004);
 const moving=group(socket,0,lever?-.009:0,.009);
 if(lever){
  bevel(p,enamel,0,0,.005,w-.004,h-.004,.006,.003);
  label(p,l,0,h*.324,.0087,w-.005,.023,'#e1e9e7','',69);
  strut(p,black,[0,-.008,.007],[0,-.008,.011],.015,.014,8);
  strut(p,titanium,[0,-.008,.011],[0,-.008,.016],.012,.01,8);
  strut(moving,chrome,[0,0,.004],[0,0,.026],.0044,.004,12);
  strut(moving,k==='open'?warn:boltColor,[0,0,.023],[0,0,.035],.006,.007,12);
  strut(moving,trim,[0,0,.035],[0,0,.036],.006,.005,10);
  for(let side of [-1,1])box(p,boltColor,side*w*.34,-.006,.009,.002,.023,.0007)
 }else{
  bevel(moving,k==='preview'?0x815327:k==='training'||k==='stores'?0x245369:k==='quick'?0x97611b:k==='ack'?0xa34a2a:k==='engine'?0x9b3824:k==='vtol'?0x20536a:cap,0,0,.003,w-.006,h-.006,.012,.003);
  label(moving,l,0,k==='quick'?.009:.002,.0096,w-.007,k==='quick'?.018:Math.min(h*.72,.027));
  if(k==='quick')label(moving,'START',0,-.008,.0096,w-.011,.017);
 }
 const led=box(socket,offLamp,0,-h*.39,lever?.0089:.0192,lever?.017:w*.48,.003,.001);
 const halo=box(socket,offLamp,0,h*.48,.01,w*.88,.002,.002);
 controls.push({k,lever,moving,led,halo,w,h});
 pickSolid(frame,k,tip,x,y,z+.015,w+.003,h+.003,.022);
 if(lever)finish(moving,false)
}
const dash=group(cabin,0,-.449,-.799);dash.rotation.x=-.276;
const chassis=group(dash);
bevel(chassis,instrument,0,0,-.104,.898,.466,.191,.028);
bevel(chassis,lipMetal,0,0,-.018,.874,.426,.038,.018);
bevel(chassis,rubber,0,0,-.004,.859,.408,.026,.015);
bevel(chassis,enamel,0,0,.008,.844,.392,.018,.008);
bevel(chassis,rubber,0,.01,.018,.801,.305,.018,.009);
fasten(chassis,.846,.397,.018);
for(let i of [-1,1])for(let y of [-.12,-.04,.04,.12])bolt(chassis,i*.41,y,.018,.004);
for(let i=0;i<3;i++){
 let x=(i-1)*.259;
 bevel(chassis,black,x,.008,.024,.257,.293,.011,.004);
 for(let j of [-1,1])box(chassis,lipMetal,x+j*.129,.009,.03,.0035,.291,.003)
}
const screenImage=canvasTex(1536,568,()=>{}),screenMaterial=new T.MeshBasicMaterial({map:screenImage});
screenImage.generateMipmaps=false;screenImage.minFilter=T.LinearFilter;
const viewMatrixMFD=new T.Matrix4(),screenFrustum=new T.Frustum();
function displayInView(){
 head.updateMatrixWorld();screenPlane.updateWorldMatrix(true,false);
 screenFrustum.setFromProjectionMatrix(viewMatrixMFD.multiplyMatrices(head.projectionMatrix,head.matrixWorldInverse));
 return screenFrustum.intersectsObject(screenPlane)
}
const screenPlane=flat(dash,screenMaterial,0,.009,.031,.773,.284);
clickable.push(screenPlane);
label(chassis,'c0detnr',-.324,.175,.020,.119,.028,'#e6f4f7','#0d1820',74);
for(let j=0;j<3;j++)box(chassis,focusLamp,-.404+j*.007,.175,.020,.004,.014,.001).rotation.z=-.49;
const updateLamps=buildAnnunciators(),updateLighting=buildLighting();
label(chassis,'V9.1',.365,.175,.022,.062,.021,'#8cdbe4');
const row=[['pfd','PFD','Center PFD'],['map','NAV','Center NAV'],['sys','ENG','Center engine'],...right.slice(16),
 ['stores','STR','Right MFD / STORES'],['training','SEL','Next equipment / T'],['preview','ACT','Activate equipment / Y']];
row.forEach((item,i)=>addControl(dash,chassis,item,(i-4.5)*.061,-.166,.019,.056,.04,true));
const brightDial=dial(dash,-.356,-.166,.018,.026,'brightness','Display brightness'),rangeDial=dial(dash,.356,-.166,.018,.026,'mapScale','Navigation scale');
finish(chassis,false);
const banks=[],inspectionAreas=new Map();
function inspectPanel(parent,w,h,z,depth){
 const area=box(parent,black,0,0,z,w,h,.002);
 area.visible=false;inspectionAreas.set(area,[h,depth,w]);inspectionAreas.set(parent,[h,depth,w])
}
const mechanical=[],pedals=[];
function movingHandle(board,key,name,x,y,w,h){
 const root=group(board,x,y,.024),solid=pickSolid(board,key,name,x,y,.047,w,h,.049);
 mechanical.push({root,key,x,y,solid});return root
}
function plate(base,x,y,w,h,title,tint=enamel){
 bevel(base,rubber,x,y,.004,w,h,.008);
 bevel(base,tint,x,y,.009,w-.005,h-.005,.006,.003);
 label(base,title,x,y+h/2-.016,.0128,w-.027,.022,'#d7e3e1','',69);
 for(const side of [-1,1])bolt(base,x+side*(w/2-.012),y+h/2-.014,.0125,.0033)
}
const gearLights=[];
function landingPanel(board,base){
 plate(base,-.085,.055,.133,.239,'LANDING GEAR');
 plate(base,.065,.055,.152,.239,'FLAPS    /    SPD');
 function track(x,w){
  bevel(base,lipMetal,x,.025,.014,w,.147,.006,.003);
  box(base,rubber,x,.025,.018,w*.58,.141,.004)
 }
 track(-.103,.026);track(.026,.02);
 for(let i=0;i<3;i++){
  const x=-.084+(i?i===1?-.022:.022:0),y=i?.108:.129;
  ring(base,black,x,y,.015,.008,.002);
  gearLights.push(strut(board,offLamp,[x,y,.015],[x,y,.018],.0065))
 }
 for(let i=0;i<2;i++)label(base,i?'DN':'UP',-.047,.074-i*.097,.014,.042,.023);
 const wheel=movingHandle(board,'down','Landing gear  /  G',-.103,0,.077,.067);
 strut(wheel,alloy,[0,0,-.009],[0,0,.045],.009);
 for(let j=-2;j<=2;j++)ring(wheel,j%2?0x282d2e:rubber,0,0,.042+j*.005,.023,.007);
 strut(wheel,boltColor,[0,0,.025],[0,0,.059],.017,.017,20);
 strut(wheel,graphite,[0,0,.059],[0,0,.061],.012);
 bolt(wheel,0,0,.061,.005);
 finish(wheel,false);
 for(let i=0;i<4;i++){
  const y=.108-i*.051;
  label(base,['UP','1','2','FULL'][i],.059,y,.014,.044,.021);
  box(base,0xd0d3c9,.027,.082-.038*i,.018,.036,.002,.002)
 }
 const foil=movingHandle(board,'flap','Flaps  /  drag · wheel · [ ]',.026,0,.078,.041);
 strut(foil,steel,[0,0,-.008],[0,0,.045],.0065);
 bevel(foil,0xe4e0cd,0,0,.043,.068,.023,.028,.007);
 box(foil,0x253337,0,0,.058,.051,.003,.001);
 finish(foil,false);
 const speed=movingHandle(board,'airbrake','Speed brake  /  X',.112,.016,.046,.104);
 bevel(base,graphite,.112,.016,.017,.049,.119,.009,.004);
 bevel(speed,cap,0,0,.013,.044,.089,.021,.005);
 for(let j=-2;j<=2;j++)box(speed,boltColor,0,.006*j,.026,.034,.002,.004);
 label(speed,'BRK',0,.029,.025,.036,.019);finish(speed,false);
 plate(base,-.087,-.123,.13,.102,'PARK BRAKE');
 const park=movingHandle(board,'brake','Parking brake  /  P',-.087,-.134,.082,.053);
 strut(park,alloy,[0,0,-.022],[0,0,.03],.007);
 strut(park,0x842f20,[-.038,0,.031],[.038,0,.031],.012);
 label(park,'PULL',0,0,.043,.054,.018);finish(park,false);
 plate(base,.063,-.123,.153,.102,'LIFT CONTROL',0x223039);
 addControl(board,base,left[12],.026,-.134,.013,.069,.055,true);
 addControl(board,base,left[13],.099,-.134,.013,.066,.055,true)
}
let utilityDimmer;
function utilityPanel(board,base){
 // Raised light bank, separate instrument rheostat and guarded indicator test.
 plate(base,-.048,.105,.193,.153,'EXT   /   LIGHTS');
 for(let i=0;i<3;i++)addControl(board,base,right[i],-.108+.06*i,.094,.014,.053,.079);
 for(const x of [-.138,.042])strut(base,steel,[x,.06,.028],[x,.128,.028],.0038);
 plate(base,.098,.105,.092,.153,'PANEL');
 for(let i=0;i<=10;i++){
  const a=(i-5)*.46;
  box(base,alloy,.098+.035*Math.sin(a),.095+.035*Math.cos(a),.014,.002,.006,.002).rotation.z=-a
 }
 utilityDimmer=dial(board,.098,.095,.015,.028,'panelLevel','Panel illumination');
 label(base,'DIM',.098,.046,.014,.045,.015);
 plate(base,-.093,-.023,.105,.096,'STORES',0x272d31);
 // Fictional dummy lever and test lamps are isolated from flight systems.
 const lever=movingHandle(board,'lampTest','STORES  /  lamp check',-.117,-.034,.039,.055);
 box(base,rubber,-.117,-.033,.014,.015,.055,.004);
 strut(lever,steel,[0,0,-.008],[0,0,.021],.004);
 strut(lever,0xc77b36,[-.015,0,.022],[.015,0,.022],.007);
 finish(lever,false);
 for(let i=0;i<2;i++){
  const y=-.019-i*.026;
  ring(base,steel,-.068,y,.016,.008,.002);
  utilityLamps.push(strut(board,offLamp,[-.068,y,.015],[-.068,y,.02],.007))
 }
 plate(base,.055,-.023,.179,.096,'CABIN   /   DISPLAYS');
 for(const [i,key] of [right[3],right[4],right[5]].entries())
  addControl(board,base,key,i*.055,-.034,.013,.049,.058);
 plate(base,-.05,-.13,.191,.103,'NAV   /   HOLD');
 [right[8],right[9],right[10],left[14]].forEach((v,i)=>addControl(board,base,v,-.118+i*.046,-.14,.013,.041,.049,true));
 plate(base,.097,-.13,.094,.103,'AIR');
 addControl(board,base,right[12],.076,-.14,.013,.039,.062);
 addControl(board,base,right[13],.118,-.14,.013,.039,.062)
}
const utilityLamps=[];
function animateHandles(ease,test){
 utilityDimmer.rotation.z=2.3-4.6*s.panelLevel;
 utilityLamps.forEach((lamp,i)=>lamp.material=test||s.lampTime>s.time?(i?amberLamp:greenLamp):offLamp);
 for(const {root:o,key:k,solid:pick} of mechanical){
  const move=(a,b)=>mix(a,b,ease*.84);
  if(s.body&&crewRig.limbs.some(a=>a.owner===s&&a.k===k&&s.time-a.start<a.duration*.34))continue;
  if(k==='lampTest')o.rotation.x=move(o.rotation.x,s.lampTime>s.time?-.54:.42);
  if(k==='down')o.position.y=move(o.position.y,s.down?-.025:.077);
  if(k==='flap')o.position.y=move(o.position.y,.082-s.flap*.038);
  if(k==='brake'){o.rotation.z=move(o.rotation.z,s.brake?.7:0);o.position.z=move(o.position.z,s.brake?.041:.021)}
  if(k==='airbrake')o.rotation.x=move(o.rotation.x,s.airbrake?-.36:.36);
  if(k==='open')o.rotation.z=move(o.rotation.z,s.open?.38:-.28);
  if(k==='engine')o.rotation.z=move(o.rotation.z,s.engine&&s.rpm<.98?-1.46:s.engine?-.72:.35);
  if(k==='fuelOn')o.rotation.z=move(o.rotation.z,s.fuelOn?-1.0:.8);
  if(k==='vectorDial'){
   o.rotation.x=move(o.rotation.x,(s.vectorGoal-45)*.012);
   o.position.y=move(o.position.y,(45-s.vectorGoal)*.00079)
  }
  pick.position.set(0,0,k==='vectorDial'?.093:.023).applyQuaternion(o.quaternion).add(o.position);pick.quaternion.copy(o.quaternion);
 }
 for(const light of gearLights)light.material=test?greenLamp:!s.live?offLamp:gearState()==='DN'?greenLamp:gearState()==='UP'?offLamp:amberLamp
}
for(let side of [-1,1]){
 const board=group(cabin,side*.577,-.451,-.652),base=group(board);
 board.rotation.order='YXZ';board.rotation.y=-side*.61;board.rotation.x=-.40;
 banks.push(board);inspectPanel(board,.325,.39,.006,.48);
 bevel(base,instrument,0,0,-.083,.33,.41,.151,.022);
 bevel(base,lipMetal,0,0,-.013,.324,.391,.023,.012);
 bevel(base,0x12191c,0,0,-.006,.318,.383,.016,.011);
 fasten(base,.318,.382,.003);
 if(side<0)landingPanel(board,base);else utilityPanel(board,base);
 finish(base,false)
}
// Side rails, survival cell, seat, recessed footwell and rudder pedals.
bevel(shell,instrument,0,-.974,-.724,.885,.693,.137,.033);
bevel(shell,rubber,0,-.83,-1.092,1.85,1.224,.157,.03);
bevel(shell,rubber,0,-1.14,-.213,1.925,.26,1.879,.058);
bevel(shell,graphite,0,-.597,.575,1.67,1.42,.27,.14);
bevel(shell,rubber,0,-.335,.394,.604,.95,.186,.082);
bevel(shell,0x343935,0,-.27,.302,.536,.81,.116,.086);
bevel(shell,0x3a403c,0,-.751,.012,.665,.155,.613,.067);
bevel(shell,graphite,0,.08,.403,.396,.42,.25,.059);
for(let side of [-1,1]){
 let x=side*.908;
 bevel(shell,instrument,x,-.755,-.12,.308,1.037,1.60,.076);
 bevel(shell,enamel,side*.51,-.759,-.053,.33,.36,.78,.045);
 bevel(shell,rubber,side*.765,-.227,-.272,.164,.084,1.562,.018);
 bevel(shell,lipMetal,side*.737,-.186,-.262,.076,.014,1.524,.004);
 box(shell,black,side*.723,-.174,-.269,.018,.013,1.529);
 for(let i=0;i<19;i++){
  let z=-.964+i*.073;
  cyl(shell,boltColor,side*.748,-.176,z,.006,.006,.006,8);
  if(i%4===0){bevel(shell,steel,side*.712,-.24,z,.033,.054,.074,.009);box(shell,black,side*.692,-.241,z,.009,.012,.05)}
 }
 let pedal=group(cabin,side*.145,-.965,-.48);pedals.push(pedal);pedal.rotation.x=-.44;
 bevel(pedal,edge,0,0,0,.184,.198,.04,.016);
 for(let i=0;i<8;i++)box(pedal,black,0,-.077+i*.022,.022,.145,.009,.005);
 strut(shell,titanium,[side*.125,-1.06,-.474],[side*.125,-.852,-.461],.026);
 // Console wells and cabling.
 let rail=group(shell,side*.516,-.557,-.057);rail.rotation.x=-PI/2;
 bevel(rail,cap,0,0,-.02,.288,.774,.047,.015);fasten(rail,.288,.766,.004);
 bevel(rail,rubber,0,.11,.004,.233,.451,.019,.013);
 for(let i=0;i<12;i++)box(rail,graphite,0,-.156-i*.016,.009,.19,.007,.005);
 pipe(shell,black,[[side*.417,-.546,-.411],[side*.394,-.544,-.294],[side*.36,-.566,-.055],[side*.429,-.537,.183]],.014);
 // Coaming wings extend out over the avionics bays.
 let wedge=group(shell,side*.57,-.21,-.798);wedge.rotation.y=-side*.615;
 bevel(wedge,rubber,0,0,-.05,.343,.064,.379,.025);
 bevel(wedge,cap,0,-.001,.122,.343,.035,.037,.012);
 for(let i=0;i<17;i++)box(wedge,graphite,-.137+i*.017,.034,-.023,.009,.003,.134);
 for(let i=0;i<4;i++)bolt(wedge,-.123+.082*i,0,.14,.004);
 strut(shell,black,[side*.703,-.232,-.32],[side*.74,-.201,-.699],.035);
 strut(shell,edge,[side*.67,-.239,-.324],[side*.734,-.188,-.759],.013);
 let handle=group(cabin,side*.73,-.286,-.397);handle.rotation.y=-side*1.51;
 if(side<0){
  const latch=movingHandle(handle,'open','Canopy latch  /  O',0,0,.166,.041);
  label(handle,'CANOPY',0,-.047,.003,.154,.036,'#f5c24d','#14181c');handle=latch
 }
 bevel(handle,black,0,0,0,.16,.054,.026,.006);
 for(let i=-3;i<=3;i++)box(handle,warn,i*.02,0,.014,.011,.046,.002).rotation.z=-.36;
 if(side>0)label(handle,'CAUTION',0,-.047,.003,.154,.036,'#f5c24d','#14181c');
}
// Upper glare shield with rolled lip, vents and warning stripes.
bevel(shell,instrument,0,-.215,-1.065,1.015,.109,.426,.053);
bevel(shell,rubber,0,-.192,-.981,.94,.064,.411,.026);
bevel(shell,cap,0,-.19,-.78,.904,.026,.025,.009);
for(let i of [-1,1]){
 let o=group(shell,i*.344,-.153,-.973);
 for(let j=0;j<13;j++)box(o,rubber,.012*j-.072,0,0,.006,.004,.204);
 for(let j=0;j<3;j++)bolt(shell,i*(.289+.057*j),-.19,-.765,.004)
}
bevel(shell,rubber,0,-.156,-.98,.467,.038,.267,.012);
bevel(shell,0x193437,0,-.135,-.987,.372,.011,.135,.005);

for(let i of [-1,1]){
 bevel(shell,graphite,i*.638,-.986,-.904,.414,.673,.25,.025);
 bevel(shell,black,i*.723,-.225,-.798,.25,.111,.277,.028);
 let aux=group(shell,i*.549,-.624,-.493);aux.rotation.x=-.679;
 bevel(aux,cap,0,0,0,.236,.063,.035,.008);
 for(let j=0;j<7;j++)box(aux,rubber,(j-3)*.029,0,.018,.018,.043,.003);
 pipe(shell,rubber,[[.436*i,-.654,-.494],[.46*i,-.636,-.489],[.49*i,-.582,-.461],[.535*i,-.592,-.465]],.009);
 for(let j=0;j<11;j++)box(shell,cap,i*(.19+.016*j),-.224,-.845,.009,.019,.016);
}

for(let i of [-1,1]){
 for(let j=0;j<3;j++)pipe(shell,j===1?0x635f50:black,[[i*(.36+j*.009),-.525,-.621],[i*(.385+j*.009),-.601,-.598],[i*(.401+j*.009),-.638,-.513]],.004);
 for(let j=0;j<26;j++)box(shell,0x53595e,i*(.06+.36*rand()),-.188+rand()*.008,-.767,rand()*.014,.00065,.001);
}
finish(shell,false);
// The canopy pivots around the front sill. The hoop has a double seal and visible lock bolts.
const rimPoints=[];
for(let i=0;i<=32;i++){
 let a=i*PI/32;
 rimPoints.push([.739*Math.cos(a),.096+.715*Math.sin(a)**.81,.577+.108*Math.sin(a)])
}
pipe(bow,rubber,rimPoints,.032,12);pipe(bow,lipMetal,rimPoints.map(([x,y,z])=>[x*.993,y-.001,z+.026]),.013);
for(let j=0;j<=32;j+=2){let [x,y,z]=rimPoints[j];bolt(bow,x*.993,y,z+.038,.005)}
for(let i of [-1,1]){
 pipe(bow,graphite,[[i*.412,.071,.052],[i*.739,.09,.579],[i*.742,.092,1.248],[i*.655,.118,1.634]],.026);
 bevel(bow,lipMetal,i*.715,.177,.628,.056,.176,.068,.016);
 for(let j=0;j<2;j++)bolt(bow,i*.714,.13+j*.085,.663,.007);
}
const plexi=new T.MeshStandardMaterial({color:0xbcd8db,metalness:.28,roughness:.29,transparent:true,opacity:.063,side:T.DoubleSide,depthWrite:false});
bubble(bow,[[.035,.36,.081,.143],[.579,.746,.094,.821],[1.23,.76,.08,.89],[1.69,.63,.082,.74]],plexi,rubber,.012);
finish(bow,false);
const quadrant=group(cabin,-.652,-.454,-.343);
quadrant.rotation.x=-PI/2;quadrant.rotation.y=.48;
inspectPanel(quadrant,.094,.28,.01,.39);
const slot=group(quadrant);
bevel(slot,graphite,0,0,0,.099,.268,.024,.009);
bevel(slot,black,-.015,0,.014,.019,.19,.007,.003);
for(let i=0;i<=6;i++){
 const y=.083-i*.0276;
 box(slot,i===6?0x54c3de:boltColor,0,y,.016,.014,.0025,.002);
 label(slot,''+(i*15),.023,y,.016,.033,.021)
}
label(slot,'VECTOR',0,.113,.014,.079,.023);
label(slot,'0 – 90',0,-.111,.014,.077,.021);
finish(slot,false);
const vectorArm=movingHandle(quadrant,'vectorDial','Vector angle  /  drag · wheel · PgUp PgDn',-.015,0,.066,.062);
strut(vectorArm,steel,[0,0,-.003],[0,0,.097],.008);
bevel(vectorArm,0x37697b,0,0,.095,.065,.039,.036,.008);
for(let i=-2;i<=2;i++)box(vectorArm,0x94c1c4,i*.009,0,.114,.003,.029,.001);
finish(vectorArm,false);
const vectorPick=mechanical.at(-1).solid;
const railPick=pickSolid(quadrant,'vectorDial','Vector angle  /  drag · wheel',.018,0,.022,.045,.196,.023);

const throttle=group(cabin,-.489,-.487,-.164),stick=group(cabin,.48,-.497,-.147);
for(let side of [-1,1]){
 let r=group(cabin,side*.488,-.515,-.206);r.rotation.x=-PI/2;
 if(side<0){
  for(let i of [-1,1]){box(r,edge,.055*i,0,.009,.018,.355,.017);box(r,rubber,.054*i,0,.019,.008,.336,.007)}
  for(let j=0;j<=20;j++)box(r,0xbabfbc,-.085,.152-j*.015,.017,j%5?.012:.028,.002,.003);
  label(r,'MAX',0,.19,.012,.104,.031);label(r,'IDLE',0,-.17,.012,.102,.03)
 }else{
  // Moulded rubber bellows between the grip and the mounting plate.
  for(let j=0;j<8;j++){
   const radius=.089-j*.0066;
   cyl(r,0x17191b,0,-.058,.018+j*.01,radius,.011,radius-.006,32).rotation.x=PI/2;
   ring(r,0x282d31,0,-.058,.022+j*.010,radius-.003,.004,32)
  }
 }
 finish(r,false)
}
for(let i of [-1,1])strut(throttle,alloy,[i*.053,-.033,0],[i*.053,.057,0],.015);
bevel(throttle,graphite,0,.066,0,.18,.079,.1,.019);
strut(throttle,rubber,[-.096,.086,-.009],[.096,.086,-.009],.039,.039,24);
for(let i=0;i<7;i++)strut(throttle,cap,[-.088+i*.028,.086,-.009],[-.085+i*.028,.086,-.009],.04);
bevel(throttle,warn,.076,.103,.026,.023,.035,.015,.004);
label(throttle,'THR',0,.067,.051,.089,.031);
for(const side of [-1,1]){
 strut(throttle,edge,[side*.099,.086,-.009],[side*.109,.086,-.009],.037,.033,24);
 strut(throttle,graphite,[side*.109,.086,-.009],[side*.113,.086,-.009],.025,.024,24);
 strut(throttle,alloy,[side*.113,.086,-.009],[side*.114,.086,-.009],.012,.011,16)
}
for(let i=-3;i<=3;i++)box(throttle,edge,i*.015,.033,.044,.007,.025,.005);
finish(throttle,false);
pickSolid(throttle,'throttle','Throttle  /  drag or wheel',0,.155,0,.103,.11,.108);
pipe(stick,rubber,[[0,-.008,0],[0,.091,0],[-.025,.176,-.027],[-.027,.221,-.063]],.039,15);
bevel(stick,graphite,-.02,.209,-.055,.112,.115,.089,.022);
bevel(stick,rubber,-.02,.209,-.013,.101,.098,.026,.014);
const gripKeys=[],gripFace=group(stick,-.051,.003,.003);
gripFace.rotation.y=-.95;gripFace.rotation.x=-.39;gripFace.position.y=.021;gripFace.position.z=.069;
bevel(gripFace,graphite,-.021,.211,-.008,.096,.094,.03,.012);
for(let [x,y,col,k] of [[-.04,.229,0x99422b,'ack'],[.001,.214,steel,'up'],[-.037,.185,0x47494a,'dn']]){
 let button=group(gripFace,x,y,0);gripKeys.push({button,k});
 pickSolid(gripFace,k,{ack:'Master caution',up:'Trim up',dn:'Trim down'}[k],x,y,.021,.035,.036,.018);
 strut(gripFace,black,[x,y,-.006],[x,y,.014],.019);
 strut(button,col,[0,0,.013],[0,0,.022],.016,.013)
}
for(let j=0;j<5;j++)strut(stick,graphite,[-.015,.059+j*.018,-.012],[-.015,.065+j*.018,-.013],.044);
const staticGrip=group(stick);
for(const child of [...stick.children])if(child!==gripFace&&child!==staticGrip&&!clickable.includes(child)&&!gripKeys.some(o=>o.button===child))staticGrip.add(child);
finish(staticGrip,false);
pickSolid(stick,'mouse','Flight stick  /  M',-.015,.069,-.028,.115,.134,.092);
const standby=group(cabin,0,-.735,-.564);standby.rotation.x=-.66;inspectPanel(standby,.25,.22,.032,.36);
const auxPlate=group(standby),guards=[],dials=[];
bevel(auxPlate,enamel,0,0,0,.249,.219,.069,.017);fasten(auxPlate,.248,.219,.034);
label(auxPlate,'FLIGHT  /  ASSIST',0,.091,.035,.154,.018);
const auxKeys=[
 ['ack','CAUT','Master caution reset'],['parkAuto','A-BRK','Automatic landing brake'],['timer','TIME','Chronometer'],
 ...left.slice(16,19),
 ['refuel','REFILL','Refuel on deck'],left[19],['full','MAX','Max thrust']
];
for(let i=0;i<9;i++){
 const x=.073*(i%3-1),y=.055-.058*Math.floor(i/3);
 addControl(standby,auxPlate,auxKeys[i],x,y,.035,.066,.048,true);
 if(i===6||i===8){
  const k=i===6?'guardFuel':'guardMax',g=group(standby,x,y+.026,.059);
  strut(auxPlate,steel,[x-.036,y+.026,.059],[x+.036,y+.026,.059],.004);
  for(const side of [-1,1])box(g,0xb3672b,side*.032,-.025,0,.005,.048,.008);
  box(g,graphite,0,-.044,0,.064,.012,.008);
  for(let j=-2;j<=2;j++)box(g,warn,j*.012,-.044,.004,.006,.011,.001).rotation.z=-.36;
  box(g,0x834621,0,-.005,0,.064,.008,.008);
  finish(g,false);guards.push({k,g});
  pickSolid(g,k,'Safety cover  /  '+auxKeys[i][1],0,-.025,0,.069,.051,.011)
 }
}
finish(auxPlate,false);
const {needles,gauges,update:updateGauges}=buildStandby();
const sideDecks=buildSideDecks();
// HUD symbology is a transparent emissive surface attached to a solid combiner.
const hTex=canvasTex(1536,820,()=>{});hTex.generateMipmaps=false;hTex.minFilter=T.LinearFilter;
const hudGlass=group(cabin,0,.004,-1.022);hudGlass.rotation.x=-.16;
flat(hudGlass,new T.MeshStandardMaterial({color:0x256858,metalness:.32,roughness:.18,transparent:true,opacity:.185,depthWrite:false,side:T.DoubleSide}),0,0,0,.51,.273);
const sym=flat(hudGlass,new T.MeshBasicMaterial({map:hTex,transparent:true,depthWrite:false,toneMapped:false}),0,0,.002,.51,.273);
sym.renderOrder=9;sym.material.color.setRGB(1,1.23,1);
for(let side of [-1,1]){
 let x=side*.253;
 strut(hudGlass,edge,[x,-.145,0],[x,.112,0],.004,.002);
 strut(hudGlass,graphite,[x,-.156,.042],[x,-.068,.002],.014,.008);
 strut(hudGlass,boltColor,[x,-.11,.015],[x,-.11,.031],.006)
}
atlas.needsUpdate=true;
const ray=new T.Raycaster(),ndc=new T.Vector2(),intersections=[];
function pick3D(x,y){
 if(s.cam||flyingMouse()||help||pause||s.crash||drag)return;
 ray.setFromCamera(ndc.set(x/W*2-1,1-2*y/H),head);
 intersections.length=0;ray.intersectObjects(clickable,false,intersections);
 const hit=intersections[0];if(!hit)return;
 if(hit.object!==screenPlane){
  const data=hit.object.userData;
  if(data.k==='full'&&!s.guardMax||data.k==='refuel'&&!s.guardFuel)return;
  return data
 }
 const u=hit.uv.x*1536,v=(1-hit.uv.y)*568,i=Math.min(2,Math.floor(u/512)),a=u-i*512;
 const b=zones[i].find(z=>a>=z.x&&a<=z.x+z.w&&v>=z.y&&v<=z.y+z.h);
 if(b)return {point:hit.point.clone(),k:b.k,label:b.label,touch:true,panel:i,ratio:clamp((a-b.x)/b.w)}
}
function hudProfile(){
 return s.vtol||s.vector>.01?'VTOL':s.gear>0&&!s.ground?'LANDING':'FLIGHT'
}
function refreshDisplays(){
 const saved=c;
 if(displayInView()){renderPanels();c=saved}
 sym.updateWorldMatrix(true,false);
 if(!sym.visible||!screenFrustum.intersectsObject(sym))return;
 c=hTex.image.getContext('2d');c.save();c.setTransform(2,0,0,2,768,410);c.clearRect(-384,-205,768,410);
 const mode=hudProfile(),lift=mode==='VTOL',landing=mode==='LANDING';
 const green='#87ffad',ink='#021508',groundHeight=Math.max(0,Math.round(s.y-s.floor));
 c.lineJoin=c.lineCap='round';
 function read(t,x,y,size,color=green,width=200){
  c.font='bold '+size+'px '+mono;c.textAlign='center';c.textBaseline='middle';
  c.lineWidth=5;c.strokeStyle='#001708dc';c.strokeText(String(t),x,y,width);
  c.fillStyle=color;c.fillText(String(t),x,y,width)
 }
 function stroke(x,y,a,b,w=3){
  line(x,y,a,b,'#001e108f',w+3);line(x,y,a,b,green,w)
 }
 // Keep the flight path marker at the same optical position when scaling the glass.
 const scale=s.hudSize/140,offset=hudGlass.position.y*410/(.273*hudGlass.scale.y*Math.cos(.16));
 const center=clamp(offset,-30,82);
 c.save();c.beginPath();c.rect(-169,-113,338,219);c.clip();c.translate(0,center);c.rotate(s.bank);
 const spacing=1040/scale;
 for(let i=-18;i<=18;i++){
  const y=(s.pitch-i*5*rad)*spacing;
  if(Math.abs(y)>237)continue;
  c.setLineDash(i<0?[12,9]:[]);
  for(const side of [-1,1])stroke(side*47,y,side*(i?104:158),y,i?2:4);
  c.setLineDash([]);
  if(i)read(i*5,134,y,25)
 }
 c.restore();
 const x=clamp((lift?s.drift*8:-s.slip*1040)/scale,-127,127);
 const y=clamp(center+(lift?-s.travel*7:s.alpha*1040)/scale,-88,88);
 arc(x,y,13,ink,0,7,7);arc(x,y,13,green,0,7,3);
 stroke(x-36,y,x-13,y);stroke(x+13,y,x+36,y);stroke(x,y-14,x,y-27);
 const hdg=heading(),bearing=a=>String((a+360)%360).padStart(3,'0');
 for(let i=-4;i<=4;i++){
  let d=10*Math.round(hdg/10)+10*i,u=(d-hdg)*9;
  if(Math.abs(u)>344||Math.abs(u)<69)continue;
  stroke(u,-145,u,-135,2);if(d%20===0)read(bearing(d),u,-168,29)
 }
 box2(-57,-194,114,58,'#03150eba',3,green,3);read(bearing(hdg),0,-163,42);
 for(let side of [-1,1]){
  const x=side*276;
  box2(x-99,-44,198,85,'#051b12ac',4,green,3);
  read(s.hover?(side<0?Math.hypot(s.velocity.x,s.velocity.z):Math.max(0,s.y-s.floor)).toFixed(1):side<0?knots():feet(),x,1,58,green,187);
  read(s.hover?(side<0?'M/S':'AGL M'):side<0?'KTS':'FT',x,-77,32);
  read(side<0?'THR '+pct(s.thrust):s.vy.toFixed(1)+' M/S',x,81,33,green,207)
 }
 read(lift?'VEC '+Math.round(s.vector*90)+'°':landing?'GEAR '+gearState():'G '+s.load.toFixed(1),-264,157,36);
 read('AGL '+groundHeight+' M',256,157,34,green,238);
 const note=s.stall?'STALL':s.hover?holdMode():s.brake?'PARK':s.mach>.84?'M '+s.mach.toFixed(2):s.hold?'ALT HOLD':burn>.1?'A/B':lift&&vectorState()||mode;
 read(note,0,157,34,s.stall?amber:green,163);
 c.restore();hTex.needsUpdate=true;c=saved
}
// The world matrices of moving components remain the source of each instance pose.
const dynamicSets=new Map(),instances=[];
function instancePart(mesh,tag){
 let bucket=dynamicSets.get(tag);
 if(!bucket){bucket={parts:[]};dynamicSets.set(tag,bucket)}
 bucket.parts.push(mesh);mesh.visible=false
}
for(const o of controls){
 instancePart(o.halo,'halo');instancePart(o.led,'led');
 if(o.lever)o.moving.children.forEach((m,i)=>instancePart(m,'lever'+i));
 else instancePart(o.moving.children[0],'cap:'+o.w+':'+o.h);
}

for(const [tag,b] of dynamicSets){
 const item=b.parts[0],material=item.material.clone();material.color.set(0xffffff);
 const batch=new T.InstancedMesh(item.geometry,material,b.parts.length);
 batch.frustumCulled=false;batch.instanceMatrix.setUsage(T.DynamicDrawUsage);cabin.add(batch);
 instances.push({batch,parts:b.parts})
}
function refreshInstances(){
 for(const {batch,parts} of instances){
  for(let i=0;i<parts.length;i++){
   const m=parts[i];m.updateWorldMatrix(true,false);
   batch.setMatrixAt(i,m.matrixWorld);batch.setColorAt(i,m.material.color)
  }
  batch.instanceMatrix.needsUpdate=true;batch.instanceColor.needsUpdate=true
 }
}
let lastDisplay=-1,wasLive=false;
// First person rig in the same coordinate system as the instruments.
// Positive y on each sleeve runs along the bone. The knuckles point down -z.
function buildCrew(){
 const rig=group(cabin),limbs=[],olive=0x39434b,fold=0x242b32,thread=0x59626a,hide=0x191d20,stitch=0x373c3c;
 const axis=vec(0,1,0),along=vec(),pole=vec(),joint=vec(),normal=vec(),targetPoint=vec();
 const pose=new T.Quaternion(),neutral=new T.Quaternion(),turn=new T.Quaternion(),rot=new T.Euler();
 const knot=(p,col,x,y,z,a,b,d)=>{const o=mesh(p,new T.SphereGeometry(1,10,7),col,x,y,z);o.scale.set(a,b,d);return o};
 const watch=canvasTex(160,80,()=>{}),lcd=watch.image.getContext('2d');
 let minute=-1;
 const chest=group(rig,0,-.389,.083);
 knot(chest,olive,0,-.025,0,.248,.306,.154);
 bevel(chest,fold,0,-.018,-.068,.376,.436,.163,.044);
 bevel(chest,hide,0,-.212,-.04,.444,.072,.19,.019);
 bevel(chest,steel,0,-.212,-.145,.086,.061,.018,.009);
 ring(chest,graphite,0,-.212,-.158,.021,.006);
 for(const side of [-1,1]){
  const x=side*.157;
  knot(chest,olive,side*.21,.177,0,.102,.095,.107);
  const web=group(chest,x,0,-.135);web.rotation.z=-side*.13;
  bevel(web,0x171e22,0,0,0,.06,.412,.029);
  for(const edge of [-1,1])box(web,thread,edge*.023,0,-.016,.0018,.434,.002);
  bevel(web,steel,0,.046,-.019,.07,.065,.016);
  box(web,hide,0,.046,-.028,.051,.045,.005);
  for(const y of [.035,.057])box(web,boltColor,0,y,-.032,.055,.005,.004);
  bevel(chest,olive,side*.076,-.111,-.161,.127,.121,.039,.013);
  bevel(chest,fold,side*.076,-.077,-.183,.129,.045,.01);
  knot(chest,steel,side*.076,-.085,-.19,.007,.007,.004)
 }
 const hose=new T.CatmullRomCurve3([vec(-.178,-.154,-.178),vec(-.235,-.045,-.231),vec(-.212,.101,-.206),vec(-.131,.218,-.165)]);
 mesh(chest,new T.TubeGeometry(hose,32,.021,10),hide);
 for(let j=0;j<38;j++){
  const pt=hose.getPointAt(j/38),rib=ring(chest,fold,pt.x,pt.y,pt.z,.021,.0028,10);
  rib.quaternion.setFromUnitVectors(vec(0,0,1),hose.getTangentAt(j/38))
 }
 finish(chest,false);
 function fabric(profile){
  const part=group(rig);
  for(let i=1;i<profile.length;i++){
   const [y,r]=profile[i-1],[end,R]=profile[i];
   cyl(part,i%4===0?fold:olive,0,(y+end)*.5,0,R,end-y,r,12)
  }
  return part
 }
 function bone(part,a,b){
  along.subVectors(b,a);part.position.copy(a);
  part.scale.y=along.length();part.quaternion.setFromUnitVectors(axis,along.normalize())
 }
 for(const side of [-1,1]){
  const x=side*.181,hip=vec(side*.142,-.619,.072),foot=vec(),knee=vec();
  const thigh=fabric([[0,.106],[.38,.101],[.42,.107],[.47,.095],[.75,.091],[.88,.093],[.93,.084],[1,.081]]);
  knot(thigh,olive,0,1,0,.081,.16,.082);
  for(const a of [-1,1])box(thigh,thread,.057*a,.535,.073,.003,.66,.004);
  bevel(thigh,fold,0,.935,.076,.12,.26,.025,.01);
  finish(thigh,false);
  const shin=fabric([[0,.081],[.23,.076],[.27,.081],[.31,.071],[.49,.068],[.68,.062],[.74,.067],[1,.059]]);
  finish(shin,false);
  const boot=group(rig);
  knot(boot,hide,0,0,0,.062,.105,.071);
  knot(boot,rubber,0,.037,-.043,.062,.113,.045);
  for(let i=-2;i<=2;i++)box(boot,stitch,0,.023*i,.057,.069,.006,.007);
  finish(boot,false);
  const upper=fabric([[0,.087],[.14,.083],[.31,.079],[.44,.078],[.51,.075],[.79,.068],[.84,.072],[.89,.062],[1,.062]]);
  knot(upper,olive,0,1,0,.062,.185,.061);
  finish(upper,false);
  const sleeve=fabric([[0,.061],[.12,.064],[.18,.068],[.22,.063],[.37,.065],[.45,.059],[.67,.054],[.71,.059],[.79,.047],[.83,.052],[.87,.045],[1,.041]]);
  cyl(sleeve,hide,0,.93,0,.043,.16,.046,12);
  cyl(sleeve,stitch,0,.883,0,.047,.035,.047,12);finish(sleeve,false);
  if(side<0){
   const casework=group(sleeve,0,.884,.049);
   bevel(casework,hide,0,0,0,.067,.135,.016,.007);
   flat(casework,new T.MeshBasicMaterial({map:watch}),0,0,.009,.054,.084)
  }
  const hand=group(rig),palm=group(hand);
  knot(palm,hide,0,0,-.031,.054,.035,.067);
  bevel(palm,stitch,0,.027,-.038,.073,.018,.059,.008);
  for(let i=0;i<4;i++)knot(palm,rubber,side*(i-1.5)*.023,.019,-.069,.013,.013,.016);
  strut(palm,hide,[-side*.034,0,-.024],[-side*.058,-.028,-.048],.021,.016);
  strut(palm,hide,[-side*.058,-.028,-.048],[-side*.053,-.051,-.072],.016,.013);
  finish(palm,false);
  const fingers=[];
  for(let j=0;j<4;j++){
   const len=[.069,.073,.066,.054][j],f=group(hand,side*(j-1.5)*.022,.003,-.068);
   strut(f,hide,[0,0,0],[0,0,-len*.56],.012,.011,8);
   knot(f,stitch,0,0,-len*.53,.011,.011,.011);
   const tip=group(f,0,0,-len*.54);
   strut(tip,hide,[0,0,0],[0,0,-len*.46],.011,.009,8);
   knot(tip,hide,0,0,-len*.46,.009,.009,.009);
   finish(tip,false);fingers.push({f,tip})
  }
  limbs.push({side,upper,sleeve,hand,fingers,thigh,shin,boot,hip,x,knee,foot,shoulder:vec(.236*side,-.196,.081),aim:vec(),goal:vec(),wrist:vec(),start:-1,object:null,owner:null,kind:''})
 }
 const aliases={status:'page:2:7',angleUp:'vectorDial',angleDn:'vectorDial',flapUp:'flap',flapDn:'flap',range:'mapScale', 'eo:toggle':'page:2:11'};
 function reach(key,hit){
  if(s.cam||pause||help||!s.body||key==='mouse'||key==='throttle')return;
  const k=aliases[key]||(key.startsWith('adj:')?key.split(':')[1]:key);
  let obj=hit?.object||clickable.find(o=>o.userData.k===k);
  if(hit?.point||(!obj&&k.startsWith('page:'))){
   obj=screenPlane;
   if(hit?.point)targetPoint.copy(hit.point);
   else{
    const [,i,j]=k.split(':').map(Number),z=zones[i]?.find(b=>b.k===k);
    if(!z)return;
    screenPlane.localToWorld(targetPoint.set(((i*512+z.x+z.w*.5)/1536-.5)*.773,(.5-(z.y+z.h*.5)/568)*.284,0))
   }
  }else if(obj)obj.getWorldPosition(targetPoint);else return;
  const arm=limbs[+(targetPoint.x>0)];
  const repeat=arm.k===k&&arm.owner===s&&s.time-arm.start<arm.duration*.7;
  // Start a redirected reach from the current pose, avoiding a snap to the grip.
  if(!repeat&&arm.owner===s&&s.time-arm.start<arm.duration){
   arm.from=arm.wrist.clone();arm.pose=arm.hand.quaternion.clone()
  }else if(!repeat)arm.from=null;
  arm.object=obj;arm.owner=s;arm.aim.copy(targetPoint);if(!repeat)arm.start=s.time;
  arm.kind=['vectorDial','down','flap','brake','open','fuelOn','engine'].includes(k)?'grip':knobs[k]?'twist':switchKeys.has(k)?'flick':'tap';
  if(repeat)arm.start=Math.max(arm.start,s.time-.45*arm.duration);
  arm.k=k;arm.duration=arm.kind==='grip'?.69:arm.kind==='tap'?.39:.49
 }
 function update(){
  rig.visible=s.body;if(!s.body)return;
  const clock=Math.floor(weather.hour*60);
  if(clock!==minute){
   minute=clock;lcd.fillStyle='#121c1a';lcd.fillRect(0,0,160,80);
   lcd.font='bold 48px monospace';lcd.fillStyle='#a5ebc3';lcd.textAlign='center';
   lcd.fillText(stamp(clock),80,57);watch.needsUpdate=true
  }
  chest.position.y=-.389+.003*Math.sin(s.time*2.1)-.002*clamp(s.load-1,0,4);
  chest.rotation.y=-.29*clamp(actualX/2.25,-1,1);
  chest.rotation.x=-.05-.09*clamp(-actualY);
  chest.updateMatrixWorld(true);
  for(const a of limbs){
   const {side,x,thigh,shin,boot,hip,knee,foot,shoulder,wrist,hand,object,kind}=a;
   const yaw=side*s.yawInput;
   knee.set(x,-.608+.009*yaw,-.276-.021*yaw);foot.set(.145*side,-.941,-.426-.047*yaw);
   bone(thigh,hip,knee);bone(shin,knee,foot);boot.position.copy(foot);boot.rotation.x=-.44;
   shoulder.set(.236*side,.193,0).applyMatrix4(chest.matrixWorld);
   const left=side<0,grip=left?throttle:stick;
   grip.localToWorld(wrist.set(left?.014:.049,left?.135:.136,left?.04:.036));
   grip.getWorldQuaternion(pose);pose.multiply(neutral.setFromEuler(rot.set(left?-.12:.04,left?.09:.61,left?-.16:1.37)));
   let t=a.owner===s?(s.time-a.start)/a.duration:2;
   if(a.owner===s&&object&&drag===a.k&&t>.49){a.start=s.time-a.duration*.49;t=.49}
   const weight=smooth(clamp(Math.min(t/.43,(1-t)/.4)));
   if(weight>0){
    if(a.from&&t<.43){wrist.copy(a.from);pose.copy(a.pose)}
    if(object!==screenPlane)object.getWorldPosition(a.aim);
    object.getWorldQuaternion(turn);
    if(kind==='twist')turn.multiply(neutral.setFromEuler(rot.set(0,0,(t-.4)*1.3)));
    const depth=kind==='grip'?.088:kind==='tap'?.141:.119;
    normal.set(side*.029,kind==='grip'?.034:.003,depth).applyQuaternion(turn);
    a.goal.copy(a.aim).add(normal);wrist.lerp(a.goal,weight);
    wrist.y+=Math.sin(PI*weight)*.045;pose.slerp(turn,weight)
   }
   // Solve two segments in the shoulder/wrist plane, elbows out and down.
   along.subVectors(wrist,shoulder);
   // Let the shoulder advance before limiting the hand to the reach envelope.
   const extension=clamp(along.length()-.704,0,.09);
   along.normalize();shoulder.addScaledVector(along,extension);
   const length=clamp(shoulder.distanceTo(wrist),.119,.704);
   wrist.copy(shoulder).addScaledVector(along,length);
   pole.set(.15*side,-1,.61);pole.addScaledVector(along,-pole.dot(along)).normalize();
   const bend=Math.sqrt(Math.max(.001,.355**2-length*length*.25));
   joint.lerpVectors(shoulder,wrist,.5).addScaledVector(pole,bend);
   bone(a.upper,shoulder,joint);bone(a.sleeve,joint,wrist);
   hand.position.copy(wrist);hand.quaternion.copy(pose);
   a.fingers.forEach(({f,tip},j)=>{
    const stretch=j===0&&kind!=='grip';
    const curl=mix(left?.49:.82,stretch?.05:kind==='grip'?.83:1.15,weight);
    f.rotation.x=-curl;tip.rotation.x=-(stretch?mix(.96,.05,weight):1.01)
   })
  }
 }
 return {rig,limbs,reach,update}
}
const crewRig=buildCrew();

function updateCabin(dt){
 bow.rotation.x=-.993*s.canopy;
 updateLighting();sideDecks.update();
 plexi.opacity=.049+s.fog;
 cabinSun.position.copy(sunDir).applyQuaternion(tmpQ.copy(s.orientation).invert());
 sym.visible=!!(s.live&&s.boot>2.52&&s.hud);sym.material.opacity=s.hudBright*(s.hudAuto?1-.3*weather.dark:1);
 const glassScale=s.hudSize/100;
 hudGlass.scale.set(glassScale,glassScale,1);
 hudGlass.position.y=.134*(glassScale-1)-.002;
 throttle.position.z=-.106-s.power*.265;throttle.rotation.x=-.12*s.power;
 stick.rotation.x=s.pitchInput*.32;stick.rotation.z=-s.rollInput*.36;
 const test=s.live&&s.test>s.time,sweep=test?Math.sin(PI*(s.test-s.time)/2.6):s.boot>0&&s.boot<2.5?Math.sin(PI*s.boot/2.5):0;
 updateGauges(dt,test,sweep);
 const ease=1-Math.exp(-dt*22);
 for(const {g,k} of dials)g.rotation.z=2.3-4.6*s[k];
 brightDial.rotation.z=2.3-4.6*s.brightness;
 rangeDial.rotation.z=2.3-Math.log2(s.range*2)*.76;
 for(const {g,k} of guards)g.rotation.x=mix(g.rotation.x,s[k]?-1.96:0,ease*.52);
 for(const {button,k} of gripKeys)button.position.z=mix(button.position.z,k===lastPress&&performance.now()<pressEnd?-.005:0,ease);
 const guide=step()[0],alert=caution(),now=performance.now();
 for(let o of controls){
  let on=o.k==='stores'?s.pages[2]===10:o.k==='training'?!!stores.mode:
   o.k==='preview'?stores.state(stores.current)==='READY':deckActive(o.k),active=o.k===lastPress&&now<pressEnd||s.body&&crewRig.limbs.some(a=>a.owner===s&&a.k===o.k&&s.time-a.start<a.duration*.75);
  const pressing=crewRig.limbs.some(a=>a.owner===s&&a.k===o.k&&(s.time-a.start)/a.duration<.4);
  if(pressing&&s.body)continue;
  if(o.lever)o.moving.rotation.x=mix(o.moving.rotation.x,on?-.393:.413,ease);
  else o.moving.position.z=mix(o.moving.position.z,active?.004:.009,ease);
  if(!o.lever)o.led.position.z=o.moving.position.z+.0102;
  o.led.material=test||powered()&&on?(o.k==='brake'||o.k==='open'?amberLamp:greenLamp):offLamp;
  if(o.k==='ack'&&alert&&nextAlarm()&&s.time%1<.6)o.led.material=amberLamp;
  o.halo.material=hovered===o.k?focusLamp:s.guide&&o.k===guide&&!s.quick?amberLamp:offLamp
 }
 animateHandles(ease,test);crewRig.update();
 for(const [i,p] of pedals.entries())p.position.z=-.48+(i?-1:1)*s.yawInput*.047;
 updateLamps(test,alert);
 refreshInstances();
 const active=s.live&&s.avionics;
 if(lastDisplay<0||wasLive!==active||active&&Math.abs(lastDisplay-s.time)>1/[14,24,30][s.quality]){
  wasLive=active;
  refreshDisplays();lastDisplay=s.time
 }
}
