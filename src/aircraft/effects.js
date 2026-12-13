'use strict';
// Animation only. The nozzle transform already follows the aircraft.
let burn=0;
const updateEffects=(()=>{
 const jet=group(nozzle,0,0,1.61*(nozzle.userData.fxScale||1));jet.scale.setScalar(nozzle.userData.fxScale||1);
 const shells=new T.CylinderGeometry(1,1,1,24,24,true);
 shells.rotateX(PI/2);shells.translate(0,0,.5);
 const amount={value:0};
 const layers=[];
 for(let i=0;i<3;i++){
  const material=new T.ShaderMaterial({
   uniforms:{clock:uniforms.clock,dark:uniforms.dark,amount,layer:{value:i}},
   transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
   vertexShader:`uniform float clock,amount,layer;varying vec2 st;
    void main(){
     st=uv;
     float z=clamp(position.z,0.,1.);
     float wave=cos(z*24.+z*z*6.+.3*sin(clock*13.));
     float wobble=sin(uv.x*31.41593+z*24.-clock*23.);
     float shape=1.-smoothstep(.18,1.06,z);
     float r=(.26+layer*.204)*shape*(1.+(.22-.073*layer)*wave+.066*wobble*z);
     vec2 p=position.xy*r+z*z*vec2(.074*sin(clock*17.+z*12.),.093*cos(clock*21.+z*8.));
     float reach=z*(2.1+3.6*amount+layer*.46)*(1.+.033*sin(clock*29.)+.02*wobble);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,reach,1.);
    }`,
   fragmentShader:`uniform float clock,layer,dark,amount;varying vec2 st;
    void main(){
     float z=st.y;
     float cells=pow(.5-.5*cos(z*24.+z*z*6.+.3*sin(clock*13.)),3.);
     float grain=.85+.10*sin(st.x*62.83185+z*15.-clock*25.)+.05*cos(z*68.-clock*45.);
     vec3 col=layer<.5?vec3(.44,.81,1.):layer<1.5?vec3(.08,.28,1.):vec3(.49,.12,1.);
     col=mix(col,vec3(.75,.95,1.),cells*(.93-.44*layer));
     col=mix(col,vec3(.52,.11,1.),z*.64);
     float fade=(1.-smoothstep(.12,1.,z))*grain*(.58+.5*cells);
     gl_FragColor=vec4(col,fade*amount*(.81-.268*layer)*(1.+.36*dark));
    }`
  });
  const m=mesh(jet,shells,material);m.frustumCulled=false;m.renderOrder=9;layers.push(m)
 }
 const flare=flat(jet,new T.MeshBasicMaterial({map:canvasTex(64,64,c=>{
  const g=c.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'#ffffff');g.addColorStop(.54,'#8acaff');g.addColorStop(1,'#6027ff00');
  c.fillStyle=g;c.fillRect(0,0,64,64)
 }),blending:T.AdditiveBlending,transparent:true,depthWrite:false}),0,0,.18,1.6,1.6);
 flare.renderOrder=10;
 const spill=flat(scene,new T.MeshBasicMaterial({map:flare.material.map,color:0x896cff,
  transparent:true,depthWrite:false,blending:T.AdditiveBlending}),0,0,0,4,8);
 spill.rotation.order='YXZ';spill.rotation.x=-PI/2;spill.visible=false;
 const pool=vec();
 jet.visible=false;

 // Each pair is a short streak in a wrapping volume centred on the active camera.
 const seeds=[],ends=[];
 for(let i=0;i<1550;i++){
  const x=rand()*26,y=rand()*26,z=rand()*26;
  seeds.push(x,y,z,x,y,z);ends.push(0,1)
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(seeds,3));
 geometry.setAttribute('tail',new T.Float32BufferAttribute(ends,1));
 const travel=vec(),wind=vec(),speed={value:0},aspect={value:1},drip={value:0};
 const rain=new T.LineSegments(geometry,new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{travel:{value:travel},wind:{value:wind},wet:uniforms.wet,tint:uniforms.horizon},
  vertexShader:`attribute float tail;uniform vec3 travel,wind;varying float a;
   void main(){
    vec3 p=mod(position+travel,26.)-13.;
    a=(1.-smoothstep(8.,13.,length(p)))*(.26+.74*tail);
    gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p+wind*tail,1.);
   }`,
  fragmentShader:`uniform float wet;uniform vec3 tint;varying float a;
   void main(){gl_FragColor=vec4(mix(tint,vec3(.77,.88,1.),.62),a*(.15+.42*wet));}`
 }));
 scene.add(rain);rain.frustumCulled=false;rain.renderOrder=12;
 // Render behind the cockpit pass, so droplets never cover the instruments.
 const glass=flat(scene,new T.ShaderMaterial({
  transparent:true,depthTest:false,depthWrite:false,
  uniforms:{wet:uniforms.wet,dark:uniforms.dark,speed,aspect,drip},
  vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`uniform float wet,dark,speed,aspect,drip;varying vec2 st;
   void main(){
    vec2 p=(st-.5)*vec2(aspect,1.);
    p.x/=1.+speed*.28*p.y;
    p.y+=drip;
    vec2 cell=floor(p*27.);
    float seed=fract(sin(dot(cell,vec2(21.75,73.12)))*4375.13);
    vec2 q=fract(p*27.)-.5;
    q.x+=(seed-.5)*.68;
    q.y-=.23*sin(drip*7.+seed*41.);
    float r=.065+.105*seed;
    float d=length(q*vec2(1.,.88-speed*.46))/r;
    float bead=1.-smoothstep(.69,1.04,d);
    float rim=smoothstep(.52,.9,d)*bead;
    float tail=(1.-smoothstep(.012,.032,abs(q.x)))*smoothstep(.0,.12,q.y)*(1.-smoothstep(.21,.46,q.y));
    float a=(bead*.26+rim*.71+tail*.22)*smoothstep(.13,.55,seed)*smoothstep(.0,.37,st.y);
    vec3 color=mix(vec3(.05,.11,.18),vec3(.88,.95,1.),smoothstep(-.04,.03,q.y));
    gl_FragColor=vec4(color*(1.-dark*.42),a*min(1.,wet*1.65));
   }`
 }),0,0,0,2,2);
 glass.frustumCulled=false;glass.renderOrder=13;
 glass.visible=rain.visible=false;
 return function update(dt){
  const power=smooth(clamp((s.power-.86)/.14))*smooth(clamp((s.thrust-.70)/.26));
  burn=cfg.afterburnerEffects&&s.engine?mix(burn,power,1-Math.exp(-dt*8)):0;
  jet.visible=s.cam&&burn>.005;
  spill.visible=false;
  if(jet.visible){
   amount.value=burn;layers[2].visible=s.quality>0;flare.material.opacity=burn*(.93+.07*Math.cos(s.time*42));
   glow.color.setHex(0x90cfff);glow.opacity=Math.max(glow.opacity,burn)
   if(s.quality&&weather.dark>.03&&s.y-s.floor<7){
    pool.set(0,0,3.5*jet.scale.x).applyQuaternion(nozzle.quaternion).add(nozzle.position).applyQuaternion(s.orientation).add(aircraft.position);
    if(surface(pool.x,pool.z)>=0){
     spill.visible=true;spill.position.set(pool.x,deck+.065,pool.z);spill.rotation.y=-s.heading;
     spill.material.opacity=.56*weather.dark*flare.material.opacity*clamp(1-(s.y-deck)/7)
    }
   }
  }else glow.color.setHex(0xff9948);
  rain.visible=weather.wet>0;
  glass.visible=rain.visible&&cfg.windshieldDrops&&!s.cam&&s.canopy<.15;
  if(!rain.visible)return;
  wind.set(1.7,-19,2.3).sub(s.velocity);
  travel.addScaledVector(wind,dt);
  wind.multiplyScalar(.019).clampLength(.21,1.4);
  geometry.setDrawRange(0,2*Math.ceil((s.quality===0?470:s.quality===1?990:1550)*weather.wet));
  if(glass.visible){
   aspect.value=camera.aspect;speed.value=clamp(s.v/125);drip.value+=dt*(.025-.24*speed.value)
  }
 }
})();
