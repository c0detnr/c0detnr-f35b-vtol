'use strict';
// Gövde altı 25 mm top, hedef dronlar, mermi izleri ve parçacıklar.
// step() sabit fizik adımında, render() her karede çalışır.
const weapons=(()=>{
 const MUZZLE=1040,RATE=55,LIFE=2.6,RADIUS=3.4,RECOIL=.0103,RESPAWN=20;
 const muzzle=vec(0,-1.27,-3),pilot=vec(0,1.585,-3.89),down=vec(0,-G,0);
 const origin=vec(),dir=vec(),from=vec(),to=vec(),seg=vec(),spot=vec(),look=vec(),eyeLocal=vec();
 const q=new T.Quaternion(),aft=vec(0,0,1),size=vec(),matrix=new T.Matrix4();

 // Top podu: gövdeye gömülü, köşeli kaplama. Burun tekerinin geriye katlandığı alanın hemen arkasında başlar.
 const pod=group(aircraft,0,-1.22,-.35);
 const podSkin=canvasTex(2048,1024,(c,w,h)=>{
  const kx=w/5.5,band=h/5,ky=band/.35,ink='#252c32',pale='#98a3aa';
  c.fillStyle='#646f78';c.fillRect(0,0,w,h);
  for(let i=0;i<9000;i++){c.fillStyle=i%2?'#ffffff07':'#0000000d';c.fillRect(Math.random()*w,Math.random()*h,8+Math.random()*50,1.5)}
  // Bantlar: sol üst, sol alt, taban, sağ alt, sağ üst. Koordinatlar metredir.
  for(let i=0;i<5;i++){
   const right=i>2,level=right?4-i:i;
   c.save();c.beginPath();c.rect(0,i*band,w,band);c.clip();
   c.translate(2.5*kx,(right?i+1:i)*band);c.scale(kx,right?-ky:ky);
   const line=(pts,width=.009,col=ink)=>{c.beginPath();pts.forEach(([x,y],n)=>n?c.lineTo(x,y):c.moveTo(x,y));c.lineWidth=width;c.strokeStyle=col;c.stroke()};
   const screws=(x,y,dx,dy,n)=>{c.fillStyle='#39424a';for(let j=0;j<n;j++){c.beginPath();c.arc(x+dx*j,y+dy*j,.0065,0,7);c.fill()}};
   const door=(x,y,a,b)=>{
    c.fillStyle='#57626b';c.fillRect(x,y,a,b);line([[x,y],[x+a,y],[x+a,y+b],[x,y+b],[x,y]],.008);
    const n=Math.round(a/.11);screws(x+.03,y+.02,(a-.06)/n,0,n+1);screws(x+.03,y+b-.02,(a-.06)/n,0,n+1)
   };
   const mark=(txt,x,y,size,col=ink)=>{c.save();c.translate(x,y);if(right)c.scale(-1,-1);c.scale(size/100,size/100);c.fillStyle=col;c.font='bold 100px "Liberation Sans",Arial,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(txt,0,0);c.restore()};
   // Testere dişli burun ve kuyruk kaplaması
   c.fillStyle='#4b555e';
   for(const [edge,end,d] of [[-1.72,-2.5,.1],[2.02,3,-.1]]){
    c.beginPath();c.moveTo(end,0);c.lineTo(edge,0);c.lineTo(edge+d,.175);c.lineTo(edge,.35);c.lineTo(end,.35);c.fill();
    line([[edge,0],[edge+d,.175],[edge,.35]],.01)
   }
   for(const x of [-1.05,.22,1.72]){line([[x,0],[x,.35]]);screws(x-.025,.03,0,.058,6);screws(x+.025,.03,0,.058,6)}
   if(level===0){
    door(-.92,.17,.98,.14);door(.36,.17,1.2,.14);
    mark('25 MM',.96,.24,.07);mark('GUN ACCESS',-.43,.24,.045)
   }else if(level===1){
    for(let j=0;j<7;j++){c.fillStyle='#14191d';c.beginPath();c.moveTo(-1.5+j*.055,.09);c.lineTo(-1.475+j*.055,.09);c.lineTo(-1.435+j*.055,.25);c.lineTo(-1.46+j*.055,.25);c.fill()}
    door(-.85,.08,.5,.18);door(.5,.07,.82,.2);
    mark('NO PUSH',-.06,.17,.045,pale);mark('AMMO  220 RDS',.91,.17,.05)
   }else{
    door(-.8,.06,.86,.23);c.fillStyle='#0c1013';c.fillRect(-.7,.11,.5,.13);line([[-.7,.11],[-.2,.11],[-.2,.24],[-.7,.24],[-.7,.11]],.014,'#39424a');
    door(.5,.07,.9,.21);mark('KEEP CLEAR',.95,.175,.05,pale)
   }
   c.restore()
  }
  // Namludan geriye yayılan barut isi
  const soot=c.createLinearGradient(0,0,w*.36,0);soot.addColorStop(0,'#0b0d0f90');soot.addColorStop(.35,'#0b0d0f30');soot.addColorStop(1,'#0b0d0f00');
  c.fillStyle=soot;c.fillRect(0,0,w,h);
  for(let i=0;i<70;i++){c.fillStyle='#0b0d0f12';c.fillRect(w*(.16+Math.random()*.06),Math.random()*h,w*(.05+Math.random()*.2),2+Math.random()*6)}
 });
 const podPaint=metal(0xffffff,.28,.6);podPaint.map=podSkin;
 podPaint.bumpMap=podSkin.clone();podPaint.bumpMap.colorSpace=T.NoColorSpace;podPaint.bumpMap.needsUpdate=true;podPaint.bumpScale=1.4;
 // [z, üst, orta, alt yarı genişlik, üst, orta, alt yükseklik]
 const RAKE=.8,stations=[[-2.42,.09,.15,.085,.08,-.05,-.17],[-1.75,.23,.275,.15,.31,-.04,-.245],[-1.05,.3,.345,.2,.32,-.03,-.29],[1.1,.3,.345,.2,.32,-.03,-.29],[2.05,.24,.27,.16,.32,.05,-.14],[2.9,.1,.12,.08,.3,.25,.21]]
  .map(([z,a,b,d,top,mid,low],i)=>[[-a,top],[-b,mid],[-d,low],[d,low],[b,mid],[a,top]].map(([x,y])=>vec(x,y,i?z:z-RAKE*(y+.05))));
 {
  const pos=[],nor=[],uv=[];
  for(let j=1;j<stations.length;j++)for(let i=0;i<5;i++){
   const A=stations[j-1],B=stations[j],quad=[A[i],A[i+1],B[i+1],B[i]];
   const n=quad[2].clone().sub(quad[0]).cross(quad[3].clone().sub(quad[1])).normalize();
   if(n.x*(quad[0].x+quad[1].x)+n.y*(i===2?-1:0)<0)n.negate();
   for(const k of [0,1,2,0,2,3]){
    const p=quad[k];pos.push(p.x,p.y,p.z);nor.push(n.x,n.y,n.z);uv.push((p.z+2.5)/5.5,1-(i+(k===1||k===2?1:0))/5)
   }
  }
  const g=new T.BufferGeometry();
  for(const [k,a,n] of [['position',pos,3],['normal',nor,3],['uv',uv,2]])g.setAttribute(k,new T.Float32BufferAttribute(a,n));
  mesh(pod,g,podPaint)
 }
 face(pod,burnished,stations[0].map(p=>p.toArray()),[0,1,2,0,2,3,0,3,4,0,4,5]);
 const port=group(pod,0,-.05,-2.424);port.rotation.x=-Math.atan(RAKE);port.scale.y=Math.hypot(1,RAKE);
 mesh(port,new T.CircleGeometry(.098,28),0x050708,0,0,-.004);ring(port,graphite,0,0,-.004,.1,.009,28);
 finish(pod);
 const barrels=group(pod,0,-.05,-2);
 for(let i=0;i<4;i++){
  const [x,y]=polar(i*PI/2,.05);
  strut(barrels,burnished,[x,y,.1],[x,y,-.6],.025,.0205,12);
  strut(barrels,black,[x,y,-.6],[x,y,-.602],.0125,.0125,12)
 }
 strut(barrels,burnished,[0,0,-.515],[0,0,-.56],.079,.079,20);
 strut(barrels,graphite,[0,0,.1],[0,0,-.5],.027,.027,10);
 finish(barrels);

 // Hedef dron: 6 m gövde, 5 m kanat açıklığı
 const model=new T.Group(),orange=0xe4571b,ivory=0xe9e6dc;
 strut(model,orange,[0,0,-2.5],[0,0,2.2],.34,.25,18);strut(model,ivory,[0,0,-2.5],[0,0,-3.5],.34,.03,18);
 strut(model,black,[0,0,2.2],[0,0,2.5],.2,.17,14);strut(model,ivory,[0,0,-.9],[0,0,-.6],.335,.332,18);
 bevel(model,dark,0,-.36,.35,.34,.26,1.5,.05);
 for(const side of [-1,1]){
  slab(model,orange,[[side*.22,.03,-.6],[side*2.55,.03,.75],[side*2.55,.03,1.35],[side*.22,.03,1]],.07);
  slab(model,ivory,[[side*2.2,.035,.55],[side*2.56,.035,.75],[side*2.56,.035,1.36],[side*2.2,.035,1.3]],.08);
  const fin=group(model,side*.12,.12,0);fin.rotation.z=side*.72;
  slab(fin,orange,[[0,.02,1.25],[side*1.25,.02,1.85],[side*1.25,.02,2.3],[0,.02,2.15]],.05)
 }
 finish(model,false);
 const drones=ships.map(([x,z],i)=>({o:add(scene,i?model.clone():model),x,z,r:620+70*i,alt:230+35*i,turn:i%2?-1:1,phase:0,p:vec(),v:vec(),hp:4,state:'fly',t:0,puff:0}));

 // Parçacıkların hareketi GPU'da hesaplanır. CPU yalnızca doğuş değerlerini yazar.
 const COUNT=900,smokeKind=0,fireKind=1,waterKind=2,sootKind=3;
 const points=new T.BufferGeometry(),start=new Float32Array(COUNT*3),motion=new Float32Array(COUNT*3),traits=new Float32Array(COUNT*4).fill(1e9);
 points.setAttribute('position',new T.BufferAttribute(start,3));
 points.setAttribute('motion',new T.BufferAttribute(motion,3));
 points.setAttribute('traits',new T.BufferAttribute(traits,4));
 const pixels={value:900};let next=0,dirty=false;
 const cloud=new T.Points(points,new T.ShaderMaterial({
  transparent:true,depthWrite:false,premultipliedAlpha:true,
  uniforms:{clock:uniforms.clock,dark:uniforms.dark,horizon:uniforms.horizon,tex:uniforms.tex,pixels},
  vertexShader:`attribute vec3 motion;attribute vec4 traits;uniform float clock,pixels;varying float k,kind,seed,haze;
   void main(){
    float age=clock-traits.x;k=age/traits.y;kind=traits.w;seed=fract(traits.x*7.31+position.x*.137);
    if(k<0.||k>1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
    bool water=kind>1.5&&kind<2.5;
    vec3 p=position+(water?motion*age-vec3(0.,4.9*age*age,0.):motion*(1.-exp(-age*2.4))/2.4+vec3(1.9,.9,.6)*age);
    vec4 mv=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
    haze=1.-exp(-.00025*length(mv.xyz));
    gl_PointSize=min(420.,traits.z*(kind<.5||kind>2.5?1.+2.6*sqrt(k):1.+1.1*k)*projectionMatrix[1][1]*pixels*.5/max(.1,-mv.z));
   }`,
  fragmentShader:`uniform sampler2D tex;uniform float dark;uniform vec3 horizon;varying float k,kind,seed,haze;
   void main(){
    vec2 p=gl_PointCoord;
    float n=texture2D(tex,p*.013+seed).r*.6+texture2D(tex,p*.029+seed*1.7).g*.4;
    float edge=length(p-.5)*2.,a=(1.-smoothstep(.28,1.,edge+(n-.5)*.75))*(1.-smoothstep(.7,1.,edge));
    float fire=kind>.5&&kind<1.5?1.:0.;
    vec3 col=kind<.5?vec3(.74,.75,.77):kind>2.5?vec3(.12,.115,.12)+.1*n:vec3(.86,.93,.97);
    col=mix(col*(1.-.72*dark),horizon,haze);
    col=mix(col,mix(vec3(1.,.93,.62),vec3(1.,.3,.05),clamp(k*1.5+n*.4,0.,1.)),fire);
    a*=(1.-k)*(kind<.5?.34:kind>2.5?.72:.85);
    gl_FragColor=vec4(col*a,a*(1.-.75*fire));
   }`
 }));
 cloud.frustumCulled=false;cloud.renderOrder=8;scene.add(cloud);
 function emit(kind,p,v,spread,scale,life,n=1){
  n=Math.ceil(n*[.4,.7,1][s.quality]);
  while(n--){
   const i=next;next=(next+1)%COUNT;
   start.set([p.x,p.y,p.z],i*3);
   motion.set([v.x+(Math.random()-.5)*spread,v.y+(Math.random()-.5)*spread+(kind===waterKind?spread*.6:0),v.z+(Math.random()-.5)*spread],i*3);
   traits.set([s.time,life*(.7+.6*Math.random()),scale*(.7+.6*Math.random()),kind],i*4)
  }
  dirty=true
 }
 const still=vec(),upward=vec(0,6,0);
 function blast(p,v){
  emit(fireKind,p,v,34,5,.7,26);emit(sootKind,p,v,20,5,3.2,18);
  const d=p.distanceTo(origin),level=clamp(260/(d+60));
  // Patlama sesi uzaklığa göre gecikir.
  audio?.tap(95,.9,.5*level,d/340);audio?.tap(420,1.1,.95*level,d/340,true)
 }

 // İz mermileri ve namlu alevi
 const tracers=new T.InstancedMesh(cube,new T.MeshBasicMaterial({color:0xffa24d,transparent:true,depthWrite:false,fog:false,toneMapped:false,blending:T.AdditiveBlending}),100);
 tracers.frustumCulled=false;tracers.instanceMatrix.setUsage(T.DynamicDrawUsage);tracers.count=0;tracers.renderOrder=9;scene.add(tracers);
 // Namlu ekseni boyunca uzanan kısa gaz alevi
 const flash=group(scene),flashMat=new T.MeshBasicMaterial({map:canvasTex(256,128,c=>{
  for(const [x,y,r,col] of [[96,64,62,'#e8702a38'],[70,60,44,'#f5893a66'],[128,69,38,'#ee742c50'],[168,61,28,'#d8602438'],[44,64,34,'#ffc98ac0'],[82,66,26,'#ffb06a90'],[26,64,22,'#fff4dcff']]){
   const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');
   c.fillStyle=g;c.fillRect(0,0,256,128)
  }
 }),transparent:true,depthWrite:false,fog:false,side:T.DoubleSide,toneMapped:false});
 for(let i=0;i<3;i++){
  const o=mesh(flash,new T.PlaneGeometry(1,1).translate(.5,0,0).rotateY(PI/2),flashMat);
  o.rotation.z=i*PI/3;o.renderOrder=10
 }
 flash.visible=false;

 // HUD işaretleri camdan geçen gerçek bakış çizgisine oturur.
 function symbol(paintSymbol,w){
  const o=flat(hudGlass,new T.MeshBasicMaterial({map:canvasTex(128,128,c=>{
   c.translate(64,64);c.strokeStyle=c.fillStyle='#72ff93';c.lineWidth=6;c.lineCap='round';paintSymbol(c)
  }),transparent:true,depthWrite:false,toneMapped:false}),0,0,.003,w,w);
  o.material.color.copy(sym.material.color);o.renderOrder=10;o.visible=false;return o
 }
 const pipper=symbol(c=>{
  c.beginPath();c.arc(0,0,46,0,7);c.stroke();c.beginPath();c.arc(0,0,6,0,7);c.fill();
  for(let i=0;i<4;i++){c.rotate(PI/2);c.beginPath();c.moveTo(0,-46);c.lineTo(0,-59);c.stroke()}
 },.05);
 const bracket=symbol(c=>c.strokeRect(-42,-42,84,84),.032);
 function onGlass(point,o){
  look.copy(point).sub(aircraft.position).applyQuaternion(q.copy(s.orientation).invert()).sub(pilot);
  hudGlass.worldToLocal(look);hudGlass.worldToLocal(eyeLocal.copy(head.position));
  const ahead=look.z<-.01,f=ahead?eyeLocal.z/(eyeLocal.z-look.z):1;
  let x=ahead?mix(eyeLocal.x,look.x,f):look.x*1e3,y=ahead?mix(eyeLocal.y,look.y,f):look.y*1e3;
  const over=Math.max(Math.abs(x)/.2,Math.abs(y)/.125);
  if(over>1){x/=over;y/=over}
  o.position.x=x;o.position.y=y;return over<=1
 }

 const bullets=[],aim={drone:null,d:0,point:vec(),shoot:false};
 function inhibit(){
  return !s.live?'BUS OFF':!s.arm?'MASTER SAFE':s.ground?'ON DECK':!s.engine?'ENGINE OFF':s.gear>0?'GEAR DOWN':s.vector>0?'VTOL MODE':!s.rounds?'NO AMMO':''
 }
 function pose(){origin.set(s.x,s.y+2.17-s.compression,s.z)}
 function launch(p,v){
  p.copy(muzzle).applyQuaternion(s.orientation).add(origin);
  return v.set(0,0,-1).applyQuaternion(s.orientation)
 }
 // Şimdi ateşlenen merminin hedefe göre düşeceği nokta. Bu nokta hedefin üstündeyse atış isabet eder.
 function solve(){
  pose();launch(from,dir);
  let best=Infinity;aim.drone=null;
  for(const d of drones)if(d.state==='fly'){
   const range=seg.copy(d.p).sub(from).length(),score=range*(1.7-seg.dot(dir)/range);
   if(score<best){best=score;aim.drone=d;aim.d=range}
  }
  const d=aim.drone,near=d&&aim.d<2400;
  to.copy(s.velocity).addScaledVector(dir,MUZZLE);if(near)to.sub(d.v);
  const t=(near?aim.d:800)/to.length();
  aim.point.copy(from).addScaledVector(to,t).addScaledVector(down,t*t/2);
  aim.shoot=!!near&&aim.d<1300&&aim.point.distanceTo(d.p)<RADIUS*1.6&&!inhibit();
  return aim
 }
 function shoot(){
  const b={p:vec(),v:vec(),t:0,tracer:s.rounds%3===0};
  launch(b.p,b.v);
  s.velocity.addScaledVector(b.v,-RECOIL);
  b.v.x+=(rand()-.5)*.004;b.v.y+=(rand()-.5)*.004;b.v.z+=(rand()-.5)*.004;
  b.v.multiplyScalar(MUZZLE).add(s.velocity);bullets.push(b);
  if(s.rounds%3===1)emit(smokeKind,b.p,s.velocity,5,.8,.9);
  if(!--s.rounds){say('GUN EMPTY');audio?.speak('GUN EMPTY')}
 }
 function orbit(d,dt){
  const speed=68,w=d.turn*speed/d.r;d.phase+=w*dt;
  const a=d.phase,sin=Math.sin(a),cos=Math.cos(a);
  d.p.set(d.x+sin*d.r,d.alt+25*Math.sin(2*a),d.z-cos*d.r);
  d.v.set(cos*d.r*w,50*Math.cos(2*a)*w,sin*d.r*w);
  d.o.rotation.set(Math.atan2(d.v.y,speed),-Math.atan2(d.v.x,-d.v.z),-d.turn*Math.atan(speed*speed/(d.r*G)),'YXZ')
 }
 function damage(d,p){
  s.hits++;emit(fireKind,p,d.v,16,1.5,.25,4);
  audio?.tap(1750,.04,.12);
  if(--d.hp)return;
  d.state='fall';d.t=0;s.kills++;blast(d.p,d.v);say('TARGET DOWN  /  '+s.kills)
 }
 function retire(d){d.state='gone';d.t=0;d.o.visible=false}
 function moveDrone(d,dt){
  if(d.state==='gone'){
   if((d.t+=dt)>RESPAWN){d.state='fly';d.hp=4;d.phase+=PI;d.o.visible=true;orbit(d,0)}
   return
  }
  if(d.state==='fly'){
   orbit(d,dt);
   if(d.p.distanceToSquared(origin)<42)s.crash='Drone collision'
  }else{
   d.t+=dt;d.v.y-=G*.8*dt;d.v.multiplyScalar(1-.12*dt);d.p.addScaledVector(d.v,dt);
   d.o.rotateZ(dt*d.turn*(1.5+2*d.t));d.o.rotateX(-dt*.35);
   const onDeck=surface(d.p.x,d.p.z)>=0&&d.p.y<deck;
   if(onDeck||d.p.y<=0){
    d.p.y=onDeck?deck:0;
    if(onDeck)blast(d.p,still);
    else{emit(waterKind,d.p,spot.set(0,13,0),13,3.4,2.4,34);emit(smokeKind,d.p,still,12,6,3,10);audio?.tap(260,1.2,.6*clamp(200/(d.p.distanceTo(origin)+50)),d.p.distanceTo(origin)/340,true)}
    retire(d)
   }
  }
  // Hasarlı dron duman, düşen dron alev ve is bırakır.
  if(d.hp<3&&d.state!=='gone'&&(d.puff+=dt)>.045){
   d.puff=0;emit(d.state==='fall'?sootKind:smokeKind,d.p,still,3,d.state==='fall'?2.6:1.7,d.state==='fall'?3.6:2);
   if(d.state==='fall')emit(fireKind,d.p,spot.copy(d.v).multiplyScalar(.8),5,2.2,.35)
  }
 }
 function moveBullet(b,dt){
  from.copy(b.p);b.p.addScaledVector(b.v,dt).addScaledVector(down,dt*dt/2);b.v.y-=G*dt;b.t+=dt;
  // Mermi adım başına yaklaşık 9 m gider. Drona göre taranan doğru parçası sınanır.
  for(const d of drones)if(d.state==='fly'){
   to.copy(b.p).sub(d.p);
   if(to.lengthSq()>900)continue;
   spot.copy(from).sub(d.p).addScaledVector(d.v,dt);seg.copy(to).sub(spot);
   spot.addScaledVector(seg,clamp(-spot.dot(seg)/seg.lengthSq()));
   if(spot.lengthSq()<RADIUS*RADIUS){damage(d,spot.add(d.p));return true}
  }
  if(b.p.y<=0){
   spot.copy(from).lerp(b.p,from.y/(from.y-b.p.y));emit(waterKind,spot,upward,2.5,1.2,1,2);return true
  }
  if(b.p.y<deck&&surface(b.p.x,b.p.z)>=0){emit(fireKind,from,still,9,.7,.22,3);return true}
  return b.t>LIFE
 }
 function step(dt){
  pose();
  for(const d of drones)moveDrone(d,dt);
  const held=!!(keys.Space||keys.Fire),blocked=inhibit();
  if(held&&!s.trigger&&s.arm&&blocked&&!s.ground)say('GUN INHIBIT  /  '+blocked);
  s.trigger=held;
  s.spin=clamp(s.spin+(held&&!blocked?dt/.35:-dt/1.3));
  s.firing=held&&!blocked&&s.spin===1;
  if(s.firing){s.gunClock+=dt*RATE;if(s.gunClock>=1){s.gunClock--;shoot()}}
  for(let i=bullets.length;i--;)if(moveBullet(bullets[i],dt))bullets.splice(i,1)
 }
 function render(dt){
  pod.visible=s.cam;barrels.rotation.z+=s.spin*dt*47;
  for(const d of drones)d.o.position.copy(d.p);
  let n=0;
  for(const b of bullets)if(b.tracer&&b.t>0&&n<100){
   const len=Math.min(15,MUZZLE*b.t),w=Math.max(.05,b.p.distanceTo(camera.position)*.0013);
   dir.copy(b.v).sub(s.velocity).normalize();
   matrix.compose(spot.copy(b.p).addScaledVector(dir,-len/2),q.setFromUnitVectors(aft,dir),size.set(w,w,len));
   tracers.setMatrixAt(n++,matrix)
  }
  tracers.count=n;tracers.instanceMatrix.needsUpdate=true;
  flash.visible=s.firing&&s.cam;
  if(flash.visible){
   pose();launch(flash.position,dir);flash.position.addScaledVector(dir,-.08);
   flash.quaternion.copy(s.orientation);flash.rotateZ(Math.random()*7);
   const width=.4+Math.random()*.25;flash.scale.set(width,width,.8+Math.random()*.8);flashMat.opacity=.6+Math.random()*.4
  }
  pixels.value=renderer.domElement.height;
  if(dirty){for(const k of ['position','motion','traits'])points.attributes[k].needsUpdate=true;dirty=false}
  solve();
  const shown=sym.visible&&s.arm&&!s.cam;
  pipper.visible=shown&&onGlass(aim.point,pipper);
  bracket.visible=shown&&!!aim.drone;
  // Hedef HUD dışındaysa kutu kenarda baklava olur ve dönülecek yönü gösterir.
  if(bracket.visible)bracket.rotation.z=onGlass(aim.drone.p,bracket)?0:PI/4;
  pipper.material.opacity=bracket.material.opacity=s.hudBright
 }
 function reset(){
  bullets.length=0;traits.fill(1e9);dirty=true;
  drones.forEach((d,i)=>{Object.assign(d,{state:'fly',hp:4,t:0,puff:0,phase:.4+1.9*i});d.o.visible=true;orbit(d,0);d.o.position.copy(d.p)})
 }
 const ammo=()=>{const r=inhibit();return 'GUN '+s.rounds+(r?'  '+r:'')};
 function hud(green){
  if(!s.arm)return;
  digits(ammo()+(aim.drone?'   '+(aim.d/1000).toFixed(1)+' KM':''),0,152,22,green);
  if(aim.shoot)digits('SHOOT',0,122,28,green)
 }
 function map(x,y,r,turn){
  for(const d of drones)if(d.state==='fly'){
   const dx=d.p.x-s.x,dz=d.p.z-s.z,l=Math.hypot(dx,dz)/s.range*.14,a=Math.atan2(dx,-dz)-turn;
   if(l<r){const X=x+Math.sin(a)*l,Y=y-Math.cos(a)*l;poly([[X,Y-8],[X+7,Y+5],[X-7,Y+5]],'#ff7a5c')}
  }
 }
 function page(){
  const blocked=inhibit();
  header('WEAPONS',s.arm?'ARMED':'SAFE',s.arm?amber:mint);
  airIcon(256,218,'#2c4450',6.6);
  box2(251,198,10,36,s.rounds?s.arm?amber:mint:'#7c3a30',2);
  line(261,222,322,222,panelLine,2);digits('GUN POD',366,222,18,gray);
  field('HITS',s.hits,82,150);field('KILLS',s.kills,82,232);
  digits((s.rounds/RATE).toFixed(1)+' S',366,247,20,mint);
  bar('GUN 25MM',s.rounds+' / 220',s.rounds/220,338,s.rounds<55?amber:mint);
  bar('BARREL',pct(s.spin),s.spin,376,cyan);
  box2(19,401,474,42,blocked?'#22262a':'#0d2829',2);
  digits(blocked?'INHIBIT  /  '+blocked:'READY',256,423,21,blocked?amber:mint);
  touch('arm','MASTER ARM',19,456,233,45,s.arm);touch('refuel','REARM',260,456,233,45)
 }
 function overlay(){
  if(!s.arm||!s.live)return;
  const place=(p,draw)=>{
   spot.copy(p).project(camera);
   if(spot.z>1||Math.abs(spot.x)>.94||spot.y<(s.cam?-.7:-.1)||spot.y>.85)return;
   c.save();c.translate((spot.x+1)*.5*W,(1-spot.y)*.5*H);c.scale(U,U);draw();c.restore()
  };
  if(s.labels&&aim.drone)place(aim.drone.p,()=>{
   if(s.cam){c.strokeStyle='#ff8a6b';c.lineWidth=1.6;c.strokeRect(-13,-13,26,26)}
   box2(-66,-50,132,24,'#081826c4',4,rim);digits('DRONE  '+(aim.d/1000).toFixed(1)+' KM',0,-37,13,'#ffb29c')
  });
  if(s.cam)place(aim.point,()=>{
   const col=aim.shoot?amber:mint;arc(0,0,20,col,0,7,1.8);circle(0,0,2.4,col);
   digits(aim.shoot?'SHOOT':ammo(),0,36,13,col)
  })
 }
 reset();
 return {step,render,reset,hud,map,page,overlay,solve,drones,bullets}
})();
