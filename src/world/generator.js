'use strict';
if(typeof importScripts==='function'&&typeof makeGeography==='undefined')importScripts('geography.js');

// One indexed mesh per settlement, one for the nested terrain rings and one for vegetation.
// Extra vertex data carries face coordinates (metres) and the surface shader selection.
function buildLandscape(g,request) {
  const {x,z,level,quality}=request;
  const data=[],index=[];
  const point=(a,y,b,c,u=0,v=0,type=0)=>{
    data.push(a-x,y,b-z,(c>>16)/255,((c>>8)&255)/255,(c&255)/255,u,v,type);
  };
  function face(A,B,C,D,w,h,c,type=0) {
    const n=data.length/9;
    point(...A,c,-w/2,-h/2,type);point(...B,c,w/2,-h/2,type);
    point(...C,c,w/2,h/2,type);point(...D,c,-w/2,h/2,type);
    index.push(n,n+1,n+2,n,n+2,n+3);
  }
  function flat(a,y,b,w,d,c,type) {
    const l=a-w/2,r=a+w/2,f=b-d/2,k=b+d/2;
    face([l,y,f],[r,y,f],[r,y,k],[l,y,k],w,d,c,type);
  }
  // Any box, turned about its centre. Optional gable roof, or round with a taper.
  function solid(b) {
    const y=b.y+(b.lift||0),t=y+b.h,foot=b.lift?y:y-7,c=Math.cos(b.turn),s=Math.sin(b.turn);
    const P=(u,v,h)=>[b.x+u*c+v*s,h,b.z+v*c-u*s],roof=b.roof??b.c,type=b.type||0;
    const w=b.w/2,d=b.d/2;
    if(b.round) {
      const n=7,q=[...Array(n+1).keys()].map(k=>[Math.cos(k/n*6.28319)*w,Math.sin(k/n*6.28319)*w]);
      for(let k=0;k<n;k++) {
        const [e,f]=q[k],[g,h]=q[k+1],r=b.round;
        face(P(e,f,foot),P(g,h,foot),P(g*r,h*r,t),P(e*r,f*r,t),w,b.h,b.c);
        if(r>.2)face(P(e*r,f*r,t),P(g*r,h*r,t),P(0,0,t),P(0,0,t),w,w,roof);
      }
      return;
    }
    const wall=(a,b2,e,f,len)=>face(P(a,b2,foot),P(e,f,foot),P(e,f,t),P(a,b2,t),len,t-foot,b.c,type);
    if(b.h>.4) {
      wall(-w,-d,w,-d,b.w);wall(w,d,-w,d,b.w);wall(w,-d,w,d,b.d);wall(-w,d,-w,-d,b.d);
    }
    if(b.gable) {
      const e=w+.7,f=d+.7,g=t+b.gable;
      for(const a of [-1,1]) {
        face(P(a*e,-f,t-.4),P(a*e,f,t-.4),P(0,f,g),P(0,-f,g),b.d,b.w,roof);
        face(P(-w,a*d,t),P(w,a*d,t),P(0,a*d,g),P(0,a*d,g),b.w,b.gable,b.c);
      }
    }else face(P(-w,-d,t),P(w,-d,t),P(w,d,t),P(-w,d,t),b.w,b.d,roof,b.kind||0);
  }
  function block(a,y,b,w,h,d,c,type=0,roof=0xc3c6bc,pad=false) {
    const l=a-w/2,r=a+w/2,f=b-d/2,k=b+d/2,t=y+h;
    face([l,y,f],[r,y,f],[r,t,f],[l,t,f],w,h,c,type);
    face([r,y,k],[l,y,k],[l,t,k],[r,t,k],w,h,c,type);
    face([r,y,f],[r,y,k],[r,t,k],[r,t,f],d,h,c,type);
    face([l,y,k],[l,y,f],[l,t,f],[l,t,k],d,h,c,type);
    flat(a,t,b,w,d,roof,pad?2:0);
  }
  function tree(a,y,b,h,c) {
    const n=data.length/9;
    point(a,y+h,b,c);
    for(let i=0;i<5;i++)point(a+Math.cos(i*1.256637)*h*.31,y-2,b+Math.sin(i*1.256637)*h*.31,c);
    for(let i=0;i<5;i++)index.push(n,n+i+1,n+(i+1)%5+1);
  }
  function aridity(a,b) {
    // Keep the home coast green and grade into the global climate field.
    return .46+(g.noise(a,b,41000,88)-.46)*g.smooth(6200,21800,Math.hypot(a,b+7168));
  }
  function terrain() {
    // Inner cells match surface() exactly. Each larger grid omits the preceding
    // rectangle. Boundary midpoints lie on the adjacent coarser edge.
    const count=quality===0?48:64;
    let inner;
    const rings=[];
    for(let layer=0;layer<=level;layer++) {
      const step=128*2**layer, stride=count+1;
      const left=Math.round(x/(2*step))*2*step-count*step/2;
      const top=Math.round(z/(2*step))*2*step-count*step/2;
      const first=data.length/9;
      for(let j=0;j<=count;j++)for(let i=0;i<=count;i++) {
        const a=left+i*step,b=top+j*step;
        const edge=!i||!j||i===count||j===count;
        // Roads and rivers matter up to the ring with 1 km cells, about 32 km away.
        const h=layer>3||layer===3&&edge?g.raw:g.height;
        let y=h(a,b);
        if((i===0||i===count)&&j%2)y=(h(a,b-step)+h(a,b+step))/2;
        if((j===0||j===count)&&i%2)y=(h(a-step,b)+h(a+step,b))/2;
        const dry=aridity(a,b),forest=g.noise(a,b,2100,42);
        const bank=layer<3&&g.rivers.near(a,b);
        const col=mix(y>1310?0x908b83:y>920?0x827e67:
          dry>.71?0xdab479:dry>.62?0xb6a567:bank&&bank.d<bank.w+190?0x5f8a4b:
          forest>.59?0x345742:forest>.44?0x657f4e:0x9c9f61,
          forest>.5?0xc3d0da:0xd6dfe8,g.smooth(-110,110,y-g.snowline(a,b)));
        const outcrop=Math.hypot(a/3600,(b-5350)/1950);
        const rockTint=mix(0x80805c,0x435d46,forest);
        point(a,y,b,mix(col,rockTint,1-g.smooth(.78,1,outcrop)),a-x,b-z,5);
        if(!i||!j)continue;
        if(inner&&a>inner.left&&a<=inner.right&&b>inner.top&&b<=inner.bottom)continue;
        const m=first+j*stride+i;
        index.push(m-stride-1,m-stride,m,m-stride-1,m,m-1);
      }
      inner={left,top,right:left+step*count,bottom:top+step*count};
      if(layer<4)rings.push({...inner,step});
    }
    network(rings);
    if(Math.hypot(x-15360,z-8704)<29000)strait();
    if(Math.hypot(x+15360,z+22016)<27000){
      // Lower than the rim, so the rock naturally clips the edge of the lake.
      flat(-15360,1106,-22016,915,915,0xff651f,18)
    }
  }
  function mix(a,b,t) {
    if(t<=0)return a;
    const ch=k=>Math.round(((a>>k)&255)*(1-t)+((b>>k)&255)*t)<<k;
    return ch(16)|ch(8)|ch(0);
  }
  const snowy=(a,b,y)=>y>g.snowline(a,b);
  // Rivers, motorways, railways and tracks, draped on the terrain that is actually drawn.
  // Built together with it, so the two always match.
  function network(rings) {
    const far=quality===0?15000:27000;
    const drawn=(a,b)=>{
      const r=rings.find(r=>a>=r.left&&a<r.right&&b>=r.top&&b<r.bottom);
      return r?g.surface(a,b,r.step):-1e9;
    };
    const away=(a,b)=>Math.max(Math.abs(a-x),Math.abs(b-z));
    // One quad between two cross sections {x,z,dx,dz,y,s}, from lateral offset l to r.
    function strip(p,q,l,r,c,type,under=0,swap=false) {
      const P=(e,o)=>[e.x-e.dz*o,e.y-under,e.z+e.dx*o],n=data.length/9;
      for(const [e,o] of [[p,l],[p,r],[q,r],[q,l]]) {
        const v=e.s%4096+(e===q&&q.s%4096<p.s%4096?4096:0),u=o-(l+r)/2;
        point(...P(e,o),c,swap?v:u,swap?u:v,type);
      }
      index.push(n,n+1,n+2,n,n+2,n+3);
    }
    function side(p,q,o,top,bottom,c) {
      const P=(e,h)=>[e.x-e.dz*o,e.y+h,e.z+e.dx*o];
      face(P(p,bottom),P(q,bottom),P(q,top),P(p,top),q.s-p.s,top-bottom,c);
    }
    function* walk(path,fine) {
      // Steps are 48, 96 or 192 m and only lengthen on a common multiple.
      for(let s=0;s<path.length;) {
        const p=g.at(path,s),d=away(p.x,p.z);
        const step=d<4200&&fine?48:d<9000||s%192?96-(s%96):192;
        if(d<far)yield [s,Math.min(path.length,s+step),d];
        s+=step;
      }
    }
    for(const path of g.rivers.within(x,z,far)) {
      let last;
      for(const [s,e] of walk(path,true)) {
        const cut=v=>{
          const p=g.at(path,v),near=away(p.x,p.z)<4000;
          p.s=v;p.y=Math.max(p.y+.5,near?-1e9:drawn(p.x,p.z)+.5);
          return p;
        };
        const p=last?.s===s?last:cut(s),q=cut(e);
        last=q;
        if(q.bed<-5.5)continue;
        const ice=snowy(p.x,p.z,p.y+40);
        // Unequal widths need their own quad.
        const P=(a,o)=>[a.x-a.dz*o*a.w,a.y,a.z+a.dx*o*a.w],n=data.length/9;
        for(const [a,o] of [[p,-1],[p,1],[q,1],[q,-1]])point(...P(a,o),ice?0xd4e6ee:0x2b6f86,o*a.w,a.s,12);
        index.push(n,n+1,n+2,n,n+2,n+3);
      }
    }
    for(const path of g.roads.within(x,z,far)) {
      let last;
      for(const [s,e,d] of walk(path,true)) {
        const cut=v=>{
          const p=g.at(path,v),base=drawn(p.x,p.z),deck=g.roadDeck(p,base);
          p.s=v;p.ground=base;p.gap=deck.gap;p.y=deck.y;
          // Coarse distant cells may swallow the road. Keep it on top unless it is a real tunnel.
          if(away(p.x,p.z)>3900&&deck.gap<-5&&path.cut[p.k]){p.y=base+.5;p.gap=0}
          return p;
        };
        const p=last?.s===s?last:cut(s),q=cut(e);
        last=q;
        const close=d<4200;
        if(close&&(p.gap<-4)!==(q.gap<-4)) {
          // Find where the hillside meets the road and put the tunnel mouth there.
          let a=p.gap<-4?e:s,b=p.gap<-4?s:e;
          const out=Math.sign(a-b);
          for(let k=0;k<6;k++){const v=(a+b)/2;if(cut(v).gap<-3)b=v;else a=v}
          const m=cut(a),turn=Math.atan2(m.dx,m.dz);
          m.y=g.at(path,a).y;m.x-=m.dx*out*17;m.z-=m.dz*out*17;
          for(const [o,w] of path.rail?[[0,36],[72,16]]:[[0,36]]) {
            solid({x:m.x-m.dz*o,z:m.z+m.dx*o,y:m.y,w,h:12.5,d:36,turn,c:0xa9a69b,roof:0x7f8a6a});
            solid({x:m.x-m.dz*o+m.dx*out*18.2,z:m.z+m.dx*o+m.dz*out*18.2,y:m.y,w:w-6,h:8.5,d:.4,turn,c:0x14171a,roof:0x14171a});
          }
        }
        if(p.gap<-5&&q.gap<-5)continue;
        if(path.road)strip(p,q,-15,15,0x50565b,10);
        if(path.rail)strip(p,q,67,77,0x6b6259,9,0,true);
        const bridge=p.gap>3||q.gap>3;
        if(bridge&&d<14000) {
          for(const [l,r] of path.rail?[[-15,15],[67,77]]:[[-15,15]]) {
            side(p,q,l,1.1,-2.8,0xc4c1b6);side(p,q,r,1.1,-2.8,0xc4c1b6);
            if(close)strip(p,q,l,r,0x8d8c86,0,2.8);
          }
          const span=path.spans.find(v=>s>=v.from&&e<=v.to);
          if(s%(close?96:192)===0&&p.gap>5)for(const [o,w] of path.rail?[[0,16],[72,6]]:[[0,16]]) {
            if(span&&!o)continue;
            const a=p.x-p.dz*o,b=p.z+p.dx*o;
            solid({x:a,z:b,y:Math.min(p.ground,0)-4,w,h:p.y-Math.min(p.ground,0)+1.6,d:3.4,turn:Math.atan2(p.dx,p.dz),c:0xb4b1a6});
          }
          if(span) {
            const sag=v=>5+82*(2*((v-span.from)/span.bay%1)-1)**2,turn=Math.atan2(p.dx,p.dz);
            for(const [m,v] of [[p,s],[q,e]])if((v-span.from)%span.bay===0&&(m===p||v===span.to)) {
              const foot=Math.min(m.ground,0)-5;
              for(const o of [-17,17])solid({x:m.x-m.dz*o,z:m.z+m.dx*o,y:foot,w:4.5,h:m.y+g.TOWER-foot,d:6,turn,c:0xc9cdca});
              for(const h of [-6,40,86])solid({x:m.x,z:m.z,y:m.y,w:34,h:4,d:4.5,turn,c:0xc9cdca,lift:h});
            }
            for(const o of [-16,16]) {
              const A=[p.x-p.dz*o,p.y+sag(s),p.z+p.dx*o],B=[q.x-q.dz*o,q.y+sag(e),q.z+q.dx*o];
              const near=v=>v[1]-.9;
              face([A[0],near(A),A[2]],[B[0],near(B),B[2]],B,A,1,1,0xd7dbd9);
              if(close)face([A[0]-.2,p.y,A[2]],[A[0]+.2,p.y,A[2]],[A[0]+.2,A[1],A[2]],[A[0]-.2,A[1],A[2]],1,1,0xd7dbd9);
            }
          }
        }
        if(close&&!bridge&&p.gap>-3) {
          const turn=Math.atan2(p.dx,p.dz),spot=o=>({x:p.x-p.dz*o,z:p.z+p.dx*o,turn});
          if(s%3072===1536) {
            for(const o of [-17,17])solid({...spot(o),y:p.y,w:.7,h:9,d:.7,c:0x9aa1a5});
            solid({...spot(0),y:p.y,w:34,h:.8,d:.8,c:0x9aa1a5,lift:8.6});
            for(const o of [-8,8])solid({...spot(o),y:p.y,w:11,h:3.6,d:.4,c:0x1c6b49,lift:6.4});
          }
        }
        // Power line on the free side of the corridor.
        if(close&&s%288===0&&p.gap<8&&p.gap>-9) {
          const pole=v=>{
            const m=g.at(path,v),a=m.x+m.dz*150,b=m.z-m.dx*150;
            return {x:a,z:b,y:g.surface(a,b),turn:Math.atan2(m.dx,m.dz),dx:m.dx,dz:m.dz,ok:g.at(path,v).y};
          };
          const a=pole(s),b=pole(Math.min(path.length,s+288));
          solid({...a,w:2.6,h:36,d:2.6,c:0x8f989d,round:.3});
          solid({...a,w:19,h:.7,d:.7,c:0x8f989d,lift:29});solid({...a,w:13,h:.7,d:.7,c:0x8f989d,lift:33.4});
          if(Math.abs(a.y-b.y)<130)for(const [o,h] of [[-9,29],[9,29],[0,34]])for(let k=0;k<4;k++) {
            const wire=u=>[a.x+(b.x-a.x)*u-a.dz*-o,a.y+(b.y-a.y)*u+h-18*u*(1-u),a.z+(b.z-a.z)*u+a.dx*-o];
            const A=wire(k/4),B=wire(k/4+.25);
            face(A,B,[B[0],B[1]+.16,B[2]],[A[0],A[1]+.16,A[2]],1,1,0x3d464c);
          }
        }
      }
      for(let n=1;n*g.STOP<path.length;n++) {
        const p=g.at(path,n*g.STOP);
        if(away(p.x,p.z)<9000)for(const b of g.restStop(path,n))solid(b);
      }
    }
    for(const lane of g.lanes(x,z,quality===0?6500:11000)) {
      let last;
      for(let k=0;k<lane.pts.length-1;k++) {
        const [a,b]=lane.pts[k],[c,d]=lane.pts[k+1],len=Math.hypot(c-a,d-b);
        if(away(a,b)>13000)continue;
        const n=Math.max(1,Math.ceil(len/(away(a,b)<4200?32:120)));
        for(let m=k?1:0;m<=n;m++) {
          const u=m/n,p={x:a+(c-a)*u,z:b+(d-b)*u,dx:(c-a)/len,dz:(d-b)/len,s:k*96+u*96};
          const l=drawn(p.x+p.dz*lane.w,p.z-p.dx*lane.w),r=drawn(p.x-p.dz*lane.w,p.z+p.dx*lane.w);
          p.y=Math.max(l,r,drawn(p.x,p.z))+.45;
          if(last&&p.y>1&&last.y>1)strip(last,p,-lane.w,lane.w,lane.rail?0x6b6259:lane.paved?0x50565b:
            snowy(p.x,p.z,p.y)?0xb9b6ad:0xb39d74,lane.rail?9:lane.paved?11:13,0,lane.rail);
          last=p;
        }
      }
    }
  }
  function countryside() {
    const radius=quality===0?11:18;
    for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++) {
      const a=x+i*256,b=z+j*256,t=g.nearest(a,b);
      if(Math.abs(a-t.x)<2960&&Math.abs(b-t.z)<2130||
         Math.abs(a-t.x+12800)<744&&Math.abs(b-t.z-11264)<744)continue;
      const y=g.surface(a,b);
      if(y<18||y>1440||g.region(a,b)||aridity(a,b)>.66)continue;
      const road=g.roads.near(a,b),river=g.rivers.near(a,b),s=g.site(Math.floor(a/g.SITE),Math.floor(b/g.SITE));
            const snow=snowy(a,b,y);
      const forest=g.noise(a,b,2100,42);
      const density=Math.round(2+30*g.smooth(.36,.69,forest))>>(quality===0?1:0);
      for(let k=0;k<density;k++){
        const cluster=k%5;
        const px=a+g.hash(a,b,410+cluster)*195-97+(g.hash(a,b,k+30)-.5)*72;
        const pz=b+g.hash(a,b,430+cluster)*195-97+(g.hash(a,b,k+70)-.5)*72;
        if(road&&road.d<300&&g.roads.near(px,pz)?.d<100)continue;
        if(river&&river.d<river.w+190){const r=g.rivers.near(px,pz);if(r&&r.d<r.w+12)continue}
        if(s&&Math.hypot(px-s.x,pz-s.z)<s.radius)continue;
        const ground=g.surface(px,pz);
        if(ground>8)tree(px,ground,pz,8+14*g.hash(a,b,k),snow?k%2?0xd3dfe2:0x5d7c78:k%2?0x275644:0x385d39);
      }
    }
  }
  function places() {
    const r=quality===0?9000:17000;
    for(let i=Math.floor((x-r)/g.SITE);i<=(x+r)/g.SITE;i++)for(let j=Math.floor((z-r)/g.SITE);j<=(z+r)/g.SITE;j++) {
      const s=g.site(i,j);
      if(!s)continue;
      for(const b of s.solids)solid(b);
      if(Math.hypot(s.x-x,s.z-z)>8000||s.y>1440||s.kind!=='village'&&s.kind!=='farm')continue;
      // Orchards and garden trees around the houses.
      for(let k=0;k<70;k++) {
        const e=90+230*Math.sqrt(g.hash(i,j,600+k)),f=g.hash(i,j,700+k)*6.283,a=s.x+e*Math.cos(f),b=s.z+e*Math.sin(f);
        if(s.solids.some(q=>Math.hypot(q.x-a,q.z-b)<13))continue;
        tree(a,g.surface(a,b),b,6+6*g.hash(i,j,800+k),s.snow?0xc6d5d8:k%3?0x4d7a3f:0x2c5b41);
      }
    }
  }
  // Diagonal braces and stays. They remain in the settlement batch.
  function girder(a,b,width,color){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
    const len=Math.hypot(dx,dy,dz),xz=Math.hypot(dx,dz);
    const ring=P=>[-1,1].flatMap(i=>[-i,i].map(j=>[
      P[0]+width*(i*dz-j*dx*dy/len)/xz,
      P[1]+width*j*xz/len,
      P[2]+width*(-i*dx-j*dz*dy/len)/xz
    ]));
    const A=ring(a),B=ring(b);
    for(let k=0;k<4;k++){
      const n=(k+1)%4;
      face(A[k],B[k],B[n],A[n],len,width*2,color);
    }
  }
  function strait(){
    const cx=15360,cz=8704;
    block(cx,188,cz,2500,13,37,0x73342c,0,0x424953);
    flat(cx,201.25,cz,2500,1.2,0xfcd68e,7);
    for(const sign of [-1,1]){
      const edge=cz+sign*17;
      block(cx,201,edge,2500,2,1,0xa64d30);
      for(const x of [-512,512]){
        block(cx+x,-3,edge,26,390,15,0xb64325,0,0xf39657);
        block(cx+x,-4,edge,43,16,30,0x737c82);
        if(sign===1){
          for(const y of [167,292,360])block(cx+x,y,cz,21,12,36,0xad4025);
        }
        flat(cx+x,388,edge,7,7,0xff321a,17)
      }
      const cable=d=>[cx+d,Math.abs(d)<=512?226+151*(d/512)**2:207+170*((1220-Math.abs(d))/708)**2,edge];
      for(const [a,b] of [[-1220,-512],[-512,512],[512,1220]]){
        const steps=quality?30:14;
        for(let i=0;i<steps;i++){
          const P=cable(a+(b-a)*i/steps),Q=cable(a+(b-a)*(i+1)/steps);
          girder(P,Q,1.7,0xc45130);
          block(P[0],202,edge,.93,P[1]-202,.93,0x9a6150);
          flat(P[0],204,edge,2,2,0xffc167,17);
        }
      }
    }
  }
  function portDetail(t){
    const pad=g.harbour(t).pad,x=t.x+pad.x,z=t.z+pad.z;
    const iron=0x525e63,yellow=0xf7b536,red=0xbf3826,light=0xdbe2df;
    const pier=(u,v,y,w,h,d,c)=>block(x+u,y,z+v,w,h,d,c,0,c);
    for(const side of [-1,1]){
      for(const a of [-1,1]){
        girder([x-34*a,2,z+side*34],[x+34*a,21,z+side*34],.78,iron);
        girder([x+side*34,2,z-a*34],[x+side*34,21,z+a*34],.78,iron);
        pier(side*34,34*a,.2,9,3.7,9,0x34393a);
        pier(side*34,34*a,15,9,2.5,9,0xdab448);
        girder([x-112+a*25,2,z+side*28],[x-112-a*25,21,z+side*28],.83,iron);
      }
      pier(side*39,0,18,5,3,85,iron);
      pier(0,side*39,18,85,3,5,iron);
      for(let k=-5;k<=5;k++){
        const a=k*7.5;
        const color=k%2?yellow:0x222932;
        pier(a,side*45,22,7.55,3.1,.5,color);
        pier(side*45,a,22,.5,3.1,7.55,color);
      }
      pier(-65,side*5,26,40,.4,.4,yellow);
      for(let u=-84;u<=-46;u+=5)pier(u,side*5,25,.4,1.4,.4,yellow);
      for(let level=0;level<2;level++){
        const y=25+level*9;
        pier(-112,side*26-10,y,55,.9,4,light);
        pier(-112,side*27-10,y+2,55,.42,.42,yellow);
        for(let k=-25;k<=25;k+=5)pier(-112+k,side*27-10,y,.4,2,.4,yellow);
      }
      for(let n=0;n<3;n++)pier(-129,-20,46+n*10,4.3,5,4.3,light);
      girder([x-129,68,z-20],[x-116+side*17,42,z-10],.23,iron);
    }
    flat(x-129,76.1,z-20,3,3,0xf55232,17);
    for(let j=0;j<3;j++){
      const q=6.6*Math.cos(.49*j);
      solid({x:x-105,z,y:49+3*j,w:q*2,d:q*2,h:3,lift:1,round:Math.cos(.49*(j+1))/Math.cos(.49*j),turn:0,c:0xd5dad7});
    }
    // Twin cables on each container crane.
    for(const b of g.harbour(t).solids){
      if(b.y!==77)continue;
      const cx=t.x+b.x;
      for(const side of [-1,1]){
        const cable=[cx+side*5,112,t.z+2141];
        for(const end of [2086,2246,2287])girder(cable,[cx+side*5,83,t.z+end],.6,iron);
        girder([cx+side*23,14,t.z+2124],[cx+side*23,69,t.z+2188],1.5,red);
      }
      flat(cx,115.2,t.z+2141,4,4,0xff8a53,17);
    }
    for(let j=0;j<14;j++){
      const x=t.x-1650+j*85;
      for(let n=0;n<3;n++)block(x+n*10,1,t.z+2217,6,11,3,0x323834);
    }
  }
  function settlement(t,small) {
    const cx=t.x-(small?12800:0),cz=t.z+(small?11264:0),y=small?36:12;
    const nx=small?3:15,nz=small?3:12;

    const walls=[0xb8c7c9,0xe6d5ba,0xece2d2,0xabb7c0,0xe0cdb4,0xdfdfd1,0xc2bcb3];
    const snow=snowy(cx,cz,y);
    const grass=snow?0xe6ecee:0x8d9b76,leaf=snow?0xcfdcdf:0x34664e;
    const glass=[0x557989,0x96b8ca,0x6e8c9f,0x87a6aa];
    // Only pave the occupied street runs. Two trunk roads serve each axis.
    if(!level&&small)return;
    if(level){
      for(const north of [true,false]){
        const span=north?nx:nz,limit=north?nz:nx;
        for(let k=-span-1;k<=span;k++){
          const trunk=north?k===-1||k===-9:k===6||k===-5;
          let lo=limit,hi=-limit;
          for(let n=-limit;n<=limit;n++){
            const occupied=v=>north?g.lot(t,v,n,small):g.lot(t,n,v,small);
            if(trunk||occupied(k)||occupied(k+1)){lo=Math.min(lo,n);hi=Math.max(hi,n)}
          }
          if(hi<lo)continue;
          const full=(hi-lo+1)*128+10,mid=(lo+hi)*64,lane=k*128+64;
          const width=trunk?26:small?10:16;
          flat(cx+(north?lane:mid),y+(north?.46:.5),cz+(north?mid:lane),
            north?width:full,north?full:width,trunk?0x464b4d:0x585b59,north?3:4);
        }
      }
    }
    for(let j=-nz;j<=nz;j++)for(let i=-nx;i<=nx;i++) {
      const lot=g.lot(t,i,j,small),lx=cx+i*128,lz=cz+j*128;
      if(!small&&j===-8)continue;
      if(!lot){
        if(level){
          const grove=g.hash(i,j,t.salt+53);
          if(grove>.55&&Math.abs(i)<nx-2&&Math.abs(j)<nz-1)
            flat(lx,y+.36,lz,96,96,snow?0xdfe8ea:0x597749,7);
          if(level>1)for(let k=0;k<3+grove*8;k++)
            tree(lx+87*g.hash(i,j,k)-44,y,lz+87*g.hash(j,i,k+12)-44,10+9*g.hash(j,i,k),leaf);
        }
        continue;
      }
      if(!level&&lot.h<66){
        flat(lx,y+.55,lz,107,107,snow?0xd8e3e7:lot.r>.6?0x938677:0x838886,7);
        continue;
      }
      if(level){
        const yard=lot.industry||lot.r>.48?0x908e85:lot.a>.42?0x7d905b:grass;
        flat(lx,y+.35,lz,102,102,snow?0xe3eaec:yard,7);
        if(level>1&&!small&&!lot.industry)for(let k=0;k<(lot.a>.6?3:1);k++)
          tree(lx-46,y,lz-42+32*k,9+7*lot.a,snow?0xcfdcdf:0x435f37);
      }
      for(const b of g.parcels(lot)){
        const a=cx+b.x,p=cz+b.z,tall=b.h>84,colors=tall?glass:walls;
        const roof=b.pad?0x434e54:snow?0xeef3f6:!tall&&b.a>.52?0xa95037:0xa6a49c;
        const shade=colors[Math.floor(b.r*colors.length)];
        if(b.industry){
          block(a,y,p,b.w,b.h,b.d,0xa6a39a,15,snow?0xe5eef1:b.a>.5?0x967561:0x607a87);
          if(level===2)for(let k=-1;k<=1;k++)flat(a+k*b.w*.28,y+b.h+.17,p,4,b.d*.87,0xaccad5,7);
        }else if(tall&&!b.pad){
          const tiers=b.h>175?3:2;
          let bottom=0;
          for(let k=0;k<tiers;k++){
            const top=k===tiers-1?b.h:b.h*(k===0?.54:.82),scale=1-k*.22;
            block(a,y+bottom,p,b.w*scale,top-bottom,b.d*scale,shade,6,0x929d9d);
            bottom=top;
          }
        }else if(!b.pad&&b.h<27&&b.a>.36){
          const cap=Math.min(5,b.h*.25);
          solid({x:a,z:p,y,w:b.w,h:b.h-cap,d:b.d,turn:0,c:shade,roof,gable:cap,type:1});
        }else block(a,y,p,b.w,b.h,b.d,shade,tall?6:1,roof,b.pad);
        if(level===2&&!b.pad&&!b.industry&&b.h>=27){
          const size=tall?.31:.48;
          block(a,y+b.h,p,b.w*size,2.1,b.d*size,0x757b76,0,0xbcbdb3);
          if(!tall&&b.r>.48)flat(a+b.w*.36,y+b.h+.22,p,b.w*.21,b.d*.76,0x354c60,14);
        }
      }
    }
    if(small)return;
    if(t.coast){
      if(level===2)portDetail(t);
      for(const b of g.harbour(t).solids){
        if(!level&&b.h<20&&!b.pad)continue;
        if(level<2&&b.detail)continue;
        block(cx+b.x,b.y,cz+b.z,b.w,b.h,b.d,b.c,b.type,b.roof,b.pad);
      }
      if(level){
        for(let k=0;k<4;k++){
          flat(cx-1088,13.2,cz+1810+k*62,1110,2,0xdbbd75,7);
        }
        for(let i=0;i<12;i++)flat(cx-1630+i*98,14.1,cz+2212,5,5,0xffe09b,17);
        const {x,z,y:top}=g.harbour(t).pad;
        for(const side of [-1,1]){
          flat(cx+x+side*42,top+.08,cz+z,1.3,85,0xf2cd66,7);
          flat(cx+x,top+.08,cz+z+side*42,85,1.3,0xf2cd66,7);
          for(let n=-2;n<=2;n++){
            flat(cx+x+side*41,top+.17,cz+z+n*20,2,2,0x75f9dd,17);
            flat(cx+x+n*20,top+.17,cz+z+side*41,2,2,0x75f9dd,17);
          }
        }
      }
    }
    flat(cx+2370,y+.6,cz,78,2780,0x434c53,8);
    if(!level)return;
    flat(cx+2210,y+.35,cz,206,1550,0x848887,7);
    flat(cx+2250,y+.42,cz,32,2600,0x474d52,3);
    for(const dz of [-1280,-560,560,1280]){
      flat(cx+2280,y+.5,cz+dz,180,34,0x474d52,4);
      flat(cx+2280,y+.54,cz+dz,176,1.5,0xe4b449,7);
    }
    flat(cx+2250,y+.56,cz,1.5,2560,0xe4b449,7);
    for(const [a,b,w,d,h] of g.airport)block(cx+a,y,cz+b,w,h,d,0x7b99ab,6,0xc3c6c2);
    if(level===2){
      // Hangar doors, lead-in lines, jetways and alternating threshold lights.
      for(const dz of [240,385,530]){
        block(cx+2191,12.5,cz+dz,2,17,86,0x223442);
        for(let side=-3;side<=3;side++)block(cx+2192.5,12.5,cz+dz+side*13,1,17,1,0x889797);
        flat(cx+2222,12.66,cz+dz,62,1,0xffc44f,7)
      }
      for(let dz=-540;dz< -214;dz+=73){
        block(cx+2179,18,cz+dz,40,4,6,0xb3babd);
        block(cx+2198,12,cz+dz,6,10,7,0x748592);
        flat(cx+2224,12.6,cz+dz,48,1,0xf5c841,7)
      }
      for(const dir of [-1,1])for(let n=-6;n<=6;n++)flat(cx+2370+5*n,12.82,cz+dir*1360,2,2,0x75ffce,17);
    }
    // Twin tracks and two platforms in the reserved strip.
    flat(cx,y+.72,cz-1024,3980,18,0x423f3d,9);
    for(const side of [-1,1])flat(cx,y+.8,cz-1024+side*15,315,10,0xb6b2a8,7);

  }
  if(request.kind==='terrain')terrain();
  if(request.kind==='trees')countryside();
  if(request.kind==='places')places();
  if(request.kind==='city') {
    const t=g.city(request.i,request.j);
    settlement(t,false);settlement(t,true);
  }
  return {data:new Float32Array(data),index:data.length/9>65535?new Uint32Array(index):new Uint16Array(index)};
}
if(typeof module!=='undefined')module.exports=buildLandscape;
else if(typeof importScripts==='function'){
  let geo;
  self.onmessage=({data:job})=>{
    geo ||= makeGeography(job.seed);
    const result=buildLandscape(geo,job);
    self.postMessage(result,[result.data.buffer,result.index.buffer]);
  };
}
