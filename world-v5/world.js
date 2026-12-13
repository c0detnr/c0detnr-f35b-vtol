'use strict';
const worldAtlasV5=(()=>{
  const params=new URLSearchParams(location.search);
  const seedValue=params.has('seed')?Number(params.get('seed'))|0:3517;
  const g=makeGeography(seedValue);
  const root=group(scene), patches=new Map();
  const dims={cloudOrigin:{value:new T.Vector2()},origin:{value:new T.Vector2()},reach:{value:40000},haze:{value:0},offset:{value:new T.Vector2()}};
  const shadows=document.createElement('canvas');
  shadows.width=shadows.height=768;
  const shadowMap=new T.CanvasTexture(shadows);
  shadowMap.flipY=false;
  const palette={...uniforms,...dims,buildings:{value:shadowMap},district:{value:new T.Vector2()}};
  let lastShadow='';
  function shadeCity(s,ox,oz){
    const t=g.nearest(s.x,s.z);
    palette.district.value.set(t.x-ox,t.z-oz);
    if(Math.hypot(s.x-t.x,s.z-t.z,s.y)>11000||!s.quality)return;
    const sun=uniforms.sunVector.value;
    const dx=-sun.x/Math.max(.34,sun.y),dz=-sun.z/Math.max(.34,sun.y);
    const key=[t.key,Math.round(dx*12),Math.round(dz*12)].join('/');
    if(key===lastShadow)return;
    lastShadow=key;
    const pen=shadows.getContext('2d');
    pen.setTransform(768/4608,0,0,768/4608,384,384);
    pen.fillStyle='#000';pen.fillRect(-2304,-2304,4608,4608);
    pen.fillStyle='#fff';pen.beginPath();
    for(let i=-15;i<=15;i++)for(let j=-12;j<=12;j++){
      const b=g.lot(t,i,j);
      if(!b)continue;
      const w=Math.sign(dx)*b.w*.5,d=Math.sign(dz)*b.d*.5;
      const a=b.x+dx*b.h,z=b.z+dz*b.h;
      pen.moveTo(b.x-w,b.z-d);pen.lineTo(b.x+w,b.z-d);
      pen.lineTo(a+w,z-d);pen.lineTo(a+w,z+d);pen.lineTo(a-w,z+d);
      pen.lineTo(b.x-w,b.z+d);pen.closePath();
    }
    pen.fill();shadowMap.needsUpdate=true;
  }
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:palette,
    vertexShader:`
      attribute vec3 ink, detail;
      varying vec3 pos, base, style;
      void main(){
        style=detail; base=ink;
        pos=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        // Separate markings from underlying pavement even at grazing angles.
        float k=detail.z;
        float lift=k==7.?1.:k==3.||k==13.?2.:k==4.||k==11.||k==12.?3.:k>=8.&&k<=10.?4.:0.;
        gl_Position.z-=lift*0.00000028*gl_Position.w;
      }`,
    fragmentShader:`
      varying vec3 pos, base, style;
      uniform vec3 sunVector, horizon, tint, sea, cloud;
      uniform float dark, reach, wet, haze, clock;
      uniform vec2 offset,district;
      uniform sampler2D buildings, tex;
      float boxMark(vec2 p,vec2 b){return 1.-step(0.,max(abs(p.x)-b.x,abs(p.y)-b.y));}
      void main(){
        vec3 eye=pos-cameraPosition;
        float dist=length(eye);
        vec3 n=normalize(cross(dFdx(eye),dFdy(eye)));
        if(dot(n,eye)>0.)n=-n;
        float k=floor(style.z+.5);
        vec2 p=style.xy;
        vec3 c=base, glow=vec3(0.);
        float d=dist;
        if(k==5.){
          if(pos.y< -18.)discard;
          float slope=1.-abs(n.y);
          vec2 field=mod(p+offset,vec2(256.,128.));
          float rough=texture2D(tex,(p+offset)/2048.).r*.6+texture2D(tex,(p+offset)/256.).g*.4;
          bool snow=base.b>.66;
          if(pos.y<520. && slope<.021 && base.g>.49 && pos.y>14. && !snow && abs(pos.y-12.)>.1){
            vec2 id=floor((p+offset)/vec2(256.,128.));
            float a=fract(dot(mod(id,64.),vec2(.3581,.837)));
            c=mix(c,mix(vec3(.73,.63,.32),vec3(.32,.52,.24),a),.54);
            if(min(field.x,field.y)<3.)c*=.77;
          }
          c*=1.+(rough-.5)*(snow?.07:.26)*(1.-smoothstep(5000.,16000.,d));
          c=mix(c,vec3(.49,.455,.397),smoothstep(snow?.15:.05,snow?.4:.24,slope)*.85);
          c=mix(snow?vec3(.8,.87,.9):vec3(.86,.78,.57),c,smoothstep(2.,10.,pos.y));
          if(abs(pos.y-12.)<.03&&!snow)c=vec3(.49,.56,.4);
        }else if(k==1.||k==6.){
          vec2 win=p/(k==1.?vec2(4.8,3.75):vec2(4.,3.9));
          vec2 tile=fract(win);
          float pane=boxMark(tile-.5,k==1.?vec2(.303,.294):vec2(.47,.385));
          float lod=1.-smoothstep(1400.,5100.,d);
          float r=fract(sin(dot(floor(win),vec2(17.231,63.726))+base.r*120.)*734.87);
          float window=mix(k==1.?.26:.52,pane,lod);
          c=mix(c,k==1.?vec3(.175,.27,.33):mix(vec3(.18,.33,.44),horizon,.36+.18*n.x),window);
          glow=mix(vec3(1.,.56,.17),vec3(1.,.9,.64),r)*window*mix(.26,step(.61,r),lod);
        }else if(k==2.){
          vec2 q=abs(p);
          float h=max(boxMark(q-vec2(7.,0.),vec2(1.65,11.)),boxMark(p,vec2(8.,1.6)));
          c=mix(c,vec3(.98,.83,.28),max(h,1.-step(1.3,abs(length(p)-25.))));
          glow=vec3(.18,.98,.71)*(1.-step(1.,abs(length(p)-28.)));
        }else if(k==3.||k==4.){
          if(k==4.)p=p.yx;
          float line=(1.-step(.22,abs(p.x)))*step(.42,fract(p.y/13.));
          c+=vec3(.6)*line*(1.-smoothstep(500.,1500.,d));
          glow=vec3(1.,.56,.20)*(.22+.65*boxMark(vec2(abs(p.x)-8.,mod(p.y,28.)-14.),vec2(.75,1.)));
        }else if(k==8.){
          vec2 q=abs(p);
          float marks=max(boxMark(q-vec2(35.,0.),vec2(.85,1370.)),(1.-step(.9,q.x))*step(.47,fract(q.y/60.)));
          if(q.y>1280.&&q.y<1340.&&q.x<30.)marks=step(.4,fract(q.x/5.));
          c=mix(c,vec3(.99),marks);
          glow=vec3(.5,.85,1.)*boxMark(vec2(q.x-36.,mod(p.y,22.)-11.),vec2(1.2,2.));
        }else if(k==9.){
          float near=1.-smoothstep(250.,900.,d);
          c*=mix(.9,.72+.4*step(.5,fract(p.x/1.4)),near);
          c+=vec3(.32)*(1.-step(mix(.48,.16,near),abs(abs(abs(p.y)-2.3)-.75)));
        }else if(k==10.){
          // Motorway: median, three lanes each way, shoulders, lamps on the median.
          float q=abs(p.x),fine=1.-smoothstep(900.,2600.,d);
          float marks=max(1.-step(.16,min(abs(q-1.9),abs(q-12.9))),
            (1.-step(.14,min(abs(q-5.5),abs(q-9.2))))*step(.6,fract(p.y/16.)));
          c=mix(c+.035,c+marks*.5,fine);
          c=mix(c,vec3(.52,.53,.5),1.-step(.9,q));
          glow=vec3(1.,.62,.27)*(.2+.42*exp(-.02*pow(mod(p.y,48.)-24.,2.)))+vec3(1.,.8,.5)*boxMark(vec2(p.x,mod(p.y,48.)-24.),vec2(.9,1.2));
        }else if(k==11.){
          c+=.4*(1.-step(.14,abs(p.x)))*step(.5,fract(p.y/12.))*(1.-smoothstep(500.,1500.,d));
          glow=vec3(1.,.56,.2)*.2;
        }else if(k==12.){
          vec2 flow=vec2(p.x*.02,p.y*.006-clock*.05);
          vec2 wave=texture2D(tex,flow*.5).rg+texture2D(tex,flow*1.7+.3).gr-1.;
          vec3 normal=normalize(vec3(wave.x*.22,1.,wave.y*.22)),look=normalize(eye);
          float shine=pow(1.-max(0.,dot(-look,normal)),3.);
          bool ice=base.r>.7;
          if(ice)c*=.9+.16*smoothstep(.46,.54,texture2D(tex,p/700.).r);
          else{
            c=mix(mix(sea,c,.45*(1.-.85*dark))*(1.+wave.x*.35),horizon*.92,.12+.6*shine);
            c+=tint*(1.-.74*dark)*pow(max(0.,dot(reflect(look,normal),sunVector)),90.);
          }
        }else if(k==13.){
          c*=.88+.14*step(.9,abs(p.x));
        }else if(k==14.){
          c=mix(c,vec3(.75,.8,.86),.6*(1.-step(.06,min(fract(p.x/3.5),fract(p.y/3.5))))*(1.-smoothstep(300.,900.,d)));
          c+=horizon*.2;
        }
        float lit=max(0.,dot(n,sunVector));
        vec3 color=c*(vec3(.58,.64,.72)+tint*.58*lit)*(1.-.79*dark)*(1.-.26*wet);
        if(k==12.&&base.r<=.7)color=c;
        vec2 groundUV=(pos.xz-district)/4608.+.5;
        if(pos.y<13. && k>=3. && all(greaterThan(groundUV,vec2(0.))) && all(lessThan(groundUV,vec2(1.)))){
          color*=1.-.42*texture(buildings,groundUV).r*(1.-dark)*(1.-smoothstep(7000.,10700.,dist));
        }
        color+=glow*dark;
        if(k==5.&&pos.y<.45){
          vec3 shoal=mix(sea,vec3(.12,.68,.68)*(1.-.8*dark),smoothstep(-18.,0.,pos.y));
          color=mix(shoal,vec3(.91,.97,.94)*(1.-.8*dark),smoothstep(-1.,.35,pos.y));
        }
        float mist=smoothstep(.015,1.,dist/reach);
        float fog=1.-(1.-mist)*exp(-1.3*dist/reach-haze);
        gl_FragColor=vec4(mix(color,mix(horizon,cloud,min(1.,haze)),fog),1.);
      }`
  });
  // Reuse V3's animated water and weather palette on the much larger sea.
  ocean.scale.setScalar(26);
  sky.scale.setScalar(20);
  camera.far=385000;
  camera.updateProjectionMatrix();
  Object.assign(ocean.material.uniforms,dims);
  ocean.material.fragmentShader='uniform vec2 origin;uniform float reach,haze;\n'+ocean.material.fragmentShader
    .replace('vec2 p=wp.xz;', 'vec2 p=wp.xz+origin;')
    .replace('length(p-plane.xz)','length(wp.xz-plane.xz)')
    .replace('(.00037+wet*.00068)*dist','(2.7*dist/reach+haze)');
  sky.material.fragmentShader='uniform vec2 cloudOrigin;uniform float haze;\n'+sky.material.fragmentShader
    .replace('cameraPosition.xz*.0004','(cameraPosition.xz+cloudOrigin)*.0004')
    .replace('gl_FragColor=vec4(col,1.);','gl_FragColor=vec4(mix(col,cloud,1.-exp(-haze)),1.);');
  const src=window.atlasWorkerSource;
  const workerUrl=src?URL.createObjectURL(new Blob([src],{type:'text/javascript'})):'world-v5/generator.js';
  const worker=new Worker(workerUrl);
  if(src)URL.revokeObjectURL(workerUrl);
  let active=null,wanted=new Map(),lastKey='';
  function pump(){
    if(active)return;
    for(const job of wanted.values()){
      if(patches.get(job.id)?.tag===job.tag)continue;
      active=job;
      worker.postMessage(job);
      return;
    }
  }
  function drop(id){
    const old=patches.get(id);
    if(old){root.remove(old.mesh);old.mesh.geometry.dispose();patches.delete(id)}
  }
  worker.onmessage=({data})=>{
    const job=active;
    active=null;
    if(wanted.get(job.id)?.tag===job.tag){
      const geometry=new T.BufferGeometry(),buffer=new T.InterleavedBuffer(data.data,9);
      for(const [i,key] of ['position','ink','detail'].entries())
        geometry.setAttribute(key,new T.InterleavedBufferAttribute(buffer,3,i*3));
      geometry.setIndex(new T.BufferAttribute(data.index,1));
      drop(job.id);
      const mesh=add(root,new T.Mesh(geometry,material),job.x,0,job.z);
      patches.set(job.id,{mesh,tag:job.tag});
    }
    pump();
  };
  worker.onerror=e=>{
    const error=document.querySelector('#error');
    error.hidden=false;error.textContent='V5 · '+e.message;
  };
  function stream(s){
    const quality=s.quality;
    const snap=a=>Math.round(a/1024)*1024;
    const x=snap(s.x+clamp(s.velocity.x*2,-960,960)),z=snap(s.z+clamp(s.velocity.z*2,-960,960));
    const height=Math.floor(s.y/1000);
    const key=[x,z,height,quality].join('/');
    if(key===lastKey)return;
    lastKey=key;
    const list=[];
    function enqueue(kind,x,z,level,priority,i,j){
      const id=kind==='city'?'city/'+i+'/'+j:kind;
      list.push({kind,x,z,level,priority,quality,i,j,id,seed:seedValue,tag:[x,z,level,quality].join('/')});
    }
    const reach=Math.min(255000,(quality===0?28000:46000)+(height+1)*10000);
    enqueue('terrain',x,z,Math.ceil(Math.log2((reach+4000)/(quality?4096:3072))),-1);
    if(height<3)enqueue('trees',x,z,0,11000);
    if(height<7)enqueue('places',x,z,0,9000);
    const here=g.nearest(x,z);
    for(let j=here.j-2;j<=here.j+2;j++)for(let i=here.i-2;i<=here.i+2;i++){
      const t=g.city(i,j);
      const dist=Math.min(Math.hypot(t.x-x,t.z-z),Math.hypot(t.x-x-12800,t.z-z+11264));
      if(dist>Math.min(83000,reach)+5000)continue;
      const range=Math.max(dist,height*1400);
      enqueue('city',t.x,t.z,range<(quality?6800:4300)?2:range<18500?1:0,dist,i,j);
    }
    wanted=new Map(list.sort((a,b)=>a.priority-b.priority).map(j=>[j.id,j]));
    for(const id of patches.keys())if(!wanted.has(id))drop(id);
    pump();
  }
  // Traffic is local to the nearest district. Each family shares a single draw.
  function fleet(geo,mat,count){
    const mesh=add(root,new T.InstancedMesh(geo,mat,count));
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count=0;
    return mesh;
  }
  const vehicles=fleet(cube,new T.MeshLambertMaterial(),1400);
  const lamps=fleet(cube,new T.MeshBasicMaterial(),900);
  const puffs=fleet(new T.DodecahedronGeometry(1,0),new T.MeshLambertMaterial({
    transparent:true,depthWrite:false,opacity:.42,flatShading:true
  }),480);
  const balloons=fleet(new T.SphereGeometry(1,14,10),new T.MeshLambertMaterial({emissive:0x1c120c}),60);
  const obj=new T.Object3D(),tone=new T.Color();
  function instance(mesh,x,y,z,w,h,d,color,yaw=0,roll=0,pitch=0){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(pitch,yaw,roll,'YXZ');obj.updateMatrix();
    mesh.setMatrixAt(mesh.count,obj.matrix);
    mesh.setColorAt(mesh.count++,tone.set(color));
  }
  function flush(mesh){
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.visible=mesh.count>0;
  }
  const carColors=[0xf3f0d9,0xb7493b,0x435a72,0xf0af42,0xa3a9b2,0x333842];
  function traffic(s){
    const t=g.nearest(s.x,s.z),time=s.time,night=uniforms.dark.value>.22;
    const x=t.x,z=t.z;
    vehicles.count=lamps.count=0;
    const hull=(a,y,b,w,h,d,c,turn=0)=>instance(vehicles,x+a,y,z+b,w,h,d,c,turn);
    const light=(a,y,b,w,h,d,c)=>instance(lamps,x+a,y,z+b,w,h,d,c);
    if(Math.hypot(x-s.x,z-s.z,s.y)<7500){
      const count=s.quality===0?60:142;
      for(let i=0;i<count;i++){
        const north=i%2===0,dir=i%4<2?1:-1;
        const lane=(Math.floor(g.hash(i,t.salt,39)*(north?32:26))-(north?16:13))*128+64+dir*4;
        const length=north?3270:4010;
        const along=dir*((time*(16+i%7)+length*g.hash(t.salt,i,54))%length-length/2);
        const a=north?lane:along,b=north?along:lane;
        hull(a,13.4,b,north?2:4.7,1.65,north?4.7:2,carColors[i%6]);
        if(night)for(const k of [-1,1])light(a+(north?0:dir*k*2.4),13.6,b+(north?dir*k*2.4:0),1,.6,1,k>0?0xffefc5:0xfc4325);
      }
      const train=1760*Math.sin(time*.026);
      for(let k=-4;k<=4;k++){
        hull(train+k*24,15,-1024,23,4.6,5.7,0xe0e1d6);
        hull(train+k*24,15.7,-1024,22,1.6,5.9,0x305670);
      }
      if(night)for(let j=-23;j<=23;j++)for(const sign of [-1,1])
        light(2370+sign*37,13.2,j*59,2,1,2,0xa4e6ff);
    }
    if(t.coast){
      for(let i=0;i<4;i++){
        const a=-1340+i*865,b=3500+1460*(1+Math.sin(time*.006+i*2));
        if(g.height(x+a,z+b)>-6||surface(x+a,z+b)>=0)continue;
        hull(a,4,b,24,9,114,0x283747);
        hull(a,12,b+36,22,14,19,0xe6e2ce);
        for(let k=0;k<4;k++)hull(a,11,b-37+15*k,21,8,13,k%2?0x9d5340:0x376982);
      }
    }
    // Two civil shuttle circuits. Each approach slows onto the runway,
    // rolls out, accelerates and returns over the east side of the city.
    for(let i=0;i<2;i++){
      const phase=(time/260+i*.5)%1;
      let a,b,y,yaw;
      if(phase<.5){
        const u=phase*4-1;
        a=2370;b=2600*u+4000*u**3;
        y=15.5+Math.max(0,Math.abs(b)-660)**1.26*.029;
        yaw=0;
      }else{
        const angle=(phase-.5)*2*PI;
        a=2370+4100*Math.sin(angle)**2;
        b=6600*Math.cos(angle)+3200*Math.sin(2*angle);
        y=15.5+5940**1.26*.029+1420*Math.sin(angle);
        yaw=Math.atan2(4100*Math.sin(2*angle),-6600*Math.sin(angle)+6400*Math.cos(2*angle));
      }
      const part=(dx,dy,dz,w,h,d,c)=>hull(a+dx*Math.cos(yaw)+dz*Math.sin(yaw),y+dy,b+dz*Math.cos(yaw)-dx*Math.sin(yaw),w,h,d,c,yaw);
      part(0,0,0,4,4.2,32,0xf3f4e9);part(0,0,15,3.2,3.5,5,0xc5d4db);
      part(0,0,0,34,1,5,0xe4e6ea);part(0,3,-13,1,8,5,0x216c91);
      part(0,1,-13,12,1,3,0xced3d6);
      for(const k of [-1,1])part(k*7,-1.6,2,2.6,2.6,6,0x436687);
    }
    countryTraffic(s,time,night);leisure(s,time,night);
    flush(vehicles);flush(lamps);flush(balloons);
  }
  // Motorway traffic, trains and moving parts of the places around the aircraft.
  // Positions are functions of time, so nothing is stored.
  function countryTraffic(s,time,night){
    if(s.y>6000)return;
    const reach=s.quality?4600:2800,gap=s.quality?170:300;
    for(const path of g.roads.within(s.x,s.z,reach+7000)){
      let best=Infinity,mid=0;
      for(let k=0;k<path.x.length;k++){
        const d=Math.hypot(path.x[k]-s.x,path.z[k]-s.z);
        if(d<best){best=d;mid=path.s[k]}
      }
      if(best<reach)for(const way of [-1,1]){
        const shift=way*time*31,first=Math.ceil((mid-reach-shift)/gap);
        for(let k=first;k*gap+shift<mid+reach;k++){
          const r=g.hash(k,path.salt,way);
          if(r<.25)continue;
          const along=k*gap+shift+r*90;
          if(along<150||along>path.length-150)continue;
          const p=g.at(path,along),deck=p.y;
          if(Math.hypot(p.x-s.x,p.z-s.z)>reach||!path.cut[p.k])continue;
          // Drive on the right-hand side.
          const lane=way*(3.7+3.7*(k%3<0?k%3+3:k%3)),yaw=Math.atan2(p.dx,p.dz),truck=r>.8;
          const x=p.x-p.dz*lane,z=p.z+p.dx*lane,y=deck+.5;
          const length=truck?13:4.6,tall=truck?3.6:1.5;
          instance(vehicles,x,y+tall/2+.2,z,truck?2.6:2,tall,length,carColors[(k%6+6)%6],yaw);
          if(night&&lamps.count<700)for(const e of [-1,1])
            instance(lamps,x+p.dx*e*length*.52,y+1,z+p.dz*e*length*.52,1.5,.5,.4,e===way?0xffefc5:0xfc4325,yaw);
        }
      }
      if(!path.rail||best>9000)continue;
      for(const way of [-1,1])for(let n=0;n*14000<path.length;n++){
        const head=((way*time*58+n*14000+path.salt)%path.length+path.length)%path.length;
        const freight=(n+path.salt+(way>0?1:0))%3===0,count=freight?16:9,lane=72+way*2.3;
        const front=g.at(path,head);
        if(Math.hypot(front.x-s.x,front.z-s.z)>9000)continue;
        for(let k=0;k<count;k++){
          const along=head-way*k*(freight?17:25);
          if(along<60||along>path.length-60)continue;
          const p=g.at(path,along),yaw=Math.atan2(p.dx,p.dz),x=p.x-p.dz*lane,z=p.z+p.dx*lane,y=p.y+.6;
          if(!path.cut[p.k])continue;
          const pitch=-Math.atan((g.at(path,along+10).y-g.at(path,along-10).y)/20);
          if(freight){
            instance(vehicles,x,y+(k?1.9:2.2),z,3,k?2.9:3.8,k?15:17,k?[0x9d5340,0x376982,0xb59a3d,0x5f6d58][(k*7+n)%4]:0xc9432f,yaw,0,pitch);
            instance(vehicles,x,y+.5,z,2.5,.7,16.4,0x23282c,yaw,0,pitch);
          }else{
            instance(vehicles,x,y+2.1,z,3,3.6,24,0xeceee8,yaw,0,pitch);
            instance(vehicles,x,y+2.6,z,3.1,1.1,22.5,0x25455f,yaw,0,pitch);
            instance(vehicles,x,y+.9,z,3.08,.5,24,0xc8392f,yaw,0,pitch);
            if(night&&k%2===0)instance(lamps,x,y+2.6,z,3.2,.7,21,0xffdf9a,yaw,0,pitch);
          }
          if(!k)instance(lamps,x+way*p.dx*12.4,y+1.4,z+way*p.dz*12.4,1.8,.5,.4,0xfff4d0,yaw);
        }
      }
    }
    const R=9000;
    for(let i=Math.floor((s.x-R)/g.SITE);i<=(s.x+R)/g.SITE;i++)for(let j=Math.floor((s.z-R)/g.SITE);j<=(s.z+R)/g.SITE;j++){
      const t=g.site(i,j);
      if(!t)continue;
      for(const [x,y,z,yaw] of t.rotors){
        const fx=Math.sin(yaw),fz=Math.cos(yaw);
        for(let k=0;k<3;k++){
          const a=time*1.5+x+k*2*PI/3,up=Math.cos(a)*21,out=-Math.sin(a)*21;
          instance(vehicles,x+fx*6+fz*out,y+1.5+up,z+fz*6-fx*out,2.3,42,.5,0xf7f8f7,yaw,a);
        }
      }
      if(night)for(const [x,y,z,c] of t.lamps)
        if(c!==0xff3524&&c!==0xff2a1c||time%1.6<.8)instance(lamps,x,y+1,z,2.2,2.2,2.2,c);
      if(night&&t.beam){
        const [x,y,z]=t.beam,a=time*.9;
        instance(lamps,x+Math.sin(a)*70,y+1,z+Math.cos(a)*70,.7,.7,140,0x6f6a4c,a);
      }
    }
  }
  // Hot-air balloons drift above some temples and villages by day. Small sails cruise on open water.
  function leisure(s,time,night){
    balloons.count=0;
    if(s.y>6000)return;
    const R=8000;
    for(let i=Math.floor((s.x-R)/g.SITE);i<=(s.x+R)/g.SITE;i++)for(let j=Math.floor((s.z-R)/g.SITE);j<=(s.z+R)/g.SITE;j++){
      const t=g.site(i,j);
      if(t&&!night&&(t.kind==='temple'||t.kind==='village'&&g.hash(i,j,500)<.22))for(let k=0;k<6;k++){
        const r=n=>g.hash(i*8+k,j,510+n);
        const x=t.x+(r(0)-.5)*1500+90*Math.sin(time*.011+k),z=t.z+(r(1)-.5)*1500+90*Math.cos(time*.009+k*2);
        const y=t.y+190+260*r(2)+25*Math.sin(time*.05+k*1.7),c=[0xe2483d,0xf2b233,0x3f7fc4,0xf4efe2,0x5aa469,0xb65fae][k];
        instance(balloons,x,y,z,9,10.5,9,c);instance(balloons,x,y-.2,z,9.15,3,9.15,k%2?0xf7f3e8:0x2f4a6d);
        instance(vehicles,x,y-7.6,z,4.5,5.5,4.5,c,.4);instance(vehicles,x,y-14,z,2.2,1.6,2.2,0x7a5636,.4);
      }
      for(let k=0;k<5;k++){
        const a=time*(.01+.006*g.hash(i,k,521))+k*2,x=(i+g.hash(i,j,530+k))*g.SITE+260*Math.sin(a),z=(j+g.hash(j,i,540+k))*g.SITE+260*Math.cos(a);
        if(Math.hypot(x,z)<4200||g.raw(x,z)>-14||Math.hypot(x-s.x,z-s.z)>7000)continue;
        const yaw=a+PI/2;
        instance(vehicles,x,.9,z,3.2,1.8,11,0xf3f1ea,yaw);instance(vehicles,x,8,z,.25,14,6,k%3?0xfdfdfa:0xd9583f,yaw);
        if(night)instance(lamps,x,15.5,z,.7,.7,.7,0xfff0c0);
      }
    }
  }
  function smoke(s){
    if(s.y>5000)return;
    const R=7000;
    for(let i=Math.floor((s.x-R)/g.SITE);i<=(s.x+R)/g.SITE;i++)for(let j=Math.floor((s.z-R)/g.SITE);j<=(s.z+R)/g.SITE;j++){
      const t=g.site(i,j);
      for(const [x,y,z] of t?.smoke||[])for(let k=0;k<6;k++){
        const a=(s.time*.07+k/6+x)%1,w=(t.kind==='factory'?1:.35)*(4+a*17);
        if(puffs.count<480)instance(puffs,x+a*95,y+3+a*75*(t.kind==='factory'?1:.5),z+a*24,w,w*.8,w,0xdfe3e4);
      }
    }
  }
  // Snow falls around the camera in cold regions. The flakes wrap inside a fixed box.
  const FLAKES=2600,flakeBox=44;
  const snowfall=new T.Points(new T.BufferGeometry(),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{...uniforms,drift:{value:new T.Vector3()},amount:{value:0}},
    vertexShader:`uniform vec3 drift;varying float fade;
      void main(){
        vec3 p=mod(position-drift,${flakeBox}.)-${flakeBox/2}.;
        vec4 v=viewMatrix*vec4(cameraPosition+p,1.);
        gl_Position=projectionMatrix*v;
        fade=(1.-smoothstep(14.,22.,length(p)))*smoothstep(1.5,4.,-v.z);
        gl_PointSize=clamp(46./-v.z,1.5,7.);
      }`,
    fragmentShader:`varying float fade;uniform float amount,dark;
      void main(){gl_FragColor=vec4(vec3(1.-.45*dark),amount*fade*(1.-smoothstep(.2,.5,length(gl_PointCoord-.5))));}`
  }));
  snowfall.geometry.setAttribute('position',new T.Float32BufferAttribute(
    Array.from({length:FLAKES*3},(_,k)=>g.hash(k,5,9)*flakeBox),3));
  snowfall.frustumCulled=false;
  root.add(snowfall);
  let snowAmount=0;
  function snowing(s){
    // Only truly cold regions have a snow line near sea level. Mountain tops alone stay clear.
    const cold=g.smooth(500,0,g.snowline(s.x,s.z))*g.smooth(3400,2200,s.y);
    snowAmount+=(cold-snowAmount)*.02;
    snowfall.visible=snowAmount>.02&&s.quality>0;
    snowfall.material.uniforms.amount.value=snowAmount*.9;
    const wrap=v=>((v%flakeBox)+flakeBox)%flakeBox,c=camera.position;
    snowfall.material.uniforms.drift.value.set(wrap(c.x-s.time*2.2),wrap(c.y+s.time*3.4),wrap(c.z-s.time*1.3));
    dims.reach.value/=1+snowAmount*.5;
  }
  function clouds(s){
    const wet=uniforms.wet.value,wind=s.time*9;
    let inside=0;
    puffs.count=0;
    const radius=s.quality?4:3;
    for(let layer=0;layer<2;layer++){
      const span=layer?8300:5100,step=layer?5150:2050;
      const ix=Math.round((s.x-wind)/span),iz=Math.round(s.z/span);
      for(let i=ix-radius;i<=ix+radius;i++)for(let j=iz-radius;j<=iz+radius;j++){
        const rand=k=>g.hash(i,j,k+layer*45);
        if(rand(20)>.53+.4*wet)continue;
        const x=i*span+wind+(rand(21)-.5)*span*.86,z=j*span+(rand(22)-.5)*span*.84;
        const y=step+620*rand(23)-420*wet;
        const w=span*(.14+.16*rand(24));
        for(let k=-1;k<=1;k++){
          const a=x+w*k,b=z+rand(27+k)*670;
          const height=w*(.25+rand(31+k)*.16);
          const d=Math.hypot((a-s.x)/w,(b-s.z)/(w*.83),(y-s.y)/height);
          inside=Math.max(inside,1-g.smooth(.32,1.17,d));
          if(puffs.count<480)instance(puffs,a,y,b,w,height,w*.83,0xf9fbff);
        }
      }
    }
    smoke(s);
    puffs.material.opacity=.39+wet*.19;
    dims.haze.value=inside*3.7;
    flush(puffs);
  }
  function render(s){
    const height=Math.max(0,s.y);
    const sight=Math.min(255000,(s.quality===0?28000:46000)+height*10);
    dims.reach.value=sight/(1+uniforms.wet.value*3.7);
    stream(s);
    traffic(s);clouds(s);snowing(s);
    scene.fog.density=1.9/dims.reach.value+dims.haze.value*.001;
    // The simulation keeps absolute doubles. Rebase the complete render pass
    // including the sun, carrier lights, cloud layer and camera together.
    const ox=Math.round(s.x/8192)*8192, oz=Math.round(s.z/8192)*8192;
    // All three sea texture periods divide 100 km. The sky has its own
    // repeating lattice, so keep its phase separate from the water.
    dims.origin.value.set(ox%100000,oz%100000);
    dims.cloudOrigin.value.set(ox,oz);
    shadeCity(s,ox,oz);
    if(!s.quality)palette.district.value.set(1e8,1e8);
    const ground=patches.get('terrain')?.mesh;
    if(ground)dims.offset.value.set(ground.position.x%16384,ground.position.z%8192);
    scene.position.set(-ox,0,-oz);
    camera.position.x-=ox;camera.position.z-=oz;
    uniforms.plane.value.x-=ox;uniforms.plane.value.z-=oz;
    try{renderer.render(scene,camera)}
    finally{
      scene.position.set(0,0,0);
      camera.position.x+=ox;camera.position.z+=oz;
      uniforms.plane.value.x+=ox;uniforms.plane.value.z+=oz;
      camera.updateMatrixWorld();
      if(ox||oz)scene.updateMatrixWorld();
    }
  }
  let mapTile;
  function map(ctx,s,m,y,r,dir){
    const range=s.range*1000,step=range/32;
    const cx=Math.round(s.x/(step*4))*step*4,cz=Math.round(s.z/(step*4))*step*4;
    if(!mapTile||mapTile.cx!==cx||mapTile.cz!==cz||mapTile.range!==range){
      const img=document.createElement('canvas');
      img.width=img.height=72;
      const brush=img.getContext('2d');
      for(let j=0;j<72;j++)for(let i=0;i<72;i++){
        const a=cx+(i-35.5)*step,b=cz+(j-35.5)*step,h=g.raw(a,b);
        brush.fillStyle=h<0?'#0a2a40':h>g.snowline(a,b)?'#8b9aa5':h>950?'#635644':h>400?'#3a5044':'#223f39';
        brush.fillRect(i,j,1,1);
      }
      mapTile={cx,cz,range,img};
    }
    const scale=r/range;
    ctx.save();ctx.beginPath();ctx.arc(m,y,r,0,2*PI);ctx.clip();ctx.translate(m,y);ctx.rotate(-dir);
    ctx.drawImage(mapTile.img,(cx-s.x-36*step)*scale,(cz-s.z-36*step)*scale,72*step*scale,72*step*scale);
    // Rivers, motorways (solid) and railways (dashed).
    const trace=(path,color,width,dash=[])=>{
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.beginPath();
      const skip=range>8000?3:1;
      for(let k=0;k<path.x.length;k+=skip)ctx.lineTo((path.x[k]-s.x)*scale,(path.z[k]-s.z)*scale);
      ctx.stroke();ctx.setLineDash([]);
    };
    for(const p of g.rivers.within(s.x,s.z,range))trace(p,'#2f7fa8',Math.max(2,60*scale));
    for(const p of g.roads.within(s.x,s.z,range)){
      trace(p,'#d8a84e',2);
      if(p.rail)trace(p,'#e9eef0',1,[5,5]);
    }
    if(range<=16000)for(let i=Math.floor((s.x-range)/g.SITE);i<=(s.x+range)/g.SITE;i++)
      for(let j=Math.floor((s.z-range)/g.SITE);j<=(s.z+range)/g.SITE;j++){
        const p=g.site(i,j);
        if(!p)continue;
        ctx.save();ctx.translate((p.x-s.x)*scale,(p.z-s.z)*scale);ctx.rotate(dir);
        ctx.fillStyle=p.kind==='village'?'#e8d9b0':'#b9a0e6';ctx.fillRect(-2.5,-2.5,5,5);
        if(range<=4000&&p.kind==='village'){ctx.font='bold 12px monospace';ctx.textAlign='center';ctx.fillText(p.name,0,-7)}
        ctx.restore();
      }
    const t=g.nearest(s.x,s.z);
    for(let i=t.i-1;i<=t.i+1;i++)for(let j=t.j-1;j<=t.j+1;j++){
      const town=g.city(i,j);
      ctx.save();ctx.translate((town.x-s.x)*scale,(town.z-s.z)*scale);
      ctx.fillStyle='#778999';ctx.fillRect(-2048*scale,-1664*scale,4096*scale,3328*scale);
      ctx.fillStyle='#fff2bc';ctx.fillRect(2370*scale-2,-1390*scale,4,2780*scale);
      if(range<=8000)for(const [a,b] of [[0,6],[-4,2],[5,-4]]){
        ctx.save();ctx.translate(a*128*scale,b*128*scale);ctx.rotate(dir);
        ctx.fillStyle='#75ffdc';ctx.font='bold 13px monospace';ctx.fillText('H',0,0);ctx.restore();
      }
      ctx.rotate(dir);ctx.fillStyle='#faf0cc';ctx.font='bold 14px monospace';
      ctx.textAlign='center';ctx.fillText(town.name,0,-12);ctx.restore();
    }
    ctx.restore();
  }
  function start(s){
    const mode=params.get('start')||window.atlasDefaultStart;
    if(!['bay','high','roof','snow','road','river'].includes(mode))return;
    Object.assign(s,{engine:true,open:false,canopy:0,bat:true,bus:true,avionics:true,
      fuelOn:true,live:true,charge:100,rpm:1,boot:3,ground:false,brake:false,airTime:3,
      z:-3090,y:570,down:false,gear:0,power:.54,thrust:.54,hold:true,windOn:false});
    s.velocity.set(0,0,-210);
    if(mode==='high'){s.y=10600;s.velocity.z=-305}
    if(mode==='roof'){
      Object.assign(s,{z:-6400,y:248,gear:1,down:true,hover:true,vtol:true,hold:false,
        actuator:1,vector:1,door:1,fan:1,power:.508,thrust:.508});
      s.velocity.set(0,0,0);
    }
    if(mode==='snow')Object.assign(s,{x:-900,y:620,z:g.city(0,-1).z+9000});
    if(mode==='road'||mode==='river'){
      // Follow the road to the eastern neighbour, or the river that feeds the bay.
      const path=mode==='road'?g.roads.within(0,-9000,3000).find(p=>p.id==='0/0/0'):
        g.rivers.within(0,-7168,30000).sort((a,b)=>Math.hypot(a.x.at(-1),a.z.at(-1))-Math.hypot(b.x.at(-1),b.z.at(-1)))[0];
      if(path){
        const p=g.at(path,mode==='road'?5000:path.length*.25),yaw=Math.atan2(-p.dx,-p.dz);
        Object.assign(s,{x:p.x,z:p.z,y:Math.max(p.y,0)+(mode==='road'?170:260)});
        s.orientation.setFromAxisAngle(vec(0,1,0),yaw);s.heading=-yaw;
        s.velocity.set(p.dx*190,0,p.dz*190);
      }
      // Altitude hold flies straight on, so clear the hills of the first 25 seconds.
      for(let d=0;d<5500;d+=100)s.y=Math.max(s.y,g.surface(s.x+Math.sin(s.heading)*d,s.z-Math.cos(s.heading)*d)+130);
    }
    s.floor=g.contact(s.x,s.z).y;s.holdAlt=s.y;
    viewPreset(5);elev=mode==='roof'?.91:mode==='high'?.72:.21;distance=28;
  }
  return {render,map,start,contact:g.contact,freeFuel:params.get('fuel')==='free'};
})();
