let orbit=0,elev=.21,distance=18,lookX=0,lookY=0,zoom=72,drag='',dragX=0,dragY=0,dragPower=0,view=1,economy=false;
const eye=vec(),viewOffset=vec();
let actualX=0,actualY=0,actualZoom=72,lastView=-1;
inspectionAreas.set(dash,[.41,.59]);inspectionAreas.set(throttle,[.38,.46]);inspectionAreas.set(stick,[.4,.46]);
const knobs={lightMode:'lightMode',panelLevel:'panelLevel',floodLevel:'floodLevel',brightness:'brightness',mapScale:'range',volume:'volume',hudBright:'hudBright'};
// A temporary inspection remembers the exact head angle, zoom and input mode.
let focusedPane=-1,focusWeight=0,reading=null,inspection=null,rightClick=null;
const focusEye=vec(),leanOffset=vec();
let headRoll=0,manualLook=false;
// Closed-form critically damped motion. Keeping head velocity across pointer
// events avoids a sudden start or a change in speed when crossing a switch.
const headSpeed=new T.Vector2();
function followPointer(e){
 if(view!==1||!s.lookFollow||s.mouse||inspection||reading||optics.full||s.crash||e.buttons||keys.KeyZ)return;
 const x=pointer.x/W*2-1,y=pointer.y/H*2-1;
 if(manualLook&&Math.hypot(x,y)>.16)return;
 manualLook=false;
 const axis=v=>{
  const t=clamp((Math.abs(v)-.085)/.915);
  return Math.sign(v)*t*(.38+.62*t*t)
 };
 lookX=axis(x)*1.07;lookY=-axis(y)*(y>0?.91:1.17)
}
function easeHead(dt,blend){
 if(view!==1||manualLook||s.mouse||reading||inspection||!s.lookFollow||!cfg.cameraSmoothing||dt>=.5){
  headSpeed.set(0,0);
  actualX=mix(actualX,lookX,blend);actualY=mix(actualY,lookY,blend);
  return
 }
 const rate=15,decay=Math.exp(-rate*dt);
 const dx=actualX-lookX,dy=actualY-lookY;
 const vx=headSpeed.x+rate*dx,vy=headSpeed.y+rate*dy;
 actualX=lookX+(dx+vx*dt)*decay;
 actualY=lookY+(dy+vy*dt)*decay;
 headSpeed.x=(headSpeed.x-rate*vx*dt)*decay;
 headSpeed.y=(headSpeed.y-rate*vy*dt)*decay
}
function saveCamera(){
 return {view,lookX,lookY,zoom,distance,orbit,elev,focusedPane,reading,eye:focusEye.clone(),offset:leanOffset.clone(),headRoll,manualLook,shotStart}
}
function restoreCamera(prev){
 viewPreset(prev.view);
 ({lookX,lookY,zoom,distance,orbit,elev,focusedPane,reading,headRoll,manualLook,shotStart}=prev);leanOffset.copy(prev.offset);
 focusEye.copy(prev.eye);drag='';neutralStick()
}
function neutralStick(){s.stickX=s.stickY=0}
function stickActive(){return flyingMouse()&&!pause&&!help&&!s.crash&&!pulseGame.active}
// Relative motion starts wherever the cursor is. Pointer lock removes screen edges
// when supported. Ordinary pointer events remain usable in embedded browsers.
function syncFlightPointer(capture=false){
 if(!stickActive()){
  if(document.pointerLockElement===ui)document.exitPointerLock();
 }else if(capture&&document.pointerLockElement!==ui&&ui.requestPointerLock){
  try{ui.requestPointerLock()?.catch(()=>{})}catch{}
 }
}
document.onpointerlockchange=()=>syncFlightPointer();
function moveStick(dx,dy){
 const gain=s.sensitivity/(innerHeight*.28);
 s.stickX=clamp(s.stickX+dx*gain,-1,1);
 s.stickY=clamp(s.stickY+dy*gain*(s.invert?-1:1),-1,1)
}
function flyingMouse(){return s.mouse&&!inspection&&!reading&&!optics.full}
function inspect(on){
 if(on&&!inspection&&!pause&&!help&&!s.crash){
  inspection=saveCamera();neutralStick();drag='';
  if(s.cam)viewPreset(1)
 }else if(!on&&inspection){
  const prev=inspection;inspection=null;restoreCamera(prev)
 }
}
function closeFocus(){if(reading)restoreCamera(reading)}
function focusDisplay(i){
 if(focusedPane===i&&reading){closeFocus();return}
 reading=reading||saveCamera();focusedPane=i;neutralStick();
 screenPlane.localToWorld(focusEye.set((i-1)*.773/3,0,.43));
 lookX=0;lookY=dash.rotation.x+.259;
 zoom=Math.max(42,2*Math.atan(.15/(.43*head.aspect))/rad);
 lastDisplay=-1
}
function focusAt(x,y){
 if(s.cam||drag||pause||help||s.crash)return;
 ray.setFromCamera(ndc.set(x/W*2-1,1-2*y/H),head);
 const hit=ray.intersectObjects([screenPlane,...clickable.filter(o=>o!==screenPlane),...inspectionAreas.keys()],false)[0];
 if(hit?.object===screenPlane){focusDisplay(Math.min(2,Math.floor(hit.uv.x*3)));return}
 if(reading){closeFocus();return}
 if(!hit){viewPreset(1);return}
 let panel=hit.object;
 while(panel&&!inspectionAreas.has(panel))panel=panel.parent;
 if(!panel)return;
 const [height,depth,width=0]=inspectionAreas.get(panel);if(panel.isMesh)panel=panel.parent;
 const center=panel.getWorldPosition(vec());
 reading=saveCamera();neutralStick();
 panel.localToWorld(focusEye.set(0,0,depth));
 const aim=center.sub(focusEye).normalize();
 lookX=Math.atan2(aim.x,-aim.z);lookY=Math.asin(aim.y)+.259;
 zoom=2*Math.atan(Math.max(height,width/head.aspect)*.6/depth)/rad
}
function viewPreset(n){
 const outside=n>=5&&n<=7||n>=10;
 if((outside||s.cam)&&view!==n&&cfg.cameraSmoothing&&renderer.domElement.animate){
  renderer.domElement.animate([{opacity:.45},{opacity:1}],{duration:250,easing:'ease-out'})
 }
 focusedPane=-1;reading=null;
 if(outside||s.cam){lastView=-1;focusWeight=0}
 headSpeed.set(0,0);manualLook=false;leanOffset.set(0,0,0);headRoll=0;
 lastDisplay=-1;view=n;s.cam=outside;lookX=lookY=0;zoom=s.fov;
 if(n===2||n===4){lookX=n===2?-.71:.71;lookY=-.236;zoom=43}
 if(n===3){lookY=-.265;zoom=Math.max(43,2*Math.atan(.527/Math.max(.65,head.aspect))/rad)}
 if(n===5){
  orbit=0;elev=.21;distance=18
 }
 if(n===11||n===12){orbit=elev=0;distance=n===11?64:20;shotStart=s.time}
 if(n===6){orbit=2.27;elev=.325;distance=17.6}
 if(n===7){orbit=.38;elev=.12;distance=5.95}
 if(n===10){orbit=2.18;elev=1.17;distance=4.9}
 if(n===15){orbit=2.27;elev=.48;distance=1.93}
 if(n===14){orbit=PI-.06;elev=-.55;distance=1.98}
 if(n===13){orbit=1.16;elev=-.38;distance=6.9}
 if(n===8){lookY=-.933;zoom=72}
 if(n===9||n===0){lookX=n===9?-1.42:1.81;lookY=-.63;zoom=n===9?68:55}
}
let currentScale=1;
function applyWorldScale(){
 // Keep the 3D flight deck legible. The separate HUD canvas is always native.
 currentScale=flightPerf.scale;
 const cap=Math.sqrt([820000,1510000,2500000][s.quality]/(innerWidth*innerHeight));
 renderer.setPixelRatio(Math.min(devicePixelRatio,[1,1.15,1.55][s.quality],cap)*currentScale)
}
function resize(){
 economy=s.quality===0;const dpr=Math.min(devicePixelRatio,[1,1.28,1.6][s.quality]);W=ui.width=Math.round(innerWidth*dpr);H=ui.height=Math.round(innerHeight*dpr);
 U=Math.min(W/1300,H/845);
 head.aspect=camera.aspect=W/H;head.updateProjectionMatrix();camera.updateProjectionMatrix();
 renderer.setSize(innerWidth,innerHeight,false);applyWorldScale()
}
renderer.autoClear=false;
renderer.info.autoReset=false;
let perfVisible=false,fps=0,frameCount=0,lastSample=0;
function performanceOverlay(now){
 frameCount++;
 if(now-lastSample>=650){
  fps=Math.round(frameCount*1000/(now-lastSample));frameCount=0;lastSample=now;flightPerf.sample()
 }
 if(!perfVisible||s.clean||pause||help)return;
 c.save();c.scale(U,U);
 box2(21,18,372,32,smoke,2,rim);
 digits(fps+' FPS    '+renderer.info.render.calls+' CALLS    '+Math.round(renderer.info.render.triangles/1000)+'K TRI    '+flightPerf.name,207,35,14,mint);flightPerf.draw();
 c.restore()
}
// A single scenery camera shared by the three MFD panes and the expanded view.
// All coordinates here are local to the ASTRA game model.
// Pulse is a standalone screen-space mini-game. Only its own shapes respond to clicks.
const pulseGame=(()=>{
 const palette=['#5ef5ff','#ffbf62','#cf9aff'];
 let round=null;
 const tone=(hz,duration=.075)=>{if(audio&&s.vol)audio.tap(hz,duration,.05)};
 function start(){
  let best=0;
  try{best=Number(localStorage.getItem('cfs88.pulse'))||0}catch{}
  round={time:0,started:false,best,score:0,hits:0,chain:0,last:-10,selected:-1,dead:0,burst:null,done:false}
 }
 function end(){
  const a=round;
  a.done=true;a.selected=-1;
  if(a.score>a.best){
   a.best=a.score;a.record=true;
   try{localStorage.setItem('cfs88.pulse',String(a.score))}catch{}
  }
  tone(a.hits===12?980:300,.2)
 }
 function advance(dt){
  const a=round;
  if(!a||a.done||!a.started)return;
  a.time=Math.min(45,a.time+dt);
  if(a.burst&&a.time-a.burst.t>=.55){
   a.burst=null;
   if(a.hits===12){end();return}
   if(a.dead===7)a.dead=0
  }
  if(a.time>=45)end()
 }
 function orb(i){
  const a=round,wave=Math.floor(a.hits/3),phase=a.time*(1.25+.36*wave)+2.1*i;
  const x=(W/U)*(.235+.265*i)+Math.sin(phase)*86,y=H/U*(.474+.17*Math.cos(phase*.86+i));
  return {x,y,r:39-3*wave}
 }
 function input(k){
  const a=round;
  if(!a)return;
  if(k==='exit'){optics.command('arcade');return}
  if(a.done){if(k==='again'||k==='fire')start();return}
  if(k==='next'){
   for(let n=1;n<=3;n++){
    const i=(a.selected+n)%3;
    if(!(a.dead&(1<<i))){k='orb'+i;break}
   }
  }
  if(/^orb[0-2]$/.test(k)){
   const i=Number(k.at(-1));
   if(a.dead&(1<<i))return;
   a.started=true;a.selected=i;tone(720);return
  }
  if(k!=='fire'||a.selected<0||a.burst&&a.time-a.burst.t<.24)return;
  const i=a.selected,p=orb(i);
  a.chain=a.time-a.last<2.5?Math.min(a.chain+1,5):1;
  const points=100+25*(a.chain-1);
  a.score+=points;a.hits++;a.dead|=1<<i;a.selected=-1;a.last=a.time;
  a.burst={...p,t:a.time,points,color:palette[i]};
  tone(180,.12);if(audio&&s.vol)audio.tap(930,.13,.05,.09)
 }
 function draw(w,h){
  const a=round,mid=w/2;
  box2(0,0,w,h,'#02142294');
  for(let i=-6;i<=6;i++)line(mid+i*104,90,mid+i*104,h-115,'#b0e8ff12');
  for(let i=-3;i<=3;i++)line(0,h/2+88*i,w,h/2+88*i,'#b0e8ff12');
  function button(k,label,x,y,width,hot=false){
   const hover=hovered==='pulse:'+k;
   bevelUI(x,y,width,48,hover?white:hot?mint:'#081d2bf2',hot?mint:ice,7);
   digits(label,x+width/2,y+25,17,hover||hot?blackInk:lite);
   hit('pulse:'+k,x,y,width,48,label)
  }
  box2(0,0,w,88,'#03121df5');
  digits('c0detnr   /   EOTS',36,26,16,ice,'left');
  text('PULSE ARCADE',35,58,24,white,'left',800);
  digits('WAVE  0'+Math.min(4,1+Math.floor(a.hits/3))+' / 04',mid-240,29,16,ice);
  for(let i=0;i<12;i++)box2(mid-320+14*i,54,11,7,i<a.hits?mint:'#355364');
  digits((45-a.time).toFixed(1)+' S',mid,44,30,a.time>35?amber:white);
  digits(a.score+' PTS',mid+220,32,22,white);
  digits('BEST  '+a.best,mid+220,61,15,ice);
  button('exit','ESC   EXIT',w-190,20,156);
  if(a.done){
   bevelUI(mid-265,h/2-163,530,326,'#031420f7',ice,18);
   digits(a.record?'NEW PERSONAL BEST':'PULSE   /   RESULTS',mid,h/2-116,18,mint);
   text(a.hits===12?'All clear':'Time up',mid,h/2-61,46,white,'center',800);
   digits(a.hits+' / 12     '+a.score+' PTS     '+a.time.toFixed(1)+' S',mid,h/2+2,19,ice);
   button('again','SPACE   PLAY AGAIN',mid-143,h/2+59,286,true)
  }else{
   for(let i=0;i<3;i++){
    if(a.dead&(1<<i))continue;
    const {x,y,r}=orb(i),col=palette[i],locked=i===a.selected;
    const glow=c.createRadialGradient(x,y,1,x,y,2*r);
    glow.addColorStop(0,col+'aa');glow.addColorStop(1,col+'00');circle(x,y,2*r,glow);
    circle(x,y,r,'#031420de');arc(x,y,r,col,0,2*PI,2.5);
    c.save();c.translate(x,y);c.rotate(a.time*(i+1)*.55+i);
    const n=4+i,pts=Array.from({length:n},(_,j)=>[.68*r*Math.sin(2*PI*j/n),.68*r*Math.cos(2*PI*j/n)]);
    poly(pts,col);circle(0,0,.32*r,'#113042');circle(0,0,.13*r,white);
    c.restore();
    if(locked){
     for(let j=0;j<4;j++)arc(x,y,r+14,mint,j*PI/2+.16,(j+1)*PI/2-.16,4);
     box2(x-53,y-r-52,106,27,blackInk,3);
     digits('LOCKED',x,y-r-38,16,mint)
    }
    hit('pulse:orb'+i,x-r-10,y-r-10,2*r+20,2*r+20,'Select')
   }
   if(a.burst){
    const {x,y,t,points,color}=a.burst,f=clamp((a.time-t)/.55);
    c.save();c.globalAlpha=1-f;
    if(f<.38){line(mid,h-112,x,y,color,9);line(mid,h-112,x,y,white,3)}
    arc(x,y,10+f*90,color,0,PI*2,4);
    for(let j=0;j<18;j++){
     const b=j*2*PI/18,r=(75+20*Math.cos(j*4))*f;
     circle(x+r*Math.cos(b),y+r*Math.sin(b),3,color)
    }
    digits('+'+points,x,y-36-64*f,25,white);c.restore()
   }
   box2(0,h-114,w,114,'#03131ef5');
   button('next','TAB   SELECT',mid-244,h-98,214);
   button('fire','SPACE   FIRE',mid-12,h-98,256,a.selected>=0);
   digits(!a.started?'CLICK AN ORB TO START   /   45 SECONDS':a.selected>=0?'LOCKED   /   SPACE OR RIGHT CLICK':'CLICK AN ORB   /   TAB TO CYCLE',mid,h-24,16,ice);
   digits('FLIGHT PAUSED',32,h-73,15,gray,'left');
   digits('CHAIN   ×'+(a.time-a.last<2.5?a.chain:0),w-32,h-73,17,amber,'right')
  }
  hovered=hits.find(o=>pointer.x>=o.x&&pointer.x<o.x+o.w&&pointer.y>=o.y&&pointer.y<o.y+o.h)?.k||'';
  ui.style.cursor=hovered?'pointer':'default'
 }
 return {start,advance,input,draw,stop(){round=null},get active(){return !!round},get status(){return round}}
})();

