'use strict';
// V6 atmospheric effects. Trail history uses absolute doubles, GPU positions stay aircraft-relative.
const vapour=(()=>{
 const N=26,axis=vec(),toEye=vec(),edge=vec(),tip=vec(),normal=vec();
 const ribbon=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  uniforms:{time:uniforms.clock,dark:uniforms.dark},
  vertexShader:`attribute float density; varying float mist; varying vec2 st;
   void main(){mist=density;st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float time,dark; varying float mist; varying vec2 st;
   void main(){
    float wobble=.13*st.y*sin(28.*st.y-time*8.);
    float d=abs(st.x*2.-1.+wobble);
    float opacity=mist*(.47*exp(-19.*d*d)+.29*(1.-smoothstep(.1,.95,d)));
    gl_FragColor=vec4(vec3(.85,.94,1.)*(1.-.58*dark),opacity);
   }`
 });
 function makeTrail(sign){
  const geo=new T.BufferGeometry(),indices=[];
  for(let i=0;i<N-1;i++){let j=i*2;indices.push(j,j+1,j+2,j+2,j+1,j+3)}
  geo.setIndex(indices);
  const attr=(k,n)=>{
   const a=new T.BufferAttribute(new Float32Array(N*2*n),n).setUsage(T.DynamicDrawUsage);
   geo.setAttribute(k,a);return a
  };
  const pos=attr('position',3),uv=attr('uv',2),density=attr('density',1);
  const strip=add(scene,new T.Mesh(geo,ribbon));strip.frustumCulled=false;strip.visible=false;
  const path=Array.from({length:N},()=>({p:vec(),t:-1,d:0}));
  let last=-1;
  return function tick(strength,reset){
   const now=s.time,origin=aircraft.position;
   if(reset){for(const e of path)e.t=-1;last=-1}
   if(!(strength>0)&&!strip.visible)return;
   tip.set(sign*5.338,.07,1.94).applyQuaternion(s.orientation).add(origin);
   if(last<0||now-last>=.014){
    const old=path.pop();path.unshift(old);last=now
   }
   const front=path[0];front.p.copy(tip);front.d=strength;front.t=now;
   strip.position.copy(origin);
   let length=0,peak=0;
   for(let i=0;i<N;i++){
    const e=path[i],age=(now-e.t)/.32;
    if(e.t<0||age>=1)break;
    axis.subVectors(e.p,i?path[i-1].p:origin);
    if(i===0)axis.set(0,0,1).applyQuaternion(s.orientation);
    edge.crossVectors(axis,toEye.subVectors(camera.position,e.p)).normalize();
    if(i&&edge.dot(normal)<0)edge.negate();
    normal.copy(edge);
    const width=.105+.52*age,alpha=e.d*(1-age)**2;
    for(let j=0;j<2;j++){
     const k=2*i+j,offset=(j?1:-1)*width;
     pos.setXYZ(k,e.p.x-origin.x+edge.x*offset,e.p.y-origin.y+edge.y*offset-age*age*.68,e.p.z-origin.z+edge.z*offset);
     uv.setXY(k,j,age);density.setX(k,alpha)
    }
    length++;peak=Math.max(peak,alpha)
   }
   strip.visible=peak>.006;
   geo.setDrawRange(0,Math.max(0,length-1)*6);
   if(strip.visible)pos.needsUpdate=uv.needsUpdate=density.needsUpdate=true;
  }
 }
 const leftTrail=makeTrail(-1),rightTrail=makeTrail(1);
 const coneShape=new T.CylinderGeometry(.35,1,1,56,12,true);
 coneShape.rotateX(-PI/2);coneShape.translate(0,0,.5);
 const veil=new T.ShaderMaterial({
  transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
  uniforms:{strength:{value:0},time:uniforms.clock,dark:uniforms.dark},
  vertexShader:`varying vec2 st;varying float rim;
   void main(){st=uv;vec4 v=modelViewMatrix*vec4(position,1.);
    rim=1.-abs(dot(normalize(normalMatrix*normal),normalize(v.xyz)));
    gl_Position=projectionMatrix*v;}`,
  fragmentShader:`varying vec2 st;varying float rim;uniform float strength,time,dark;
   void main(){
    float a=st.x*6.283185;
    float wave=.04*sin(a*9.+time*13.)+.023*cos(a*21.-time*19.);
    float u=st.y+wave;
    float band=smoothstep(.03,.26,u)*(1.-smoothstep(.31,.94,u));
    float f=band*(.35+.48*rim+.1*sin(a*37.+st.y*5.));
    gl_FragColor=vec4(vec3(.89,.95,1.)*(1.-.53*dark),strength*f);
   }`
 });
 const cone=add(aircraft,new T.Mesh(coneShape,veil));cone.visible=false;
 let previous=null,stamp=-1;
 function update(){
  const reset=s!==previous||s.time<stamp||s.time-stamp>.16;stamp=s.time;previous=s;
  const pressure=smooth(clamp((s.v-72)/115));
  const strength=s.ground?0:pressure*clamp(.19+weather.wet*.42+Math.abs(s.load-1)*.27+Math.abs(s.alpha)*1.6);
  leftTrail(strength,reset);rightTrail(strength,reset);
  const phase=(s.time-s.sonicAt)/.85;
  cone.visible=s.cam&&phase>=0&&phase<1;
  if(cone.visible){
   const radius=4.7+3.1*phase;
   cone.position.set(0,0,-3.1+4*phase);cone.scale.set(radius,radius,6.7+1.8*phase);
   veil.uniforms.strength.value=.81*Math.sin(PI*Math.sqrt(phase))
  }
 }
 return {update,cone}
})();
