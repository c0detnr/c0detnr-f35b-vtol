'use strict';
// Build short mono samples once per audio context. Only the Web Audio one-shot
// source needs to be recreated. Its bus never changes the engine or RD routing.
function storesAudio(){
 let owner,filter,level,inside;
 const clips=[],active=new Set(),lengths=[.39,.31,1.29,1.56,.82,1.32,1.92,1.16];
 function prepare(sound){
  owner=sound;
  const ac=sound.ac;
  filter=ac.createBiquadFilter();filter.type='lowpass';filter.Q.value=.53;
  level=ac.createGain();filter.connect(level);level.connect(sound.master);
  clips.length=0;inside=undefined;
 }
 function sample(id){
   if(clips[id])return clips[id];
   const ac=owner.ac;
   const len=lengths[id],b=ac.createBuffer(1,Math.ceil(ac.sampleRate*len),ac.sampleRate);
   clips[id]=b;
   const data=b.getChannelData(0);
   let bass=0,mid=0,air=0,seed=1492+id*131;
   for(let i=0;i<data.length;i++){
    const t=i/ac.sampleRate,u=t/len;
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const white=seed/2147483648-1;
    bass+=.025*(white-bass);mid+=.27*(white-mid);air+=.09*(white-air);
    const wave=f=>Math.sin(2*PI*t*f),decay=k=>Math.exp(-k*u);
    let v;
    switch(id){
     case 0:v=.24*wave(277+62*u)+mid*.44+white*.31*decay(22);break;
     case 1:{
      const slap=Math.exp(-Math.abs(t-.026)*136);
      v=(.67*white+1.5*mid)*decay(30)+(4.9*bass+.52*wave(94))*decay(6.1)
        +(.56*mid+.18*wave(557))*slap+.24*(air-bass)*decay(1.9);
      break
     }
     case 2:v=(bass*3.8+mid*.49+wave(99-61*u)*.27)*decay(2.9)+white*.42*decay(18);break;
     case 3:case 6:{
      const quick=id===3,dt=Math.max(0,t-(quick?.073:.12));
      const ignition=clamp(dt/.013),rumble=quick?4.6:6.2;
      const roar=(bass*rumble+air*1.44+mid*.65+white*.12)*(1+.105*wave(19)+.07*wave(39));
      v=(mid*1.32+wave(113)*.36)*decay(55)+ignition*(
        (.59*white+wave(71)*.5)*Math.exp(-dt*24)+roar*Math.exp(-dt*(quick?2.95:2.22))
        +(.38*air+1.8*bass)*Math.exp(-Math.abs(dt-.195)*5));
      break
     }
     case 4:v=(wave(73)*.54+3.9*bass)*decay(6.3)+mid*1.2*Math.exp(-90*Math.abs(t-.068))
       +(.25*wave(408)+white*.34)*decay(29)+air*.48*decay(2.8);break;
     case 7:{
      const a=t<.24?t%.08:t-.16;
      v=(mid*1.6+wave(156)*.32+white*.28)*Math.exp(-a*52)*clamp(a/.002)+(.31*white+.55*air)*decay(4);
      break
     }
     case 5:v=(wave(319)+wave(481)+wave(646+23*u))*.155*decay(2.8)+mid*.39*decay(2)*(1+wave(9));break
    }
    data[i]=Math.tanh(v)*clamp(t/.003)*clamp((1-u)*12)
   }
  return b
 }
 function update(){
  if(!owner||inside===!s.cam)return;
  inside=!s.cam;
  filter.frequency.setTargetAtTime(inside?1340:15600,owner.ac.currentTime,.035);
  level.gain.setTargetAtTime(inside?.35:.77,owner.ac.currentTime,.035)
 }
 function play(id){
  if(!audio?.ac||!s.vol||!s.volume)return;
  if(owner!==audio)prepare(audio);
  update();
  const src=owner.ac.createBufferSource();src.buffer=sample(id);src.connect(filter);
  if(src.playbackRate)src.playbackRate.value=.967+Math.random()*.066;
  src.onended=()=>{active.delete(src);src.disconnect()};
  active.add(src);src.start()
 }
 function reset(){for(const src of active)src.stop();active.clear()}
 return {play,update,reset}
}

