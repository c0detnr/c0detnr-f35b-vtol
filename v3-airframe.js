// ZM144 • local Blender geometry with the existing V3 lighting and procedural canvas textures.
const black=0x12181d,edge=0x444e57,trim=0x8e989e,graphite=0x252d36,alloy=0x98a1a4;
const metal=(color,metalness=.4,roughness=.49)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide});
const titanium=metal(0x828181,.74,.34),chrome=metal(0xc8d3db,.85,.19),burnished=metal(0x3d424b,.72,.47);
const varnish=new T.MeshStandardMaterial({color:0x8a6a34,roughness:.09,metalness:.62,transparent:true,opacity:.5,side:T.DoubleSide,depthWrite:false,envMapIntensity:1.6});
const SKIN='#68737a',PX=115;
function skinMap(w,h,draw){
 return canvasTex(w,h,c=>{
  c.fillStyle=SKIN;c.fillRect(0,0,w,h);
  for(let i=0;i<2600;i++){c.fillStyle=i%2?'#ffffff04':'#00000004';c.beginPath();c.ellipse(rand()*w,rand()*h,6+rand()*46,4+rand()*22,0,0,7);c.fill()}
  c.translate(w/2,h/2);c.scale(PX,PX);c.lineJoin='round';
  // Radar emici bant: geniş açık şerit, ortasında ince derz.
  const seam=(pts,wide=.05,close=false)=>{
   c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));if(close)c.closePath();
   c.lineWidth=wide;c.strokeStyle='#7c878e';c.stroke();c.lineWidth=.013;c.strokeStyle='#3f494f';c.stroke()
  };
  const saw=(x0,y0,x1,y1,n,d=.07)=>{
   const pts=[],l=Math.hypot(x1-x0,y1-y0),a=-(y1-y0)/l*d,b=(x1-x0)/l*d;
   for(let i=0;i<=n*2;i++){const t=i/n/2,k=i%2;pts.push([mix(x0,x1,t)+a*k,mix(y0,y1,t)+b*k])}
   seam(pts)
  };
  const hex=(x,y,a,b,k=.12)=>seam([[x-a+k,y-b],[x+a-k,y-b],[x+a,y-b+k],[x+a,y+b-k],[x+a-k,y+b],[x-a+k,y+b],[x-a,y+b-k],[x-a,y-b+k]],.034,true);
  draw(c,{seam,saw,hex})
 })
}
const lining=(c,txt,x,y,size=.1)=>{c.save();c.translate(x,y);c.scale(size/100,size/100);c.fillStyle='#424c52';c.font='bold 100px sans-serif';c.textAlign='center';c.fillText(txt,0,0);c.restore()};
const topMap=skinMap(2048,2048,(c,{seam,saw,hex})=>{
 for(const side of [-1,1]){
  const m=p=>p.map(([x,z])=>[x*side,z]);
  // Hücum kenarı flabı, flaperon, kanat panelleri
  seam(m([[2.0,-.2],[5.3,1.95]]));seam(m([[4.78,1.2],[4.78,3.3]]));
  seam(m([[2.2,3.02],[4.7,2.4]]),.034);seam(m([[2.9,.42],[2.9,2.84]]),.034);seam(m([[3.9,1.06],[3.9,2.6]]),.034);
  hex(side*2.45,1.2,.26,.36);hex(side*3.4,1.9,.28,.22);
  // Hava girişi sırtı ve kuyruk kolları
  saw(side*1.0,-2.75,side*1.72,-2.75,5);saw(side*1.05,.5,side*1.75,.5,5);
  hex(side*1.32,-1.6,.21,.42);hex(side*1.4,2.0,.17,.42);
  for(let j=0;j<9;j++){c.fillStyle='#2b3338';c.fillRect(side*1.33-.17,-.55+j*.06,.34,.028)}
  seam(m([[1.55,4.3],[3.63,6.0]]),.034);
  lining(c,'NO STEP',side*3.35,2.35,.095);
  // Soluk tonlu ay yıldız
  c.save();c.translate(side*4.2,1.75);c.fillStyle='#535e65';c.beginPath();c.arc(0,0,.25,0,7);c.fill();
  c.fillStyle='#7d888f';c.beginPath();c.arc(-.05,0,.15,0,7);c.fill();c.fillStyle='#535e65';c.beginPath();c.arc(-.01,0,.12,0,7);c.fill();
  c.fillStyle='#7d888f';c.beginPath();for(let i=0;i<10;i++){const a=PI+i*PI/5,r=i%2?.028:.072;c.lineTo(.1+r*Math.cos(a),r*Math.sin(a))}c.fill();c.restore()
 }
 // Yardımcı motor hava girişi kapakları ve sırt hattı
 seam([[-.46,-2.1],[.46,-2.1],[.4,-1.15],[-.4,-1.15]],.05,true);seam([[0,-2.1],[0,-1.15]]);
 saw(-.9,-.75,.9,-.75,9);hex(0,.35,.3,.62);saw(-.85,1.75,.85,1.75,8);hex(0,2.75,.26,.5);
 saw(-.66,4.25,.66,4.25,8);saw(-.5,-7.05,.5,-7.05,5)
});
const sideMap=skinMap(2048,512,(c,{seam,saw,hex})=>{
 // x = z ekseni, y aşağı doğru. Yüzey iki yana yansıtılır.
 saw(-7.05,-.6,-7.05,1.1,7);saw(-4.25,-1.2,-4.25,1.2,10);
 hex(-5.02,.2,.2,.3);hex(-2.35,.4,.3,.19);hex(-1.15,.32,.55,.2);hex(.55,.36,.5,.22);
 seam([[-3.1,.72],[-.4,.72],[-.1,.86],[2.4,.74]]);saw(1.5,.0,1.5,1.2,6);seam([[2.1,.2],[4.4,.14]],.034);hex(2.75,.42,.35,.14);
 lining(c,'DANGER  INTAKE',-2.9,.17,.075)
});
const bellyMap=skinMap(2048,1024,(c,{seam,saw,hex})=>{
 // x = z ekseni, y = genişlik
 for(const side of [-1,1]){
  seam([[-2.2,side*.1],[1.9,side*.1],[2.15,side*.3],[2.0,side*.86],[-1.85,side*.92],[-2.35,side*.6]],.055,true);seam([[-2.2,side*.52],[2.1,side*.5]],.034);
  hex(1.65,side*1.3,.5,.16);hex(-2.75,side*1.1,.2,.14)
 }
 seam([[-4.95,-.2],[-3.0,-.2],[-3.0,.2],[-4.95,.2]],.05,true);seam([[-4.95,0],[-3,0]],.034);
 saw(2.8,-.8,2.8,.8,8);saw(-5.7,-.35,-5.7,.35,4)
});
const coat=map=>{const m=metal(0xffffff,.22,.6);m.map=map;return m};
const paint=coat(topMap),sidePaint=coat(sideMap),bellyPaint=coat(bellyMap),plain=metal(SKIN,.22,.6);
function placard(txt,fg='#e0e3e2',bg='#00000000',size=98){
 const m=new T.MeshStandardMaterial({map:canvasTex(512,128,c=>{c.fillStyle=bg;c.fillRect(0,0,512,128);c.fillStyle=fg;c.textAlign='center';c.font='900 '+size+'px sans-serif';c.fillText(txt,256,99,500)}),alphaTest:.44,side:T.DoubleSide});
 return m
}
// Shared printed insignia. White crescent and five-point star face the free edge.
const flagTexture=canvasTex(768,512,(c,w,h)=>{
 c.scale(h,h);c.fillStyle='#e30a17';c.fillRect(0,0,1.5,1);
 const disc=(x,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,.5,r,0,2*PI);c.fill()};
 disc(.5,.25,'white');disc(.5625,.2,'#e30a17');
 c.beginPath();
 for(let i=0;i<10;i++){const a=PI+i*PI/5,r=i%2?.047746:.125;c.lineTo(.896+r*Math.cos(a),.5+r*Math.sin(a))}
 c.closePath();c.fillStyle='white';c.fill()
});
const flag=new T.MeshStandardMaterial({map:flagTexture,side:T.DoubleSide,roughness:.52,metalness:.08});
const ident=placard('010','#e3e7e8','transparent',81);
const serial=placard('M.E.T','#b2bdc6'),tailNumber=placard('ZM144','#c5cfd4','transparent',118);
const cautionTag=placard('◀   RESCUE','#edc867','#232a31');
const aircraft=group(scene),CREW=vec(0,-.75,-1.324),NOZZLE=.68;
const glow=new T.MeshBasicMaterial({color:0xff9948,transparent:true,depthWrite:false});
const ductWall=new T.MeshBasicMaterial({color:0x0b0f12,side:T.DoubleSide});
// This exporter produces flat mesh nodes, non-interleaved float attributes and indexed triangles.
function loadAstraModel(data){
 const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(data):Uint8Array.from(atob(data),c=>c.charCodeAt(0));
 const buf=bytes.buffer,header=new DataView(buf);
 if(header.getUint32(0,true)!==0x46546c67||header.getUint32(8,true)!==buf.byteLength)throw Error('Invalid ZM144 GLB');
 const end=20+header.getUint32(12,true),file=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,end-20)));
 const shaders={paint,sidePaint,bellyPaint,plain,flag,tailNumber,serial,ident,cautionTag,varnish,ductWall,titanium,burnished,chrome,hot:glow};
 const materials=file.materials.map(({name,pbrMetallicRoughness:p})=>{
  if(shaders[name])return shaders[name];
  if(/^c[0-9a-f]{6}$/.test(name))return mat(parseInt(name.slice(1),16));
  const m=metal(0xffffff,p.metallicFactor??1,p.roughnessFactor??1);
  m.color.fromArray(p.baseColorFactor);return m
 });
 function attr(i){
  const a=file.accessors[i],v=file.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3}[a.type];
  const Type={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
  if(v.byteStride||a.sparse||!n||!Type)throw Error('Unsupported ZM144 attribute');
  return new T.BufferAttribute(new Type(buf,end+8+(v.byteOffset||0)+(a.byteOffset||0),a.count*n),n)
 }
 const parts={};
 for(const node of file.nodes){
  if(node.mesh==null)continue;
  const p=parts[node.name]=group(aircraft);p.name=node.name;
  if(node.translation)p.position.fromArray(node.translation);
  if(node.rotation)p.quaternion.fromArray(node.rotation);
  if(node.scale)p.scale.fromArray(node.scale);
  for(const part of file.meshes[node.mesh].primitives){
   const a=part.attributes,g=new T.BufferGeometry();
   g.setIndex(attr(part.indices));g.setAttribute('position',attr(a.POSITION));g.setAttribute('normal',attr(a.NORMAL));
   if(a.TEXCOORD_0!=null&&materials[part.material].map){
    const uv=attr(a.TEXCOORD_0).clone();
    for(let j=1;j<uv.array.length;j+=2)uv.array[j]=1-uv.array[j];
    g.setAttribute('uv',uv)
   }
   const o=mesh(p,g,materials[part.material]);o.castShadow=!o.material.transparent;o.receiveShadow=true
  }
 }
 return parts
}
const airParts=loadAstraModel(astraGlb);astraGlb=null;
const {Hull:body,Wings:fixedWings,Canopy:lid,Hatch:hatch,Fan:fan,Socket:knuckle,Nozzle:nozzle}=airParts;
nozzle.userData.fxScale=NOZZLE;
const pairOf=name=>[0,1].map(i=>airParts[name+i]);
const ailerons=pairOf('Flap'),rudders=pairOf('Rudder'),stabilizers=pairOf('Stab'),spoilers=pairOf('Brake');
for(const p of ailerons)p.rotation.reorder('YXZ');
for(const p of rudders)p.rotation.reorder('ZXY');
const undercarriage=[0,1,2].map(i=>{
 const arm=airParts['Leg'+i],wheel=airParts['Tyre'+i],o=group(aircraft,...arm.position.toArray());
 o.attach(arm);arm.attach(wheel);
 return {arm,wheel,o,r:i?.374:.31,doors:['L','R'].map(k=>airParts['Door'+i+k])}
});
const flashes=[],navLights=[];
for(const side of [-1,1]){
 flashes.push(ball(aircraft,headlight,side*5.36,.05,2.3,.03,.03,.07));
 navLights.push(ball(aircraft,new T.MeshBasicMaterial({color:side===1?0x3affa6:0xff4237}),side*5.345,.05,1.78,.025,.028,.15))
}
// Skip tiny cockpit furnishings in distant exterior shots and both deck copies.
const cabinDetail=group(body);cabinDetail.name='CabinDetail';
for(const o of [...body.children]){
 if(!o.isMesh||o.material.map)continue;
 o.geometry.computeBoundingSphere();
 const {center,radius}=o.geometry.boundingSphere;
 if(radius<.63&&center.z< -4.1&&center.y>.23)cabinDetail.add(o)
}
const alloyMaterial=mat(alloy),parked=aircraft.clone();
parked.getObjectByName('CabinDetail').removeFromParent();
parked.getObjectByName('Fan').removeFromParent();
parked.traverse(o=>{
 if(!o.isMesh)return;
 const m=o.material;
 if(!m.map&&m!==varnish)o.material=m===plain?plain:m.color.r>.18?alloyMaterial:mat(graphite)
});
const lifts=[-1,1].map(i=>{
 const base=vec(i*.5,.78,-2.62),pin=vec(i*.5,-.09,-.85),end=vec();
 const tube=group(aircraft,...base.toArray());
 cyl(tube,burnished,0,.1,0,.022,.2);
 cyl(tube,chrome,0,.36,0,.012,.52);
 const rod=tube.children[1];
 ball(hatch,alloy,...pin.toArray(),.026);
 return ()=>{
  end.copy(pin).applyQuaternion(hatch.quaternion).add(hatch.position).sub(base);
  const len=end.length();
  rod.scale.y=(len-.1)/.52;rod.position.y=(len+.1)/2;
  tube.quaternion.setFromUnitVectors(axisY,end.normalize())
 }
});
function bubble(owner,sections,glassMat,seal,t){
 let p=[],idx=[],n=21;
 for(let [z,w,y,h] of sections)for(let i=0;i<n;i++){let a=PI*i/(n-1);p.push([w*Math.cos(a),y+(h-y)*Math.sin(a)**.83,z])}
 for(let j=0;j<sections.length-1;j++)for(let i=0;i<n-1;i++){let k=j*n+i;idx.push(k,k+1,k+n,k+1,k+n+1,k+n)}
 face(owner,glassMat,p,idx);
 for(let i of [0,n-1])pipe(owner,seal,sections.map((_,j)=>p[j*n+i]),t);
 for(let i of [1,sections.length-2])pipe(owner,seal,p.slice(i*n,(i+1)*n),t*.78)
}
finish(parked,false);
const parking=group(scene),parkPose=new T.Object3D();
for(const part of parked.children){
 const pair=new T.InstancedMesh(part.geometry,part.material,2);
 parking.add(pair);
 for(let i=0;i<2;i++){
  parkPose.position.set(19,deck+2.17,-68-i*19);parkPose.rotation.y=-1;parkPose.updateMatrix();
  pair.setMatrixAt(i,parkPose.matrix)
 }
}
const shadow=flat(scene,new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:canvasTex(256,256,c=>{
 let a=c.createRadialGradient(128,128,8,128,128,125);a.addColorStop(0,'#070d19d0');a.addColorStop(1,'#070d1900');c.fillStyle=a;c.fillRect(0,0,256,256)
})}),0,0,0,13,17);shadow.rotation.x=-PI/2;
// A small scissored patch of the previous opaque pass refracted by the hot plume.
const hotTex=new T.FramebufferTexture(256,256);
hotTex.minFilter=hotTex.magFilter=T.LinearFilter;
const hotOrigin=new T.Vector2(),hotPoint=vec();
const hotMat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{
 uHeat:{value:hotTex},origin:{value:hotOrigin},t:uniforms.clock,amount:{value:0}},
 vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 st;uniform sampler2D uHeat;uniform vec2 origin;uniform float t,amount;
 void main(){
 vec2 p=(gl_FragCoord.xy-origin)/256.;vec2 d=abs(p-.5);
 float m=(1.-smoothstep(.32,.495,max(d.x,d.y)))*(1.-smoothstep(.09,.49,length(st-.5)));
 vec2 ripple=vec2(sin(80.*p.y+13.*t+sin(p.x*53.)),cos(59.*p.x-9.*t));
 gl_FragColor=vec4(texture2D(uHeat,p+ripple*.009*amount).rgb,amount*m*.73);
 }`});
const plume=flat(scene,hotMat,0,0,0,1.75,1.75);
plume.renderOrder=8;plume.visible=false;
const shine=flat(scene,new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,color:0xffedca}),0,deck+.053,0,5,12);
shine.rotation.x=-PI/2;shine.material.map=canvasTex(128,128,c=>{
 let g=c.createRadialGradient(64,64,2,64,64,63);g.addColorStop(0,'#fffbe5a0');g.addColorStop(1,'#fffbe500');c.fillStyle=g;c.fillRect(0,0,128,128)
});
const landingLamp=ball(undercarriage[0].arm,headlight,0,-.63,-.104,.081,.072,.036);
function exhaustFX(){
 plume.visible=false;
 if(!s.cam||!s.quality||s.rpm<.2||distance>30)return;
 const {width,height}=renderer.domElement;
 if(Math.min(width,height)<256)return;
 hotPoint.set(0,0,(2.51+burn*2.7)*NOZZLE).applyQuaternion(nozzle.quaternion).add(nozzle.position).applyQuaternion(s.orientation).add(aircraft.position);
 plume.position.copy(hotPoint);camera.updateMatrixWorld();hotPoint.project(camera);
 if(Math.abs(hotPoint.x)>1||Math.abs(hotPoint.y)>1||hotPoint.z>1)return;
 hotOrigin.set(Math.floor(clamp((hotPoint.x+1)*width/2-128,0,width-256)),Math.floor(clamp((hotPoint.y+1)*height/2-128,0,height-256)));
 plume.quaternion.copy(camera.quaternion);plume.visible=true;hotMat.uniforms.amount.value=engineSpeed()+burn*.34;plume.scale.set(1+burn*.79,1+burn*.79,1);
}
plume.onBeforeRender=()=>renderer.copyFramebufferToTexture(hotTex,hotOrigin);
const externalOnly=aircraft.children.filter(child=>!navLights.includes(child)&&!flashes.includes(child)&&!undercarriage.some(g=>g.o===child));
const visibleFromCabin=[fixedWings,...stabilizers,...ailerons,...rudders];
function updateAirframe(s,dt){
 let p=aircraft.position;p.set(s.x,s.y+2.17-s.compression,s.z);aircraft.quaternion.copy(s.orientation);
 lid.rotation.x=-s.canopy*.894;const angle=s.vector*PI/2;
 nozzle.rotation.x=angle;knuckle.rotation.x=angle*.49;
 // The doors always clear the wheel before the strut extends, including mid-cycle reversal.
 const opening=smooth(clamp(s.gear/.26)),extension=smooth(clamp((s.gear-.26)/.74));
 for(const [i,g] of undercarriage.entries()){
  g.doors.forEach((door,k)=>door.rotation.z=(k?1:-1)*opening*1.42);
  g.o.position.y=-.65+s.compression+.28*(1-extension);
  g.arm.rotation.x=(i?1:-1)*(1-extension)*PI/2;
  g.wheel.rotation.x-=s.wheelSpeed/g.r*dt;
  g.o.visible=s.cam&&opening>.001;
  if(!i)g.o.rotation.y=-s.yawInput*.37*extension
 }
 hatch.rotation.x=s.door*1.12;
 for(const move of lifts)move();
 ailerons.forEach((o,i)=>{const side=i?1:-1;
  ailerons[i].rotation.x=.34*s.flaps-side*s.rollInput*.289;
  stabilizers[i].rotation.x=-s.pitchInput*.279+side*s.rollInput*.126;
  rudders[i].rotation.y=s.yawInput*.332;spoilers[i].rotation.x=-s.spoiler*.93});
 fan.rotation.y+=s.fan*dt*44;
 const pulse=s.time%1.32;
 flashes.forEach(o=>o.visible=s.live&&s.strobe&&(pulse<.061||pulse>.159&&pulse<.214));
 landingLamp.visible=s.live&&s.landing&&s.gear>.88;
 shine.visible=landingLamp.visible&&s.floor>0&&s.y-deck<5;
 shine.position.set(s.x+10*Math.sin(s.heading),deck+.053,s.z-10*Math.cos(s.heading));shine.rotation.z=-s.heading;
 navLights.forEach(o=>o.visible=s.nav&&s.live);
 glow.opacity=s.rpm*(.12+.86*s.thrust);
 let alt=s.y-s.floor;shadow.visible=s.floor>0&&alt<30;shadow.position.set(p.x,deck+.044,p.z);shadow.rotation.z=-s.heading;shadow.material.opacity=.49/(1+alt*.22);
 sun.target.position.copy(p);sun.position.copy(p).addScaledVector(sunDir,30);
 parking.visible=Math.hypot(s.x-19,s.z+78)<(s.quality?720:360);
 aircraft.visible=true;
 for(const child of externalOnly)child.visible=s.cam;
 fan.visible=s.cam&&s.door>.001;
 if(!s.cam)for(const part of visibleFromCabin)part.visible=true
}
