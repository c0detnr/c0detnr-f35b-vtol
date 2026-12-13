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
          forest>.59?0x426951:forest>.44?0x71884d:0x95a760,
          forest>.5?0xc3d0da:0xd6dfe8,g.smooth(-110,110,y-g.snowline(a,b)));
        point(a,y,b,col,a-x,b-z,5);
        if(!i||!j)continue;
        if(inner&&a>inner.left&&a<=inner.right&&b>inner.top&&b<=inner.bottom)continue;
        const m=first+j*stride+i;
        index.push(m-stride-1,m-stride,m,m-stride-1,m,m-1);
      }
      inner={left,top,right:left+step*count,bottom:top+step*count};
      if(layer<4)rings.push({...inner,step});
    }
    network(rings);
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
      if(y<18||y>1440||aridity(a,b)>.66)continue;
      const road=g.roads.near(a,b),river=g.rivers.near(a,b),s=g.site(Math.floor(a/g.SITE),Math.floor(b/g.SITE));
            const snow=snowy(a,b,y);
      const forest=g.noise(a,b,2100,42);
      const density=(forest>.57?28:forest>.39?9:2)>>(quality===0?1:0);
      for(let k=0;k<density;k++){
        const px=a+g.hash(a,b,k+30)*248-124,pz=b+g.hash(a,b,k+70)*248-124;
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
  function settlement(t,small) {
    const cx=t.x-(small?12800:0),cz=t.z+(small?11264:0),y=small?36:12;
    const nx=small?3:15,nz=small?3:12;
    const w=(nx+1)*256,d=(nz+1)*256;
    const walls=[0xb8c7c9,0xe6d5ba,0xece2d2,0xabb7c0,0xe0cdb4,0xdfdfd1,0xc2bcb3];
    const snow=snowy(cx,cz,y);
    const grass=snow?0xe6ecee:0x8d9b76,leaf=snow?0xcfdcdf:0x34664e;
    const glass=[0x557989,0x96b8ca,0x6e8c9f,0x87a6aa];
    if(level===0) {
      flat(cx,y+.4,cz,w,d,snow?0xdde3e5:0x8c9382,7);
      if(small)return;
    } else {
      flat(cx,y+.2,cz,w,d,grass,7);
      for(let i=-nx-1;i<=nx;i++)flat(cx+i*128+64,y+.46,cz,i===-1?31:19,d,0x53585b,3);
      for(let j=-nz-1;j<=nz;j++)flat(cx,y+.5,cz+j*128+64,w,j===6?32:19,0x53585b,4);
    }
    for(let j=-nz;j<=nz;j++)for(let i=-nx;i<=nx;i++) {
      const b=g.lot(t,i,j,small),a=cx+(b?b.x:i*128),p=cz+(b?b.z:j*128);
      if(!small&&j===-8)continue;
      if(!b) {
        if(level>0){
          flat(a,y+.52,p,105,105,snow?0xdfe8ea:0x608552,7);
          if(level>1)for(let k=0;k<8;k++)tree(a+83*g.hash(i,j,k)-42,y,p+83*g.hash(j,i,k+12)-42,11+7*g.hash(j,i,k),leaf);
        }
        continue;
      }
      if(level===0&&b.h<66)continue;
      const tall=b.h>86,colors=tall?glass:walls;
      const roof=b.pad?0x434e54:snow?0xeef3f6:!tall&&b.a>.52?0xb6664a:0xb1b5ae;
      if(level>0){
        flat(a,y+.4,p,b.w+11,b.d+11,0xb3b1a1,7);
        if(!small&&b.a>.3)flat(cx+i*128,y+.35,cz+j*128,99,101,b.r>.48?0xa09e90:snow?0xe3eaec:0x7d905b,7);
      }
      const shade=colors[Math.floor(b.r*colors.length)];
      if(tall&&!b.pad&&b.r>.65){
        const bottom=b.h*(.58+.25*b.a);
        block(a,y,p,b.w,bottom,b.d,shade,6,0xaab2b3);
        block(a,y+bottom,p,b.w*.76,b.h-bottom,b.d*.76,shade,6,roof);
      }else block(a,y,p,b.w,b.h,b.d,shade,tall?6:1,roof,b.pad);
      if(level>1&&!b.pad){
        if(tall||b.r>.61)block(a,y+b.h,p,b.w*.49,2.5,b.d*.41,0x929690,0,0xccccbd);
        if(!small)for(let k=0;k<(b.a>.6?3:1);k++)
          tree(cx+i*128-46,y,cz+j*128-42+32*k,10+6*b.a,snow?0xcfdcdf:0x476d45);
      }
    }
    if(small)return;
    flat(cx+2370,y+.6,cz,78,2780,0x434c53,8);
    if(!level)return;
    flat(cx+2210,y+.35,cz,206,1550,0x848887,7);
    for(const [a,b,w,d,h] of g.airport)block(cx+a,y,cz+b,w,h,d,0x7b99ab,6,0xc3c6c2);
    // Twin tracks and two platforms in the reserved strip.
    flat(cx,y+.72,cz-1024,3980,18,0x423f3d,9);
    for(const side of [-1,1])flat(cx,y+.8,cz-1024+side*15,315,10,0xb6b2a8,7);
    if(t.coast)for(let k=0;k<4;k++)block(cx-1460+k*150,-18,cz+1915,48,31,355,0x595c62,0,0xa09a8c);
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
