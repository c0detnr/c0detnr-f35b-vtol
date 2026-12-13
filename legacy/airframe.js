// VX-35: original airframe. Forward is -Z. All animated parts pivot in local space.
const aircraft=group(scene),body=group(aircraft),fixedWings=group(aircraft);
const lid=group(aircraft,0,.83,-5.72),nozzle=group(aircraft,0,-.025,5.23);
const doors=[],navLights=[],undercarriage=[],ailerons=[],stabilizers=[],rudders=[],spoilers=[];
const black=0x12181d,edge=0x444e57,trim=0x8e989e,graphite=0x252d36,alloy=0x98a1a4;
const metal=(color,metalness=.4,roughness=.49)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide});
const titanium=metal(0x828181,.74,.34),chrome=metal(0xc8d3db,.85,.19),burnished=metal(0x3d424b,.72,.47);
const varnish=new T.MeshStandardMaterial({color:0x756341,roughness:.15,metalness:.47,transparent:true,opacity:.49,side:T.DoubleSide,depthWrite:false,envMapIntensity:2.2});
function skinMap(){
 return canvasTex(2048,2048,(c,w,h)=>{
  c.fillStyle='#737f89';c.fillRect(0,0,w,h);
  const data=c.getImageData(0,0,w,h);
  for(let i=0;i<data.data.length;i+=4){let v=(rand()-.5)*13;for(let j=0;j<3;j++)data.data[i+j]+=v}
  c.putImageData(data,0,0);
  c.translate(w/2,h/2);c.scale(115,115);
  function seam(points,width=.018,tone='#49545f'){
   c.beginPath();points.forEach(([x,z],i)=>i?c.lineTo(x,z):c.moveTo(x,z));c.lineWidth=width+.029;c.strokeStyle='#97a3ac9f';c.stroke();c.lineWidth=width;c.strokeStyle=tone;c.stroke()
  }
  function hatch(x,z,a,b){
   c.fillStyle='#52637035';c.fillRect(x,z,a,b);seam([[x,z+.07],[x+.07,z],[x+a-.07,z],[x+a,z+.07],[x+a,z+b-.07],[x+a-.07,z+b],[x+.07,z+b],[x,z+b-.07],[x,z+.07]],.012);
   for(let i=.07;i<a;i+=.14){c.fillStyle='#36434e';c.fillRect(x+i,z+.05,.016,.016);c.fillRect(x+i,z+b-.05,.016,.016)}
  }
  for(let side of [-1,1]){
   c.save();c.scale(side,1);
   seam([[.66,-4.5],[1.09,-3.43],[1.11,-2.23],[1.39,-1.98],[1.39,.08],[1.08,.46],[1.08,3.5],[.76,4.16],[.76,5.14]]);
   seam([[.86,-2.8],[2.43,-1.19],[2.43,2.46],[1.35,3.58]]);
   seam([[1.86,-2.15],[5.94,1.35]],.046);seam([[2,-1.21],[5.92,1.83]]);
   seam([[2.1,1.85],[2.42,1.59],[2.66,1.85],[5.98,1.85]]);
   seam([[3,-1.1],[3,1.32],[3.29,1.57],[3.6,1.32],[5.5,1.32]]);
   seam([[4.85,.03],[4.85,2.91]]);seam([[5.72,1],[5.72,3.1]],.07);
   seam([[.35,1.16],[.35,3.2],[0,3.56]]);seam([[.88,3.97],[3.84,6.12]]);
   for(let z of [-2.12,-1,.2,1.4,2.53])hatch(1.48,z,.46,.87);
   hatch(.49,1.28,.42,1.73);hatch(.49,3.19,.35,.4);hatch(3.33,.51,.63,.52);hatch(4.25,.8,.37,.31);
   for(let j=0;j<8;j++){c.fillStyle='#2c3740';c.fillRect(1.53,.35+j*.062,.32,.032)}
   c.fillStyle='#393f48';c.font='bold .106px sans-serif';
   c.fillText('NO STEP',3.16,1.96);c.fillText('NO STEP',4.9,1.96);
   c.fillStyle='#4c5861';c.beginPath();c.arc(3.97,1.01,.31,0,7);c.fill();c.fillStyle='#8a9299';c.beginPath();c.arc(3.97,1.01,.23,0,7);c.fill();
   c.fillStyle='#4c5861';c.fillRect(3.42,.97,1.1,.08);
   c.restore()
  }
  for(let z of [-6.05,-5.43,-4.78,-2.56,1.01,3.85,4.33,4.84,5.16])seam([[-1.5,z],[1.5,z]],.014)
 })
}
const paint=metal(0xffffff,.19,.64);paint.map=skinMap();
function paintUV(o){
 const g=o.geometry,p=g.attributes.position,uv=[];
 for(let i=0;i<p.count;i++)uv.push(.5+p.getX(i)*115/2048,.5-p.getZ(i)*115/2048);
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));return o
}
// Ring sections interpolate shoulders, chine, belly and spine independently.
function hull(parent,material,sections){
 let points=[],indices=[];
 for(let [z,w,top,ch,bottom] of sections){
  let half=[[0,top],[w*.32,top*.97],[w*.61,mix(top,ch,.22)],[w*.84,mix(top,ch,.72)],[w,ch],[w*.96,mix(ch,bottom,.26)],[w*.69,mix(ch,bottom,.8)],[w*.43,bottom],[0,bottom]];
  points.push(...half.map(([x,y])=>[x,y,z]),...half.slice(1,-1).reverse().map(([x,y])=>[-x,y,z]))
 }
 for(let j=0;j<sections.length-1;j++)for(let i=0;i<16;i++){
  let a=16*j+i,b=16*j+(i+1)%16;indices.push(a,a+16,b,b,a+16,b+16)
 }
 return paintUV(face(parent,material,points,indices))
}
hull(body,0x58616c,[[-8.35,.006,-.08,-.085,-.09],[-8.02,.26,.13,-.075,-.29],[-7.46,.54,.39,-.026,-.48],[-6.5,.805,.624,.02,-.66],[-6.1,.87,.715,.051,-.718]]);
hull(body,paint,[[-6.11,.87,.713,.05,-.72],[-5.56,.955,.81,.095,-.79],[-4.38,1.04,.88,.117,-.883],[-3.17,1.21,.927,.142,-.933],[-2.26,1.65,1.115,.155,-.942],[-1.5,1.92,1.145,.188,-1.04],[.6,2.11,1.085,.192,-1.06],[2.75,2.01,1.01,.18,-1.05],[4.1,1.56,.92,.117,-.97],[5.1,1.06,.91,.045,-.93],[5.45,.94,.84,0,-.85]]);
function foil(parent,col,pts,thickness){
 let g=slab(parent,col,pts,thickness);
 g.geometry=g.geometry.toNonIndexed();g.geometry.computeVertexNormals();
 return paintUV(g)
}
function placard(txt,fg='#e0e3e2',bg='#00000000',size=98){
 const m=new T.MeshStandardMaterial({map:canvasTex(512,128,c=>{c.fillStyle=bg;c.fillRect(0,0,512,128);c.fillStyle=fg;c.textAlign='center';c.font='900 '+size+'px sans-serif';c.fillText(txt,256,99,500)}),alphaTest:.44,side:T.DoubleSide});
 return m
}
const serial=placard('A S T R A','#b2bdc6'),tailNumber=placard('035','#c5cfd4','transparent',118);
const caution=placard('◀   RESCUE','#edc867','#232a31');
for(let side of [-1,1]){
 const mirror=pts=>pts.map(([x,y,z])=>[x*side,y,z]);
 // Sculpted cheek intake with a recessed throat and a thin faceted lip.
 let lip=mirror([[1.05,.31,-3.92],[1.84,.27,-3.02],[1.93,.05,-2.98],[1.6,-.72,-3.18],[1.11,-.61,-3.76]]);
 let aft=mirror([[1.04,.53,-1.8],[2.1,.34,-1.1],[2.19,.08,-1.05],[1.83,-.78,-1.05],[1.11,-.8,-1.2]]);
 let inner=lip.map(([x,y,z])=>[mix(x,side*1.48,.15),mix(y,-.16,.15),z+.13]);
 for(let i=0;i<5;i++){let j=(i+1)%5;face(body,edge,[lip[i],lip[j],inner[j],inner[i]],[0,1,2,0,2,3]);paintUV(face(body,paint,[lip[i],lip[j],aft[j],aft[i]],[0,1,2,0,2,3]))}
 face(body,0x080f14,inner,[0,1,2,0,2,3,0,3,4]);
 strut(body,trim,...mirror([[.81,.035,-6.35],[1.088,.185,-3.97]]),.024);
 let decal=flat(body,caution,side*1.049,.18,-4.31,.6,.12);decal.rotation.y=side*1.49;
 let wing=mirror([[1.22,.36,-3.64],[2.12,.32,-2.29],[6.02,.14,1.17],[5.98,.142,2.64],[5.47,.165,2.75],[5.47,.17,2.16],[2.16,.29,2.43],[1.46,.31,3.48]]);
 // Split at the trailing-edge hinge to keep the outline convex.
 foil(fixedWings,paint,[wing[0],wing[1],wing[2],wing[5],wing[6],wing[7]],.156);
 foil(fixedWings,paint,[wing[2],wing[3],wing[4],wing[5]],.099);
 foil(fixedWings,trim,mirror([[2.12,.332,-2.3],[6.04,.151,1.15],[6.04,.151,1.25],[2.12,.33,-2.14]]),.074);
 let aileron=group(aircraft,side*2.16,.266,2.445);ailerons.push(aileron);
 foil(aileron,0x586570,mirror([[0,0,0],[3.29,-.113,-.27],[3.29,-.126,.295],[.55,-.03,.728],[0,0,.55]]),.103);
 strut(aileron,edge,...mirror([[.11,.008,.54],[3.25,-.106,.266]]),.02);
 let stab=group(aircraft,side*1.09,.108,4.14);stabilizers.push(stab);
 foil(stab,paint,mirror([[0,0,-.7],[.79,0,-.44],[2.97,-.08,1.37],[2.65,-.107,2.69],[.21,.01,1.93]]),.129);
 foil(stab,edge,mirror([[.24,.016,1.67],[2.7,-.092,2.41],[2.65,-.09,2.7],[.21,.018,1.94]]),.055);
 let fin=group(fixedWings,side*1.48,.176,2.15);fin.rotation.z=-side*.436;
 const blade=(p,m,points,thick)=>{let pts=points.map(([z,y])=>[thick/2,y,z]),n=pts.length,idx=[];
 for(let i=1;i<n-1;i++)idx.push(0,i,i+1,n,n+i,n+i+1);
 for(let i=0;i<n;i++){let j=(i+1)%n;idx.push(i,j,n+i,j,n+i,n+j)}
 let o=face(p,m,pts.concat(pts.map(([x,y,z])=>[-x,y,z])),idx);o.geometry=o.geometry.toNonIndexed();o.geometry.computeVertexNormals()};
 blade(fin,edge,[[-.08,0],[2.01,3.12],[3.42,3.05],[3.22,2.61],[2.83,.15]],.15);
 blade(fin,graphite,[[1.78,2.78],[2.003,3.13],[3.424,3.064],[3.274,2.718]],.16);
 blade(fin,0xb49a63,[[1.73,2.71],[1.787,2.786],[3.27,2.71],[3.24,2.637]],.157);
 let rudder=group(aircraft,side*1.48,.176,4.995);rudder.rotation.z=-side*.436;rudders.push(rudder);
 blade(rudder,0x65717b,[[0,.1],[.4,2.61],[.81,2.55],[.71,.12]],.122);
 for(let [label,y,z,w,h] of [[serial,2.41,2.45,1.27,.25],[tailNumber,1.83,2.26,1.81,.73]]){
  let o=flat(fin,label,side*.082,y,z,w,h);o.rotation.y=side*PI/2
 }
 let airbrake=group(aircraft,side*1.3,.69,1.47);spoilers.push(airbrake);
 foil(airbrake,edge,mirror([[0,0,0],[.62,-.325,.22],[.53,-.28,1.29],[-.11,.05,1.01]]),.05);
 let lamp=ball(aircraft,new T.MeshBasicMaterial({color:side===1?0x3affa6:0xff4237}),side*6.008,.113,1.69,.042,.053,.26);navLights.push(lamp);
 box(fixedWings,black,side*5.98,.088,1.68,.108,.13,.67);
 for(let j=0;j<3;j++)box(body,graphite,side*1.9,-.136,1.55+j*.095,.28,.021,.046);
}
// Cabin shell and raised forward-hinged tinted canopy.
ball(body,graphite,0,.88,-3.94,.88,.265,1.885);
bevel(body,0x171f25,0,1.2,-3.064,.73,.83,.29,.076).rotation.x=.14;
bevel(body,0x313945,0,1.59,-3.061,.47,.34,.36,.08);
const topShape=[[-5.74,.04,.82,.83],[-5.37,.48,.86,1.28],[-4.75,.737,.9,1.68],[-4.1,.818,.937,1.897],[-3.52,.813,.973,1.929],[-2.95,.703,1,1.778],[-2.38,.548,1.087,1.545],[-2.01,.22,1.11,1.255]];
function bubble(owner,sections,glassMat,seal,t){
 let p=[],idx=[],n=21;
 for(let [z,w,y,h] of sections)for(let i=0;i<n;i++){let a=PI*i/(n-1);p.push([w*Math.cos(a),y+(h-y)*Math.sin(a)**.83,z])}
 for(let j=0;j<sections.length-1;j++)for(let i=0;i<n-1;i++){let k=j*n+i;idx.push(k,k+1,k+n,k+1,k+n+1,k+n)}
 face(owner,glassMat,p,idx);
 for(let i of [0,n-1])pipe(owner,seal,sections.map((_,j)=>p[j*n+i]),t);
 for(let i of [1,sections.length-2])pipe(owner,seal,p.slice(i*n,(i+1)*n),t*.78)
}
bubble(lid,topShape.map(([z,w,y,h])=>[z+5.72,w,y-.83,h-.83]),varnish,graphite,.051);
for(let i of [-1,1]){strut(body,chrome,[i*.57,1.03,-4.43],[i*.54,1.27,-4.95],.033);box(body,black,i*.628,1.066,-3.43,.12,.15,.62)}
// Cockpit visible through the canopy in the exterior view.
const visor=metal(0x262f33,.83,.16);
ball(body,0x363e3f,0,1.247,-3.545,.334,.307,.26);
ball(body,graphite,0,1.556,-3.626,.196,.222,.218);
ball(body,visor,0,1.574,-3.704,.198,.122,.211);
ball(body,0x454b49,0,1.457,-3.798,.108,.112,.129);
pipe(body,black,[[.012,1.42,-3.86],[.096,1.294,-3.909],[.191,1.183,-3.872],[.268,1.152,-3.636]],.031);
bevel(body,black,0,1.06,-4.598,1.04,.272,.39,.086);
for(let i of [-1,1]){
 strut(body,0x3c4747,[i*.284,1.325,-3.563],[i*.452,1.143,-3.87],.105,.086);
 strut(body,0x3c4747,[i*.452,1.143,-3.87],[i*.402,1.187,-4.118],.093,.066);
 strut(body,0x838275,[i*.188,1.41,-3.572],[i*.149,1.164,-3.789],.034);
 pipe(body,edge,[[i*.22,1.03,-5.45],[i*.697,1.022,-4.536],[i*.754,1.026,-3.534],[i*.51,1.128,-2.474]],.045);
 for(let j=0;j<16;j++)box(body,alloy,i*.758,1.033,-3.51-j*.057,.011,.014,.014);
 for(let j=0;j<7;j++)strut(body,graphite,[i*.983,.071,-5.17+j*.056],[i*.961,.23,-5.203+j*.056],.009);
 const sideTag=flat(body,tailNumber,i*.931,-.053,-5.61,.551,.176);sideTag.rotation.y=i*1.443;
 let ledge=group(body,i*1.022,-.05,-4.42);ledge.rotation.y=i*1.494;
 bevel(ledge,edge,0,0,0,.382,.197,.024,.029);
 for(let j=0;j<3;j++)box(ledge,black,0,-.056+j*.057,.016,.259,.017,.007);
}
const glassMini=flat(body,plexMini(),0,1.291,-4.61,.454,.244);glassMini.rotation.x=-.242;
function plexMini(){return new T.MeshStandardMaterial({color:0x758981,opacity:.52,transparent:true,side:T.DoubleSide})}
// Lift fan and two opening panels.
const fan=group(aircraft,0,1.19,-.529);
cyl(body,edge,0,1.102,-.529,.979,.14,.961,48);cyl(body,black,0,1.173,-.529,.91,.04,.918,48);
for(let i=0;i<24;i++){
 let p=group(fan);p.rotation.y=i*PI/12;
 foil(p,i%2?titanium:steel,[[0,.017,.21],[.101,.021,.21],[.31,.032,.829],[.134,.005,.869]],.013)
}
cyl(fan,chrome,0,.035,0,.141,.105,.245,32);
for(let i of [-1,1]){
 let o=group(aircraft,i*.955,1.254,-.529);doors.push(o);
 bevel(o,0x697784,-i*.474,.012,0,.944,.064,1.89,.029);
 bevel(o,graphite,-i*.474,-.027,0,.865,.034,1.772,.016);
 for(let z of [-.75,-.35,0,.35,.75])box(o,steel,-i*.47,-.05,z,.826,.036,.048);
 for(let z of [-.7,.7])box(o,edge,-i*.035,0,z,.127,.11,.24);
 strut(o,edge,[-i*.854,.048,-.841],[-i*.854,.048,.841],.014)
}
// Recessed concentric rings, overlapping metallic petals and a deep exhaust.
ball(body,burnished,0,-.014,5.16,.952,.949,.92);
const knuckle=group(aircraft,0,-.025,5.225);
for(let j=-2;j<=2;j++){
 let o=group(knuckle);o.rotation.x=j*.19;
 ring(o,j?burnished:titanium,0,0,.082,.988,.034,44)
}
for(let i of [-1,1]){
 strut(knuckle,graphite,[i*.882,0,-.21],[i*1.031,0,-.21],.245);
 strut(knuckle,titanium,[i*1.03,0,-.21],[i*1.057,0,-.21],.182);
 for(let j=0;j<8;j++){let [y,z]=polar(j*PI/4,.142);strut(knuckle,edge,[i*1.056,y,z-.21],[i*1.066,y,z-.21],.02)}
}
finish(knuckle);
function hollow(p,m,z,r,h,b=r,n=48){
 let o=mesh(p,new T.CylinderGeometry(r,b,h,n,1,true),m,0,0,z);o.rotation.x=PI/2;return o
}
hollow(nozzle,burnished,.55,.883,1.22,.974);
for(let j=0;j<9;j++)ring(nozzle,j%3?titanium:burnished,0,0,.118*j,.982-j*.011,.034);
for(let j=0;j<20;j++){
 let p=group(nozzle);p.rotation.z=PI*j/10;
 face(p,j%2?titanium:burnished,[[-.153,.901,.91],[.153,.901,.91],[.122,.767,1.698],[0,.75,1.806],[-.122,.767,1.698]],[0,1,2,0,2,3,0,3,4]);
 strut(p,edge,[0,.909,1.012],[0,.789,1.634],.027,.013);
 strut(p,chrome,[.086,.903,.945],[.086,.864,1.268],.012)
}
hollow(nozzle,0x1c2024,1.353,.72,.826,.689);
for(let j=0;j<5;j++)ring(nozzle,burnished,0,0,1.079+j*.113,.679+.007*j,.019);
cyl(nozzle,black,0,0,1.044,.69,.08,.69,48).rotation.x=PI/2;
const glow=new T.MeshBasicMaterial({color:0xff9948,transparent:true,depthWrite:false});
for(let j=0;j<3;j++)ring(nozzle,glow,0,0,1.098,.309+j*.106,.023);
for(let j=0;j<10;j++){let a=j*PI/5;strut(nozzle,graphite,[...polar(a,.214),1.135],[...polar(a,.639),1.118],.017)}
// Articulated struts and wheels.
for(let [x,z] of [[0,-4.52],[-1.29,1.61],[1.29,1.61]]){
 let side=Math.sign(x)||1,o=group(aircraft,x,-.65,z),arm=group(o),wheel=group(arm,0,-1.146,0),r=x?.374:.31;wheel.position.y=r-1.52;
 undercarriage.push({o,arm,wheel,side,r,x});
 strut(arm,alloy,[0,.1,0],[0,-.705,0],.104,.075);
 strut(arm,chrome,[0,-.6,0],[0,-1.16,0],.059);
 strut(arm,steel,[0,-.734,0],[-side*.2,-1.119,0],.052);
 strut(arm,steel,[0,-.825,0],[-side*.218,-.5,.215],.043);
 strut(arm,alloy,[-side*.218,-.5,.215],[-side*.451,.08,.56],.04);
 for(let j=0;j<3;j++)cyl(arm,edge,0,-.31-j*.176,0,.111,.05);
 bevel(arm,edge,-side*.316,-.391,0,.04,.94,.624,.018);
 for(let i of x?[0]:[-.111,.111]){
  let tyre=ring(wheel,0x17191c,i,0,0,r*.715,r*.285,28);tyre.rotation.y=PI/2;
  strut(wheel,black,[i-.087,0,0],[i+.087,0,0],r*.69,r*.69,24);
  strut(wheel,alloy,[i-.103,0,0],[i+.103,0,0],r*.495,r*.495,24);
  for(let j=0;j<8;j++){let yz=polar(j*PI/4,r*.35);strut(wheel,dark,[i-.104,...yz],[i+.104,...yz],r*.078)}
  strut(wheel,steel,[i-.124,0,0],[i+.124,0,0],r*.189)
 }
 finish(wheel);
 // Keep the wheel pivot out of the fixed strut batch.
 arm.remove(wheel);finish(arm);arm.add(wheel)
}
for(let p of [body,fixedWings,lid,nozzle,fan,...doors,...ailerons,...rudders,...spoilers,...stabilizers])finish(p);
let parked=aircraft.clone();parked.traverse(o=>{if(o.material===glow)o.material=mat(black)});
finish(parked,false);
for(let z of [-68,-87]){let p=add(scene,parked.clone(),19,deck+2.17,z);p.rotation.y=-1}
const shadow=flat(scene,new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:canvasTex(256,256,c=>{
 let a=c.createRadialGradient(128,128,8,128,128,125);a.addColorStop(0,'#070d19d0');a.addColorStop(1,'#070d1900');c.fillStyle=a;c.fillRect(0,0,256,256)
})}),0,0,0,13,17);shadow.rotation.x=-PI/2;
function updateAirframe(s,dt){
 let p=aircraft.position;p.set(s.x,s.y+2.17-s.compression,s.z);aircraft.quaternion.copy(s.orientation);
 lid.rotation.x=-s.canopy*.894;const angle=s.vector*PI/2;
 nozzle.rotation.x=angle;knuckle.rotation.x=angle*.49;
 for(let [i,g] of undercarriage.entries()){
  let a=1-s.gear;g.o.position.y=-.65+s.compression+a*.32;
  g.arm.rotation.z=g.x?-g.side*a*1.36:0;g.arm.rotation.x=g.x?0:-a*1.43;
  g.o.visible=a<.994;g.wheel.rotation.x-=s.travel/g.r*dt;
  if(!g.x)g.o.rotation.y=-s.yawInput*.37
 }
 doors.forEach((o,i)=>{let side=i?1:-1;o.rotation.z=-side*clamp(s.vector*2.4)*1.45;
  ailerons[i].rotation.x=.34*s.flaps-side*s.rollInput*.289;
  stabilizers[i].rotation.x=-s.pitchInput*.279+side*s.rollInput*.126;
  rudders[i].rotation.y=s.yawInput*.332;spoilers[i].rotation.x=-s.spoiler*.93});
 fan.rotation.y+=s.rpm*dt*21;
 navLights.forEach(o=>o.visible=s.nav&&s.bat&&(!s.strobe||s.time%1<.18));
 glow.opacity=s.rpm*(.12+.86*s.thrust);
 let alt=s.y-s.floor;shadow.visible=s.floor>0&&alt<30;shadow.position.set(p.x,deck+.044,p.z);shadow.rotation.z=-s.heading;shadow.material.opacity=.49/(1+alt*.22);
 sun.target.position.copy(p);sun.position.copy(p).addScaledVector(sunDir,30);
 aircraft.visible=true;
 for(let child of aircraft.children)if(!navLights.includes(child)&&!undercarriage.some(g=>g.o===child))child.visible=s.cam;
 if(!s.cam){fixedWings.visible=true;for(let p of [...stabilizers,...ailerons,...rudders])p.visible=true}
}
