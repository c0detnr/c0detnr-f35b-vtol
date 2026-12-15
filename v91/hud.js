'use strict';
// Collimated HUD. The combiner is a tilted slab of glass. The symbology is an image at infinity
// seen through it: every glass fragment looks up the world direction behind it.
const hudUnits=1502,hudPane=[.54,.29],hudAngle=hudUnits*1.022; // canvas units per metre and per radian at 100%
// Readouts follow the image at infinity for small head movements and stop before the glass edge.
const hudSlack=[30,14],hudSettle=(v,m)=>m*Math.tanh(v/m);
function buildHud(readouts){
 const root=group(cabin,0,.004,-1.022);root.rotation.x=-.16;
 const outline=(w,h,cut)=>[[-w,-h],[w,-h],[w,h-cut],[w-cut,h],[cut-w,h],[-w,h-cut]].map(p=>new T.Vector2(...p));
 const [w,h]=hudPane.map(v=>v/2),pane=new T.Shape(outline(w,h,.03)),rim=new T.Shape(outline(w,h,.03));
 rim.holes.push(new T.Path(outline(w-.0016,h-.0016,.0293)));
 // Coating tint with the canopy light caught in two slanted bands.
 const sheen=canvasTex(512,256,(g,x,y)=>{
  g.fillStyle='#3f8f7a1c';g.fillRect(0,0,x,y);
  g.fillStyle=(()=>{const f=g.createLinearGradient(0,0,0,y);f.addColorStop(0,'#bfe6ff20');f.addColorStop(.45,'#bfe6ff00');return f})();g.fillRect(0,0,x,y);
  for(const [a,b,o] of [[86,46,'16'],[152,13,'12'],[392,24,'0e']]){
   g.fillStyle='#e8fbff'+o;g.beginPath();g.moveTo(a+70,0);g.lineTo(a+70+b,0);g.lineTo(a+b-70,y);g.lineTo(a-70,y);g.fill()
  }
 });
 sheen.repeat.set(1/hudPane[0],1/hudPane[1]);
 const coat={transparent:true,depthWrite:false,side:T.DoubleSide,roughness:.16,metalness:.1};
 const glass=mesh(root,new T.ShapeGeometry(pane),new T.MeshStandardMaterial({map:sheen,...coat}));
 const edge=mesh(root,new T.ExtrudeGeometry(rim,{depth:.011,bevelEnabled:false}),new T.MeshStandardMaterial({color:0x9fd8c4,opacity:.5,...coat}),0,0,-.0115);
 glass.renderOrder=7;edge.renderOrder=8;
 const frame=group(root);
 for(const side of [-1,1]){
  const x=side*(w+.002);
  strut(frame,graphite,[x,-.168,.046],[x,-.062,.004],.014,.008);
  bevel(frame,graphite,x-side*.004,-.074,-.004,.018,.046,.024,.005);
  strut(frame,boltColor,[x-side*.004,-.066,.007],[x-side*.004,-.066,.011],.0045);
  strut(frame,boltColor,[x-side*.004,-.084,.007],[x-side*.004,-.084,.011],.0045)
 }
 finish(frame,false);
 // Ladder numerals are baked once: one cell per five degrees.
 const numerals=canvasTex(1024,320,g=>{
  g.font='bold 48px '+mono;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  for(let i=-18;i<=18;i++){
   const x=(i+18)%8*128+64,y=((i+18)>>3)*64+33;
   g.lineWidth=10;g.strokeStyle='#001708dc';g.strokeText(i*5,x,y);g.fillStyle='#87ffad';g.fillText(i*5,x,y)
  }
 });
 const look={
  ink:{value:readouts},numerals:{value:numerals},level:{value:new T.Matrix3()},
  slide:{value:new T.Vector2()},marker:{value:new T.Vector2()},angle:{value:hudAngle},power:{value:1}
 };
 const image=mesh(root,glass.geometry,new T.ShaderMaterial({uniforms:look,transparent:true,depthWrite:false,toneMapped:false,
  vertexShader:`varying vec3 spot;varying vec2 pane;
void main(){spot=(modelMatrix*vec4(position,1.)).xyz;pane=position.xy*${hudUnits}.;gl_Position=projectionMatrix*viewMatrix*vec4(spot,1.);}`,
  fragmentShader:`uniform sampler2D ink,numerals;uniform mat3 level;uniform vec2 slide,marker;uniform float angle,power;
varying vec3 spot;varying vec2 pane;
float bar(vec2 p,vec2 a,vec2 b,float w){vec2 q=max(a-p,p-b);return max(q.x,q.y)-w;}
void main(){
 vec2 q=pane-slide;
 // Four rotated samples keep the fixed text sharp without mipmap blur.
 vec2 uv=q/vec2(768.,410.)+.5,u=dFdx(uv),v=dFdy(uv);vec4 text=vec4(0.);
 for(int i=0;i<4;i++){
  vec2 o=i==0?vec2(.125,.375):i==1?vec2(-.375,.125):i==2?vec2(.375,-.125):vec2(-.125,-.375);
  vec4 t=texture2D(ink,uv+o.x*u+o.y*v);text+=.25*vec4(t.rgb*t.a,t.a);
 }
 if(max(abs(q.x)-384.,abs(q.y)-205.)>0.)text=vec4(0.);
 vec3 sight=spot-cameraPosition,world=normalize(level*sight);
 float height=asin(clamp(world.y,-1.,1.))*angle,px=max(length(vec2(dFdx(height),dFdy(height))),.001);
 float gap=.0872665*angle,step5=floor(height/gap+.5);
 vec2 p=vec2(world.x*angle,height-step5*gap);
 float side=abs(p.x),end=step5==0.?158.:104.,thick=max(step5==0.?1.7:1.1,.62*px);
 float d=bar(vec2(side,p.y),vec2(47.,0.),vec2(end,0.),thick);
 if(step5<0.)d=max(d,mod(side-47.,21.)-12.);
 float window=smoothstep(0.,8.,min(166.-abs(q.x),min(q.y+126.,112.-q.y)));
 // Flight path marker.
 vec2 m=sight.xy/-sight.z*angle-marker;float own=max(1.5,.62*px);
 float f=abs(length(m)-13.)-own;
 f=min(f,bar(vec2(abs(m.x),m.y),vec2(14.,0.),vec2(36.,0.),own));
 f=min(f,bar(m,vec2(0.,14.),vec2(0.,27.),own));
 float core=max(clamp(.5-d/px,0.,1.)*window,clamp(.5-f/px,0.,1.));
 float rim=max(clamp(.5-(d-2.)/px,0.,1.)*window,clamp(.5-(f-2.)/px,0.,1.))*.6;
 vec4 lines=vec4(vec3(.242,1.,.418)*core,max(core,rim));
 vec2 c=vec2(p.x-134.,p.y)/vec2(64.,32.);
 vec2 gx=vec2(dFdx(p.x),dFdx(height))/vec2(512.,160.),gy=vec2(dFdy(p.x),dFdy(height))/vec2(512.,160.);
 if(step5!=0.&&abs(step5)<18.5&&abs(c.x)<.5&&abs(c.y)<.5){
  float i=step5+18.;
  // Explicit gradients: the cell index jumps between neighbouring pixels.
  vec4 t=textureGrad(numerals,vec2((mod(i,8.)+.5+c.x)/8.,1.-(floor(i/8.)+.5-c.y)/5.),gx,gy);
  lines+=vec4(t.rgb*t.a,t.a)*window*(1.-lines.a);
 }
 vec4 image=text+lines*(1.-text.a);
 if(image.a<.004)discard;
 gl_FragColor=vec4(image.rgb/image.a*vec3(1.,1.23,1.),image.a*power);
 #include <colorspace_fragment>
}`}),0,0,.0005);
 image.renderOrder=9;
 const heading=new T.Quaternion(),pose=new T.Quaternion(),matrix=new T.Matrix4(),track=vec();
 function update(){
  const scale=s.hudSize/100,units=hudUnits/scale,eye=head.position;
  root.scale.set(scale,scale,1);root.position.y=.134*(scale-1)-.002;
  look.power.value=s.hudBright*(s.hudAuto?1-.3*weather.dark:1);
  const angle=look.angle.value=hudAngle/scale,slide=look.slide.value.set(hudSettle(eye.x*units,hudSlack[0]),hudSettle(eye.y*units,hudSlack[1]));
  sheen.offset.set(.5-eye.x*1.4,.5-eye.y*1.4);
  pose.copy(s.orientation).premultiply(heading.setFromAxisAngle(axisY,s.heading));
  look.level.value.setFromMatrix4(matrix.makeRotationFromQuaternion(pose));
  // At speed the marker sits on the true flight path. Near the hover it becomes a drift cue.
  track.copy(s.velocity).applyQuaternion(pose.copy(s.orientation).invert());
  const ahead=Math.max(1,-track.z),real=clamp((-track.z-20)/15),cue=hudProfile()==='VTOL'?1.4/scale:0;
  const x=mix(s.drift*8*cue,track.x/ahead*angle,real),y=mix(s.travel*7*cue,track.y/ahead*angle,real);
  // Pin the marker to the readout window instead of letting it leave the glass.
  const left=eye.x*units-slide.x,up=(eye.y-root.position.y)*units-slide.y;
  look.marker.value.set(clamp(x+left,-127,127)-left,clamp(y+up,-122,88)-up)
 }
 return {root,image,update}
}
