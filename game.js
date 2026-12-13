let orbit=0,elev=.21,distance=18,lookX=0,lookY=0,zoom=72,drag='',dragY=0,dragPower=0,view=1,economy=false;
const eye=vec(),viewOffset=vec();
function viewPreset(n){
 view=n;s.cam=n>=5&&n<=7;lookX=lookY=0;zoom=72;
 if(n===2||n===4){lookX=n===2?-.71:.71;lookY=-.236;zoom=43}
 if(n===3){lookY=-.265;zoom=43}
 if(n===5){orbit=0;elev=.21;distance=18}
 if(n===6){orbit=2.27;elev=.325;distance=17.6}
 if(n===7){orbit=.39;elev=.04;distance=13.05}
 if(n===8){lookY=-.849;zoom=92}
 if(n===9||n===0){lookX=n===9?-1.101:1.14;lookY=-.485;zoom=66}
}
function resize(){
 const dpr=Math.min(devicePixelRatio,1.6);W=ui.width=Math.round(innerWidth*dpr);H=ui.height=Math.round(innerHeight*dpr);
 U=Math.min(W/1300,H/845);
 head.aspect=camera.aspect=W/H;head.updateProjectionMatrix();camera.updateProjectionMatrix();
 renderer.setSize(innerWidth,innerHeight,false);renderer.setPixelRatio(Math.min(devicePixelRatio,economy?1:1.4,Math.sqrt((economy?890000:2240000)/(innerWidth*innerHeight))))
}
renderer.autoClear=false;
function render3d(s,dt){
 updateAirframe(s,dt);let p=aircraft.position;
 let fov=s.cam?47:zoom;
 if(camera.fov!==fov){head.fov=camera.fov=fov;camera.updateProjectionMatrix();head.updateProjectionMatrix()}
 if(s.cam){
  let a=s.heading+orbit,L=distance*Math.cos(elev);
  let x=p.x-Math.sin(a)*L,z=p.z+Math.cos(a)*L;
  let limit=surface(x,z)>=0?deck:0;
  camera.position.set(x,Math.max(limit+.31,p.y+distance*Math.sin(elev)),z);
  let slope=view===5?clamp(s.pitch*.58,-.155,.17):0;
  camera.lookAt(p.x,p.y+.34+slope*distance,p.z);
  if(view===5)camera.rotateZ(-s.bank*.13)
 }else{
  const rumble=(s.ground?clamp(s.v/52)*.0021:0)+s.impact*.003+(s.stall?.008:0)+s.rpm*.00047;
  let lean=view===2||view===4?.075:0;
  eye.set(Math.sin(lookX)*(.072+lean)-s.rates.z*.009,Math.sin(s.time*53)*rumble-clamp((s.load-1)*.005,-.032,.039),-.036*(1-Math.cos(lookX))-(view===3?.108:0));
  if(view===8)eye.z+=.043;
  head.position.copy(eye);
  head.rotation.set(-.259+lookY+rumble*Math.sin(39*s.time)*.55,-lookX,0,'YXZ');
  camera.position.copy(eye).add(viewOffset.set(0,1.585,-3.89)).applyQuaternion(s.orientation).add(p);
  camera.quaternion.copy(s.orientation).multiply(head.quaternion);
  updateCabin(dt)
 }
 sky.position.copy(camera.position);ocean.position.set(p.x,0,p.z);uniforms.clock.value=s.time;
 uniforms.plane.value.copy(p);uniforms.wash.value=s.vector*s.thrust*clamp(1-s.y/32);
 for(let o of distantShips){
  o.full.visible=Math.hypot(s.x-o.x,s.z-o.z)<(economy?730:1160);
  o.simple.visible=!o.full.visible
 }
 sun.castShadow=!economy&&s.cam;
 renderer.clear();renderer.render(scene,camera);
 if(!s.cam){renderer.clearDepth();renderer.render(cabin,head)}
}
function sound(){
 if(!window.AudioContext)return;
 if(!audio){
  const ac=new AudioContext(),gain=ac.createGain(),wind=ac.createGain(),tones=[];
  gain.gain.value=wind.gain.value=0;gain.connect(ac.destination);wind.connect(ac.destination);
  for(let [hz,mag] of [[36,.32],[73,.13],[211,.044],[509,.019],[803,.016]]){
   let o=ac.createOscillator(),g=ac.createGain();o.connect(g);g.connect(gain);o.frequency.value=hz;g.gain.value=mag;o.start();tones.push([o,hz])
  }
  let b=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate),d=b.getChannelData(0);
  for(let j=0;j<d.length;j++)d[j]=Math.random()*2-1;
  for(let [dest,hz] of [[gain,820],[wind,340]]){
   let air=ac.createBufferSource(),filter=ac.createBiquadFilter();air.buffer=b;air.loop=true;air.connect(filter);filter.frequency.value=hz;filter.connect(dest);air.start()
  }
  audio={ac,gain,wind,tones}
 }
 const {ac}=audio;if(ac.state==='suspended')ac.resume();if(!s.vol)return;
 let o=ac.createOscillator(),g=ac.createGain();g.gain.value=.056;o.frequency.value=877;o.type='triangle';o.connect(g);g.connect(ac.destination);
 o.frequency.exponentialRampToValueAtTime(143,ac.currentTime+.038);g.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+.067);o.start();o.stop(ac.currentTime+.08)
}
function run(k){
 if(!k)return;
 if(k==='quality'){
  economy=!economy;sun.castShadow=!economy;resize();
  say(economy?'Performans modu • Açık':'Performans modu • Kapalı');return
 }
 lastPress=k;pressEnd=performance.now()+170;lastDisplay=-1;action(k);sound()
}
const bindings={KeyQ:'quality',KeyM:'mouse',KeyC:'cam',KeyK:'quick',KeyO:'open',KeyB:'bat',KeyE:'engine',KeyP:'brake',KeyV:'vtol',KeyH:'hover',KeyL:'hold',KeyG:'down',KeyX:'airbrake',KeyN:'target',KeyR:'reset',Slash:'help',F1:'help',Escape:'pause',KeyF:'clean'};
for(let i=0;i<=9;i++)bindings['Digit'+i]='view'+i;
window.onkeydown=e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.code in bindings||e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault();
 if(!e.repeat)run(e.key==='?'?'help':bindings[e.code]);keys[e.code]=true
};
window.onkeyup=e=>keys[e.code]=false;
window.onblur=()=>{keys={};drag='';if(s.engine&&!help&&!s.crash)pause=true};
ui.oncontextmenu=e=>e.preventDefault();
function coord(e){pointer={x:e.clientX*W/innerWidth,y:e.clientY*H/innerHeight}}
ui.onpointerdown=e=>{
 coord(e);let b=pick(pointer.x,pointer.y);
 if(e.button===0&&b?.k==='throttle'){drag='throttle';dragY=e.clientY;dragPower=s.power;sound()}
 else if(e.button===0&&b)run(b.k);
 else if(!pause&&!help&&(e.button===2||e.button===1||s.cam&&!s.mouse))drag='look';
 if(drag)ui.setPointerCapture(e.pointerId)
};
ui.onpointerup=ui.onpointercancel=()=>{drag=''};
ui.ondblclick=e=>{if(!pick(pointer.x,pointer.y)&&!pause&&!help)viewPreset(s.cam?5:1)};
ui.onpointermove=e=>{
 coord(e);
 if(pause||help)return;
 if(drag==='throttle'){
  if(s.engine){s.power=clamp(dragPower+(dragY-e.clientY)/235);s.hover=false}
 }else if(drag){
  if(s.cam){orbit+=e.movementX*.007;elev=clamp(elev+e.movementY*.006,-1.13,1.48)}
  else{lookX=clamp(lookX+e.movementX*.0036*zoom/72,-2.58,2.58);lookY=clamp(lookY-e.movementY*.0036*zoom/72,-1.16,1.73)}
 }else if(s.mouse){
  let axis=v=>{let a=clamp((Math.abs(v)-.063)/.937);return Math.sign(v)*(.42*a+.58*a*a)};
  s.stickX=axis((pointer.x-W/2)/(H*.325));s.stickY=axis((pointer.y-H*.45)/(H*.325))
 }
};
ui.onwheel=e=>{
 e.preventDefault();if(help||pause)return;
 let k=pick(pointer.x,pointer.y)?.k;
 if(k==='throttle'&&s.engine){s.power=clamp(s.power-Math.sign(e.deltaY)*.025);s.hover=false}
 else if(k==='plus'||k==='minus')run(e.deltaY>0?'minus':'plus');
 else if(s.cam)distance=clamp(distance+e.deltaY*.012,9,61);
 else zoom=clamp(zoom+e.deltaY*.042,28,94)
};
window.onresize=resize;resize();
let last=performance.now(),accumulator=0;
function frame(now){
 let dt=clamp((now-last)/1000,0,.145);last=now;
 if(pause||help||s.crash)dt=0;
 accumulator+=dt;
 while(accumulator>=1/120){simulate(1/120);accumulator-=1/120}
 if(audio){
  let {ac,tones,gain,wind}=audio,play=s.vol&&dt;
  for(let [osc,hz] of tones)osc.frequency.setTargetAtTime(hz*(.44+.62*s.rpm+s.thrust*.63),ac.currentTime,.052);
  gain.gain.setTargetAtTime(play?(.108*s.rpm+.21*s.thrust)*(s.cam?1:.65):0,ac.currentTime,.095);
  wind.gain.setTargetAtTime(play?clamp(s.v/220)*.29+.043*s.canopy+.057*s.impact:0,ac.currentTime,.08)
 }
 render3d(s,dt);draw();requestAnimationFrame(frame)
}
requestAnimationFrame(frame);