const optics=(()=>{
 const page=11,modes=['DAY','NVG','WHITE HOT','BLACK HOT'];
 const cameraEO=new T.PerspectiveCamera(47,1,.3,camera.far);
 const expanded=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2);
 const uniformsEO={feed:{value:null},mode:{value:0},frame:{value:0},gain:{value:1},contrast:{value:1},dim:{value:1}};
 const film=new T.ShaderMaterial({
  uniforms:uniformsEO,
  vertexShader:`varying vec2 tex;
   void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`varying vec2 tex;
   uniform sampler2D feed;
   uniform float frame,gain,contrast,dim,mode;
   void main(){
    vec3 col=sqrt(max(vec3(0.),texture2D(feed,tex).rgb));
    float l=dot(col,vec3(.2126,.7152,.0722));
    if(mode>.5 && mode<1.5) col=vec3(.42,1.,.62)*pow(l,.56)*1.22;
    if(mode>1.5){
     float mono=smoothstep(.055,.92,l);
     col=vec3(.05+.9*(mode>2.5?1.-mono:mono));
    }
    vec2 p=tex-.5;
    vec3 seed=fract(vec3(gl_FragCoord.xyx)*.1031+fract(frame*.179));
    seed+=dot(seed,seed.yzx+33.33);
    float grain=fract((seed.x+seed.y)*seed.z)-.5;
    col=((col-.5)*contrast+.5)*gain*(1.-.37*dot(p,p));
    col+=grain*(mode==1.?.065:.036);
    gl_FragColor=vec4(clamp(col*dim,0.,1.),1.);
   }`
 });
 flat(expanded,film,0,0,-1,2,2);
 // The 480 x 312 live area is a GPU plane. No CPU pixel readback into the atlas.
 const panes=zones.map((_,i)=>{
  const surface=flat(screenPlane,film,(i-1)*.773/3,(284-264)*.284/568,.00035,.773*480/1536,.284*312/568);
  surface.visible=false;return surface
 });
 const rig=group(aircraft,0,-.759,-6.82);
 rig.name='c0detnr • observation glass';
 const rimMat=new T.MeshStandardMaterial({color:0x333b40,metalness:.57,roughness:.39,flatShading:true});
 const glazing=new T.MeshStandardMaterial({color:0xc3a674,metalness:.44,roughness:.14,flatShading:true,
  transparent:true,opacity:.34,depthWrite:false,side:T.DoubleSide});
 const outline=[[-.48,-1],[.48,-1],[1,-.48],[1,.48],[.56,1],[-.56,1],[-1,.48],[-1,-.48]];
 function band(a,b,material,cap=false){
  const verts=[],idx=[];
  for(const [w,y,d,z] of [a,b])for(const [x,t] of outline)verts.push(x*w,y,t*d+z);
  for(let j=0;j<8;j++){
   const k=(j+1)%8;idx.push(j,k,j+8,k,k+8,j+8);
   if(cap&&j>0&&j<7)idx.push(8,8+j,8+k)
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(idx);geo.computeVertexNormals();
  mesh(rig,geo,material)
 }
 const lip=[.304,-.093,.54,0],base=[.16,-.336,.207,.059];
 rimMat.side=T.DoubleSide;
 band([.26,.22,.59,0],lip,rimMat);
 band(lip,base,glazing,true);
 band(base,[.143,-.35,.194,.059],rimMat,true);
 const lens=group(rig,0,-.145,0);
 mesh(lens,new T.SphereGeometry(.149,20,12),0x141b21);
 for(const [z,r,colour] of [[-.118,.12,rimMat],[-.136,.105,0x101820],[-.149,.088,0xaa8a57],[-.154,.081,0x092229]]){
  cyl(lens,colour,0,0,z,r,.018,r,32).rotation.x=PI/2
 }
 const optic=mesh(lens,new T.SphereGeometry(.074,24,12),new T.MeshStandardMaterial({color:0x174458,roughness:.1,metalness:.67}),0,0,-.163);
 optic.scale.z=.32;
 let target=null,lastFrame=-Infinity,started=null,full=false,prevCamera=null,prevPage=2;
 let yaw,pitch,magnification,wantYaw,wantPitch,wantZoom,stable,mode,gain,contrast;
 const relative=new T.Quaternion(),rotation=new T.Euler(),offset=vec(),axis=vec(0,1,0);
 const labels=()=>[modes[mode],stable?'STAB':'MAN',magnification.toFixed(1)+'×'];
 const available=()=>s.display&&s.live&&s.avionics&&!s.crash&&s.test<=s.time;
 const ready=()=>pulseGame.active||started!==null&&s.time-started>=3;
 let arcadeEntry=null;
 function home(){wantYaw=0;wantPitch=-25;wantZoom=1}
 function reset(){
  pulseGame.stop();arcadeEntry=null;
  home();yaw=wantYaw;pitch=wantPitch;magnification=1;stable=true;mode=0;gain=contrast=1;
  full=false;started=null;prevCamera=null;prevPage=2;lastFrame=-Infinity;
  for(const surface of panes)surface.visible=false
 }
 reset();
 function expand(on){
  if(full===on)return;
  // Tab can temporarily enter the cockpit from an exterior camera.
  if(on&&inspection&&(inspection.view>=10||[5,6,7].includes(inspection.view)))inspection=null;
  full=on;drag='';neutralStick();lastFrame=-Infinity;lastDisplay=-1;hits=[]
 }
 function toggle(){
  if(full){expand(false);return}
  if(!available()){say('EOTS   /   CHECK AVIONICS AND DISPLAY');return}
  inspect(false);
  if(!s.cam&&s.pages[2]===page){
   const saved=prevCamera;action('page:2:'+prevPage);
   if(saved)restoreCamera(saved);
   prevCamera=null;return
  }
  prevCamera=saveCamera();
  viewPreset(3);action('page:2:'+page);neutralStick()
 }
 function pageChange(i,next){
  if(i===2&&next===page&&s.pages[2]!==page)prevPage=s.pages[2];
  if(i===2&&next!==page&&!full&&s.pages[2]===page&&prevCamera)prevCamera=null;
  if(next===page&&started===null&&available()&&s.boot>=2.5)started=s.time;
  if(next!==page&&!s.pages.some((v,j)=>v===page&&j!==i)){started=null;expand(false)}
 }
 function command(key){
  if(key==='arcade'){
   if(pulseGame.active){
    const entry=arcadeEntry;arcadeEntry=null;pulseGame.stop();keys={};hits=[];
    expand(entry.full);lastFrame=-Infinity;
    if(entry.menu){action('reset');desk.handle('home')}
    return
   }
   if(help||s.crash||pause&&!desk.home)return;
   const menu=desk.home;
   if(menu){action('reset');worldAtlasV5.start(s,'isles');s.display=true}
   if(!available()||s.boot<2.5){say('PULSE   /   CHECK AVIONICS');return}
   arcadeEntry={menu,full};keys={};hits=[];drag='';pulseGame.start();expand(true);
   lastFrame=-Infinity;return
  }
  if(key==='toggle')return toggle();
  if(!s.pages.includes(page)||!available())return;
  if(key==='full'){expand(!full);return}
  if(key==='home')home();
  if(key==='mode')mode=(mode+1)%4;
  if(key==='stab')stable=!stable;
  if(key==='in'||key==='out')wantZoom=clamp(wantZoom*(key==='in'?1.25:.8),1,8);
  if(key==='b+'||key==='b-')gain=clamp(gain+(key==='b+'?.1:-.1),.5,1.6);
  if(key==='c+'||key==='c-')contrast=clamp(contrast+(key==='c+'?.1:-.1),.5,1.6);
  lastDisplay=-1
 }
 function pan(dx,dy){
  const scale=(full?75/innerHeight:165/innerHeight)/magnification;
  wantYaw=clamp(wantYaw+dx*scale,-140,140);
  wantPitch=clamp(wantPitch-dy*scale,-88,15)
 }
 function update(dt){
  rig.visible=s.cam;
  if(!pulseGame.active&&(!available()||!s.pages.includes(page)||s.boot<2.5)){
   started=null;lastFrame=-Infinity;expand(false);return
  }
  if(started===null&&!pulseGame.active)started=s.time;
  const t=1-Math.exp(-10*dt);
  const moving=Math.abs(wantYaw-yaw)+Math.abs(wantPitch-pitch);
  yaw=mix(yaw,wantYaw,t);pitch=mix(pitch,wantPitch,t);magnification=mix(magnification,wantZoom,t);
  const sweep=ready()?0:Math.sin((s.time-started)*2*PI/3)*31;
  relative.setFromEuler(rotation.set(pitch*rad,-(yaw+sweep)*rad,0,'YXZ'));
  if(stable)cameraEO.quaternion.setFromAxisAngle(axis,-s.heading);
  else cameraEO.quaternion.copy(s.orientation);
  cameraEO.quaternion.multiply(relative);
  lens.quaternion.copy(s.orientation).invert().multiply(cameraEO.quaternion);
  if(ready()&&moving>.55&&audio?.playing&&s.vol&&!pause&&!help&&s.time>=(audio.nextServo||0)){
   audio.tap(360+Math.min(180,moving*3),.105,.017);audio.nextServo=s.time+.09
  }
 }
 function capture(ox,oz){
  const u=uniformsEO;
  u.mode.value=mode;u.gain.value=gain;u.contrast.value=contrast;u.dim.value=s.brightness;
  let visible=false;
  if(ready()&&!full&&!s.cam)displayInView();
  for(const [i,o] of panes.entries()){
   o.visible=ready()&&!s.cam&&!full&&s.pages[i]===page&&(i!==0||s.health.bus<.45);
   if(o.visible){
    o.updateWorldMatrix(true,false);
    if(screenFrustum.intersectsObject(o))visible=true
   }
  }
  if(!ready()||(!full&&!visible)){lastFrame=-Infinity;return}
  const size=[256,512,1024][s.quality],aspect=full?W/H:480/312;
  if(target&&size===target.width&&cameraEO.aspect===aspect&&s.time-lastFrame<1/[12,20,30][s.quality]-1e-7)return;
  if(!target){target=new T.WebGLRenderTarget(size,size);u.feed.value=target.texture}
  target.setSize(size,size);
  cameraEO.aspect=aspect;
  cameraEO.fov=2*Math.atan(Math.tan(23.5*rad)/magnification)/rad;
  cameraEO.updateProjectionMatrix();
  offset.copy(rig.position).applyQuaternion(s.orientation).add(aircraft.position);
  cameraEO.position.set(offset.x-ox,offset.y-.15,offset.z-oz);
  cameraEO.rotateX(Math.sin(s.time*34)*.0001*(magnification-1));
  const previous=renderer.getRenderTarget(),shown=aircraft.visible;
  try{
   aircraft.visible=false;renderer.setRenderTarget(target);renderer.clear();
   renderer.render(scene,cameraEO);lastFrame=s.time;u.frame.value++
  }finally{renderer.setRenderTarget(previous);aircraft.visible=shown}
 }
 function calibration(x,y,w,h){
  const t=clamp((s.time-(started??s.time))/3);
  c.save();c.translate(x,y);c.scale(w/480,h/312);
  box2(0,0,480,312,'#07151c');
  for(let i=0;i<16;i++)line(i*32,0,i*32,312,'#0c252e');
  for(let i=0;i<10;i++)line(0,i*32,480,i*32,'#0c252e');
  line(0,312*t,480,312*t,'#53dfcc62',3);
  digits('c0detnr   /   OPTICS',240,53,20,cyan);
  digits(['DISPLAY TEST','GIMBAL SWEEP','CALIBRATING'][Math.min(2,Math.floor(t*3))],240,135,29,white);
  for(let i=0;i<30;i++)box2(45+13*i,186,10,8,i<t*30?mint:panelLine);
  digits((3-t*3).toFixed(1)+' s',240,232,22,gray);c.restore()
 }
 function panel(){
  const [look,hold,z]=labels();
  box2(14,59,484,44,'#0c1d27');
  touch('eo:arcade','F9 PULSE',19,62,132,38,true,19);
  digits('PAN '+Math.round(yaw)+'°   TILT '+Math.round(pitch)+'°',310,81,19,white);
  digits(z,485,81,21,mint,'right');
  if(!ready())calibration(16,108,480,312);
  zone('eo:pan','Drag to look · Double click to expand',16,108,480,312);
  touch('eo:mode',look,16,425,147,40,true,20);
  touch('eo:stab',hold,168,425,91,40,stable,20);
  touch('eo:home','HOME',264,425,102,40,false,20);
  touch('eo:full','FULL',371,425,125,40,false,20);
  for(const [j,k] of ['out','in','b-','b+','c-','c+'].entries())
   touch('eo:'+k,['Z –','Z +','B –','B +','C –','C +'][j],16+j*81,470,75,39,false,19)
 }
 function overlay(){
  c.save();c.scale(U,U);
  const w=W/U,h=H/U,[look,hold,z]=labels();
  if(pulseGame.active){pulseGame.draw(w,h);c.restore();return}
  if(!ready()){box2(0,0,w,h,'#040d12');calibration(w/2-300,h/2-195,600,390)}
  box2(0,0,w,65,'#05111aef');line(0,65,w,65,panelLine,2);
  digits('c0detnr   /   EOTS',34,33,22,cyan,'left');
  digits('PAN '+Math.round(yaw)+'°     TILT '+Math.round(pitch)+'°     '+z,w/2,33,21,white);
  digits('BRT '+pct(gain)+'    CONT '+pct(contrast),w-32,33,18,mint,'right');
  box2(0,h-116,w,116,'#05111aef');
  const tools=[['mode',look,161],['stab',hold,110],['home','HOME',113],['out','ZOOM –',103],['in','ZOOM +',103],
   ['b-','BRT –',89],['b+','BRT +',89],['c-','CONT –',98],['c+','CONT +',98],['full','RETURN',129]];
  let x=(w-tools.reduce((a,v)=>a+v[2]+8,-8))/2;
  for(const [k,label,width] of tools){
   const active=k==='mode'||k==='stab'&&stable;
   box2(x,h-98,width,47,active?'#144251':'#0f2430',4,active?cyan:panelLine,1.5);
   digits(label,x+width/2,h-74,18,active?mint:white);hit('eo:'+k,x,h-98,width,47,label);x+=width+8
  }
  digits('F9   PULSE ARCADE      DRAG   Pan      WHEEL   Zoom      HOME   Recenter      F4 / ESC   Return',w/2,h-24,16,gray);
  hit('eo:pan',0,65,w,h-181,'');c.restore();
  ui.style.cursor=drag==='eo:pan'?'grabbing':pick(pointer.x,pointer.y)?.k==='eo:pan'?'grab':'pointer'
 }
 function renderFull(){renderer.clear();if(ready())renderer.render(expanded,ortho)}
 return {update,reset,command,pageChange,pan,capture,panel,overlay,renderFull,get full(){return full}}
})();

const followOffset=vec(),followGoal=vec();
let shotStart=0;
function render3d(s,dt){
 if(currentScale!==flightPerf.scale)applyWorldScale();
 updateAirframe(s,dt);optics.update(dt);updateEffects(dt);stores.update();let p=aircraft.position;
 const changed=lastView!==view;
 const blend=lastView===-1||!cfg.cameraSmoothing?1:1-Math.exp(-dt*(view===1&&!manualLook&&!s.mouse&&!reading?9:16));lastView=view;
 if(changed&&blend===1){actualX=lookX;actualY=lookY;headSpeed.set(0,0)}else easeHead(dt,blend);
 actualZoom=mix(actualZoom,zoom,blend);
 const optical=keys.KeyZ&&!help&&!pause? .55:1;
 const flyingView=(view===1||view===5)&&!reading&&!inspection&&optical===1;
 const motion=flyingView&&s.motion;
 const speedMix=smooth(clamp((s.v-55)/230));
 const widen=flyingView&&s.speedFov?speedMix*(s.cam?6:4):0;
 const baseFov=(s.cam?(view===11?distance:view===16?79:view===14?72:47):actualZoom)+widen;
 // Incommensurate frequencies avoid the look of a repeating shake loop.
 const t=s.time,runway=s.ground?clamp(Math.abs(s.travel)/52):0;
 const amplitude=motion?(.00032*s.rpm+.00135*speedMix+.0019*runway+(s.stall?.005:0)+.00095*s.impact):0;
 const stability=s.floor<=.1?.24:1;
 const jitter=(amplitude+(s.hover&&motion?.00045:0)+(motion?stores.shake:0))*stability*(.61*Math.sin(46*t)+.27*Math.sin(67.3*t)+.12*Math.sin(29.7*t));
 let fov=Math.round(mix(camera.fov,baseFov*optical,changed?1:blend)*100)/100;
 if(camera.fov!==fov){head.fov=camera.fov=fov;camera.updateProjectionMatrix();head.updateProjectionMatrix()}
 if(s.cam){
  let a=s.heading+orbit,L=distance*Math.cos(elev);
  if(view===16){
   const nearFloor=Math.max(s.floor+.22,p.y-2.6);
   camera.position.set(p.x,nearFloor,p.z);
   camera.up.set(Math.sin(s.heading),0,-Math.cos(s.heading));
   camera.lookAt(p.x,nearFloor-1,p.z);camera.up.set(0,1,0)
  }else if(view===7){
   // Keep the rotating nozzle and the entire flame inside the same shot.
   const tip=viewOffset.set(0,0,.84+2.1*burn).applyQuaternion(nozzle.quaternion).add(nozzle.position).applyQuaternion(s.orientation).add(p);
   const angle=elev-.28*s.vector,radius=distance+1.45*burn,span=radius*Math.cos(angle);
   camera.position.set(-span*Math.sin(orbit),radius*Math.sin(angle),span*Math.cos(orbit)).applyQuaternion(s.orientation).add(tip);
   camera.position.y=Math.max(camera.position.y,s.floor+.43);
   camera.up.set(0,1,0).applyQuaternion(s.orientation);camera.lookAt(tip);camera.up.set(0,1,0)
  }else if(view===11){
   camera.position.set(5.24,1.07,1.65).applyQuaternion(s.orientation).add(p);
   camera.up.set(0,1,0).applyQuaternion(s.orientation);
   camera.lookAt(viewOffset.set(-.5,.42,-1.45).applyQuaternion(s.orientation).add(p));
   camera.rotateY(-orbit);camera.rotateX(-elev);camera.up.set(0,1,0)
  }else if(view===14||view===15){
   const target=view===14?viewOffset.set(0,-1.13,-1.34):viewOffset.set(-1.22,.54,-2.75);
   target.applyQuaternion(s.orientation).add(p);
   camera.position.set(-L*Math.sin(orbit),distance*Math.sin(elev),L*Math.cos(orbit)).applyQuaternion(s.orientation).add(target);
   camera.position.y=Math.max(s.floor+.105,camera.position.y);
   camera.up.set(0,1,0).applyQuaternion(s.orientation);camera.lookAt(target);camera.up.set(0,1,0)
  }else if(view===13){
   const target=viewOffset.set(0,-1.25,-.9).applyQuaternion(s.orientation).add(p);
   camera.position.set(-L*Math.sin(orbit),distance*Math.sin(elev),L*Math.cos(orbit)).applyQuaternion(s.orientation).add(target);
   camera.position.y=Math.max(s.floor+.18,camera.position.y);
   camera.up.set(0,1,0).applyQuaternion(s.orientation);camera.lookAt(target);camera.up.set(0,1,0)
  }else if(view===10){
   camera.position.set(-L*Math.sin(orbit),distance*Math.sin(elev),L*Math.cos(orbit)).applyQuaternion(s.orientation).add(p).add(viewOffset.set(0,.82,-3.1).applyQuaternion(s.orientation));
   camera.position.y=Math.max(camera.position.y,s.floor+.35);
   camera.up.set(0,1,0).applyQuaternion(s.orientation);
   camera.lookAt(viewOffset.set(0,.82,-3.1).applyQuaternion(s.orientation).add(p));camera.up.set(0,1,0)
  }else{
   let tilt=elev;
   if(view===12){
    const t=s.time-shotStart;
    a+=1.17+2.02*Math.sin(t*.144);
    tilt+=.25+.17*Math.sin(t*.36);
    tilt=clamp(tilt,-1.15,1.3);
    L=distance*(1.11+.2*Math.cos(t*.31))*Math.cos(tilt)
   }
   followGoal.set(-Math.sin(a)*L,view===12?L*Math.tan(tilt):distance*Math.sin(tilt),Math.cos(a)*L);
   if(desk.home&&view===5&&s.ground){
    const sweep=orbit+.24*Math.sin(performance.now()*.00021);
    followGoal.x=-Math.sin(sweep)*L;followGoal.z=Math.cos(sweep)*L
   }
   if(view===5)followGoal.y-=distance*clamp(s.pitch*.58,-.155,.17);
   followOffset.lerp(followGoal,desk.home||changed||!cfg.cameraSmoothing?1:1-Math.exp(-dt*8));
   camera.position.copy(followOffset).add(p);
   const limit=surface(camera.position.x,camera.position.z)>=0?deck:worldAtlasV5.contact(camera.position.x,camera.position.z,camera.position.y).y;
   camera.position.y=Math.max(limit+.31,camera.position.y);
   camera.lookAt(p.x,p.y+.34,p.z);
   if(desk.home&&view===5)camera.rotateY(.245);
   if(view===5)camera.rotateZ(-s.bank*.13)
  }
  if(motion)camera.rotateX(jitter*.56-.0018*s.springV);
  else if(s.motion&&optical===1&&stores.shake)camera.rotateX(Math.sin(t*49)*stores.shake*.48)
 }else{
  const lean=view===2||view===4?.075:0;
  const heave=motion?jitter-s.headG*.0055-.105*Math.max(0,s.compression-.043):0;
  eye.set(Math.sin(actualX)*(.072+lean)+(motion?s.headSide:0),heave,
   -.036*(1-Math.cos(actualX))-(view===3?.108:0)+(motion?.013*s.thrust:0));
  if(view===1&&!reading){
   const turn=smooth(clamp((Math.abs(actualX)-.6)/1.5));
   eye.x+=Math.sign(actualX)*turn*.161;
   eye.z-=.052*turn;
   eye.y+=.108*turn;
   eye.add(leanOffset)
  }
  if(view===8){eye.z-=.098;eye.y+=.068}
  if(view===9||view===0){eye.x+=Math.sin(actualX)*.215;eye.y+=.135;eye.z+=.067}
  focusWeight=mix(focusWeight,reading?1:0,blend);
  eye.lerp(focusEye,focusWeight);
  head.position.copy(eye);
  const nod=motion?jitter*.49-.0031*s.springV-.0014*s.headG:0;
  head.rotation.set(-.259+actualY+nod,-actualX,(motion?s.headSide*.32:0)+(view===1&&!reading?headRoll:0),'YXZ');
  camera.position.copy(eye).add(viewOffset.set(0,1.585,-3.89).add(CREW)).applyQuaternion(s.orientation).add(p);
  camera.quaternion.copy(s.orientation).multiply(head.quaternion);
  updateCabin(dt)
 }
 cabinDetail.visible=s.cam&&camera.position.distanceToSquared(p)<[17*17,30*30,70*70][s.quality];
 sky.position.copy(camera.position);uniforms.clock.value=s.time;
 ocean.material.uniforms.waterSpeed.value=Math.max(0,s.travel);
 uniforms.plane.value.copy(p);uniforms.wash.value=s.vector*s.thrust*clamp(1-s.y/32);
 economy=!flightPerf.shadows;
 for(let o of distantShips){
  o.full.visible=Math.hypot(s.x-o.x,s.z-o.z)<(economy?730:1160);
  o.simple.visible=!o.full.visible
 }
 uniforms.detailBudget.value=flightPerf.shaderBudget;
 ford.update();
 sun.castShadow=!economy&&s.cam;exhaustFX();vapour.update();
 renderer.info.reset();renderer.clear();formationScene();worldAtlasV5.render(s);
 if(optics.full)optics.renderFull();
 else if(!s.cam){renderer.clearDepth();renderer.render(cabin,head)}
}
// Web Audio graph. Continuous sources are allocated once and share a filtered exterior bus.
const engineLayers=new Set(['core','sub','whine','harmonic','fan','apu','rush','hiss','turbine','rumble','jet','crackle']);
class Soundscape{
 constructor(){
  const ac=this.ac=new AudioContext(),mixBus=this.master=ac.createGain(),compress=ac.createDynamicsCompressor();
  mixBus.gain.value=0;mixBus.connect(compress);compress.connect(ac.destination);
  this.exterior=ac.createBiquadFilter();this.exterior.type='lowpass';this.exterior.connect(mixBus);
  this.exterior.Q.value=.47;
  this.engineBus=ac.createStereoPanner();this.engineBus.connect(this.exterior);
  this.exhaustPoint=vec();this.exhaustAxis=vec();this.ear=vec();
  compress.threshold.value=-13;compress.knee.value=14;compress.ratio.value=4;compress.attack.value=.006;compress.release.value=.22;
  const noise=this.buffer=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate),d=noise.getChannelData(0);
  for(let j=0;j<d.length;j++)d[j]=Math.random()*2-1;
  this.layers={};this.nextWarn=0;this.nextUpdate=0;this.prev={};
  for(let key of ['core','sub','whine','harmonic','apu','fan','servo','roll','buffet','wind','slipstream','rush','air','hiss','canopy','brakes','rain','turbine','rumble','jet','crackle']){
   const g=ac.createGain(),f=ac.createBiquadFilter(),tone=['core','sub','whine','harmonic','apu','fan','servo'].includes(key);
   const src=tone?ac.createOscillator():ac.createBufferSource();
   if(tone)src.type=key==='servo'||key==='fan'?'triangle':'sine';
   else{src.buffer=noise;src.loop=true;f.type='bandpass';f.Q.value=key==='buffet'?3:key==='turbine'?4.8:key==='rumble'?.92:.62}
   g.gain.value=0;
   if(tone)src.connect(g);else{src.connect(f);f.connect(g)}
   g.connect(engineLayers.has(key)?this.engineBus:['air','canopy','servo'].includes(key)?mixBus:this.exterior);
   src.start(0,tone?0:Math.random()*2);
   this.layers[key]=[g.gain,tone?src.frequency:f.frequency]
  }
 }
 layer(k,hz,amp){
  const [g,f]=this.layers[k],now=this.ac.currentTime;
  if(engineLayers.has(k))amp*=cfg.engineVolume;
  g.setTargetAtTime(amp,now,.052);f.setTargetAtTime(hz,now,.075)
 }
 tap(hz=1130,len=.065,level=.085,delay=0,noisy=false){
  const ac=this.ac,t=ac.currentTime+delay,g=ac.createGain(),src=noisy?ac.createBufferSource():ac.createOscillator();
  if(noisy){
   src.buffer=this.buffer;const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=hz;src.connect(f);f.connect(g)
  }else{
   src.type='triangle';src.frequency.setValueAtTime(hz,t);src.frequency.exponentialRampToValueAtTime(hz*.42,t+len);src.connect(g)
  }
  g.connect(this.master);g.gain.setValueAtTime(Math.max(.0001,level),t);g.gain.exponentialRampToValueAtTime(.0001,t+len);
  if(noisy)src.start(t,Math.random()*2);else src.start(t);src.stop(t+len+.01)
 }
 click(k){
  const v=cfg.buttonVolume;
  if(!v)return;
  if(['vtol','angleUp','angleDn','vectorDial','down','brake','flap','flapUp','flapDn'].includes(k)){
   const deep=k==='down'||k==='brake';this.tap(deep?650:1270,.075,.26*v,0,true);this.tap(deep?194:444,.083,.14*v,.04)
  }else if(k.startsWith('adj:')){
   const steps=Math.abs(+k.split(':')[2])||1;
   for(let i=0;i<steps;i++)this.tap(2250,.023,.19*v,.016*i,true)
  }else if(k==='guardFuel'||k==='guardMax'){
   this.tap(630,.14,.21*v,0,true);this.tap(280,.11,.12*v,.055)
  }else if(k.startsWith('page:'))this.tap(1860,.058,.063*v);
  else if(switchKeys.has(k)){
   const on=!!s[k];this.tap(on?3350:1930,.046,.29*v,0,true);this.tap(on?568:346,.074,.099*v,.023)
  }else{
   this.tap(2370,.034,.28*v,0,true);this.tap(640,.045,.076*v,.004);this.tap(1420,.031,.16*v,.079,true)
  }
 }
 speak(message){
  if(!s.voices||!s.vol||!s.volume||!message)return;
  const speech=window.speechSynthesis,voice=speech?.getVoices().find(v=>v.localService&&/^en/i.test(v.lang));
  if(voice){
   speech.cancel();const u=new SpeechSynthesisUtterance(message.toLowerCase());u.voice=voice;u.lang=voice.lang;u.volume=s.volume*.74;u.rate=1.03;speech.speak(u);
  }else this.formants(message)
 }
 // Offline backup if the operating system has no local English speech voice.
 formants(message){
  const words={'STALL':'s t aw l','GEAR UP':'g ee r _ ah p','ENGINE OFF':'eh n j ih n _ aw f','LOW FUEL':'l oh oo _ f y oo l','BATTERY LOW':'b ae t er ee _ l oh oo','CAUTION':'k aw sh ah n'};
  const vowels={aw:[555,882,2521],ee:[270,2280,3010],ah:[735,1220,2600],oh:[490,900,2480],oo:[290,818,2320],eh:[580,1910,2510],ih:[395,1950,2550],l:[350,1050,2700],n:[260,1530,2350],er:[470,1360,1640],r:[380,1230,1540],ae:[655,1720,2410],y:[301,2250,2980],b:[185,730,1800],g:[199,1540,2300]};
  const ac=this.ac;
  let t=ac.currentTime+.1;
  for(const part of (words[message]||words.CAUTION).split(' ')){
   const freq=vowels[part],len=part.length===2?.15:.081;
   if(freq){
    const src=ac.createOscillator(),g=ac.createGain();src.type='sawtooth';src.frequency.setValueAtTime(155,t);src.frequency.linearRampToValueAtTime(146,t+len);
    for(let hz of freq){const f=ac.createBiquadFilter();f.type='bandpass';f.frequency.value=hz;f.Q.value=7;src.connect(f);f.connect(g)}
    g.connect(this.master);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.38,t+.017);g.gain.linearRampToValueAtTime(.31,t+len-.02);g.gain.linearRampToValueAtTime(0,t+len+.01);
    src.start(t);src.stop(t+len+.012)
   }else if(part!=='_')this.tap(({s:7900,sh:3600,t:4900,f:2500,j:3070})[part]||1620,len*1.3,.17,t-ac.currentTime,true);
   t+=len
  }
 }
 tick(playing){
  const ac=this.ac,t=ac.currentTime,p=this.prev;
  if(this.playing!==playing||this.level!==s.volume||this.muted===s.vol){
   this.playing=playing;this.level=s.volume;this.muted=!s.vol;
   this.master.gain.setTargetAtTime(playing&&s.vol?s.volume:0,t,.025);
   if(!playing||!s.vol)window.speechSynthesis?.cancel()
  }
  if(!playing||t<this.nextUpdate)return;this.nextUpdate=t+.025;
  const n=engineSpeed(),open=s.cam?1:Math.sqrt(s.canopy),w=s.ground?clamp(Math.abs(s.travel)/50):0;
  this.exterior.frequency.setTargetAtTime(1040+12100*open,t,.12);
  const ext=.54+.46*open+.44*s.health.glass,transit=vectorMoving(),gear=s.gear>0&&s.gear<1,canopy=s.canopy>0&&s.canopy<1;
  // Camera-relative exhaust field, including attenuation on wide shots.
  const outlet=this.exhaustPoint.set(0,0,1.8*NOZZLE).applyQuaternion(nozzle.quaternion).add(nozzle.position).applyQuaternion(s.orientation).add(aircraft.position);
  const ear=this.ear.copy(camera.position).sub(outlet);
  const range=ear.length();ear.normalize();
  const rear=this.exhaustAxis.set(0,0,1).applyQuaternion(nozzle.quaternion).applyQuaternion(s.orientation).dot(ear);
  const pan=s.cam?-ear.dot(this.exhaustAxis.set(1,0,0).applyQuaternion(camera.quaternion))*.8:0;
  this.engineBus.pan.setTargetAtTime(pan,t,.09);
  const field=s.cam?clamp(15/(range+4),.23,1.15)*(.79+.27*rear):ext;
  const load=s.thrust,flutter=1+.052*Math.sin(21*s.time)+.035*Math.sin(33.7*s.time);
  const surge=clamp(s.power-load),roar=load*load;
  this.layer('core',43+64*n,.051*n*field);
  this.layer('sub',27+28*n,(.049*n+.064*burn)*field);
  const spool=clamp(.78*n+.22*s.rpm),shaft=(155+1360*spool**1.32)*(1+.0016*Math.sin(s.time*5.2));
  const whistle=field*(.015*spool+.012*surge+.005*clamp(load-s.power));
  this.layer('whine',shaft,whistle);
  this.layer('harmonic',shaft*1.997,whistle*(.27+.19*load));
  this.layer('turbine',shaft*1.51,(.063*n+.114*surge+.035*load)*field);
  this.layer('rumble',90+80*load,(.41*n+.97*roar+.63*burn)*field*flutter);
  this.layer('jet',1530+1510*load,(.035*n+.138*roar+.092*burn)*field);
  this.layer('crackle',590+170*flutter,.36*burn*field*flutter);
  if(burn>.13&&!p.lit&&cfg.engineVolume){
   this.tap(148,.38,.28*cfg.engineVolume*field);
   this.tap(550,.32,.39*cfg.engineVolume*field,.012,true)
  }
  p.lit=burn>.13;
  this.layer('apu',127+665*s.auxRPM,.028*s.auxRPM);
  this.layer('fan',52+266*s.fan,.106*s.fan);
  // Airflow follows airspeed, slip and exposed surfaces. Crossfade the canopy seal.
  const airspeed=clamp(s.v/350),gust=1+.069*Math.sin(3.4*s.time)+.034*Math.sin(8.7*s.time);
  const edge=clamp(Math.abs(s.slip)*1.9+s.spoiler*.7+s.gear*.42+s.flaps*.21);
  const body=s.cam?clamp(22/(range+3),.26,1):1;
  const motor=gear||transit||canopy;
  const mech=body*(s.cam?.81:1);
  const pitch=gear?118+56*Math.sin(PI*s.gear):canopy?79+37*Math.sin(PI*s.canopy):159+28*s.actuator;
  this.layer('servo',pitch,motor?.033*mech:0);
  this.layer('roll',72+174*w,w*.44);
  this.layer('buffet',49+42*airspeed,(s.stall?.41:airspeed*(.077+edge*.21)*gust+clamp(s.impact/5)*.25)*body);
  this.layer('wind',264+935*airspeed,(.025*open+.08*s.health.glass+airspeed**1.38*(.36+.13*edge))*gust*ext*body);
  this.layer('slipstream',1120+2270*airspeed,(.08+.15*open+.09*edge)*airspeed**2*gust*body);
  this.layer('rush',265+590*load,(n*.2+load*.35+surge*.18)*field);
  this.layer('air',1230,s.live&&s.vent&&!s.cam?.036*(1-.8*open):0);
  this.layer('hiss',1520,.13*s.auxRPM);
  if(weather.wet||p.wet)this.layer('rain',s.cam?3600:2100,weather.wet*.13);p.wet=weather.wet;
  this.layer('canopy',canopy?580:gear?1180:900,motor?mech*(canopy?.122:gear?.113:.075):0);
  this.layer('brakes',1910,w*(s.brake||keys.Space?.18:0));
  if(s.time<(p.time||0)){this.nextWarn=0;window.speechSynthesis?.cancel()}
  for(const k of ['bat','bus','avionics','aux','engine','fuelOn']){
   if(s[k]!==p[k]&&(s[k]||p[k])){this.tap(470,.11,.087);this.tap(1700,.094,.18,.028,true)}
   p[k]=s[k]
  }
  // Only produce one-shot sounds on the actual animation edges.
  const hatch=s.door>0&&s.door<1;
  if(p.time!==undefined&&s.time>=p.time){
   if(canopy&&!p.canopy)this.tap(1650,.12,.19*mech,0,true);
   if(!canopy&&p.canopy){
    this.tap(s.open?328:134,.24,.16*mech);
    this.tap(s.open?740:2050,.13,.24*mech,.054,true)
   }
   if(gear&&!p.gear)this.tap(530,.24,.27*mech,0,true);
   if(p.gear&&!gear){
    this.tap(s.down?103:161,.31,.17*mech);
    this.tap(490,.26,.31*mech,.034,true);
    this.tap(244,.11,.13*mech,.105)
   }
   if(p.hatch&&!hatch){
    this.tap(258,.18,.105*mech);this.tap(900,.14,.15*mech,.075,true)
   }
   if(p.transit&&!transit)this.tap(123,.18,.09*mech);
   if(s.landings>p.landings){
    const hit=clamp(s.touchSpeed/5,.13,1);
    this.tap(123-35*hit,.32+.16*hit,.1+.16*hit);
    this.tap(345+hit*200,.41,.24+.4*hit,0,true);
    this.tap(158,.17,hit*.105,.14)
   }
   if(s.sonicAt!==p.sonicAt&&s.time-s.sonicAt<.3){
    const bang=s.cam?.24:.082;
    this.tap(92,.57,bang);this.tap(512,.48,bang*1.45,0,true);this.tap(69,.49,bang*.63,.11)
   }
  }
  p.hatch=hatch;p.sonicAt=s.sonicAt;
  const pending=nextAlarm(),alarm=pending?.serial||0;
  if(p.time>s.time||!s.live){p.alarm=0;this.nextWarn=0}
  if(pending&&s.live&&(s.time>=this.nextWarn||alarm!==p.alarm)){
   const high=pending.level===2;
   this.tap(high?1330:820,.17,.088);
   if(high)this.tap(1640,.135,.086,.19);
   this.speak(pending.id);this.nextWarn=s.time+(high?3.4:6.5)
  }
  if(!s.voices&&p.voices)window.speechSynthesis?.cancel();
  Object.assign(p,{canopy,transit,gear,landings:s.landings,time:s.time,alarm:s.live?alarm:0,voices:s.voices})
 }
}
function sound(k=''){
 if(!window.AudioContext)return;
 if(!audio){
  try{audio=new Soundscape()}catch(err){console.warn('Audio unavailable',err);return}
 }
 if(audio.ac.state==='suspended')audio.ac.resume();
 audio.tick(!pause&&!help&&!s.crash);
 if(k&&s.vol)audio.click(k);
 if(k==='test'&&s.live)audio.speak('CAUTION')
}
let dialText='',dialUntil=0;
function showDial(key){
 if(['angleUp','angleDn','vectorDial','flap','flapUp','flapDn'].includes(key)){
  dialText=key.startsWith('flap')?'FLAPS  '+['UP','1','2','FULL'][s.flap]:'VECTOR  '+s.vectorGoal+'°';dialUntil=performance.now()+850;return
 }
 const label={lightMode:'MODE',panelLevel:'PANEL',floodLevel:'FLOOD',brightness:'DISPLAY',hudBright:'HUD',volume:'VOLUME',range:'RANGE'}[key];
 if(label){dialText=label+'  '+(key==='range'?s.range+' KM':key==='lightMode'?lightModes[s.lightMode]:pct(s[key]));dialUntil=performance.now()+850}
}
function run(k,touchInput=false,hit=null){
 if(!k)return;
 if(!(k.startsWith('rd:')&&hit))crewRig.reach(k,hit);
 if(['pause','help','reset','cam','mouse'].includes(k)||k.startsWith('view')){
  drag='';inspect(false);keys.KeyZ=false;neutralStick()
 }
 if(k==='performance'){perfVisible=!perfVisible;if(perfVisible)flightPerf.benchmark();return}
 lastPress=k;pressEnd=performance.now()+155;lastDisplay=-1;if(k.startsWith('rd:'))sound(touchInput?'page:touch':'button');
 if(k==='preview'||k==='flares')sound();
 action(k);
 syncFlightPointer(['mouse','pause','help','status'].includes(k));
 if(k==='pause'||k==='help'||k==='reset'||k.startsWith('desk:'))radio.syncPause();
 if(k!=='preview'&&k!=='flares'&&!k.startsWith('rd:'))sound(touchInput?'page:touch':k);
 if(k.startsWith('adj:'))showDial(k.split(':')[1]);else if(k.startsWith('angle')||k.startsWith('flap'))showDial(k)
}
const bindings={Enter:'ack',F5:'status',F6:'service',PageUp:'angleUp',PageDown:'angleDn',BracketLeft:'flapUp',BracketRight:'flapDn',F4:'eo:toggle',Home:'eo:home',F3:'map',KeyI:'stores',KeyU:'bay',KeyT:'training',KeyY:'preview',KeyJ:'view10',F2:'performance',KeyQ:'quality',KeyM:'mouse',KeyC:'cam',KeyK:'quick',KeyO:'open',KeyB:'bat',KeyE:'engine',KeyP:'brake',KeyV:'vtol',KeyH:'hover',KeyL:'hold',KeyG:'down',KeyX:'airbrake',KeyN:'target',KeyR:'reset',Slash:'help',F1:'help',Escape:'pause',KeyF:'clean'};
for(let i=0;i<=9;i++)bindings['Digit'+i]='view'+i;
Object.assign(bindings,{Digit2:'view5',Digit3:'view11',Digit4:'view12',Digit5:'view6',Digit6:'view13',Digit8:'view10'});
const shiftBindings={KeyF:'flares',Digit5:'view15',KeyT:'previousStore',Digit2:'view2',Digit3:'view3',Digit4:'view4',Digit6:'view14',Digit8:'view8'};
window.onkeydown=e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(!audio||audio.ac.state==='suspended')sound();
 if(pulseGame.active){
  const cmd={Tab:'next',Space:'fire',Escape:'exit',F9:'exit',F4:'exit'}[e.code];
  if(cmd){e.preventDefault();if(!e.repeat)pulseGame.input(cmd)}
  return
 }
 if(e.code==='F9'&&!help&&(!pause||desk.home)){
  e.preventDefault();if(!e.repeat)optics.command('arcade');return
 }
 if(e.code==='F5'||e.code==='F6')e.preventDefault();
 if(e.code==='KeyH'&&s.cam&&!e.shiftKey&&!pause&&!help&&!optics.full){
  if(!e.repeat)adjust('instruments',1);return
 }
 if(optics.full&&!pause&&!help){
  if(e.code==='Escape'){e.preventDefault();if(!e.repeat)run('eo:full');return}
  if(e.code==='Tab'){e.preventDefault();return}
  if(!['F4','F1','F2','Home','KeyQ','Slash','KeyR'].includes(e.code)&&e.code in bindings)return
 }
 if(!e.repeat&&desk.home&&!help&&e.code==='Enter'){run('desk:launch');return}
 if(e.code==='Tab'&&!pause&&!help&&!s.crash){e.preventDefault();if(!e.repeat){inspect(true);syncFlightPointer()}return}
 if(e.code in bindings||e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault();
 if(e.code==='KeyY'&&(pause||help||inspection||reading||s.crash))return;
 if(!e.repeat||e.code==='PageUp'||e.code==='PageDown'){
  const command=e.shiftKey&&shiftBindings[e.code]||bindings[e.code];
  run(e.key==='?'?'help':command)
 }
 keys[e.code]=true
};
window.onkeyup=e=>{keys[e.code]=false;if(e.code==='Tab'){inspect(false);syncFlightPointer(true)}};
window.onblur=()=>{if(document.pointerLockElement===ui)document.exitPointerLock();if(pulseGame.active)pulseGame.input('exit');inspect(false);neutralStick();rightClick=null;keys={};drag='';if((s.engine||s.quick)&&!help&&!s.crash)pause=true;radio.syncPause();if(audio)audio.tick(false)};
ui.oncontextmenu=e=>e.preventDefault();
function coord(e){pointer={x:e.clientX*W/innerWidth,y:e.clientY*H/innerHeight}}
ui.onpointerdown=e=>{
 if(!audio||audio.ac.state==='suspended')sound();
 coord(e);
 if(pulseGame.active){
  e.preventDefault();
  if(e.button===2)pulseGame.input('fire');
  if(e.button===0){
   const b=pick(pointer.x,pointer.y);if(b?.k.startsWith('pulse:'))pulseGame.input(b.k.slice(6))
  }
  return
 }
 if(stickActive()&&e.button===0&&!drag){neutralStick();syncFlightPointer(true);return}
 if(optics.full&&e.button!==0){e.preventDefault();return}
 if(e.button===1){
  e.preventDefault();
  focusAt(pointer.x,pointer.y);syncFlightPointer(true);
  return
 }
 if(e.button===2&&!pause&&!help&&!s.crash){
  const now=performance.now();
  if(rightClick&&now-rightClick.time<350&&Math.hypot(pointer.x-rightClick.x,pointer.y-rightClick.y)<12*U){
   rightClick=null;neutralStick();viewPreset(s.cam?view:1);return
  }
  rightClick={time:now,...pointer};neutralStick()
 }
 let b=pick(pointer.x,pointer.y);
 if(b&&e.button===0&&(knobs[b.k]||b.k.startsWith('rd:')||['vectorDial','flap','eo:pan'].includes(b.k)))crewRig.reach(b.k,b);
 if(e.button===0&&b?.k==='eo:pan'){
  drag=b.k;dragX=e.clientX;dragY=e.clientY;neutralStick()
 }else if(e.button===0&&(b?.k==='rd:volume'||b?.k==='rd:seek')){
  drag=b.k;radio.panel=b.panel;radio.slider(drag,b.ratio);sound('page:rd')
 }else if(e.button===0&&(b?.k==='vectorDial'||b?.k==='flap')){
  drag=b.k;dragY=e.clientY;dragPower=drag==='vectorDial'?s.vectorGoal:s.flap;dragX=0;
 }else if(e.button===0&&knobs[b?.k]){
  drag=b.k;dragX=e.clientX;dragY=e.clientY;dragPower=0;sound()
 }else if(e.button===0&&b?.k==='throttle'){drag='throttle';dragY=e.clientY;dragPower=s.power;sound()}
 else if(e.button===0&&b)run(b.k,b.touch,b);
 else if(!pause&&!help&&(e.button===2||s.cam&&!flyingMouse()))drag='look';
 if(!s.cam&&view===1&&e.button===0&&b&&!reading&&!flyingMouse()){headSpeed.set(0,0);lookX=actualX;lookY=actualY}
 if(drag)ui.setPointerCapture(e.pointerId)
};
ui.onpointerup=()=>{
 if((drag==='vectorDial'||drag==='flap')&&!dragX)run(drag==='flap'?'flap':s.vectorGoal===90?'vtol':'angleUp');
 if(knobs[drag]&&!dragPower){const k=knobs[drag];run('adj:'+k+':'+(k==='lightMode'?s[k]===3?-3:1:s[k]>=(k==='range'?32:1)?-1:1))}
 drag=''
};
ui.onlostpointercapture=ui.onpointercancel=()=>{drag=''};
ui.ondblclick=e=>{
 if(stickActive()||pulseGame.active||pause||help||s.crash)return;
 coord(e);const b=pick(pointer.x,pointer.y);
 if(b?.k==='eo:pan')run('eo:full');
 else if(!b&&!optics.full)viewPreset(s.cam?5:1)
};
ui.onpointermove=e=>{
 const prev=pointer;coord(e);
 if(pause||help)return;
 if(drag==='eo:pan'){
  optics.pan(e.clientX-dragX,e.clientY-dragY);dragX=e.clientX;dragY=e.clientY
 }else if(drag.startsWith('rd:')){
  ray.setFromCamera(ndc.set(pointer.x/W*2-1,1-2*pointer.y/H),head);
  intersections.length=0;ray.intersectObject(screenPlane,false,intersections);
  if(intersections.length)radio.slider(drag,clamp((intersections[0].uv.x*1536-radio.panel*512-28)/456))
 }else if(drag==='vectorDial'||drag==='flap'){
  const d=e.clientY-dragY;
  if(Math.abs(d)>3)dragX=1;
  if(dragX){
   const vector=drag==='vectorDial',prev=vector?s.vectorGoal:s.flap;
   if(vector)selectVector(dragPower+d*.5);else s.flap=clamp(Math.round(dragPower+d/30),0,3);
   if(vector?Math.floor(prev/15)!==Math.floor(s.vectorGoal/15):s.flap!==prev)sound(drag);
   showDial(drag)
  }
 }else if(knobs[drag]){
  const steps=Math.trunc((e.clientX-dragX+dragY-e.clientY)/9);
  if(steps){
   dragX+=steps*9;dragPower=1;
   const key=knobs[drag],before=s[key];adjust(key,steps);lastDisplay=-1;
   showDial(key);
   if(before!==s[key])sound('adj:'+key+':'+Math.min(20,Math.abs(steps)))
  }
 }else if(drag==='throttle'){
  if(s.engine){s.power=clamp(dragPower+(dragY-e.clientY)/235);s.hover=false;if(s.vtol)s.hold=false}
 }else if(drag){
  if(s.cam){orbit+=e.movementX*.007;elev=clamp(elev+e.movementY*.006,view===10?.33:-1.13,1.48)}
  else if(e.shiftKey&&view===1&&!reading){
   leanOffset.x=clamp(leanOffset.x+e.movementX*.0007,-.11,.11);
   leanOffset.y=clamp(leanOffset.y-e.movementY*.0007,-.055,.09)
  }else{manualLook=true;lookX=clamp(lookX+e.movementX*.0036*zoom/72,-2.58,2.58);lookY=clamp(lookY-e.movementY*.0036*zoom/72,-1.16,1.73)}
 }else if(stickActive()){
  const locked=document.pointerLockElement===ui;
  const dx=locked||prev.x<0?e.movementX||0:(pointer.x-prev.x)*innerWidth/W;
  const dy=locked||prev.y<0?e.movementY||0:(pointer.y-prev.y)*innerHeight/H;
  moveStick(dx,dy)
 }else followPointer(e)
};
ui.onwheel=e=>{
 e.preventDefault();coord(e);if(pulseGame.active||help||pause||drag)return;
 if(view===1&&!reading&&!optics.full&&(e.shiftKey||e.altKey)){
  if(e.altKey)headRoll=clamp(headRoll+Math.sign(e.deltaY)*.04,-.32,.32);
  else leanOffset.z=clamp(leanOffset.z+Math.sign(e.deltaY)*.018,-.145,.035);
  return
 }
 let k=pick(pointer.x,pointer.y)?.k;
 if(k==='eo:pan'||optics.full){optics.command(e.deltaY>0?'out':'in');return}
 if(k==='vectorDial')run(e.deltaY>0?'angleDn':'angleUp');
 else if(k==='flap')run(e.deltaY>0?'flapDn':'flapUp');
 else if(knobs[k])run('adj:'+knobs[k]+':'+(e.deltaY>0?-1:1));
 else if(k==='throttle'&&s.engine){s.power=clamp(s.power-Math.sign(e.deltaY)*.025);s.hover=false;if(s.vtol)s.hold=false}
 else if(k==='plus'||k==='minus')run(e.deltaY>0?'minus':'plus');
 else if(view===11)distance=clamp(distance+e.deltaY*.032,31,88);
 else if(s.cam)distance=clamp(distance+e.deltaY*.012,view===10?2.4:view===14||view===15?1.35:view===13?3.1:view===7?2.3:9,61);
 else zoom=clamp(zoom+e.deltaY*.042,28,94)
};
window.onresize=resize;resize();
let last=performance.now(),accumulator=0;
function advanceClock(dt){
 accumulator+=dt;
 while(accumulator+1e-10>=1/120){simulate(1/120);accumulator-=1/120}
}
function frame(now){
 if(document.pointerLockElement===ui&&!stickActive())syncFlightPointer();
 const elapsed=Math.max(0,(now-last)/1000);last=now;
 flightPerf.begin(elapsed*1000);
 let dt=Math.min(elapsed,.25);
 if(pause||help||s.crash)dt=0;
 if(pulseGame.active){pulseGame.advance(dt);dt=0}
 weather.tick(dt?elapsed:0);advanceClock(dt);
 if(audio)audio.tick(!pause&&!help&&!s.crash);
 radio.syncPause();
 radio.updateAudio();
 render3d(s,dt);draw();flightPerf.end();performanceOverlay(now);requestAnimationFrame(frame)
}
// shortcut: wraps the world starts from here, call trimStart() at the end of start() in world.js when that file is next edited.
const placeFlight=worldAtlasV5.start;
worldAtlasV5.start=(...args)=>{placeFlight(...args);trimStart()};
desk.start();
// Render the actual initial passes behind the cover, including the first terrain
// upload. Keep physics stopped until the world is ready or the time budget ends.
function prepareFlight(){
 const cover=document.querySelector('#loading');
 const start=performance.now();
 if(view===1&&!s.cam){
  viewPreset(5);render3d(s,0);viewPreset(1);
  renderer.domElement.getAnimations?.().forEach(a=>a.cancel())
 }
 render3d(s,0);draw();
 const finish=()=>{
  if(!worldAtlasV5.ready()&&performance.now()-start<15000){
   setTimeout(finish,45);return
  }
  render3d(s,0);draw();
  cover.remove();last=performance.now();lastSample=last;requestAnimationFrame(frame)
 };
 finish()
}
if(renderer.getContext)prepareFlight();
else requestAnimationFrame(frame);
