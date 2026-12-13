// Shared by the simulation and the mesh worker. All coordinates are metres.
'use strict';
function makeGeography(seed = 3517) {
  const cell = 49152, startZ = -7168;
  const lerp = (a,b,t) => a+(b-a)*t;
  function smooth(a,b,x) {
    const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
    return t*t*(3-2*t);
  }
  function hash(i,j,k=0) {
    let h=Math.imul(i,1597334677)^Math.imul(j,3812015801)^Math.imul(k+seed,2798796415);
    h=Math.imul(h^(h>>>16),0x7feb352d);
    h=Math.imul(h^(h>>>15),0x846ca68b);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  function noise(x,z,span,k) {
    x/=span; z/=span;
    const i=Math.floor(x), j=Math.floor(z), u=smooth(0,1,x-i), v=smooth(0,1,z-j);
    return lerp(lerp(hash(i,j,k),hash(i+1,j,k),u),lerp(hash(i,j+1,k),hash(i+1,j+1,k),u),v);
  }
  const names=['Ak','Kara','Gök','Yel','Sarı','Taş','Ay','Çam','Kızıl','Gümüş','Yeşil','Boz'];
  const ends=['kaya','ova','tepe','bel','hisar','pınar','dere','yaka','dağ','ören','kent','yurt'];
  const cities=new Map();
  function city(i,j) {
    const key=i+'/'+j;
    let town=cities.get(key);
    if(town)return town;
    const home=!i&&!j;
    const x=i*cell+(home?0:Math.round(hash(i,j,9)*10-5)*1024);
    const z=j*cell+startZ+(home?0:Math.round(hash(i,j,8)*10-5)*1024);
    town={x,z,i,j,key,home,plan:home?0:Math.floor(hash(i,j,67)*4),coast:home||hash(i,j,18)>.52,
      name:home?'Körfez':names[Math.floor(hash(i,j,2)*12)]+ends[Math.floor(hash(i,j,3)*12)],
      salt:Math.floor(hash(i,j,1)*65536),dry:noise(x,z,41000,88)};
    if(cities.size>=256)cities.delete(cities.keys().next().value);
    cities.set(key,town);
    return town;
  }
  const nearest=(x,z)=>city(Math.round(x/cell),Math.round((z-startZ)/cell));
  // The eastern strait and western volcanic island are fixed landmarks across seeds.
  function region(x,z){
    if(Math.abs(x-15360)<4608&&Math.abs(z-8704)<7936)return 1;
    if(Math.abs(x+15360)<7552&&Math.abs(z+22016)<7552&&Math.hypot(x+15360,z+22016)<7552)return 2;
    return 0
  }
  function sculpt(x,z,h,grain,detail){
    const zone=region(x,z);
    if(zone===1){
      const dx=x-15360,dz=z-8704;
      const bend=smooth(2500,5600,Math.abs(dz))*Math.sin(dz*.00117)*840;
      const r=Math.abs(dx-bend);
      const blend=smooth(3200,4608,Math.abs(dx)),end=smooth(6300,7936,Math.abs(dz));
      const gap=455+66*Math.sin(dz*.0026)+grain*115;
      const cliffs=smooth(gap,gap+385,r);
      const mesa=715+grain*310+detail*67+130*Math.sin(dx*.006+grain*3)+165*Math.cos(dz*.0034);
      let y=lerp(-49,mesa,cliffs);
      y-=smooth(920,1270,r)*(1-smooth(1940,2670,r))*210;
      const abutment=smooth(720,850,r)*(1-smooth(1560,2100,r))*(1-smooth(140,720,Math.abs(dz)));
      y=lerp(y,196,abutment);
      return lerp(y,h,Math.max(blend,end))
    }
    if(zone===2){
      const dx=x+15360,dz=z+22016,d=Math.hypot(dx,dz),a=Math.atan2(dz,dx);
      const r=d*(1+.041*Math.sin(7*a)+.052*Math.cos(3*a));
      const cone=1610-Math.max(0,r-560)*.48+grain*210+detail*84+Math.sin(17*a+r*.001)*47;
      const basin=990+smooth(275,580,r)*710+grain*120;
      const outer=Math.max(-88,290-.68*Math.hypot(dx+3790,dz-1420),465-.57*Math.hypot(dx-3610,dz+2340));
      return lerp(Math.max(outer,Math.min(cone,basin)),h,smooth(5350,7552,d))
    }
    return h
  }
  // Natural relief, before rivers and roads shape it.
  function raw(x,z) {
    const town=nearest(x,z);
    const dx=x-town.x,dz=z-town.z, ax=Math.abs(dx),az=Math.abs(dz);
    const sea=noise(x,z,14200,1)*2-1;
    const hills=noise(x,z,5000,4)*2-1;
    const ridge=1-Math.abs(noise(x,z,8200,10)*2-1);
    const grain=noise(x,z,1280,6)-.5;
    const detail=noise(x,z,370,7)-.5;
    let h=sea*630+hills*265+grain*135+detail*35+75;
    h+=smooth(.33,.8,noise(x,z,20700,8))*ridge**3*2290;
    // Broken mountain spurs, with a soft foothill transition.
    if(h>440){
      const crag=1-Math.abs(2*noise(x+grain*1250,z+grain*475,1750,144)-1);
      h+=smooth(440,1520,h)*(325*(crag*crag-.46)+92*detail);
    }
    // Land under each settlement. Scatter mountain chains beyond the shore.
    const d=Math.hypot(dx,dz);
    h=lerp(112+ridge*420+hills*216+grain*175+detail*38,h,smooth(4900,11100,d));
    const apron=Math.hypot(Math.max(0,ax-1920),Math.max(0,az-1250));
    const slope=Math.max(900,2900+1500*hills+grain*1200);
    h=lerp(12,h,smooth(750,slope+750,apron));
    if(town.coast) {
      const edge=3650+Math.sin(dz*.0008)*1250+grain*1100+hills*920;
      const inlet=1990+200*Math.sin(dx*.002)+Math.max(0,dx)*.18+grain*300;
      const shore=Math.max(ax-edge,Math.max(1770,inlet)-dz,dz-13700);
      if(shore<0)h=lerp(-65+grain*25,h,smooth(-420,0,shore));
      // Keep the shipping basin open even on very steep coasts.
      if(ax<2400&&dz>1600&&dz<4900){
        const water=smooth(1664,2250,dz)*(1-smooth(4250,4900,dz))*(1-smooth(1600,2400,ax));
        h=lerp(h,-63+grain*17,water);
      }
      if(town.home){
        h=lerp(-88,h,smooth(2780,3680,Math.hypot(x,z)));
        // A chain of folded rock islands beyond the carrier group.
        if(z>3350&&z<7350&&ax<3800){
          const cove=Math.hypot(x/3600,(z-5350)/1950);
          const a=Math.hypot((x+1350+(z-4850)*.58)/1240,(z-4850)/705);
          const b=Math.hypot((x-1390-(z-5460)*.38)/810,(z-5460)/1130);
          const c=Math.hypot((x+90)/454,(z-6280)/330);
          const bay=Math.hypot((x+1010)/425,(z-5490)/640);
          const teeth=(noise(x,z,236,158)-.5)*92+(noise(x+z,z-x,515,94)-.5)*122;
          const stack=81-Math.hypot(x-505,z-5180)*.56;
          const isle=Math.max(Math.min(338-410*a,bay*310-223),236-290*b,131-185*c,stack)+grain*108+detail*72+teeth;
          h=lerp(Math.max(-86,isle),h,smooth(.81,1,cove));
        }
      }
    }
    const village=Math.max(Math.abs(dx+12800),Math.abs(dz-11264));
    return sculpt(x,z,lerp(36,h,smooth(640,2850,village)),grain,detail);
  }
  // Altitude above which the ground is white. Home stays mild, the next city north is frozen.
  function snowline(x,z) {
    let cold=lerp(.3,noise(x,z,70000,77),smooth(14000,40000,Math.hypot(x,z-startZ)));
    cold=lerp(.9,cold,smooth(17000,34000,Math.hypot(x,z-startZ+cell)));
    return lerp(1180,-260,smooth(.5,.68,cold))+(noise(x,z,1280,6)-.5)*260;
  }
  function builtUp(x,z) {
    const t=nearest(x,z),dx=x-t.x,dz=z-t.z;
    return dx>-2300&&dx<2900&&Math.abs(dz)<1900||
      Math.abs(dx+12800)<950&&Math.abs(dz-11264)<950||Math.hypot(x,z)<4300;
  }

  // Cheapest way over a 1024 m grid. Costs are metres, queued in 64 m bins.
  const GRID=1024;
  function route(x0,z0,nx,nz,starts,done,cost) {
    const best=new Float64Array(nx*nz).fill(Infinity),from=new Int32Array(nx*nz).fill(-1),queue=[[...starts]];
    for(const k of starts)best[k]=0;
    for(let q=0;q<queue.length;q++)for(const n of queue[q]||[]) {
      if(best[n]<q*64)continue;
      const back=()=>{
        const line=[];
        for(let k=n;k>=0;k=from[k])line.push([x0+k%nx*GRID,z0+Math.floor(k/nx)*GRID]);
        return line.reverse();
      };
      if(done(n,back))return back();
      const i=n%nx,j=Math.floor(n/nx);
      for(let b=Math.max(0,j-1);b<=Math.min(nz-1,j+1);b++)for(let a=Math.max(0,i-1);a<=Math.min(nx-1,i+1);a++) {
        const m=b*nx+a;
        if(m===n)continue;
        const c=best[n]+cost(n,m,GRID*Math.hypot(a-i,b-j));
        if(c>=best[m])continue;
        best[m]=c;from[m]=n;(queue[Math.floor(c/64)]||=[]).push(m);
      }
    }
  }
  // Round the grid corners, then sample the curve about every 200 m.
  function curve(line,wander=0) {
    for(let pass=0;pass<3;pass++)
      line=line.map((p,k)=>k&&k<line.length-1?p.map((v,a)=>(line[k-1][a]+2*v+line[k+1][a])/4):p);
    const x=[],z=[],s=[];
    const spline=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
    for(let k=0;k<line.length-1;k++)for(let t=0;t<(k===line.length-2?7:6);t++) {
      const [a,b,c,d]=[line[Math.max(0,k-1)],line[k],line[k+1],line[Math.min(line.length-1,k+2)]];
      const px=spline(a[0],b[0],c[0],d[0],t/6),pz=spline(a[1],b[1],c[1],d[1],t/6);
      x.push(px+(noise(px,pz,900,51)-.5)*wander);z.push(pz+(noise(px,pz,900,52)-.5)*wander);
      const n=x.length-1;
      s.push(n?s[n-1]+Math.hypot(x[n]-x[n-1],z[n]-z[n-1]):0);
    }
    return {x,z,s,length:s.at(-1)};
  }
  function at(path,s) {
    s=Math.max(0,Math.min(path.length,s));
    let a=0,b=path.s.length-1;
    while(b-a>1){const m=a+b>>1;if(path.s[m]<=s)a=m;else b=m}
    const len=path.s[b]-path.s[a],t=(s-path.s[a])/len,dx=(path.x[b]-path.x[a])/len,dz=(path.z[b]-path.z[a])/len;
    return {x:lerp(path.x[a],path.x[b],t),z:lerp(path.z[a],path.z[b],t),y:lerp(path.y[a],path.y[b],t),
      w:lerp(path.w[a],path.w[b],t),bed:lerp(path.bed[a],path.bed[b],t),dx,dz,k:a};
  }

  // Lazily built paths, indexed in 1 km squares. Each path limits how far the ground
  // may rise or fall around it. Limits are combined with min and max, so build order is irrelevant.
  const REACH=1500;
  function layer(plan) {
    const grid=new Map(),made=new Map(),seen=new Set(),BLOCK=12288;
    const pack=(a,b)=>a*4194304+b;
    let lastKey,last;
    function index(p) {
      for(let k=0;k<p.x.length-1;k++) {
        const x0=Math.min(p.x[k],p.x[k+1])-REACH,x1=Math.max(p.x[k],p.x[k+1])+REACH;
        const z0=Math.min(p.z[k],p.z[k+1])-REACH,z1=Math.max(p.z[k],p.z[k+1])+REACH;
        for(let a=Math.floor(x0/1024);a<=x1/1024;a++)for(let b=Math.floor(z0/1024);b<=z1/1024;b++) {
          const key=pack(a,b);
          if(!grid.has(key))grid.set(key,[]);
          grid.get(key).push(p,k);
        }
      }
    }
    function visit(x,z) {
      const a=Math.floor(x/BLOCK),b=Math.floor(z/BLOCK),key=pack(a,b);
      if(seen.has(key))return;
      if(made.size>400){grid.clear();made.clear();seen.clear()}
      seen.add(key);lastKey=undefined;
      const ci=Math.round(x/cell),cj=Math.round((z-startZ)/cell);
      for(let j=cj-2;j<=cj+2;j++)for(let i=ci-2;i<=ci+2;i++)for(const [id,x0,z0,x1,z1,build] of plan(i,j)) {
        if(made.has(id)||x0-REACH>(a+1)*BLOCK||x1+REACH<a*BLOCK||z0-REACH>(b+1)*BLOCK||z1+REACH<b*BLOCK)continue;
        const p=build();
        made.set(id,p);
        if(p){p.id=id;index(p)}
      }
    }
    function squares(x,z) {
      visit(x,z);
      const key=pack(Math.floor(x/1024),Math.floor(z/1024));
      if(key!==lastKey){lastKey=key;last=grid.get(key)}
      return last;
    }
    function project(p,k,x,z) {
      const dx=p.x[k+1]-p.x[k],dz=p.z[k+1]-p.z[k];
      const t=Math.max(0,Math.min(1,((x-p.x[k])*dx+(z-p.z[k])*dz)/(dx*dx+dz*dz)));
      return [t,Math.hypot(x-p.x[k]-dx*t,z-p.z[k]-dz*t)];
    }
    function shape(x,z,h) {
      const list=squares(x,z);
      if(!list)return h;
      let lo=-Infinity,hi=Infinity;
      for(let n=0;n<list.length;n+=2) {
        const p=list[n],k=list[n+1],[t,d]=project(p,k,x,z);
        const e=Math.max(0,d-lerp(p.w[k],p.w[k+1],t)-p.shoulder),y=lerp(p.bed[k],p.bed[k+1],t);
        const f=.42*e*(1+(e/560)**2);
        if(p.fill[k])lo=Math.max(lo,y-f);
        if(p.cut[k])hi=Math.min(hi,y+f);
      }
      return Math.min(Math.max(h,lo),hi);
    }
    function near(x,z) {
      const list=squares(x,z);
      let d=REACH,p,k,t;
      for(let n=0;n<(list?.length||0);n+=2) {
        const [u,e]=project(list[n],list[n+1],x,z);
        if(e<d){d=e;p=list[n];k=list[n+1];t=u}
      }
      if(!p)return;
      const dx=p.x[k+1]-p.x[k],dz=p.z[k+1]-p.z[k];
      return {path:p,d,y:lerp(p.y[k],p.y[k+1],t),w:lerp(p.w[k],p.w[k+1],t),s:lerp(p.s[k],p.s[k+1],t),
        lat:((z-p.z[k])*dx-(x-p.x[k])*dz)/Math.hypot(dx,dz)};
    }
    function within(x,z,r) {
      for(let a=Math.floor((x-r)/BLOCK);a<=(x+r)/BLOCK;a++)for(let b=Math.floor((z-r)/BLOCK);b<=(z+r)/BLOCK;b++)
        visit((a+.5)*BLOCK,(b+.5)*BLOCK);
      return [...made.values()].filter(p=>p&&p.x.some((v,k)=>Math.abs(v-x)<r&&Math.abs(p.z[k]-z)<r));
    }
    return {shape,near,within,visit};
  }

  // Up to three rivers per region. Each starts in a lake and only ever runs downhill to the sea.
  const rivers=layer((i,j)=>[0,1,2].map(n=>{
    const x0=i*cell-cell/2,z0=j*cell+startZ-cell/2;
    return [i+'/'+j+'/'+n,x0,z0,x0+cell,z0+cell,()=>river(i,j,n,x0,z0)];
  }));
  function river(i,j,n,x0,z0) {
    const N=48,h=new Float64Array(N*N).fill(NaN);
    const H=k=>Number.isNaN(h[k])?h[k]=raw(x0+k%N*GRID,z0+Math.floor(k/N)*GRID):h[k];
    const t=city(i,j);
    const keepOut=k=>{
      const dx=x0+k%N*GRID-t.x,dz=z0+Math.floor(k/N)*GRID-t.z;
      return region(t.x+dx,t.z+dz)||Math.abs(dx)<4700&&Math.abs(dz)<4200||Math.hypot(dx+12800,dz-11264)<2600;
    };
    // Split the region into three strips so that its rivers cannot cross.
    const strip=k=>Math.floor((i+j&1?k%N:Math.floor(k/N))/16)===n;
    // Grow inland from the whole coast of the strip and keep the longest way back to the sea.
    const mouths=[];
    for(let k=0;k<N*N;k++)if(strip(k)&&!keepOut(k)&&H(k)<-12)mouths.push(k);
    let line;
    route(x0,z0,N,N,mouths,(k,back)=>{
      if(H(k)>120&&H(k)<1000&&hash(k,n,t.salt)>.35){const l=back();if(!line||l.length>line.length)line=l}
    },(a,b,len)=>!strip(b)||keepOut(b)||H(b)<-12?Infinity:
      len*(1+Math.max(0,H(b))/260)+Math.max(0,H(a)-H(b))*24);
    if(!line||line.length<7)return null;
    line.reverse();
    const p=curve(line,420),lake=hash(i,j,n+270)>.3?170+190*hash(i,j,n+280):0;
    p.y=[];p.w=[];p.bed=[];p.shoulder=130;
    let y=Infinity;
    for(let k=0;k<p.x.length;k++) {
      y=Math.max(0,Math.min(y,raw(p.x[k],p.z[k])-5));
      p.y.push(y);
      // The bed dips below sea level at the mouth, where the ocean takes over.
      p.bed.push(y-9*(1-smooth(0,9,y)));
      p.w.push(15+52*p.s[k]/p.length+lake*Math.sin(Math.PI*Math.min(1,(p.s[k]+90)/1500))**2);
    }
    p.fill=p.x.map(()=>true);p.cut=p.fill;
    return p;
  }
  const ground=(x,z)=>rivers.shape(x,z,raw(x,z));

  // Every city is joined to its eastern and southern neighbour. Most links also carry a railway.
  const GRADE=.055,MARGIN=9*GRID,hub=t=>[t.x-2432,t.z-1984];
  const roads=layer((i,j)=>[[1,0],[0,1]].map(([a,b],n)=>{
    const [x0,z0]=hub(city(i,j)),[x1,z1]=hub(city(i+a,j+b));
    return [i+'/'+j+'/'+n,Math.min(x0,x1)-MARGIN,Math.min(z0,z1)-MARGIN,Math.max(x0,x1)+MARGIN,Math.max(z0,z1)+MARGIN,
      ()=>road(i,j,n,x0,z0,x1,z1)];
  }));
  function road(i,j,n,xa,za,xb,zb) {
    const x0=Math.min(xa,xb)-MARGIN,z0=Math.min(za,zb)-MARGIN;
    const nx=Math.abs(xa-xb)/GRID+19,nz=Math.abs(za-zb)/GRID+19;
    const h=new Float64Array(nx*nz).fill(NaN);
    const H=k=>{
      if(Number.isNaN(h[k])) {
        const x=x0+k%nx*GRID,z=z0+Math.floor(k/nx)*GRID;
        h[k]=region(x,z)||builtUp(x,z)?Infinity:Math.max(0,ground(x,z));
      }
      return h[k];
    };
    const node=(x,z)=>(z-z0)/GRID*nx+(x-x0)/GRID,end=node(xb,zb);
    const line=route(x0,z0,nx,nz,[node(xa,za)],k=>k===end,(a,b,len)=>{
      const y=H(b),x=x0+b%nx*GRID,z=z0+Math.floor(b/nx)*GRID;
      // Ground that a road cannot climb to from the nearer city would need a tunnel.
      const steep=y-12-GRADE*Math.max(0,Math.min(Math.hypot(x-xa,z-za),Math.hypot(x-xb,z-zb))-700);
      return y===Infinity?y:len*(1+Math.max(0,Math.min(12,steep/22))+Math.min(9,((y-H(a))/len/.06)**2)+(y<3?5:0)+Math.max(0,y-350)/350);
    });
    if(!line)return null;
    const p=curve(line),N=p.x.length;
    const g=p.x.map((x,k)=>ground(x,p.z[k]));
    // Bridges clear open water and rivers by 26 m, enough to fly below.
    const clear=p.x.map((x,k)=>{
      const r=rivers.near(x,p.z[k]);
      return g[k]<3?26:r&&r.d<r.w+60?r.y+26:-Infinity;
    });
    function envelope(v,sign) {
      v=v.slice();
      for(let k=1;k<N;k++)v[k]=sign*Math.max(sign*v[k],sign*v[k-1]-GRADE*(p.s[k]-p.s[k-1]));
      for(let k=N-2;k>=0;k--)v[k]=sign*Math.max(sign*v[k],sign*v[k+1]-GRADE*(p.s[k+1]-p.s[k]));
      return v;
    }
    const high=envelope(g,1),low=envelope(g.map(v=>Math.max(v,2)),-1),water=envelope(clear,1);
    let y=high.map((v,k)=>Math.max(lerp(low[k],v,.35),water[k]));
    for(let pass=0;pass<3;pass++)y=y.map((v,k)=>k&&k<N-1?(y[k-1]+2*v+y[k+1])/4:v);
    // Meet the flat city apron at both ends.
    y=y.map((v,k)=>{
      const s=GRADE*Math.max(0,Math.min(p.s[k],p.length-p.s[k])-700);
      return Math.max(12-s,Math.min(12+s,Math.max(v,water[k])));
    });
    p.y=p.bed=y;p.w=y.map(()=>15);p.shoulder=190;
    // Keep embankments away from river banks, so that the water runs on below the bridge.
    const banks=p.x.map((x,k)=>{const r=rivers.near(x,p.z[k]);return r&&r.d<r.w+300});
    p.fill=y.map((v,k)=>!banks[k]&&!banks[k+1]&&Math.max(v-g[k],k<N-1?y[k+1]-g[k+1]:0)<24);
    p.cut=y.map((v,k)=>Math.max(g[k]-v,k<N-1?g[k+1]-y[k+1]:0)<70);
    p.road=true;p.rail=i*i+j*j<2||hash(i,j,n+300)<.68;p.salt=Math.floor(hash(i,j,n+310)*65536);
    // Long crossings of open water hang from towers about 900 m apart.
    p.spans=[];
    for(let a=0;a<N;a++)if(g[a]<0) {
      let b=a;
      while(b<N-1&&g[b+1]<0)b++;
      const length=p.s[b]-p.s[a];
      if(length>800) {
        // Towers stand on the 96 m marks where the mesh always has a cross section.
        const from=Math.ceil(p.s[a]/96)*96,bay=96*Math.floor(length/Math.max(1,Math.round(length/900))/96);
        p.spans.push({from,bay,to:from+bay*Math.floor((p.s[b]-from)/bay)});
      }
      a=b;
    }
    return p;
  }
  const height=(x,z)=>roads.shape(x,z,ground(x,z));
  // Same two triangles as a terrain ring with this cell size. The innermost ring is the solid ground.
  function surface(x,z,step=128,h=height) {
    const a=Math.floor(x/step)*step,b=Math.floor(z/step)*step;
    const u=(x-a)/step,v=(z-b)/step;
    const p=h(a,b),q=h(a+step,b+step);
    return u>v?p*(1-u)+q*v+h(a+step,b)*(u-v):p*(1-v)+q*u+h(a,b+step)*(v-u);
  }
  // gap: how far the roadway is above (bridge) or below (tunnel) the ground.
  const roadDeck=(n,base)=>({y:(base-n.y<5?Math.max(base,n.y):n.y)+.5,gap:n.y-base});

  // Everything solid beside the roads is a list of boxes, shared by the mesh and the collision test.
  function builder(x,z,turn) {
    const solids=[],c=Math.cos(turn),s=Math.sin(turn);
    function put(dx,dz,w,h,d,color,more) {
      const a=x+dx*c+dz*s,b=z+dz*c-dx*s;
      solids.push({x:a,z:b,y:surface(a,b),w,h,d,turn,c:color,...more});
      return solids.at(-1);
    }
    return {solids,put};
  }
  const STOP=12288,TOWER=92;
  const stops=new WeakMap();
  // Fuel station and rest area on the side of the motorway without a railway.
  function restStop(path,slot) {
    let own=stops.get(path);
    if(!own)stops.set(path,own=new Map());
    if(own.has(slot))return own.get(slot);
    const p=at(path,slot*STOP),y=surface(p.x,p.z);
    let solids=[];
    if(slot>0&&slot*STOP<path.length-3000&&path.fill[p.k]&&path.cut[p.k]&&Math.abs(p.y-y)<3) {
      const b=builder(p.x,p.z,Math.atan2(p.dx,p.dz));
      // Local z runs along the road. Positive local x is the free side.
      b.put(62,0,60,.3,190,0x4c5257,{kind:3});
      b.put(82,48,22,7,44,0xe9e3d4,{type:1,roof:0xb5523f});
      b.put(52,-40,20,1,34,0xd8443a,{lift:6,roof:0xf2f2ee});
      for(const a of [-13,13])for(const e of [-7,7])b.put(52+e,-40+a,.8,6,.8,0xdedfdf);
      for(let k=0;k<7;k++)if(hash(path.salt,slot,k)>.3)
        b.put(45+(k&1)*7,8+k*9,2.6,3.4,k%3?5:13,[0xf3f0d9,0xb7493b,0x435a72,0xf0af42][k%4]);
      b.put(36,-84,1.6,17,1.6,0xe2e4e4);b.put(36,-84,1,5,9,0xd8443a,{lift:17});
      solids=b.solids;
    }
    own.set(slot,solids);
    return solids;
  }

  const SITE=6144,sites=new Map();
  // At most one place per 6 km square: a village, a farm or a landmark.
  function site(i,j) {
    const key=i+'/'+j;
    if(sites.has(key))return sites.get(key);
    if(sites.size>900)sites.clear();
    const made=place(i,j);
    sites.set(key,made);
    return made;
  }
  function place(i,j) {
    const r=k=>hash(i,j,400+k),pick=r(0);
    let kind=pick<.5?'village':pick<.62?'farm':pick<.71?'wind':pick<.79?'castle':pick<.85?'temple':
      pick<.90?'solar':pick<.95?'factory':'mast';
    let options=[],sea;
    for(let k=0;k<12;k++) {
      const x=(i+.5)*SITE+(r(10+k)-.5)*3400,z=(j+.5)*SITE+(r(30+k)-.5)*3400,y=surface(x,z);
      if(y<0)sea=[x,z];
      if(y<14||region(x,z))continue;
      const t=nearest(x,z),dx=x-t.x,dz=z-t.z;
      if(Math.abs(dx)<4300&&Math.abs(dz)<3700||Math.hypot(dx+12800,dz-11264)<2300)continue;
      if((roads.near(x,z)?.d??REACH)<430)continue;
      const v=rivers.near(x,z);
      if(v&&v.d<v.w+330)continue;
      const slope=Math.max(...[[190,0],[-190,0],[0,190],[0,-190]].map(([a,b])=>Math.abs(surface(x+a,z+b)-y)));
      options.push({x,z,y,slope});
    }
    const summit=kind==='wind'||kind==='castle'||kind==='mast';
    if(summit)options=options.filter(o=>o.slope<75);
    // Keep an identifiable beacon on the eastern island, across world seeds.
    const beacon=!i&&!j;
    if(beacon)options.push({x:1370,z:5460,y:surface(1370,5460),slope:0});
    if(!options.length)return null;
    options.sort((a,b)=>summit?b.y-a.y:a.slope-b.slope);
    let spot=options[0];
    if(sea&&r(1)<.6) {
      // Walk from the water towards dry land and put a lighthouse on the shore.
      for(let k=0;k<=60;k++) {
        const x=lerp(sea[0],spot.x,k/60),z=lerp(sea[1],spot.z,k/60),y=surface(x,z);
        if(y<7)continue;
        if((roads.near(x,z)?.d??REACH)>260){kind='lighthouse';spot={x,z,y,slope:0}}
        break;
      }
    }
    if(beacon){kind='lighthouse';spot={x:1370,z:5460,y:surface(1370,5460),slope:0}}
    if(!summit&&kind!=='lighthouse') {
      if(spot.y>1500||spot.slope>64)return null;
      if(spot.slope>26)kind='village';
    }
    const {x,z,y}=spot,turn=r(2)*Math.PI*2,snow=y>snowline(x,z);
    const {solids,put}=builder(x,z,turn),out={kind,x,z,y,turn,snow,solids,radius:kind==='village'?170:kind==='solar'?230:kind==='wind'?30:110,rotors:[],smoke:[],lamps:[]};
    const top=b=>[b.x,b.y+b.h+(b.lift||0),b.z];
    out.name=names[Math.floor(r(3)*12)]+ends[Math.floor(r(4)*12)];
    const roofs=snow?[0xf1f5f8,0xe6edf2]:[0xb5573c,0xa84d36,0xc0694a,0x8d5a45];
    const house=(dx,dz,w,h,d,c,more)=>put(dx,dz,w,h,d,c,{type:1,gable:w*.36,roof:roofs[solids.length%roofs.length],...more});
    if(kind==='village') {
      const count=16+Math.floor(r(5)*30),walls=snow?[0x8a6248,0x9a7355,0xd9d2c4]:[0xeee6d6,0xe3d3b8,0xf3efe6,0xcfc3ae];
      for(let k=0;k<count;k++) {
        const cross=k%3===2,along=(Math.floor(k/(cross?3:2))*(cross?25:20)-(cross?count*4:count*5))+6*r(60+k);
        const side=(k%2?1:-1)*(17+(k%5===0?24:0)+7*r(110+k));
        if(!cross&&Math.abs(along)<40||cross&&Math.abs(along)<54)continue;
        house(cross?along:side,cross?side:along,8+3*r(160+k),3.8+(r(210+k)>.6?3.2:0),9+5*r(260+k),walls[k%walls.length]);
      }
      // Village mosque: prayer hall, dome and minaret.
      put(27,0,17,8,17,0xf1ece0,{type:1,roof:0xd8d5ca});
      put(27,0,14,6,14,0x8fa5ab,{lift:8,round:.18});
      put(38,11,3,27,3,0xf4f1e8,{round:.85});put(38,11,3.4,7,3.4,0x6f8790,{lift:27,round:.03});
      out.lamps.push([x+38*Math.cos(turn)+11*Math.sin(turn),y+35,z+11*Math.cos(turn)-38*Math.sin(turn),0xbfffd8]);
      if(snow)out.smoke.push(...solids.slice(0,3).map(top));
    }else if(kind==='farm') {
      house(0,0,15,8,26,0x9c3b2e,{type:0});house(38,14,11,5,13,0xefe9db);
      for(const a of [0,9])put(-17,a-8,7,16,7,0xc9ced0,{round:.96,roof:0x9ca6aa});
      for(let k=0;k<14;k++)put(60+(k%5)*9,-50+Math.floor(k/5)*13,2.4,1.9,2.4,0xd9b65c);
      put(-40,-30,24,4,9,0xd9e8e4,{type:6});put(-40,-16,24,4,9,0xd9e8e4,{type:6});
    }else if(kind==='wind') {
      for(let k=-3;k<=3;k++) {
        const b=put(k*330,(r(60+k)-.5)*260,4.6,84,4.6,0xf1f3f2,{round:.55});
        out.rotors.push([...top(b),turn]);out.lamps.push([...top(b),0xff3524]);
        put(0,0,0,0,0,0);Object.assign(solids.at(-1),{x:b.x,z:b.z,y:b.y,w:3.6,h:3.8,d:10,c:0xe7eaea,lift:83});
      }
    }else if(kind==='castle') {
      const stone=0xa79c86,walk=snow?0xeef3f5:0xb9ae98;
      for(const a of [-1,1])for(const b of [-1,1]) {
        put(a*38,b*30,15,23,15,stone,{round:.94,roof:walk});
        for(let k=-3;k<3;k++)put(a*38,b*(k*9+4),3,2,3,stone,{lift:15});
      }
      for(const a of [-1,1]){put(a*38,0,5,15,54,stone,{roof:walk});put(0,a*30,70,15,5,stone,{roof:walk})}
      for(const a of [-1,1])for(let k=-3;k<=3;k++)put(k*9,a*30,3,2,3,stone,{lift:15});
      put(8,4,20,31,18,0x988c76,{roof:walk});put(8,4,.5,12,.5,0x5d4a3a,{lift:31});
      put(11.4,4,6.5,4,.3,0xd22f2c,{lift:38});
    }else if(kind==='temple') {
      const marble=0xe9e2d0;
      for(let k=0;k<3;k++)put(0,0,27-k*2.4,1.1,47-k*2.4,0xd2c9b4,{lift:k*1.1});
      for(let a=0;a<6;a++)for(let b=0;b<11;b++) {
        if(a&&a<5&&b&&b<10)continue;
        const whole=b<5||r(60+a*11+b)>.5;
        put(a*4-10,b*4-20,1.9,whole?10:2+6*r(140+a*11+b),1.9,marble,{lift:3.3,round:.86});
      }
      put(0,-12,23,1.8,18,marble,{lift:13.3});
      for(let k=0;k<9;k++)put(-26+r(220+k)*18,26+r(230+k)*22,3,1.3,2,0xd8cfba);
      for(let k=0;k<7;k++)put(44+k*3,0,3,1+k*1.1,40+k*7,0xcfc5ae);
    }else if(kind==='solar') {
      for(let a=-5;a<=5;a++)for(let b=-3;b<=3;b++)put(a*31,b*17,28,.5,7,0x21406b,{lift:1.6,kind:14});
      put(0,74,12,4,7,0xe5e6e2);
    }else if(kind==='factory') {
      put(0,0,74,17,44,0xaab4b8,{type:1,roof:snow?0xeef2f4:0x838b8e});put(0,46,50,11,30,0xc7b59a,{type:1,roof:0x8d7f70});
      for(const a of [0,16]) {
        const b=put(-52,a-10,6,58,6,0xd9d4ca,{round:.66});
        put(-52,a-10,4.7,6,4.7,0xc4473a,{lift:50,round:.94});out.smoke.push(top(b));out.lamps.push([...top(b),0xff3524]);
      }
      for(let k=0;k<4;k++)put(56+(k&1)*18,(k>>1)*18-12,14,12,14,0xe2e5e3,{round:.99,roof:0xc3cacc});
      put(0,-40,96,.3,26,0x4c5257,{kind:3});
    }else if(kind==='mast') {
      for(let k=0;k<6;k++)put(0,0,3.4-k*.4,22,3.4-k*.4,k%2?0xf1f1ec:0xce3b2c,{lift:k*22});
      put(9,0,8,4,6,0xdde0dd);out.lamps.push([x,y+133,z,0xff2a1c]);
    }else {
      for(let k=0;k<4;k++)put(0,0,8-k,7,8-k,k%2?0xcb3a2e:0xf6f4ec,{lift:k*7,round:.9});
      put(0,0,3.6,4,3.6,0x2d3b40,{lift:28,round:.95});put(0,0,4.6,2,4.6,0xcb3a2e,{lift:32,round:.1});
      house(14,3,9,4,11,0xf2eee2);out.lamps.push([x,y+30,z,0xfff2b0]);out.beam=[x,y+30,z];
    }
    return out;
  }

  // Minor roads lie on the terrain: city junctions and the track from each place to the motorway.
  function lanes(x,z,r) {
    const all=[],near=roads.within(x,z,r+7000);
    function join(a,b,w) {
      let best=7000,to;
      for(const p of near)for(let k=4;k<p.x.length-4;k++) {
        const d=Math.hypot(p.x[k]-a,p.z[k]-b);
        if(d<best&&p.fill[k]&&p.cut[k]){best=d;to=[p.x[k],p.z[k]]}
      }
      if(!to)return;
      const n=Math.max(2,Math.round(best/90)),pts=[];
      for(let k=0;k<=n;k++) {
        const u=k/n,bend=Math.sin(u*Math.PI)*(noise(a+u*best,b,700,61)-.5)*Math.min(420,best*.5);
        pts.push([lerp(a,to[0],u)+(to[1]-b)/best*bend,lerp(b,to[1],u)-(to[0]-a)/best*bend]);
      }
      all.push({pts,w});
    }
    for(let i=Math.floor((x-r)/SITE);i<=(x+r)/SITE;i++)for(let j=Math.floor((z-r)/SITE);j<=(z+r)/SITE;j++) {
      const t=site(i,j);
      if(!t||t.kind==='wind'||t.kind==='lighthouse')continue;
      join(t.x,t.z,3);
      if(t.kind!=='village')continue;
      for(const [a,b] of [[t.solids.length*5,0],[0,t.solids.length*6]]) {
        const c=Math.cos(t.turn),s=Math.sin(t.turn);
        all.push({w:3,pts:[-1,-.5,0,.5,1].map(u=>[t.x+u*(a*c+b*s),t.z+u*(b*c-a*s)])});
      }
    }
    const here=nearest(x,z);
    for(let i=here.i-1;i<=here.i+1;i++)for(let j=here.j-1;j<=here.j+1;j++) {
      const t=city(i,j);
      if(Math.max(Math.abs(t.x-x),Math.abs(t.z-z))>r+16000)continue;
      const line=(...pts)=>all.push({w:9,paved:true,pts:pts.map(([a,b])=>[t.x+a,t.z+b])});
      line([-2432,-1984],[-2200,-1960],[-1700,-1900],[-900,-1880],[-300,-1870],[-120,-1840],[-64,-1780],[-64,-1660]);
      line([-2432,-1984],[-2330,-1700],[-2260,-1200],[-2240,-400],[-2240,500],[-2234,650],[-2205,765],[-2140,822],[-2040,832]);
      all.push({w:9,rail:true,pts:[[-2400,-2050],[-2330,-1800],[-2200,-1400],[-2130,-1150],[-2060,-1035],[-1980,-1024]].map(([a,b])=>[t.x+a,t.z+b])});
      join(t.x-12800,t.z+11264-500,5);
    }
    return all;
  }
  // Local coordinates relative to the city. Deck, obstacles and pad markings
  // are generated once per coast and used by both physics and the mesh worker.
  const harbours=new WeakMap();
  function harbour(t){
    if(!t.coast)return;
    if(harbours.has(t))return harbours.get(t);
    const solids=[],pad={x:-900,z:3910,y:26};
    const put=(x,z,y,w,h,d,c,roof=c,type=0,detail=false)=>{
      solids.push({x,z,y,w,h,d,c,roof,type,detail});
    };
    const navy=0x263e49,red=0xcf462b,iron=0x677785,cream=0xe7dac1,amber=0xf4af3e;
    // Quay, transit sheds, container lanes and rail-mounted gantries.
    put(-1088,1940,-52,1152,65,552,iron,0x85817b);
    put(-1088,2212,13,1152,1,8,0xe7c571);
    const n=t.home?4:2+t.salt%3;
    for(let i=0;i<n;i++){
      const x=-1088+(i-(n-1)/2)*267;
      put(x,1740,13,212,23,94,0xc2c1b2,i%2?0x53788b:0xa9583c,15);
      for(let j=0;j<3;j++)put(x-65+j*65,1740,36,6,1,74,0xbddee4,0xbddee4,0,true);
      for(let j=0;j<7;j++)for(let k=0;k<4;k++){
        const a=hash(i*8+j,k,t.salt+12);
        if(a<.15)continue;
        const paint=[0x923d2e,0x255368,0xa55a3f,0xd09232,0x456a69,0xccc4ab][Math.floor(a*6)];
        put(x+j*32-96,1845+k*62,13,28,4+Math.floor(a*4)*4,50,paint,paint,16);
      }
      for(const s of [-1,1])for(const p of [-1,1])
        put(x+s*23,2156+p*32,13,6,58,6,red);
      put(x,2156,69,54,5,74,red);
      put(x,2141,74,12,38,12,red);
      put(x,2141,112,13,3,13,cream);
      put(x,2185,77,13,6,211,red,amber);
      put(x,2107,83,23,13,26,cream,navy,6);
      put(x,2246,58,2,19,2,navy);
      put(x,2246,55,25,3,6,amber);
    }
    put(-1088,2262,-12,368,27,46,navy,0x9f583a);
    put(-1235,2262,15,40,28,38,cream,0x718397,6);
    for(let k=0;k<10;k++)put(-1188+30*k,2262,15,28,11,39,k%3?0x934732:0x2b5866);
    // A separately supported landing deck next to the marine observatory.
    const {x,z}=pad;
    for(const a of [-34,34])for(const b of [-34,34])put(x+a,z+b,-42,8,65,8,0xb56836);
    put(x,z,21,90,5,90,amber,0x384d54);
    solids.at(-1).pad=true;
    put(x-65,z,22,40,3,12,iron);
    for(const i of [-1,1])for(const j of [-1,1])put(x-112+i*25,z+j*28,-38,8,59,8,0xb56836);
    put(x-112,z,21,64,4,74,navy,iron);
    put(x-112,z-10,25,48,17,44,cream,0xc98639,6);
    put(x-129,z-20,42,4,31,4,red);
    put(x-129,z-20,73,5,3,5,cream);
    put(x-105,z,42,14,8,14,navy,0xb3c5ca);
    const result={solids,pad};
    harbours.set(t,result);
    return result;
  }
  function quayContact(t,x,z){
    let top=-Infinity,hit;
    for(const b of harbour(t).solids){
      if(Math.abs(x-b.x)>b.w/2+2||Math.abs(z-b.z)>b.d/2+2||b.y+b.h<=top)continue;
      top=b.y+b.h;hit=b;
    }
    if(!hit)return;
    const pad=!!hit.pad&&Math.hypot(x-hit.x,z-hit.z)<=26;
    return {y:top,landable:pad,pad,name:t.name+' H4',reason:'Harbour impact'};
  }
  // Neighbourhoods share one footprint description across LODs and collisions.
  function parcels(b){
    if(!b.split)return [b];
    const along=b.w>=b.d,span=along?b.w:b.d,half=(span-10)/2;
    return [-1,1].map(side=>({...b,
      x:b.x+(along?side*(span-half)/2:0),z:b.z+(along?0:side*(span-half)/2),
      w:along?half:b.w,d:along?b.d:half,h:side<0?b.h:Math.max(6,Math.floor(b.h*(.48+.4*b.a))),
      split:false}));
  }
  // Lots are indexed separately from the mesh so collisions never wait for streaming.
  const neighbourhoods=new WeakMap();
  function lot(t,i,j,small=false){
    if(Math.abs(i)>15||Math.abs(j)>12)return;
    let parcels=neighbourhoods.get(t);
    if(!parcels){parcels=new Map();neighbourhoods.set(t,parcels)}
    const id=i+32*j+(small?1024:0);
    if(!parcels.has(id))parcels.set(id,makeLot(t,i,j,small));
    return parcels.get(id);
  }
  function makeLot(t,i,j,small=false) {
    if(small ? Math.abs(i)>3||Math.abs(j)>3 : Math.abs(i)>15||Math.abs(j)>12)return;
    const k=t.salt+(small?19312:0), r=hash(i,j,k), a=hash(i,j,k+1);
    const dist=Math.hypot(i-(t.home?0:t.salt%11-5),j-(t.home?3:t.salt%7-3));
    const district=noise(i+t.i*33,j+t.j*32,5,k+19);
    const pad=!small&&((i===0&&j===6)||(i===-4&&j===2)||(i===5&&j===-4));
    if(!pad&&(r<.058||(!small&&(j===-8||district<.19||
        Math.hypot(i*.78,j)>12+district*6))))return;
    const edge=Math.max(Math.abs(i)/15,Math.abs(j)/12);
    const rim=t.plan===1?Math.abs(i+.4*j)/15:t.plan===2?Math.hypot(i*.77,j)/12:edge;
    if(!small&&!pad&&rim>.73&&district+.36*r<(rim-.73)*1.65)return;
    const hub=t.plan===1?Math.abs(i+j*.4)*1.15+Math.abs(j)*.4:
      t.plan===2?Math.min(Math.hypot(i+7,j-4),Math.hypot(i-6,j+4)):dist;
    const high=!small&&hub<(t.plan===3?3:7)&&a>.19;
    const w=pad?74:small?26+26*r:36+48*a;
    const d=pad?70:small?25+29*a:38+45*r;
    const industry=!small&&!pad&&!high&&j<-8&&i>1;
    const h=pad?162+4*j:small?7+10*r:industry?10+Math.floor(13*r):
        Math.round((high?45+315*(1-hub/8)*r*r:7+(t.plan===3?22:27+district*46)*r*r)*(1+.26*a));
    const split=!small&&!pad&&!industry&&h<65&&Math.max(w,d)>60&&hash(i,j,k+5)>.43;
    return {x:i*128+(pad?0:(hash(i,j,k+2)-.5)*(96-w)),
            z:j*128+(pad?0:(hash(i,j,k+3)-.5)*(96-d)),w,d,h,pad,a,r,split,industry};
  }
  // Pass the altitude to fly below a bridge instead of hitting its deck.
  function contact(x,z,alt=Infinity) {
    const t=nearest(x,z);
    let dx=x-t.x,dz=z-t.z;
    if(Math.abs(z-8704)<26&&Math.abs(x-15360)<1250){
      const lateral=Math.abs(x-15360);
      if(Math.abs(lateral-512)<17&&Math.abs(z-8704)>8)return {y:387,reason:'Span tower'};
      if(Math.abs(z-8704)<22&&alt>181)return {y:202,reason:'Bridge deck'};
    }
    const small=Math.abs(dx+12800)<620&&Math.abs(dz-11264)<620;
    if(small){dx+=12800;dz-=11264}
    const base=small?36:12;
    if(t.coast&&dx< -470&&dx> -1710&&dz>1650&&dz<3970){
      const pier=quayContact(t,dx,dz);
      if(pier)return pier;
    }
    const siteLot=lot(t,Math.round(dx/128),Math.round(dz/128),small);
    const b=siteLot?.split?parcels(siteLot).find(p=>Math.abs(dx-p.x)<=p.w/2+4&&Math.abs(dz-p.z)<=p.d/2+4):siteLot;
    if(b&&Math.abs(dx-b.x)<=b.w/2+4&&Math.abs(dz-b.z)<=b.d/2+4) {
      const pad=b.pad&&Math.hypot(dx-b.x,dz-b.z)<=26;
      return {y:base+b.h,landable:pad,pad,reason:'Building impact',name:t.name+' H'};
    }
    if(!small) {
      if(Math.abs(dx-2370)<39&&Math.abs(dz)<=1390)
        return {y:12.6,landable:true,name:t.name+' RWY',reason:'Runway impact'};
      for(const [cx,cz,w,d,h] of airport)if(Math.abs(dx-cx)<w/2+4&&Math.abs(dz-cz)<d/2+4)
        return {y:12+h,reason:'Terminal impact'};
    }
    const y=surface(x,z),n=roads.near(x,z);
    let solids=site(Math.floor(x/SITE),Math.floor(z/SITE))?.solids||[];
    if(n) {
      const deck=roadDeck(n,y);
      if(n.path.road&&Math.abs(n.lat)<=15&&deck.gap>-5&&(deck.gap<7||alt>deck.y-4))
        return {y:deck.y,landable:true,name:'Otoyol',reason:'Road impact'};
      const side=Math.abs(n.lat),span=n.path.spans.find(v=>n.s>v.from-5&&n.s<v.to+5);
      if(span&&Math.abs(side-17)<5&&Math.abs((n.s-span.from+span.bay/2)%span.bay-span.bay/2)<5)
        return {y:deck.y+TOWER,reason:'Bridge tower impact'};
      if(deck.gap>7&&Math.abs(n.s-Math.round(n.s/96)*96)<4&&(side<10&&!span||n.path.rail&&Math.abs(n.lat-72)<5))
        return {y:deck.y-3,reason:'Bridge pier impact'};
      if(n.path.rail&&deck.gap>7&&Math.abs(n.lat-72)<=6&&alt>deck.y-4)return {y:deck.y,reason:'Railway impact'};
      const slot=Math.round(n.s/STOP);
      if(Math.abs(n.s-slot*STOP)<200)solids=solids.concat(restStop(n.path,slot));
    }
    let highest=y;
    for(const b of solids) {
      const dx=x-b.x,dz=z-b.z,c=Math.cos(b.turn),s=Math.sin(b.turn);
      if(Math.abs(dx*c-dz*s)<=b.w/2+3&&Math.abs(dx*s+dz*c)<=b.d/2+3)
        highest=Math.max(highest,b.y+(b.lift||0)+b.h+(b.gable||0));
    }
    if(highest>y)return {y:highest,reason:'Building impact'};
    const r=rivers.near(x,z);
    return {y:Math.max(0,y),reason:y<=0?'Sea impact':r&&r.d<r.w?'River impact':'Terrain impact'};
  }
  const airport=[[2110,-400,110,380,26],[2110,0,34,34,63],[2110,0,52,52,70],
                 [2130,240,120,112,22],[2130,385,120,112,22],[2130,530,120,112,22]];
  return {region,hash,noise,city,nearest,cell,raw,height,surface,lot,parcels,harbour,contact,airport,smooth,
    rivers,roads,at,roadDeck,restStop,STOP,TOWER,site,SITE,lanes,snowline};
}
if(typeof module!=='undefined')module.exports=makeGeography;
