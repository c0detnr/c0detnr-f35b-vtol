// Cockpit shell lives in pilot space. The second depth pass keeps close instruments sharp at altitude.
const cabin=new T.Scene(),head=new T.PerspectiveCamera(72,1,.018,7),shell=group(cabin),bow=group(cabin,0,-.28,-1.23);
const cabinSun=new T.DirectionalLight(0xfff5e2,2.4);
cabin.add(cabinSun,new T.HemisphereLight(0xdceeff,0x77899c,1.3));
const flood=add(cabin,new T.PointLight(0x9edfff,.14,1.88),0,.18,-.12);
cabin.background=null;cabin.environment=daylight;cabin.environmentIntensity=.31;
const enamel=metal(0x242a30,.22,.66),instrument=metal(0x171d23,.13,.65),cap=metal(0x383f43,.19,.48);
const rubber=0x0e1215,lipMetal=0x414952,boltColor=0x797f82,warn=0xe9aa3e;
const offLamp=new T.MeshBasicMaterial({color:0x0e1819}),greenLamp=new T.MeshBasicMaterial({color:0x52fbb5}),amberLamp=new T.MeshBasicMaterial({color:0xffb248}),focusLamp=new T.MeshBasicMaterial({color:0x8ceaff});
const clickable=[],controls=[],switchKeys=new Set(['open','bat','bus','fuelOn','brake','down','flap','nav','strobe','light','hud','north','assist','vol','labels','airbrake']);
let lastPress='',pressEnd=0;
function pickSolid(p,k,label,x,y,z,w,h,d){
 const o=box(p,black,x,y,z,w,h,d);o.visible=false;o.userData={k,label};clickable.push(o);return o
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
 return g
}
function addControl(frame,base,item,x,y,z,w,h,asButton=false){
 const [k,l,tip]=item,lever=switchKeys.has(k)&&!asButton;
 let p=group(base,x,y,z),socket=group(frame,x,y,z);
 bevel(p,rubber,0,0,.001,w,h,.008,.004);
 const moving=group(socket,0,lever?-.007:0,.009);
 if(lever){
  bevel(p,enamel,0,0,.005,w-.004,h-.004,.006,.003);
  label(p,l,0,h*.316,.0087,w-.008,.022);
  strut(p,black,[0,-.008,.007],[0,-.008,.011],.015,.014,8);
  strut(p,titanium,[0,-.008,.011],[0,-.008,.016],.012,.01,8);
  strut(moving,chrome,[0,0,.004],[0,0,.033],.0044,.004,12);
  strut(moving,k==='open'?warn:boltColor,[0,0,.029],[0,0,.045],.006,.007,12);
  strut(moving,trim,[0,0,.045],[0,0,.046],.006,.005,10);
  for(let side of [-1,1])box(p,boltColor,side*w*.34,-.006,.009,.002,.023,.0007)
 }else{
  bevel(moving,k==='engine'?0x9b3824:k==='vtol'?0x20536a:cap,0,0,.003,w-.006,h-.006,.012,.003);
  label(moving,l,0,.002,.0096,w-.011,Math.min(h*.69,.026));
 }
 const led=box(socket,offLamp,0,-h*.39,lever?.0089:.0192,lever?.017:w*.48,.003,.001);
 const halo=box(socket,offLamp,0,h*.48,.01,w*.88,.002,.002);
 controls.push({k,lever,moving,led,halo});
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
const screenPlane=flat(dash,screenMaterial,0,.009,.031,.773,.284);
const screenPicks=[];
for(let i=0;i<3;i++)screenPicks.push(pickSolid(dash,'','Ekranı merkeze al',(i-1)*.259,.009,.032,.25,.278,.003));
label(chassis,'VX–35',-.341,.175,.018,.087,.021);
label(chassis,'FLIGHT DISPLAY',.309,.175,.018,.149,.021);
const masterLamps=[];
for(let i=0;i<6;i++){
 let x=(i-2.5)*.076;
 box(chassis,rubber,x,.175,.018,.071,.023,.006);
 label(chassis,['BAT','BUS','FUEL','CABIN','RUN','VECT'][i],x,.175,.0216,.052,.017,'#d3dadb');
 masterLamps.push(box(dash,offLamp,x-.029,.175,.022,.005,.012,.001))
}
const row=[['pfd','PFD','Uçuş ekranını ortala'],['map','NAV','Haritayı ortala'],['sys','SYS','Motoru ortala'],['range','RNG','Menzil'],['near','NEAR','En yakın gemi'],['minus','BRT −','Parlaklığı azalt'],['plus','BRT +','Parlaklığı artır']];
row.forEach((item,i)=>addControl(dash,chassis,item,(i-3)*.085,-.166,.019,.078,.04,true));
const brightDial=dial(dash,-.356,-.166,.018,.026,'plus','Parlaklık • tekerlekle ayarla'),rangeDial=dial(dash,.356,-.166,.018,.026,'range','Harita menzili');
finish(chassis,false);
const banks=[];
for(let side of [-1,1]){
 let board=group(cabin,side*.577,-.451,-.652);board.rotation.order='YXZ';board.rotation.y=-side*.61;board.rotation.x=-.40;banks.push(board);
 let base=group(board);
 bevel(base,instrument,0,.001,-.083,.33,.41,.151,.022);
 bevel(base,lipMetal,0,0,-.013,.324,.391,.023,.012);
 bevel(base,enamel,0,0,-.006,.318,.383,.016,.011);
 fasten(base,.318,.382,.003);
 const title=side<0?'POWER   /   FLIGHT':'LIGHTS   /   NAV';
 label(base,title,0,.168,.004,.192,.025,'#b4c3cb');
 const list=side===-1?left:right;
 list.forEach((item,i)=>addControl(board,base,item,(i%4-1.5)*.074,.108-Math.floor(i/4)*.081,.004,.068,.073));
 for(let i of [-1,1]){bolt(base,i*.15,.065,.004,.003);bolt(base,i*.15,-.096,.004,.003)}
 finish(base,false);
}
// Side rails, survival cell, seat, recessed footwell and rudder pedals.
bevel(shell,instrument,0,-.974,-.724,.885,.693,.137,.033);
bevel(shell,rubber,0,-.83,-1.092,1.85,1.224,.157,.03);
bevel(shell,rubber,0,-1.14,-.213,1.925,.26,1.879,.058);
bevel(shell,graphite,0,-.597,.42,1.67,1.42,.27,.14);
bevel(shell,rubber,0,-.335,.25,.604,.95,.186,.082);
bevel(shell,0x343935,0,-.27,.15,.536,.81,.116,.086);
bevel(shell,0x3a403c,0,-.751,-.038,.665,.155,.613,.067);
bevel(shell,graphite,0,.08,.273,.433,.42,.25,.059);
for(let side of [-1,1]){
 let x=side*.908;
 bevel(shell,instrument,x,-.755,-.12,.308,1.037,1.358,.076);
 bevel(shell,enamel,side*.51,-.759,-.053,.33,.36,.78,.045);
 bevel(shell,rubber,side*.765,-.227,-.272,.164,.084,1.562,.018);
 bevel(shell,lipMetal,side*.737,-.186,-.262,.076,.014,1.524,.004);
 box(shell,black,side*.723,-.174,-.269,.018,.013,1.529);
 for(let i=0;i<19;i++){
  let z=-.964+i*.073;
  cyl(shell,boltColor,side*.748,-.176,z,.006,.006,.006,8);
  if(i%4===0){bevel(shell,steel,side*.712,-.24,z,.033,.054,.074,.009);box(shell,black,side*.692,-.241,z,.009,.012,.05)}
 }
 let harness=group(shell,side*.169,-.157,.069);harness.rotation.x=-.07;
 bevel(harness,0x3d453d,0,0,0,.083,.533,.029,.007);bevel(harness,steel,0,-.096,-.02,.099,.101,.024,.014);
 let pedal=group(shell,side*.145,-.918,-.433);pedal.rotation.x=-.44;
 bevel(pedal,edge,0,0,0,.184,.198,.04,.016);
 for(let i=0;i<8;i++)box(pedal,black,0,-.077+i*.022,.022,.145,.009,.005);
 strut(shell,titanium,[side*.125,-1.06,-.474],[side*.125,-.852,-.461],.026);
 // Console wells and cabling.
 let rail=group(shell,side*.491,-.557,-.086);rail.rotation.x=-PI/2;
 bevel(rail,cap,0,0,-.02,.288,.774,.047,.015);fasten(rail,.288,.766,.004);
 bevel(rail,rubber,0,.11,.004,.233,.451,.019,.013);
 for(let i=0;i<12;i++)box(rail,graphite,0,-.156-i*.016,.009,.19,.007,.005);
 pipe(shell,black,[[side*.37,-.511,-.443],[side*.364,-.528,-.294],[side*.36,-.566,-.055],[side*.429,-.537,.183]],.014);
 // Coaming wings extend out over the avionics bays.
 let wedge=group(shell,side*.57,-.21,-.798);wedge.rotation.y=-side*.615;
 bevel(wedge,rubber,0,0,-.05,.343,.064,.379,.025);
 bevel(wedge,cap,0,-.001,.122,.343,.035,.037,.012);
 for(let i=0;i<17;i++)box(wedge,graphite,-.137+i*.017,.034,-.023,.009,.003,.134);
 for(let i=0;i<4;i++)bolt(wedge,-.123+.082*i,0,.14,.004);
 strut(shell,black,[side*.703,-.232,-.32],[side*.74,-.201,-.699],.035);
 strut(shell,edge,[side*.67,-.239,-.324],[side*.734,-.188,-.759],.013);
 let handle=group(shell,side*.73,-.318,-.354);handle.rotation.y=-side*1.51;
 bevel(handle,black,0,0,0,.16,.054,.026,.006);
 for(let i=-3;i<=3;i++)box(handle,warn,i*.02,0,.014,.011,.046,.002).rotation.z=-.36;
 label(handle,side<0?'CANOPY':'CAUTION',0,-.047,.003,.154,.036,'#f5c24d','#14181c');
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
label(shell,'ASTRA   •   VX-35',0,-.231,-.849,.205,.026,'#a3acb0');
for(let i of [-1,1]){
 bevel(shell,graphite,i*.638,-.986,-.904,.414,.673,.25,.025);
 bevel(shell,black,i*.723,-.225,-.798,.25,.111,.277,.028);
 let aux=group(shell,i*.476,-.624,-.493);aux.rotation.x=-.679;
 bevel(aux,cap,0,0,0,.236,.063,.035,.008);
 for(let j=0;j<7;j++)box(aux,rubber,(j-3)*.029,0,.018,.018,.043,.003);
 pipe(shell,rubber,[[.32*i,-.654,-.494],[.4*i,-.636,-.489],[.49*i,-.582,-.461],[.535*i,-.592,-.465]],.009);
 for(let j=0;j<11;j++)box(shell,cap,i*(.19+.016*j),-.224,-.845,.009,.019,.016);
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
const throttle=group(cabin,-.489,-.487,-.164),stick=group(cabin,.48,-.497,-.147);
for(let side of [-1,1]){
 let r=group(cabin,side*.488,-.515,-.206);r.rotation.x=-PI/2;
 if(side<0){
  for(let i of [-1,1]){box(r,edge,.055*i,0,.009,.018,.355,.017);box(r,rubber,.054*i,0,.019,.008,.336,.007)}
  for(let j=0;j<=20;j++)box(r,0xbabfbc,-.085,.152-j*.015,.017,j%5?.012:.028,.002,.003);
  label(r,'MAX',0,.19,.012,.104,.031);label(r,'IDLE',0,-.17,.012,.102,.03)
 }else for(let j=0;j<6;j++)cyl(r,0x17191b,0,-.055,.019+j*.009,.09-j*.01,.013).rotation.x=PI/2;
 finish(r,false)
}
for(let i of [-1,1])strut(throttle,alloy,[i*.053,-.033,0],[i*.053,.136,0],.015);
bevel(throttle,graphite,0,.147,0,.18,.079,.1,.019);
strut(throttle,rubber,[-.096,.176,-.009],[.096,.176,-.009],.039,.039,24);
for(let i=0;i<7;i++)strut(throttle,cap,[-.088+i*.028,.176,-.009],[-.085+i*.028,.176,-.009],.04);
bevel(throttle,warn,.076,.196,.026,.023,.035,.015,.004);
label(throttle,'THR',0,.148,.051,.089,.031);
finish(throttle,false);
pickSolid(throttle,'throttle','Gaz • sürükle veya tekerleği çevir',0,.155,0,.196,.11,.108);
pipe(stick,rubber,[[0,-.008,0],[0,.091,0],[-.025,.176,-.027],[-.027,.221,-.063]],.039,15);
bevel(stick,graphite,-.02,.209,-.055,.112,.115,.089,.022);
bevel(stick,rubber,-.02,.209,-.013,.101,.098,.026,.014);
for(let [x,y,col] of [[-.04,.229,0x99422b],[.001,.214,steel],[-.037,.185,0x47494a]]){
 strut(stick,black,[x,y,-.006],[x,y,.014],.019);
 strut(stick,col,[x,y,.013],[x,y,.022],.016,.013)
}
for(let j=0;j<5;j++)strut(stick,graphite,[-.015,.059+j*.018,-.012],[-.015,.065+j*.018,-.013],.044);
finish(stick,false);
pickSolid(stick,'mouse','Uçuş kumandası • M',-.015,.145,-.036,.119,.261,.096);
const standby=group(cabin,0,-.735,-.564);standby.rotation.x=-.66;
bevel(standby,enamel,0,0,0,.244,.219,.069,.017);fasten(standby,.243,.215,.034);
label(standby,'AUXILIARY',0,.079,.035,.132,.025);
for(let j=0;j<6;j++){
 box(standby,rubber,0,.05-.023*j,.035,.138,.013,.004);
 for(let side of [-1,1])box(standby,edge,side*.078,.05-.023*j,.035,.008,.015,.004)
}
finish(standby,false);
const needles=[];
for(let side of [-1,1]){
 let p=group(cabin,side*.242,-.734,-.571);p.rotation.x=-.652;
 let g=group(p);bevel(g,enamel,0,0,-.017,.216,.226,.063,.018);fasten(g,.213,.221,.015);
 strut(g,rubber,[0,0,.016],[0,0,.04],.096,.093,40);ring(g,steel,0,0,.039,.091,.0028);
 for(let i=0;i<=40;i++){
  let a=2.27+i*.122,[x,y]=polar(a,.078);
  box(g,i>=37?warn:alloy,x,y,.041,i%5?.006:.014,.002,.001).rotation.z=a;
  if(!(i%5)){let [u,v]=polar(a,.059);label(g,''+(side<0?i*8:i/5),u,v,.043,.03,.015)}
 }
 label(g,side<0?'KNOTS':'LOAD G',0,-.033,.043,.079,.021);
 finish(g,false);
 let n=group(p,0,0,.045);box(n,0xeeeecc,.032,0,0,.083,.003,.002);
 strut(n,steel,[0,0,-.001],[0,0,.002],.007);needles.push(n)
}
// HUD symbology is a transparent emissive surface attached to a solid combiner.
const hTex=canvasTex(768,512,()=>{});hTex.generateMipmaps=false;hTex.minFilter=T.LinearFilter;
const hudGlass=group(cabin,0,.004,-1.022);hudGlass.rotation.x=-.16;
flat(hudGlass,new T.MeshStandardMaterial({color:0x256858,metalness:.32,roughness:.18,transparent:true,opacity:.185,depthWrite:false,side:T.DoubleSide}),0,0,0,.443,.292);
const sym=flat(hudGlass,new T.MeshBasicMaterial({map:hTex,transparent:true,depthWrite:false,toneMapped:false}),0,0,.002,.443,.292);
sym.renderOrder=9;sym.material.color.setRGB(1.2,2.1,1.32);
for(let side of [-1,1]){
 let x=side*.22;
 strut(hudGlass,edge,[x,-.145,0],[x,.112,0],.004,.002);
 strut(hudGlass,graphite,[x,-.156,.042],[x,-.068,.002],.014,.008);
 strut(hudGlass,boltColor,[x,-.11,.015],[x,-.11,.031],.006)
}
atlas.needsUpdate=true;
const ray=new T.Raycaster();
function pick3D(x,y){
 if(s.cam||s.mouse||help||pause||s.crash||drag)return;
 ray.setFromCamera(new T.Vector2(x/W*2-1,1-2*y/H),head);
 return ray.intersectObjects(clickable,false)[0]?.object.userData
}
function refreshDisplays(){
 let saved=c;
 c=screenImage.image.getContext('2d');c.save();c.setTransform(1,0,0,1,0,0);
 c.fillStyle='#03080b';c.fillRect(0,0,1536,568);
 let list=[[mapDisplay,pfd,systems],[pfd,mapDisplay,systems],[pfd,systems,mapDisplay]][s.page];
 const live=s.display&&s.bat&&s.bus;
 list.forEach((fn,i)=>{
  screenPicks[i].userData.k=fn===mapDisplay?'map':fn===pfd?'pfd':'sys';
  c.save();c.translate(512*i+9,0);c.scale(2.13,2.15);c.translate(0,-554);
  if(live){
   box2(0,557,232,259,'#07141c',3,'#2d535f');fn(0)
  }else{
   box2(0,557,232,259,grad(557,259,'#14222a','#080f14','#0b141b'));
   if(i===1&&s.display){text('A S T R A',116,667,19,'#617887');digits(s.bat?'BUS OFF':'STANDBY',116,702,11,'#536773')}
  }
  c.restore()
 });
 c.restore();screenImage.needsUpdate=true;
 screenMaterial.color.setScalar(s.brightness);
 c=hTex.image.getContext('2d');c.clearRect(0,0,768,512);c.save();c.translate(384,256);
 let green='#72ff93';c.shadowBlur=3;c.shadowColor='#123521';c.lineCap='round';c.lineJoin='round';
 for(let j=-7;j<=7;j++){
  let angle=Math.floor(heading()/5)*5+j*5,x=(angle-heading())*8;
  line(x,-193,x,j%2?-178:-170,green,2);
  if(angle%10===0)digits(String((angle+360)%360).padStart(3,'0'),x,-211,21,green)
 }
 poly([[-7,-164],[0,-175],[7,-164]],green);
 for(let side of [-1,1]){
  let x=side*295;
  box2(x-66,-25,132,50,'#0b291f2b',2,green,2);
  digits(side<0?knots():feet(),x,0,34,green);digits(side<0?'KTS':'FT',x,-53,20,green);
  for(let i=-5;i<=5;i++)if(Math.abs(i)>1)line(x-side*58,i*24,x-side*45,i*24,green,2)
 }
 c.save();c.beginPath();c.rect(-211,-147,422,287);c.clip();c.rotate(s.bank);c.translate(0,s.pitch*930);
 for(let i=-17;i<=17;i++){
  let y=-i*5*rad*930;c.setLineDash(i<0?[8,6]:[]);
  for(let side of [-1,1]){line(side*64,y,side*(i?120:177),y,green,2);if(i)digits(i*5,side*145,y,18,green)}
 }
 c.restore();
 let x=clamp(-s.slip*880,-190,190),y=clamp(s.alpha*880,-123,128);
 if(s.vector>.85){x=clamp(s.drift*8,-176,176);y=clamp(-s.travel*7,-122,122)}
 arc(x,y,13,green,0,7,3);line(x-36,y,x-13,y,green,3);line(x+13,y,x+36,y,green,3);line(x,y-14,x,y-27,green,3);
 digits(s.vector>.01?'VEC '+Math.round(s.vector*90)+'°':'G '+s.load.toFixed(1),-288,174,26,green);
 digits(s.vy.toFixed(1)+' M/S',270,174,25,green);
 digits('THR '+Math.round(s.power*100)+'%',-276,213,24,green);
 digits('AGL '+Math.round(s.y-s.floor)+' M',270,213,24,green);
 const note=s.stall?'STALL':s.hover?'HOVER':s.hold?'ALT HOLD':s.brake?'PARK':s.gear>.95?'GEAR DN':'';
 digits(note,0,185,25,s.stall?amber:green);
 c.restore();hTex.needsUpdate=true;c=saved
}
let lastDisplay=-1;
function updateCabin(dt){
 bow.rotation.x=-.993*s.canopy;
 flood.intensity=s.light&&s.bat?.22:0;
 cabinSun.position.copy(sunDir).applyQuaternion(s.orientation.clone().invert());cabinSun.intensity=2.3;
 sym.visible=!!(s.bat&&s.bus&&s.hud);
 throttle.position.z=-.106-s.power*.265;throttle.rotation.x=-.33*s.power;
 stick.rotation.x=s.pitchInput*.32;stick.rotation.z=-s.rollInput*.36;
 needles[0].rotation.z=2.27+clamp(knots()/320)*4.88;
 needles[1].rotation.z=2.27+clamp(s.load/8)*4.88;
 brightDial.rotation.z=2.3-4.6*s.brightness;rangeDial.rotation.z=2.3-Math.log2(s.range);
 let guide=step()[0],test=s.test>s.time;
 for(let o of controls){
  let on=s[o.k]===true,active=o.k===lastPress&&performance.now()<pressEnd;
  if(o.lever)o.moving.rotation.x=mix(o.moving.rotation.x,on?-.61:.61,1-Math.exp(-dt*24));
  else o.moving.position.z=active?.004:.009;
  if(!o.lever)o.led.position.z=active?.0142:.0192;
  o.led.material=test||on?(o.k==='brake'||o.k==='open'?amberLamp:greenLamp):offLamp;
  o.halo.material=hovered===o.k?focusLamp:o.k===guide?amberLamp:offLamp
 }
 let lights=[s.bat,s.bus,s.fuelOn,s.canopy<.01,s.rpm>.97,s.vector>.985];
 masterLamps.forEach((o,i)=>o.material=lights[i]||test?greenLamp:offLamp);
 if(Math.abs(lastDisplay-s.time)>1/(economy?18:30)||lastDisplay<0){refreshDisplays();lastDisplay=s.time}
}
