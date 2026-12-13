'use strict';
const weather=(()=>{
 // Shader palette values are in display space, Three.js lights use linear RGB.
 const rgb=hex=>new T.Color(hex).convertLinearToSRGB();
 function preset(hour,sky,horizon,cloud,sea,light,ambient,direction,power,fill,night){
  return {hour,sky:rgb(sky),horizon:rgb(horizon),cloud:rgb(cloud),sea:rgb(sea),
   light:new T.Color(light),ambient:new T.Color(ambient),direction:vec(...direction).normalize(),power,fill,night}
 }
 const day=preset(12,0x1b65ae,0xc6dfef,0xfffef9,0x135674,0xffefdc,0xe3f2ff,[-.74,.68,-.48],2.7,1.26,0);
 const sunset=preset(18,0x4d568f,0xffa355,0xffbf85,0x493d58,0xffa358,0xe5b9ad,[-.42,.088,-1],2.65,1.02,.08);
 const pink=preset(6,0x7561b9,0xffb3cc,0xffc9e2,0x554380,0xffb5cb,0xf4c3ff,[.61,.15,-1],1.96,1.12,.16);
 const night=preset(0,0x040c24,0x354973,0x35446c,0x081831,0x91bcff,0x779bde,[.18,.5,-1],.94,.72,1);
 const stops=[[0,night],[4,night],[6,pink],[10,day],[14,day],[18,sunset],[21,night],[24,night]];
 const modes={DAY:day,SUNSET:sunset,PINK:pink,NIGHT:night};
 let hour=cfg.startHour,mode=cfg.autoTimeCycle?'AUTO':'HOLD',rain=cfg.rainEnabled,wet=0;
 const hemi=scene.children.find(o=>o.isHemisphereLight),inside=cabin.children.find(o=>o.isHemisphereLight);
 const water=uniforms,lightTint=new T.Color(),storm=rgb(0x8697aa);
 for(const k of ['sky','horizon','cloud','sea'])water[k]={value:day[k].clone()};
 water.sunVector={value:sunDir};water.tint={value:lightTint};water.dark={value:0};water.wet={value:0};
 const lights=[],colors=[];
 for(const [x,z] of ships){
  for(const side of [-1,1])for(let i=-108;i<=108;i+=9){
   lights.push(x+side*13.5,deck+.16,z+i);
   colors.push(...(i===108?[.1,1,.56]:i===-108?[1,.15,.07]:[.54,.8,1]))
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(lights,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const runway=new T.Points(geometry,new T.PointsMaterial({size:2.55,sizeAttenuation:false,vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
 scene.add(runway);
 function command(k){
  if(k==='RAIN')rain=!rain;
  else if(k==='AUTO'||modes[k])mode=k
 }
 function tick(dt){
  if(mode==='AUTO')hour=(hour+dt*24/cfg.dayDurationSeconds)%24;
  let i=1;while(stops[i][0]<hour)i++;
  const a=modes[mode]||stops[i-1][1],b=modes[mode]||stops[i][1];
  const u=(hour-stops[i-1][0])/(stops[i][0]-stops[i-1][0]),f=u*u*(3-2*u);
  const dark=water.dark.value=mix(a.night,b.night,f);
  wet=mix(wet,rain?cfg.rainIntensity:0,1-Math.exp(-dt*3.8));
  if(!rain&&wet<.001)wet=0;
  water.wet.value=wet;
  water.horizon.value.copy(a.horizon).lerp(b.horizon,f).lerp(storm,wet*.48);
  water.sky.value.copy(a.sky).lerp(b.sky,f).lerp(storm,wet*.38);
  water.cloud.value.copy(a.cloud).lerp(b.cloud,f).multiplyScalar(1-wet*.34);
  water.sea.value.copy(a.sea).lerp(b.sea,f);
  sunDir.copy(a.direction).lerp(b.direction,f).normalize();
  sun.color.copy(a.light).lerp(b.light,f);lightTint.copy(sun.color).convertLinearToSRGB();
  sun.intensity=mix(a.power,b.power,f)*(1-wet*.57);
  hemi.color.copy(a.ambient).lerp(b.ambient,f);hemi.intensity=mix(a.fill,b.fill,f);
  scene.fog.color.copy(water.horizon.value).convertSRGBToLinear();scene.fog.density=.00025+wet*.00055;
  scene.environmentIntensity=.36-.28*dark;
  inside.color.copy(hemi.color);inside.intensity=hemi.intensity;
  cabinSun.color.copy(sun.color);cabinSun.intensity=sun.intensity*.85;cabin.environmentIntensity=.31-.22*dark;
  runway.visible=dark>.04;runway.material.opacity=dark
 }
 function draw(){
  const h=modes[mode]?.hour??hour,m=Math.floor(h*60);
  const clock=String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  digits('WX   /   ATMOSPHERE',26,84,21,cyan,'left');digits(clock,481,84,23,mint,'right');
  for(const [i,k] of Object.keys(modes).entries()){
   const x=25+(i%2)*236,y=113+Math.floor(i/2)*113,p=modes[k];
   box2(x,y,226,101,grad(y,101,'#'+p.sky.getHexString(T.LinearSRGBColorSpace),'#'+p.horizon.getHexString(T.LinearSRGBColorSpace)),4,mode===k?mint:panelLine,3);
   circle(x+166,y+37,10,k==='NIGHT'?'#c4e4ff':'#fff7dc');
   box2(x+3,y+62,220,36,'#06101dcf');digits(k,x+113,y+80,21,mode===k?mint:white);
   zone('wx:'+k,k,x,y,226,101)
  }
  touch('wx:AUTO','AUTO',25,350,226,63,mode==='AUTO');
  touch('wx:RAIN',rain?'RAIN ON':'RAIN OFF',261,350,226,63,rain);
  digits(mode==='AUTO'?'AUTO  /  '+cfg.dayDurationSeconds+' SEC PER DAY':'TIME HELD  /  '+mode,256,450,20,gray);
  digits('PRECIPITATION    '+pct(wet),256,485,17,cyan)
 }
 tick(0);
 return {tick,draw,command,get hour(){return hour},get wet(){return wet},get dark(){return water.dark.value}}
})();
