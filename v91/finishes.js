// V9.1 only. Load after the model, cockpit and weather, before the first render.
(()=>{
 'use strict';
 // Add detail in the original paint atlas coordinates. Keep the world's RNG intact.
 function detail(map,draw,mirror=true){
  const c=map.image.getContext('2d');
  c.save();
  c.setTransform(PX,0,0,PX,map.image.width/2,map.image.height/2);
  const panel=(points,fill)=>{
   c.beginPath();c.moveTo(...points[0]);
   for(const [x,y] of points.slice(1))c.lineTo(x,y);
   c.closePath();
   c.fillStyle=fill;c.fill();
   c.strokeStyle='#cddbe258';c.lineWidth=.041;c.stroke();
   c.strokeStyle='#202d38ab';c.lineWidth=.014;c.stroke();
   for(const [x,y] of points){
    c.fillStyle='#202935b0';c.fillRect(x-.012,y-.012,.024,.024);
   }
  };
  const row=(x,y,u,v)=>{
   const count=Math.ceil(Math.hypot(u-x,v-y)/.104);
   for(let i=0;i<=count;i++){
    const a=mix(x,u,i/count),b=mix(y,v,i/count);
    c.fillStyle='#131e28a6';c.fillRect(a-.009,b-.009,.018,.018);
    c.fillStyle='#d6e5ed80';c.fillRect(a-.009,b+.009,.018,.008);
   }
  };
  for(const sign of mirror?[-1,1]:[1]){
   c.save();draw(c,sign,panel,row);c.restore();
  }
  c.restore();map.needsUpdate=true;
 }
 detail(topMap,(c,sign,panel,row)=>{
  c.scale(sign,1);
  panel([[2.06,.03],[2.82,.55],[2.82,1.61],[2.6,1.82],[2.05,1.82]],'#26324027');
  panel([[3.01,.67],[3.81,1.19],[3.81,2.25],[3.63,2.44],[3.03,2.54]],'#d6e6f015');
  panel([[4.51,1.73],[4.68,1.85],[4.68,2.31],[4.51,2.34]],'#1626381d');
  panel([[.34,2.13],[.59,1.91],[.76,2.05],[.76,3.96],[.33,3.96]],'#28344024');
  panel([[1.02,.75],[1.62,.75],[1.62,1.48],[1.49,1.61],[1.02,1.61]],'#d2e0eb15');
  row(2.03,-.115,5.13,1.91);row(2.21,2.95,4.68,2.35);
  row(.53,-2.06,.53,-1.16);row(.85,1.92,.85,4.1);
  row(.94,-2.68,.94,-.71);
  // Soft streaks trailing the existing vent slots.
  const stain=c.createLinearGradient(0,-.08,0,.71);
  stain.addColorStop(0,'#111e2b59');stain.addColorStop(1,'#111e2b00');
  c.fillStyle=stain;
  for(let i=0;i<32;i++)c.fillRect(1.16+.01*i,-.06,.011,.39+.38*Math.abs(Math.sin(i*9.6)));
  c.fillStyle='#d4dce387';
  for(let i=0;i<3;i++)c.fillRect(2.27+i*.055,2.11,.028,.12);
 });
 detail(sideMap,(c,sign,panel,row)=>{
  panel([[-1.81,.08],[-.52,.08],[-.38,.22],[-.38,.6],[-1.81,.6]],'#16253123');
  row(-4.14,-.23,-4.14,.67);row(-2.96,.66,-.48,.66);
  row(-6.93,-.26,-6.93,.29);
  lining(c,'LIFT HERE',.55,.36,.059);
 },false);
 detail(bellyMap,(c,sign,panel,row)=>{
  c.scale(1,sign);row(-1.88,.95,1.92,.95);row(-4.84,.26,-3.1,.26);
 });
 // Material-local hooks preserve Three's shadows, fog, instancing and sRGB conversion.
 const inputs={finishNoise:uniforms.tex,filmRain:uniforms.wet,filmDark:uniforms.dark,
  filmSky:uniforms.sky,filmHorizon:uniforms.horizon,filmSun:uniforms.sunVector,
  filmTint:uniforms.tint,filmBudget:uniforms.detailBudget,
  panelPower:{get value(){return s.live&&s.avionics&&s.display?s.brightness*clamp(s.boot/2):0}}};
 const common=`
  uniform sampler2D finishNoise;
  uniform float filmRain,filmDark,filmBudget,panelPower;
  uniform vec3 filmSky,filmHorizon,filmSun,filmTint;
  vec3 skyReflection(vec3 r){
   vec3 env=mix(filmHorizon,filmSky,1.-exp(-3.6*max(r.y,0.)));
   env*=mix(.24,1.,smoothstep(-.18,.02,r.y));
   return env*env;
  }
  // Fitted ACES curve blended with the linear response to retain shadow detail.
  vec3 filmResponse(vec3 c){
   vec3 x=max(c,vec3(0.))*.91;
   vec3 mapped=x*(2.51*x+.03)/(x*(2.43*x+.59)+.14);
   return mix(c,mapped,.38);
  }
 `;
 function finishMaterial(m,key,surface='',light=''){
  const previous=m.onBeforeCompile,base=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>base+'-v91-'+key;
  m.onBeforeCompile=function(shader,r){
   previous.call(this,shader,r);
   Object.assign(shader.uniforms,inputs);
   shader.fragmentShader=common+shader.fragmentShader
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+surface)
    .replace('#include <opaque_fragment>',light+'\n#include <opaque_fragment>');
  };
 }
 const grade=`outgoingLight=filmResponse(outgoingLight);`;
 // A surface gradient turns the seam ink into shallow grooves without a second
 // set of 2K textures. UV derivatives naturally fade detail through mip levels.
 const skin=`
  float inkLevel=diffuseColor.g;
  float groove=1.-smoothstep(.065,.163,inkLevel);
  float tape=smoothstep(.178,.257,inkLevel);
  float fine=0.;
  if(filmBudget<3.){
   vec2 size=vec2(textureSize(map,0));
   vec2 grain=texture2D(finishNoise,vMapUv*size/398.).rg-.5;
   fine=grain.r;
   diffuseColor.rgb*=1.+.09*fine+.055*grain.g;
   float height=.0016*tape-.0037*groove+.00042*fine;
   vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
   vec3 a=cross(dy,normal),b=cross(normal,dx);
   float det=dot(dx,a);
   vec3 grad=(a*dFdx(height)+b*dFdy(height))*sign(det)/max(1.e-9,abs(det));
   normal=normalize(normal-clamp(grad,vec3(-.34),vec3(.34)));
  }
  roughnessFactor=clamp(.51+.24*groove-.14*tape+.088*fine-.13*filmRain,.23,.91);
  metalnessFactor=.26+.12*tape-.14*groove;
  diffuseColor.rgb*=1.-.24*groove-.065*filmRain;
 `;
 const sheen=`
  vec3 eyeDir=normalize(vViewPosition);
  float rim=pow(1.-clamp(dot(eyeDir,normal),0.,1.),3.);
  vec3 bounce=inverseTransformDirection(reflect(-eyeDir,normal),viewMatrix);
  outgoingLight+=skyReflection(bounce)*(.012+rim*(.087+.075*filmRain));
 `+grade;
 for(const m of [paint,sidePaint,bellyPaint])finishMaterial(m,'paint',skin,sheen);
 plain.roughness=.51;plain.metalness=.26;
 finishMaterial(plain,'plain','',sheen);
 for(const m of [burnished,titanium,chrome])finishMaterial(m,'alloy','',grade);
 // Reflections follow the weather and the observer, including when the canopy opens.
 varnish.color.setHex(0x543d26);varnish.metalness=.36;varnish.roughness=.14;
 finishMaterial(varnish,'canopy','',`
  vec3 eyeDir=normalize(vViewPosition);
  vec3 r=inverseTransformDirection(reflect(-eyeDir,normal),viewMatrix);
  float rim=pow(1.-clamp(dot(eyeDir,normal),0.,1.),3.);
  float highlight=pow(clamp(dot(r,filmSun),0.,1.),180.);
  vec3 coat=mix(vec3(1.,.72,.39),vec3(.51,.8,1.),rim);
  outgoingLight=outgoingLight*.53+skyReflection(r)*coat*(.53+.54*rim)
   +filmTint*highlight*1.5*(1.-filmDark)*(1.-filmRain);
  diffuseColor.a=.42+.43*rim;
 `+grade);
 // The non-skid map already has a physical UV scale. Pool water in broad patches.
 ford.root.traverse(o=>{
  const m=o.material;
  if(!m?.bumpMap||!m.map)return;
  m.bumpScale=.23;
  finishMaterial(m,'deck',`
   float pool=filmRain;
   if(filmRain>.001&&filmBudget<3.){
    vec2 metres=vMapUv*vec2(84.,336.);
    float patches=texture2D(finishNoise,metres/980.).r*.72+
                  texture2D(finishNoise,metres/231.).g*.28;
    pool*=smoothstep(.21,.69,patches);
   }
   roughnessFactor=mix(.84,.21,pool);
   diffuseColor.rgb*=1.-.28*filmRain-.21*pool;
   normal=normalize(mix(normal,nonPerturbedNormal,.86*pool));
  `,`
   vec3 eyeDir=normalize(vViewPosition);
   vec3 r=inverseTransformDirection(reflect(-eyeDir,normal),viewMatrix);
   float rim=pow(1.-clamp(dot(eyeDir,normal),0.,1.),4.);
   outgoingLight+=skyReflection(r)*pool*(.026+.38*rim);
  `+grade);
 });
 // Cockpit geometry is in pilot space. Anchor the grain there as the pilot looks around.
 for(const m of [vx35.materials.Graphite,vx35.materials.Alloy]){
  finishMaterial(m,'panel',`
   if(filmBudget<3.){
    vec3 p=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
    vec2 grit=texture2D(finishNoise,(p.xy+vec2(.54,.81)*p.z)*2.4).rg-.5;
    diffuseColor.rgb*=1.+.31*grit.r;
    roughnessFactor=clamp(roughnessFactor+.24*grit.g,.29,.95);
   }
  `,`
   float edgeLight=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
   outgoingLight+=vec3(.018,.031,.046)*edgeLight*(1.-.75*filmDark);
   // Recessed panels sit in shade under the upper cowl.
   vec3 point=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
   float lip=exp(-22.*abs(point.y+.244))*smoothstep(.4,.6,-point.z);
   outgoingLight*=1.-.44*lip;
   // Soft bounce around the MFD bezel falls off with distance from the display.
   vec3 local=point;
   vec3 gap=max(abs(local-vec3(0.,-.44,-.77))-vec3(.38,.14,.03),0.);
   float spill=panelPower*(.26+.74*filmDark)*exp(-12.*length(gap));
   outgoingLight+=vec3(.004,.024,.036)*spill;
  `);
 }
 finishMaterial(plexi,'innerGlass','',`
  float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
  diffuseColor.a=.029+.11*rim;
  outgoingLight+=filmHorizon*filmHorizon*.18*rim;
 `);
 // Leave text, HUD and the MFD's brightness control out of the film curve.
 finishMaterial(screenMaterial,'display','',`
  vec2 uv=vMapUv+viewMatrix[2].xy*.13;
  vec2 distEdge=min(vMapUv,1.-vMapUv)*vec2(2.72,1.);
  outgoingLight*=mix(.66,1.,smoothstep(.0,.022,min(distEdge.x,distEdge.y)));
  float glint=smoothstep(.48,1.25,uv.y+.35*uv.x);
  outgoingLight+=vec3(.016,.028,.039)*glint*glint*(1.-.94*filmDark);
 `);

 // Exterior HIGH pass. Only draw depth for the aircraft and flight deck, reusing
 // their geometry and current world transforms. Never post-process a cockpit or feed.
 function exteriorPass(){
  const depthScene=new T.Scene(),pairs=[];
  const depthOnly=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false});
  function track(o){
   const proxy=new T.Mesh(o.geometry,depthOnly);
   proxy.matrixAutoUpdate=false;
   depthScene.add(proxy);pairs.push([o,proxy]);
  }
  aircraft.traverse(o=>{
   if(!o.isMesh||o.material.transparent)return;
   // Skip trim, small fittings and wheel hubs in this half-resolution pass.
   const name=o.parent.name;
   if([paint,sidePaint,plain].includes(o.material)||name==='Nozzle'&&o.material===burnished
      ||name.startsWith('Tyre')&&o.material.color.getHex()===0x181b1d)track(o);
  });
  ford.root.traverse(o=>{if(o.material?.bumpMap&&o.material.map)track(o)});
  const depth=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),format:T.RedFormat});
  const glowMap=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
  const params={
   frameMap:{value:null},zMap:{value:depth.depthTexture},bloomMap:{value:glowMap.texture},
   clipRange:{value:new T.Vector2()},pixel:{value:new T.Vector2()}
  };
  const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const screen=new T.PlaneGeometry(2,2);
  function pass(code){
   const quad=new T.Mesh(screen,new T.ShaderMaterial({
    uniforms:params,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 st;
     void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 st;
     uniform sampler2D frameMap,zMap,bloomMap;
     uniform vec2 pixel,clipRange;
     ${code}`
   }));
   quad.frustumCulled=false;
   return quad;
  }
  const bright=pass(`
   vec3 highlight(vec2 off){
    vec3 c=texture2D(frameMap,st+pixel*off).rgb;
    return c*smoothstep(.78,1.,dot(c,vec3(.27,.62,.11)));
   }
   void main(){
    vec3 light=highlight(vec2(-1.,-1.))+highlight(vec2(1.,-1.))
              +highlight(vec2(-1.,1.))+highlight(vec2(1.,1.));
    gl_FragColor=vec4(.25*light,1.);
   }`);
  const composite=pass(`
   float distanceAt(vec2 uv){
    float z=texture2D(zMap,uv).x;
    return clipRange.x*clipRange.y/mix(clipRange.y,clipRange.x,z);
   }
   // Opposite sample pairs cancel the gradient on flat, tilted surfaces.
   float occlusion(vec2 off,float z){
    vec2 pair=z-vec2(distanceAt(st+off),distanceAt(st-off));
    vec2 weight=1.-smoothstep(vec2(.12),vec2(.68),abs(pair));
    float bend=dot(clamp(pair,vec2(-.18),vec2(.18)),weight);
    return smoothstep(.018,.18,bend);
   }
   void main(){
    vec3 c=texture2D(frameMap,st).rgb;
    float z=distanceAt(st);
    if(z<55.){
     vec2 r=pixel*clamp(.09/(pixel.y*z),3.,12.);
     float ao=occlusion(vec2(r.x,0.),z)+occlusion(vec2(0.,r.y),z)
       +occlusion(.65*r,z)+occlusion(vec2(-.65,.65)*r,z);
     c*=1.-ao*.058*(1.-smoothstep(32.,55.,z));
    }
    vec2 p=pixel*5.;
    vec3 halo=texture2D(bloomMap,st).rgb*2.;
    halo+=texture2D(bloomMap,st+p).rgb+texture2D(bloomMap,st-p).rgb;
    p.x=-p.x;
    halo+=texture2D(bloomMap,st+p).rgb+texture2D(bloomMap,st-p).rgb;
    c+=halo*.035*(1.-c);
    vec2 lens=st-.5;
    c=(c-.42)*1.033+.42;
    c*=1.-.095*dot(lens,lens);
    gl_FragColor=vec4(c,1.);
   }`);
  return ()=>{
   const {width:w,height:h}=renderer.domElement;
   if(!w||!h)return;
   const old=params.frameMap.value;
   if(!old||old.image.width!==w||old.image.height!==h){
    old?.dispose();
    const frame=params.frameMap.value=new T.FramebufferTexture(w,h);
    frame.minFilter=frame.magFilter=T.LinearFilter;
    params.pixel.value.set(1/w,1/h);
    depth.setSize(Math.ceil(w/2),Math.ceil(h/2));
    glowMap.setSize(Math.ceil(w/4),Math.ceil(h/4));
   }
   params.clipRange.value.set(camera.near,camera.far);
   for(const [source,proxy] of pairs){
    proxy.visible=true;
    for(let p=source;p;p=p.parent)if(!p.visible){proxy.visible=false;break}
    proxy.matrix.copy(source.matrixWorld);
    proxy.matrixWorldNeedsUpdate=true;
   }
   renderer.copyFramebufferToTexture(params.frameMap.value);
   try{
    renderer.setRenderTarget(depth);renderer.clearDepth();renderer.render(depthScene,camera);
    renderer.setRenderTarget(glowMap);renderer.render(bright,ortho);
   }finally{renderer.setRenderTarget(null)}
   renderer.render(composite,ortho);
  };
 }
 const after=scene.onAfterRender;
 let post;
 scene.onAfterRender=function(r,world,cam,...rest){
  after.call(this,r,world,cam,...rest);
  if(cam!==camera||r.getRenderTarget()||!s.cam||s.quality!==2||flightPerf.shaderBudget>0)return;
  post??=exteriorPass();
  post();
 };
})();