// Two persistent point batches for atmospheric trails and hot cores. Position
// and RGBA/size are updated in-place. All positions use the world camera pass.
function storesFX(){
 function cloud(smoke){
  const max=896,position=new T.BufferAttribute(new Float32Array(max*3),3),
        tint=new T.BufferAttribute(new Float32Array(max*4),4),
        size=new T.BufferAttribute(new Float32Array(max),1),g=new T.BufferGeometry();
  g.setAttribute('position',position);g.setAttribute('tint',tint);g.setAttribute('diameter',size);
  for(const a of [position,tint,size])a.setUsage(T.DynamicDrawUsage);
  const m=new T.ShaderMaterial({
   uniforms:{pixels:{value:1}},depthWrite:false,transparent:true,
   blending:smoke?T.NormalBlending:T.AdditiveBlending,
   vertexShader:`attribute vec4 tint;attribute float diameter;uniform float pixels;varying vec4 shade;
    void main(){
     vec4 eye=modelViewMatrix*vec4(position,1.);
     gl_Position=projectionMatrix*eye;
     gl_PointSize=clamp(diameter*pixels*projectionMatrix[1][1]/max(.3,-eye.z),1.,180.);
     shade=tint;
    }`,
   fragmentShader:`varying vec4 shade;
    void main(){
     vec2 uv=gl_PointCoord*2.-1.;
     float a=max(0.,1.-dot(uv,uv));
     gl_FragColor=vec4(shade.rgb,shade.a*a*a);
     #include <colorspace_fragment>
    }`
  });
  const points=add(scene,new T.Points(g,m));points.frustumCulled=false;
  points.renderOrder=smoke?4:5;points.visible=false;
  let count=0;
  function dot(p,c,r,a){
   if(count>=max||a<=0)return;
   position.setXYZ(count,p.x,p.y,p.z);size.setX(count,r);
   tint.setXYZW(count,c.r,c.g,c.b,a);count++
  }
  function finish(){
   points.visible=count>0;g.setDrawRange(0,count);
   if(count){
    m.uniforms.pixels.value=renderer.domElement.height*.5;
    position.needsUpdate=tint.needsUpdate=size.needsUpdate=true
   }
   count=0
  }
  return {dot,finish,points}
 }
 const glow=cloud(false),mist=cloud(true);
 const light=add(scene,new T.PointLight(0xffffff,0,7,1.6));
 const beams=add(scene,new T.InstancedMesh(new T.SphereGeometry(1,6,4),
  new T.MeshBasicMaterial({blending:T.AdditiveBlending,transparent:true,depthWrite:false}),96));
 beams.frustumCulled=false;beams.instanceMatrix.setUsage(T.DynamicDrawUsage);
 const white=new T.Color(0xfffbec),smoke=new T.Color(0xc2cbd1),pose=new T.Object3D(),tmp=vec(),v=vec(),col=new T.Color();
 let shake=0;
 function begin(){light.intensity=0;beams.count=0;shake=0}
 function flash(pos,d,t){
  const a=clamp(1-t/d.flash)**2;
  if(light.intensity<d.light*a){
   light.intensity=d.light*a;light.color.copy(d.color);light.position.copy(pos)
  }
  if(t<d.flash*1.5)glow.dot(pos,d.color,d.id===4?1.8:1.3,a);
  shake=Math.max(shake,d.kick*a)
 }
 function streak(p,q,c,length,width,alpha){
  if(beams.count===beams.instanceMatrix.count)return;
  pose.position.copy(p);pose.quaternion.copy(q);pose.scale.set(width,width,length);
  pose.updateMatrix();beams.setMatrixAt(beams.count,pose.matrix);
  beams.setColorAt(beams.count++,col.copy(c).multiplyScalar(alpha))
 }
 const amberCore=new T.Color(0xff8c34),pale=new T.Color(0xffe6b7),base=vec(),trail=vec();
 const previous=vec(),segment=vec(),axis=vec(0,0,1),tangent=new T.Quaternion();
 // Two symmetric fans with a short stagger. The hot points and their older
 // smoke samples share the existing clouds and fade independently.
 function flares(e,t){
  const detail=s.quality,n=10+detail*7;
  for(let i=0;i<6;i++){
   const pair=i>>1,side=i%2?1:-1,a=t-.08*pair;
   if(a<0||a>2.48)continue;
   const fade=clamp((2.48-a)*1.12);
   base.set(side*1.34,.035,0).applyQuaternion(e.q).add(e.origin).addScaledVector(e.drift,pair*.08);
   if(a<.27)flash(base,e.def,a);
   for(let j=0;j<=n;j++){
    const f=j/n,k=a-f*Math.min(.87,a),spread=1-Math.exp(-1.8*k);
    trail.set(side*(4.6+pair*2.65)*spread,(3.7-3*pair)*spread,13*k+pair*2*spread)
      .applyQuaternion(e.q).add(base).addScaledVector(e.drift,(1-Math.exp(-2.35*k))/2.35);
    trail.y-=k*k*2.68;
    if(j===0){
     glow.dot(trail,amberCore,2.15*fade,.31*fade);
     glow.dot(trail,pale,.84*fade,.83*fade);
     glow.dot(trail,white,.35*fade,fade)
    }else{
     const opacity=fade*(1-f);
     mist.dot(trail,smoke,.32+f*1.12,opacity*.21);
     if(j<=5){
      segment.subVectors(trail,previous);
      const length=segment.length();
      if(length>.001){
       tangent.setFromUnitVectors(axis,segment.normalize());
       tmp.copy(previous).lerp(trail,.5);
       streak(tmp,tangent,amberCore,length*.67,.033*(1-f),opacity*.63*(1-j/6))
      }
     }
    }
    previous.copy(trail)
   }
  }
 }
 function draw(e,p,t,alpha){
  const {id,color}=e.def,q=e.q,detail=s.quality;
  if(id===4){
   // Mechanical release only. No exhaust or flash on the falling prop.
   shake=Math.max(shake,e.def.kick*clamp(1-t/e.def.flash)**2);
   return
  }
  base.copy(e.origin).addScaledVector(e.drift,t);
  if(id===1){
   flash(base,e.def,t);
   const kick=clamp(1-t/.058);
   if(kick){
    tmp.set(0,0,-.23).applyQuaternion(q).add(base);
    streak(tmp,q,white,.23,.057,kick);
    glow.dot(tmp,color,.73,kick)
   }
   streak(p,q,pale,1.34,.021,alpha);
   streak(p,q,color,1.61,.036,alpha*.42);
   for(let j=0;j<=detail+1;j++){
    tmp.set(-.07*j,.15*j+t*.78,.07+j*.2+t*2).applyQuaternion(q).add(base);
    mist.dot(tmp,smoke,.16+t*2,.225*alpha)
   }
   return
  }
  if(id===3||id===6){
   const fast=id===3,age=t-(fast?.073:.12);
   shake=Math.max(shake,e.def.kick*.42*clamp(1-t/.15));
   if(age<0)return;
   const tail=fast?1.2:1.225;
   tmp.set(0,0,tail).applyQuaternion(q).add(p);
   flash(tmp,e.def,age);
   const fire=clamp(age/.035)*alpha,span=(fast?1.56:2.1)*(.92+.08*Math.sin(t*104))*fire;
   glow.dot(tmp,color,2.48,fire*.91);glow.dot(tmp,white,.68,fire);
   v.set(0,0,tail+span).applyQuaternion(q).add(p);
   streak(v,q,amberCore,span,.118,fire*.74);
   v.set(0,0,tail+span*.54).applyQuaternion(q).add(p);
   streak(v,q,white,span*.56,.078,fire);
   // Tail samples stay along the earlier part of the animated path.
   const n=(fast?30:36)*(1+detail),history=Math.min(age,fast?.56:.77);
   for(let j=0;j<n;j++){
    const f=j/n,back=f*history,then=t-back,k=age-back;
    const w=f*.18;
    v.set(e.side*(fast?1.2:1.85)*k+Math.sin(j*2.4)*w,
     -(fast?.36:.55)*smooth(clamp(then/.22))+k*k*1.7+Math.cos(j*1.72)*w,
     tail-then*(fast?8:5)-k*k*(fast?89:53)).applyQuaternion(q).add(e.origin)
     .addScaledVector(e.drift,t-back*back*.38);
    mist.dot(v,smoke,(fast?.67:.97)+f*2.57+age*.62,alpha*(1-f)*.38/(1+detail)*clamp(age*7))
   }
   return
  }
  flash(base,e.def,t);
  if(id===5&&t>.36){
   const a=t-.36,n=12+detail*9;
   for(let j=0;j<n;j++){
    const phi=j*2.39996,r=(4+j%5)*a;
    v.set(Math.cos(phi)*r,Math.sin(phi)*r,(j%7-3)*a*.74).applyQuaternion(q).add(p);
    glow.dot(v,j%3?color:white,.28+.37*alpha,alpha);
    tmp.copy(v).lerp(p,.12);glow.dot(tmp,color,.7,.44*alpha)
   }
   glow.dot(p,white,5*clamp(1-a*2),alpha);
   if(a<.17)flash(p,e.def,a);
   return
  }
  const heavy=id===5,tail=heavy?.65:1.46;
  tmp.set(0,0,tail).applyQuaternion(q).add(p);
  glow.dot(tmp,color,heavy?1:2,alpha*.9);glow.dot(tmp,white,heavy?.28:.65,alpha);
  if(!heavy){
   v.set(0,0,tail+1.4).applyQuaternion(q).add(p);
   streak(v,q,color,1.55,.13,alpha);streak(v,q,white,1.14,.06,alpha);
  }
  const n=(id===2?28:10)*(detail+1);
  const length=heavy?t*6:t*(9+44*t);
  const len=Math.min(length,heavy?5:34);
  for(let i=0;i<n;i++){
   const f=i/n,w=(.07+f*.32),z=tail+len*f;
   v.set(Math.sin(i*7.7+t)*w,Math.cos(i*3.7+t)*w,z).applyQuaternion(q).add(p);
   if(id===2)mist.dot(v,smoke,(heavy?.35:1.36)+f*1.62,alpha*(1-f)*.34/(detail+1));
   if(id===2&&f<.17)glow.dot(v,color,.41+f,.32*alpha*(1-f/.17));
   if(id!==2)glow.dot(v,color,.12+f*.31,alpha*(1-f)*.7)
  }
 }
 function finish(){
  glow.finish();mist.finish();beams.visible=beams.count>0;
  if(beams.visible)beams.instanceMatrix.needsUpdate=beams.instanceColor.needsUpdate=true
 }
 return {begin,flash,draw,flares,finish,glow,mist,beams,light,get shake(){return shake}}
}
