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
 const travel=vec(),wind=vec(),speed={value:0},drip={value:new T.Vector2()};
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
 // The curved canopy carries both stationary beads and travelling rivulets.
 // Copy the exterior pass only when wet. Cabin depth masks the instruments.
 const resolution=new T.Vector2(),background={value:null};
 const glass=mesh(bow,bow.children.find(o=>o.material===plexi).geometry,new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  uniforms:{wet:uniforms.wet,dark:uniforms.dark,speed,drip,background,resolution:{value:resolution},clock:uniforms.clock},
  vertexShader:`varying vec3 pane;
   void main(){pane=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 pane;
   uniform float wet,dark,speed,clock;
   uniform vec2 resolution,drip;
   uniform sampler2D background;
   vec3 bead(vec2 p,float motion){
    vec2 id=floor(p);
    vec3 r=fract(vec3(id.xyx)*vec3(.1031,.1030,.0973));
    r+=dot(r,r.yzx+33.33);
    r=fract((r.xxy+r.yxx)*r.zyx);
    vec2 q=fract(p)-.5-(r.xy-.5)*.52;
    q.x+=motion*.037*sin(clock*1.7+r.y*31.);
    q.y*=1.-motion*.25;
    float radius=mix(.052,.171,r.z*r.z)*(1.-speed*.28);
    float d=length(q)/radius;
    float fade=smoothstep(.14,.43,r.x)*smoothstep(.0,.14,wet);
    return vec3(q/radius,1.)*fade*(1.-smoothstep(.78,1.06,d));
   }
   void main(){
    // Arc length across the vault, longitudinal distance down the canopy.
    float across=atan(pane.x,max(.025,pane.y-.065))*.73;
    vec2 uv=vec2(across,pane.z);
    vec3 small=bead(uv*58.,0.);
    vec3 large=bead((uv-drip)*vec2(24.,24./(1.+speed*2.)),1.);
    vec3 drop=large.z>small.z?large:small;
    vec2 grad=vec2(dFdx(drop.z),dFdy(drop.z));
    if(drop.z<.005)discard;
    vec2 normal=normalize(grad+vec2(.00001))*.35+drop.xy;
    vec2 at=gl_FragCoord.xy/resolution;
    vec3 color=texture2D(background,clamp(at+normal*.014,.001,.999)).rgb;
    float rim=length(normal);
    float glint=pow(max(0.,dot(normal,vec2(-.45,.89))),4.);
    color=color*(.79-.36*rim)+vec3(.78,.91,1.)*(glint*.95+.08+rim*.28)*(1.-dark*.45);
    gl_FragColor=vec4(color,drop.z*min(1.,wet*1.62));
   }`
 }));
 glass.renderOrder=2;glass.name='Canopy water';
 glass.onBeforeRender=()=>{
  const {width,height}=renderer.domElement;
  if(resolution.x!==width||resolution.y!==height){
   resolution.set(width,height);background.value?.dispose();
   const tex=background.value=new T.FramebufferTexture(width,height);
   tex.minFilter=tex.magFilter=T.LinearFilter
  }
  renderer.copyFramebufferToTexture(background.value)
 };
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
  glass.visible=rain.visible&&cfg.windshieldDrops&&!s.cam&&!optics.full;
  if(!rain.visible)return;
  wind.set(1.7,-19,2.3).sub(s.velocity);
  travel.addScaledVector(wind,dt);
  wind.multiplyScalar(.019).clampLength(.21,1.4);
  geometry.setDrawRange(0,2*Math.ceil((!flightPerf.fullWeather?470:s.quality===1?990:1550)*weather.wet));
  if(glass.visible){
   speed.value=clamp(s.v/125);
   drip.value.x+=dt*.037*Math.sin(s.bank);
   drip.value.y+=dt*(.49*speed.value-.017*Math.cos(s.bank))
  }
 }
})();
