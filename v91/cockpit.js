// Cockpit shell lives in pilot space. The second depth pass keeps close instruments sharp at altitude.
const cabin=new T.Scene(),head=new T.PerspectiveCamera(72,1,.018,7);
const cabinSun=new T.DirectionalLight(0xfff5e2,2.4);
const cabinFill=new T.HemisphereLight(0xdceeff,0x77899c,1.3);
cabin.add(cabinSun,cabinFill);
const flood=add(cabin,new T.PointLight(0x9edfff,.14,1.88),0,.18,-.12);
cabin.background=null;cabin.environment=daylight;cabin.environmentIntensity=.31;

const rubber=0x0e1215,boltColor=0x797f82;
const inspectionAreas=new Map();
const clickable=[],switchKeys=new Set(['hudAuto','avionics','aux','landing','vent','demist','voices','level','damper','takeoff','open','bat','bus','fuelOn','brake','down','flap','nav','strobe','light','hud','north','assist','vol','labels','airbrake']);
let lastPress='',pressEnd=0;
function pickSolid(p,k,label,x,y,z,w,h,d){
 const o=box(p,black,x,y,z,w,h,d);o.visible=false;o.userData={k,label};Object.defineProperty(o.userData,'object',{value:o});clickable.push(o);return o
}
function inspectPanel(parent,w,h,z,depth){
 const area=box(parent,black,0,0,z,w,h,.002);
 area.visible=false;inspectionAreas.set(area,[h,depth,w]);inspectionAreas.set(parent,[h,depth,w])
}

const vx35=loadVX35();
const {dash,throttle,stick,bow}=vx35;
const stencil=vx35.materials.Print;
const updateLamps=buildAnnunciators(),updateLighting=buildLighting();
const {needles,gauges,update:updateGauges}=buildStandby();
const screenImage=canvasTex(1536,568,()=>{}),screenMaterial=new T.MeshBasicMaterial({map:screenImage});
screenImage.generateMipmaps=false;screenImage.minFilter=T.LinearFilter;
const viewMatrixMFD=new T.Matrix4(),screenFrustum=new T.Frustum();
function displayInView(){
 head.updateMatrixWorld();screenPlane.updateWorldMatrix(true,false);
 screenFrustum.setFromProjectionMatrix(viewMatrixMFD.multiplyMatrices(head.projectionMatrix,head.matrixWorldInverse));
 return screenFrustum.intersectsObject(screenPlane)
}
const screenPlane=flat(dash,screenMaterial,0,.009,.015,.773,.284);
clickable.push(screenPlane);

const plexi=new T.MeshStandardMaterial({color:0xbcd8db,metalness:.28,roughness:.29,transparent:true,opacity:.063,side:T.DoubleSide,depthWrite:false});
bubble(bow,[[.035,.432,-.055,.088],[.394,.73,.035,.651],[1.23,.76,.04,.76],[1.69,.63,.08,.66]],plexi,rubber,.009);
const hTex=canvasTex(1536,820,()=>{});hTex.generateMipmaps=false;hTex.minFilter=T.LinearFilter;
const hudGlass=vx35.nodes.HUD;
const sym=flat(hudGlass,new T.MeshBasicMaterial({map:hTex,transparent:true,depthWrite:false,toneMapped:false}),0,0,.003,.49,.269);
sym.rotation.x=-9*rad;
sym.renderOrder=9;sym.material.color.setRGB(1,1.23,1);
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
 return s.vtol||s.vector>.01?'VTOL':s.down&&!s.ground?'LANDING':'FLIGHT'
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
 const scale=s.hudSize/140,offset=hudGlass.position.y*410/(.269*hudGlass.scale.y*Math.cos(9*rad));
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
 read(lift?'VEC '+Math.round(s.vector*90)+'°':landing?'GEAR '+(s.gear>.99?'DN':'…'):'G '+s.load.toFixed(1),-264,157,36);
 read('AGL '+groundHeight+' M',256,157,34,green,238);
 const note=s.stall?'STALL':s.hover?holdMode():s.brake?'PARK':s.mach>.84?'M '+s.mach.toFixed(2):s.hold?'ALT HOLD':burn>.1?'A/B':mode;
 read(note,0,157,34,s.stall?amber:green,163);
 c.restore();hTex.needsUpdate=true;c=saved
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
   knee.set(x,-.633+.009*yaw,-.276-.021*yaw);foot.set(.247*side,-.904,-.539-.047*yaw);
   bone(thigh,hip,knee);bone(shin,knee,foot);boot.position.copy(foot);boot.rotation.x=-.44;
   shoulder.set(.236*side,.193,0).applyMatrix4(chest.matrixWorld);
   const left=side<0,grip=left?throttle:stick;
   grip.localToWorld(wrist.set(left?.014:.036,left?.222:.113,left?.055:.028));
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
 updateLighting();
 plexi.opacity=.049+s.fog;
 cabinSun.position.copy(sunDir).applyQuaternion(tmpQ.copy(s.orientation).invert());
 sym.visible=!!(s.live&&s.boot>2.52&&s.hud);sym.material.opacity=s.hudBright*(s.hudAuto?1-.3*weather.dark:1);
 const glassScale=s.hudSize/100;
 // Scale the combiner and its overlay about the lower mounting edge.
 hudGlass.scale.setScalar(glassScale);
 hudGlass.position.y=.142*(glassScale-1)-.017;
 const test=s.live&&s.test>s.time,sweep=test?Math.sin(PI*(s.test-s.time)/2.6):s.boot>0&&s.boot<2.5?Math.sin(PI*s.boot/2.5):0;
 updateGauges(dt,test,sweep);

 vx35.update(dt,test);
 crewRig.update();
 updateLamps(test,caution());
 const active=s.live&&s.avionics;
 if(lastDisplay<0||wasLive!==active||active&&Math.abs(lastDisplay-s.time)>1/[14,24,30][s.quality]){
  wasLive=active;
  refreshDisplays();lastDisplay=s.time
 }
}
