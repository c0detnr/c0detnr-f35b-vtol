'use strict';
const T=THREE,PI=Math.PI,rad=PI/180,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
const renderer=new T.WebGLRenderer({canvas:document.querySelector('#world'),antialias:true,alpha:false});
const scene=new T.Scene(),camera=new T.PerspectiveCamera(63,1,.1,23000);
scene.fog=new T.FogExp2(0xc4dcec,.00025);
scene.add(new T.HemisphereLight(0xe3f2ff,0x958980,1.26));
const sun=new T.DirectionalLight(0xffefdc,2.7);sun.position.set(-.74,.68,-.48);scene.add(sun);
const vec=(...a)=>new T.Vector3(...a);
function add(p,m,x=0,y=0,z=0){p.add(m);m.position.set(x,y,z);return m}
const group=(p,...a)=>add(p,new T.Group(),...a);
const mats=new Map();
function mat(c){if(c.isMaterial)return c;if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.72,side:T.DoubleSide}));return mats.get(c)}
function mesh(p,g,c,...a){return add(p,new T.Mesh(g,mat(c)),...a)}
const cube=new T.BoxGeometry(1,1,1);
function box(p,c,x,y,z,w,h,d){let m=mesh(p,cube,c,x,y,z);m.scale.set(w,h,d);return m}
function cyl(p,c,x,y,z,r,h,b=r,n=16){return mesh(p,new T.CylinderGeometry(r,b,h,n),c,x,y,z)}
function ball(p,c,x,y,z,w,h=w,d=w){let m=mesh(p,new T.SphereGeometry(1,20,14),c,x,y,z);m.scale.set(w,h,d);return m}
function face(p,c,pts,idx){let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts.flat(),3));g.setIndex(idx);g.computeVertexNormals();return mesh(p,g,c)}
function slab(p,c,pts,h){let n=pts.length,idx=[];for(let i=1;i<n-1;i++)idx.push(0,i,i+1,n,n+i+1,n+i);for(let i=0;i<n;i++){let j=(i+1)%n;idx.push(i,j,n+i,j,n+j,n+i)}return face(p,c,pts.concat(pts.map(([x,y,z])=>[x,y-h,z])),idx)}
function canvasTex(w,h,paint){const a=document.createElement('canvas');a.width=w;a.height=h;paint(a.getContext('2d'),w,h);let t=new T.CanvasTexture(a);t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t}
let seed=347;function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
const noise=canvasTex(512,512,(c,w,h)=>{let d=c.createImageData(w,h);for(let i=0;i<d.data.length;i+=4){d.data[i]=rand()*255;d.data[i+1]=rand()*255;d.data[i+3]=255}c.putImageData(d,0,0)});
noise.colorSpace=T.NoColorSpace;noise.wrapS=noise.wrapT=T.RepeatWrapping;
const uniforms={detailBudget:{value:0},tex:{value:noise},clock:{value:0},plane:{value:vec()},wash:{value:0}};
function environment(geometry,code){let m=mesh(scene,geometry,new T.ShaderMaterial({side:T.DoubleSide,uniforms,depthWrite:false,
vertexShader:`varying vec3 wp;
void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
fragmentShader:`varying vec3 wp;uniform float clock,wash,detailBudget;uniform sampler2D tex;uniform vec3 plane,sunVector,sky,horizon,cloud,sea,tint;uniform float dark,wet;
float noise(vec2 p){return texture2D(tex,(p+.5)/512.).r;}
float fbm(vec2 p){float v=0.;float a=.51;for(int i=0;i<6;i++){if(i>=4&&detailBudget>=3.)break;v+=a*noise(p);p=mat2(1.63,-1.21,1.21,1.63)*p;a*=.5;}return v;}
void main(){vec3 ray=normalize(wp-cameraPosition);vec3 sun=sunVector;
vec3 fog=horizon;
${code}
gl_FragColor=vec4(col,1.);}`}));
m.renderOrder=-10;return m}
const sky=environment(new T.SphereGeometry(17000,32,20),`
float y=max(0.,ray.y);float light=max(dot(ray,sun),0.);
vec3 col=mix(fog,sky,1.-exp(-4.8*y));
col+=tint*(1.-wet*.76)*((.36-.32*dark)*pow(light,10.)+(.68-.52*dark)*pow(light,300.)+smoothstep(.99958,.99973,light));
if(dark>.16 && y>.01){
 vec2 stars=ray.xz/(1.+y)*330.;
 float seed=noise(floor(stars));
 float flare=1.-smoothstep(.015,.24,length(fract(stars)-.5));
 col+=vec3(.83,.92,1.)*smoothstep(.984,1.,seed)*flare*dark*smoothstep(.01,.24,y);
}
if(y>.005){
 vec2 p=ray.xz/(y+.016)*1.36+cameraPosition.xz*.0004+vec2(.005*clock,1.7);
 float v=fbm(p);float m=smoothstep(.486,.645,v+.04*noise(p*.25)+.126*wet);
 float edge=fbm(p+vec2(.072,.045));
 vec3 cloudColor=mix(cloud*vec3(.64,.739,.834),cloud,clamp(.64+(v-edge)*5.+y*.5,0.,1.));
 col=mix(col,cloudColor,m*smoothstep(.018,.13,y)*.94);
 col=mix(col,cloud,.16*smoothstep(.38,.76,fbm(p*vec2(.7,2.5)+6.)));
}`);
// Reconstruct the sea from each camera's ray. No aircraft-centred giant triangles.
// Each spatial frequency tiles exactly across the 8192 m floating-origin shift.
const ocean=environment(new T.PlaneGeometry(2,2),`
 if(ray.y>=-.00001)discard;
 float dist=max(.08,cameraPosition.y)/max(.00001,-ray.y);
 vec2 p=cameraPosition.xz+dist*ray.xz;
 vec2 u=p/8192.;
 float t=clock;
 float pixel=max(length(dFdx(p)),length(dFdy(p)));
 float footprint=max(pixel,min(1.7,waterSpeed*.0048));
 float wind=1.+.56*wet;
 // Distort the wave phase with two tiled, differently oriented weather fields.
 mat2 twist=mat2(.6,.8,-.8,.6);
 vec2 drift=textureLod(tex,u+vec2(.00013,.00016)*t,2.3).rg-.5;
 vec2 banks=textureLod(tex,twist*u*5.+vec2(.0002,.00045)*t,5.8).rg-.5;
 vec2 warp=drift*34.+banks*292.;
 vec2 longWave=texture2D(tex,u*vec2(1.,2.)+vec2(.00032,-.00075)*t).rg-.5;
 vec2 chop=texture2D(tex,u*vec2(5.,9.)+longWave*.001+vec2(-.0013,.001)*t).rg-.5;
 vec2 ripple=detailBudget>=1.&&pixel>.7?vec2(0.):texture2D(tex,u*vec2(21.,38.)+chop*.001-vec2(.0021,.0026)*t).rg-.5;
 float w1=dot(u,vec2(32.,112.))*6.2831853-1.02*t+warp.x+longWave.r*1.4;
 float w2=dot(u,vec2(-138.,57.))*6.2831853-1.18*t+warp.y+longWave.g*1.6;
 float w3=dot(u,vec2(189.,361.))*6.2831853-1.86*t+warp.x*.65-warp.y+chop.r;
 vec2 slope=(vec2(.014,.043)*cos(w1)+vec2(-.025,.012)*cos(w2))*(1.-smoothstep(2.,15.,pixel));
 slope+=(.245*longWave+vec2(.012,.021)*cos(w3))*(1.-smoothstep(2.,10.,pixel));
 slope+=.21*chop*(1.-smoothstep(.36,2.4,footprint))+.13*ripple*(1.-smoothstep(.075,.7,footprint));
 vec3 n=normalize(vec3(-slope.x*wind,1.,-slope.y*wind));
 vec3 r=reflect(ray,n);
 float edge=pow(1.-clamp(dot(-ray,n),0.,1.),4.);
 float fresnel=.075+edge*.81;
 vec3 reflected=mix(horizon,sky,1.-exp(-3.9*max(0.,r.y)));
 float clouds=detailBudget>=1.?.48:texture2D(tex,u+vec2(.00037*t,0.)).r;
 reflected=mix(reflected,cloud,.22*smoothstep(.46,.68,clouds));
 float crest=(.43*sin(w1)+.22*sin(w2)+.17*sin(w3)+.51*longWave.g)*(1.-smoothstep(1.5,12.,pixel));
 vec3 deep=mix(sea*.49,sea*1.12,.55+.22*crest+.2*longWave.r+2.*banks.g);
 vec3 col=mix(deep,reflected,fresnel);
 float glint=max(0.,dot(r,sun));
 float broad=pow(glint,23.);
 float sharp=pow(glint,240.)*(1.-smoothstep(.35,5.,pixel));
 col+=tint*(1.-.89*dark)*(1.-.76*wet)*(.22*broad+1.05*sharp);
 float flecks=smoothstep(.76,1.16,crest+chop.g*.47+ripple.r*.3+wet*.2);
 float d=length(p-plane.xz);
 float washRing=abs(d-7.+chop.r*3.+sin(d*1.7-5.*t)*.48);
 float foam=wash*exp(-washRing*.39)*(.73+.47*ripple.y)+flecks*.72*(1.-smoothstep(1.,5.,pixel));
 col=mix(col,vec3(.82,.94,.97)*(1.-.83*dark),clamp(foam,0.,.89));
 col=mix(col,fog,1.-exp(-2.85*dist/reach-haze));`);
ocean.frustumCulled=false;ocean.renderOrder=-9;
ocean.material.vertexShader=`varying vec3 wp;
 void main(){
  vec3 eye=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);
  wp=eye*mat3(viewMatrix);
  gl_Position=vec4(position.xy,.99999,1.);
 }`;
ocean.material.fragmentShader='uniform float reach,haze,waterSpeed;\n'+ocean.material.fragmentShader.replace('normalize(wp-cameraPosition)','normalize(wp)');
ocean.material.uniforms.waterSpeed={value:0};
const ships=[[0,0],[280,-2350],[-1600,-1350],[1820,780],[-570,2300]],deck=17;
// Aircraft parked on the Ford: x, z and yaw on its deck plan. Painted shadows, models and collision share this list.
const fordParked=[[25,-43,1.2],[26.5,-56,1.2],[26,7,1.35],[26,20,1.35],[26,33,1.35],[27,62,1.5],[26.5,135,1.5],[26.5,147,1.5],[-30,112,-1.4],[-30,99,-1.4]];
const deckTex=canvasTex(1024,4096,(c,w,h)=>{
 const rect=(x,y,a,b,col)=>{c.fillStyle=col;c.fillRect(x,y,a,b)};
 rect(0,0,w,h,'#505359');
 for(let i=0;i<19000;i++)rect(rand()*w,rand()*h,rand()*38,rand()*8,rand()<.5?'#ffffff08':'#0000000c');
 for(let i=0;i<w;i+=83)rect(i,0,1,h,'#151c2566');
 for(let j=0;j<h;j+=170)rect(0,j,w,2,'#14191e50');
 for(let x=30;x<w;x+=54)for(let y=18;y<h;y+=50){c.beginPath();c.arc(x,y,3.3,0,7);c.fillStyle='#23262c';c.fill();rect(x-1,y-1,2,2,'#aaa')}
 const white='#eeeade',yellow='#f7bc42';
 for(let x of [24,994,149,645])rect(x,0,7,h,white);
 for(let x of [58,698]){rect(x,0,5,h,yellow);for(let i=0;i<h;i+=36)rect(x+10,i,4,18,yellow)}
 for(let i=50;i<h;i+=130)rect(387,i,22,78,white);
 for(let i=0;i<2;i++)for(let j=0;j<7;j++)rect(192+j*63,100+i*3750,34,150,white);
 for(let j=0;j<5;j++){let y=600+j*710;
 c.strokeStyle=white;c.lineWidth=6;c.beginPath();c.arc(398,y,174,0,7);c.stroke();
 rect(164,y-4,468,8,white);rect(340,y-11,116,22,yellow);
 c.fillStyle=white;c.font='bold 88px sans-serif';c.fillText(''+(j+1),175,y-68);
 for(let s of [-1,1]){rect(398+s*93-5,y-66,10,132,yellow);rect(398+s*234,y-135,12,270,white)}
 }
 for(let i=0;i<500;i++){let x=398+(rand()-.5)*186;rect(x,rand()*h,rand()*9,rand()*700,'#100e0b0b')}
 for(let i=0;i<h;i+=65){rect(38,i,6,34,'#bd4942');rect(968,i,6,34,'#bd4942')}
 let data=c.getImageData(0,0,w,h);for(let i=0;i<data.data.length;i+=4){let v=(rand()-.5)*33;for(let j=0;j<3;j++)data.data[i+j]+=v}c.putImageData(data,0,0)
});
function sign(txt,bg='#626970',fg='#f3f3ea'){return new T.MeshStandardMaterial({map:canvasTex(256,128,c=>{c.fillStyle=bg;c.fillRect(0,0,256,128);c.fillStyle=fg;c.font='bold 116px sans-serif';c.textAlign='center';c.fillText(txt,128,106)})})}
const steel=0x727d86,dark=0x303b45,light=0xa7b0b4,glass=0x183344;
const deckLamp=new T.MeshBasicMaterial({color:0xffcc66});
const ship=group(scene,6,deck,0);
box(ship,dark,0,-10,0,43,18,217);box(ship,steel,0,-3,0,50,5.8,216);
box(ship,0x393d40,0,-.42,0,54,.8,224);
mesh(ship,new T.PlaneGeometry(54,224),new T.MeshStandardMaterial({map:deckTex}),0,0,0).rotation.x=-PI/2;
for(let s of [-1,1]){
 box(ship,steel,s*27.6,-1.3,0,1.3,.3,215);box(ship,steel,s*28.2,-.76,0,.09,.08,215);
 for(let i=-106;i<110;i+=6){box(ship,light,s*28.2,-.9,i,.1,.95,.1);box(ship,dark,s*27,-.01,i,.5,.22,.55);box(ship,deckLamp,s*27,.14,i,.26,.12,.26)}
 for(let i=-90;i<=90;i+=18){box(ship,steel,s*24,-5,i,6,3,12);box(ship,dark,s*27,-5,i,.2,1.8,8)}
}
const island=group(ship,17,0,-15);
box(island,steel,0,6,0,12,12,37);
box(island,sign('07'),0,7,18.55,9,5,.1);
for(let j=0;j<3;j++){
 let y=12+j*3.7,z=-j*4,d=35-j*7;
 box(island,light,0,y,z,16,.65,d);box(island,steel,0,y+1.8,z,14,3,d-1);
 box(island,glass,0,y+2,z,14.5,1.7,d-.7);
 for(let i=-7;i<=7;i+=2)box(island,steel,i,y+2,z+d/2-.3,.14,1.9,.15);
 for(let i=-d/2;i<d/2;i+=2.2)box(island,steel,-7.3,y+2,z+i,.16,2,.14)
}
box(island,light,0,23,-8,16,.6,23);
for(let i of [-15,-4,7,14]){let h=i===-4?40:i===-15?31:25;cyl(island,steel,0,h/2,i,.27,h,1);ball(island,0xd0d1cb,0,h,i,1.65,1.9,1.65);box(island,steel,0,h-4,i,8,.24,1.1);for(let s of [-1,1])cyl(island,dark,s*3.5,h-2,i,.07,5)}
for(let i=0;i<7;i++){box(island,dark,-6,5,i*4-12,.3,2.4,2.8);box(island,light,-6.5,8,i*4-12,1,.3,3)}
const axisY=vec(0,1,0),axisZ=vec(0,0,1),polar=(a,r)=>[r*Math.cos(a),r*Math.sin(a)];
// Tow tractors and service platforms. Contact shading is baked into the deck props.
const amberBeacon=new T.MeshBasicMaterial({color:0xff9c2b}),headlight=new T.MeshBasicMaterial({color:0xfff3ca});
const tyreColor=0x191d23,tractorPaint=0xcb8b24;
for(let i=0;i<3;i++){
 let p=group(ship,15.8,0,26+i*16);
 p.rotation.y=-.13+i*.12;
 box(p,0x34373b,.3,.032,.2,3.04,.025,5.06);
 box(p,dark,0,.6,0,2.85,.37,4.98);bevel(p,tractorPaint,0,1,0,3.18,.71,4.77,.113);
 bevel(p,tractorPaint,0,1.41,-1.06,3.1,.291,2.23,.062);
 box(p,dark,0,1.42,1,2.78,.198,2.28);
 for(let side of [-1,1]){
  for(let j of [-1,1]){
   strut(p,tyreColor,[side*1.23,.512,j*1.52],[side*1.728,.512,j*1.52],.506,.506,17);
   strut(p,steel,[side*1.716,.512,j*1.52],[side*1.749,.512,j*1.52],.285);
   box(p,steel,side*1.24,1.971,.98+j*.91,.085,1.238,.094)
  }
  box(p,glass,side*1.237,1.989,1,.041,.892,1.75);
  box(p,headlight,side*1.057,1.062,2.409,.354,.177,.042);
  box(p,dark,side*1.42,1.948,1.79,.38,.108,.081)
 }
 box(p,glass,0,1.991,1,2.429,.903,1.809);box(p,tractorPaint,0,2.549,1,2.661,.148,2.129);
 cyl(p,amberBeacon,-.862,2.721,1,.141,.26);
 box(p,0x13191f,0,1.025,2.393,1.187,.391,.054);
 for(let j=-2;j<=2;j++)box(p,steel,0,1.025+j*.077,2.429,1.108,.025,.03);
 bevel(p,0x262c31,0,.604,2.536,3.22,.346,.26,.043);
 for(let j=-6;j<=6;j++)box(p,0xeabf55,j*.223,.616,2.673,.092,.324,.011).rotation.z=-.43
}
for(let side of [-1,1]){
 for(let j=0;j<3;j++){
  let y=12+j*3.7,z=-j*4,d=35-j*7;
  for(let u=0;u<=d;u+=1.7)cyl(island,steel,side*7.91,y+.738,z+u-d/2,.038,.973);
  for(let v of [.67,1.2])box(island,light,side*7.91,y+v,z,.054,.054,d);
 }
 for(let i=0;i<9;i++)box(island,dark,side*4.37,.805+i*.923,18.64,.926,.08,.08)
}
for(let i=-5;i<=5;i++){box(island,dark,i*1.31,10.584,18.27,.037,1.194,.073)}
box(island,dark,0,11.164,18.27,13.18,.062,.062);
for(let z of [-6,-2,2,6,10,14]){cyl(island,steel,-6.24,5,z,.115,9);box(island,0xd9a34a,-6.39,1.132,z,.158,1.92,.325)}
// Batch static pieces by material for long sight lines.
function batch(root){
 root.updateWorldMatrix(true,true);let inv=root.matrixWorld.clone().invert(),parts=new Map();
 root.traverse(o=>{if(!o.isMesh)return;let m=o.material;if(!parts.has(m))parts.set(m,{position:[],normal:[],uv:[]});
 let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,o.matrixWorld));
 if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(2*g.attributes.position.count),2));
 for(let k of ['position','normal','uv'])if(g.attributes[k]){const arr=parts.get(m)[k];for(let v of g.attributes[k].array)arr.push(v)}
 });root.clear();for(let [m,attrs] of parts){let g=new T.BufferGeometry();for(let [k,a] of Object.entries(attrs))if(a.length)g.setAttribute(k,new T.Float32BufferAttribute(a,k==='uv'?2:3));mesh(root,g,m)}
}
for(let side of [-1,1]){
 for(let i=-104;i<=104;i+=4){
  let q=box(ship,steel,side*23.6,-7.5,i,.45,8,.4);q.rotation.z=-side*.51;
  if(i%12===0)box(ship,0xefdbbd,side*21.6,-14,i,.12,.52,5);
 }
 box(ship,0x803d39,side*21.5,-16.5,0,.18,2.5,212);
}
for(let i=-95;i<=95;i+=5)for(let x of [-13.2,1.55]){
 box(ship,0x1a2026,x,.014,i,.38,.027,.51);box(ship,deckLamp,x,.04,i,.23,.033,.23)
}

batch(ship);ship.children.forEach(o=>o.receiveShadow=true);
const distantShips=[];
for(let [x,z] of ships.slice(1)){
 let full=add(scene,ship.clone(),x+6,deck,z),simple=group(scene,x+6,deck,z);
 box(simple,dark,0,-9,0,50,18,221);box(simple,steel,17,9,-15,14,18,35);
 cyl(simple,steel,17,27,-17,.3,23,.61);batch(simple);
 distantShips.push({full,simple,x,z})
}
ship.removeFromParent(); // Ship 0 is the Ford. This hull stays as the template for the others.
// Shared solid modelling primitives, in metres.
function strut(parent,color,a,b,r,end=r,n=10){
 const from=vec(...a),to=vec(...b),d=to.clone().sub(from);
 const o=cyl(parent,color,...from.lerp(to,.5).toArray(),end,d.length(),r,n);
 o.quaternion.setFromUnitVectors(axisY,d.normalize());return o
}
function pipe(parent,color,points,r,n=8){
 return mesh(parent,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>vec(...p))),points.length*3,r,n,false),color)
}
function ring(parent,color,x,y,z,r,t,segments=36){
 return mesh(parent,new T.TorusGeometry(r,t,7,segments),color,x,y,z)
}
function flat(parent,color,x,y,z,w,h){
 return mesh(parent,new T.PlaneGeometry(w,h),color,x,y,z)
}
function bevel(parent,color,x,y,z,w,h,d,r=.006){
 // Extruded chamfered plate with flat faces and a rolled highlight along its edges.
 const sh=new T.Shape(),u=w/2-r,v=h/2-r;
 sh.moveTo(-u+r,-v);sh.lineTo(u-r,-v);sh.lineTo(u,-v+r);sh.lineTo(u,v-r);
 sh.lineTo(u-r,v);sh.lineTo(-u+r,v);sh.lineTo(-u,v-r);sh.lineTo(-u,-v+r);sh.closePath();
 let b=Math.min(d*.28,r*.56);
 return mesh(parent,new T.ExtrudeGeometry(sh,{depth:d-2*b,bevelSegments:1,bevelThickness:b,bevelSize:b,steps:1}),color,x,y,z-d/2+b)
}
function finish(p,shadow=true){
 batch(p);p.children.forEach(o=>{o.castShadow=shadow&&!o.material.transparent;o.receiveShadow=shadow})
}
const sunDir=vec(-.74,.68,-.48).normalize();
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{left:-13,right:13,bottom:-13,top:13,near:1,far:66});
sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00022;sun.shadow.normalBias=.017;
scene.add(sun.target);
const daylight=canvasTex(512,256,(c,w,h)=>{
 let g=c.createLinearGradient(0,0,0,h);
 for(let [p,col] of [[0,'#4376a1'],[.41,'#bddcf1'],[.495,'#fff9df'],[.52,'#394654'],[.72,'#6e7379'],[1,'#21272f']])g.addColorStop(p,col);
 c.fillStyle=g;c.fillRect(0,0,w,h);
 for(let i=0;i<80;i++){c.fillStyle='#fffae248';c.fillRect(rand()*w,65+rand()*57,rand()*47,1+rand()*6)}
});
daylight.mapping=T.EquirectangularReflectionMapping;daylight.colorSpace=T.SRGBColorSpace;
scene.environment=daylight;scene.environmentIntensity=.36;
