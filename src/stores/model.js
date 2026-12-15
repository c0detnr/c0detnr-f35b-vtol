'use strict';
// Work on the player's belly mesh only. Split boundary triangles once, interpolating
// their normals and UVs. The GLB and the instanced aircraft on deck stay intact.
function openStoreWell(){
 const skin=body.children.find(o=>o.material===bellyPaint);
 const src=skin.geometry, {position:p,normal:n,uv}=src.attributes;
 const vertices=[],indices=[];
 for(let i=0;i<p.count;i++)vertices.push([p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),uv.getX(i),uv.getY(i)]);
 const bounds=[[0,-.815,1],[0,.815,-1],[2,-2.49,1],[2,-.19,-1]];
 function emit(poly){
  for(let j=2;j<poly.length;j++)indices.push(poly[0],poly[j-1],poly[j])
 }
 for(let i=0;i<src.index.count;i+=3){
  let poly=Array.from(src.index.array.subarray(i,i+3));
  for(const [axis,edge,sign] of bounds){
   if(!poly.length)break;
   const inside=[],outside=[];
   let a=poly.at(-1),da=(vertices[a][axis]-edge)*sign;
   for(const b of poly){
    const db=(vertices[b][axis]-edge)*sign;
    if(da*db<0){
     const t=da/(da-db),id=vertices.length;
     vertices.push(vertices[a].map((v,k)=>mix(v,vertices[b][k],t)));
     inside.push(id);outside.push(id)
    }
    if(db>=0)inside.push(b);
    if(db<=0)outside.push(b);
    a=b;da=db
   }
   emit(outside);poly=inside
  }
 }
 const g=new T.BufferGeometry();
 for(const [name,start,len] of [['position',0,3],['normal',3,3],['uv',6,2]])
  g.setAttribute(name,new T.Float32BufferAttribute(vertices.flatMap(v=>v.slice(start,start+len)),len));
 g.setIndex(indices);skin.geometry=g
}

function buildStores(){
 openStoreWell();
 const root=group(aircraft),fixed=group(root),doors=[],mounts=[],carriage=group(root);
 root.name='c0detnr • STORES';
 const coat=new T.MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.51,side:T.DoubleSide});
 const skin=0x69747c,light=0xb7c1c5,dark=0x343e47,carbon=0x182127,black=0x090f14,
       silver=0x899399,brass=0xc29b58;
 // Bake the entire finish, including fasteners, into one vertex-coloured mesh per rigid part.
 function bake(part){
  part.updateMatrixWorld(true);
  const inv=part.matrixWorld.clone().invert(),matrix=new T.Matrix4(),v=[],colors=[],temp=new Set();
  part.traverse(o=>{
   if(!o.isMesh)return;
   const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
   g.applyMatrix4(matrix.multiplyMatrices(inv,o.matrixWorld));
   const a=g.attributes.position,col=o.material.color;
   for(let j=0;j<a.count;j++){v.push(a.getX(j),a.getY(j),a.getZ(j));colors.push(col.r,col.g,col.b)}
   g.dispose();if(o.geometry!==cube)temp.add(o.geometry)
  });
  for(const g of temp)g.dispose();
  part.clear();
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();geo.computeBoundingSphere();return geo
 }
 function solid(p){
  const m=mesh(p,bake(p),coat);m.receiveShadow=true;return m
 }
 // Cross sections along local Z. A ring is a number of sides or a unit outline, and the end caps are closed.
 function shell(parent,color,sections,ring=10,x=0,y=0){
  const pts=[],idx=[];
  if(ring>0)ring=Array.from({length:ring},(_,i)=>[Math.sin((i+.5)*2*PI/ring),Math.cos((i+.5)*2*PI/ring)]);
  const sides=ring.length;
  for(const [z,w,h=w] of sections)for(const [u,v] of ring)pts.push([x+w*u,y+h*v,z]);
  const end=pts.length-sides;
  for(let i=0;i<end;i++){
   const j=(i+1)%sides?i+1:i+1-sides;
   idx.push(i,i+sides,j,j,i+sides,j+sides)
  }
  for(let j=2;j<sides;j++)idx.push(0,j-1,j,end,end+j,end+j-1);
  return face(parent,color,pts,idx)
 }
 function cheek(p,col,x,w,yz){
  const pts=[...yz.map(([y,z])=>[x-w,y,z]),...yz.map(([y,z])=>[x+w,y,z])],n=yz.length,idx=[];
  for(let i=0;i<n;i++){
   const j=(i+1)%n;
   idx.push(i,j,i+n,j,j+n,i+n);
   if(i>1)idx.push(0,i,i-1,n,n+i-1,n+i)
  }
  face(p,col,pts,idx)
 }
 function band(p,color,z,r,len=.04,h=r,sides=10){
  shell(p,color,[[z,r,h],[z+len,r,h]],sides)
 }
 // Flat surfaces around the body, at angles from the top. Outline points are [radius, z].
 function fins(p,angles,col,outline,t=.007){
  for(const a of angles){
   const g=group(p);g.rotation.z=a;cheek(g,col,0,t,outline)
  }
 }
 const X=[1,3,5,7].map(i=>i*PI/4),sides=[PI/2,-PI/2];
 const boxy=[[-.86,1],[.86,1],[1,.86],[1,-.86],[.86,-1],[-.86,-1],[-1,-.86],[-1,.86]];
 // Real proportions. The two bay stores are scaled to the 2.3 m bay; the others are full size.
 function model(id){
  const p=new T.Group();
  if(id===1){ // GAU-22/A: four barrels, muzzle clamp and rotor behind the pod's port
   for(const [x,y] of [[0,1],[1,0],[0,-1],[-1,0]]){
    shell(p,silver,[[0,.021],[.36,.024]],8,x*.044,y*.044);
    shell(p,black,[[-.002,.013],[.01,.013]],8,x*.044,y*.044)
   }
   band(p,dark,.035,.073,.035,.073,12);band(p,dark,.2,.076,.17,.076,12);
   shell(p,silver,[[.01,.016],[.36,.016]],6);
   return bake(p)
  }else if(id===2){ // AGM-88G: fat motor, long ogive, side strakes and small tail fins, no mid-body wings
   shell(p,light,[[-1.6,.121],[-1.38,.14],[-1.1,.146],[1.8,.146],[1.9,.128]],16);
   shell(p,skin,[[-2.15,.006],[-2.08,.028],[-1.94,.064],[-1.77,.098],[-1.6,.121]],16);
   band(p,dark,-1.62,.1225,.03,.1235,16);
   for(const z of [-.95,-.12,1.25])band(p,silver,z,.1475,.025,.1475,16);
   band(p,brass,-.84,.1475,.045,.1475,16);
   fins(p,sides,skin,[[.13,-1.12],[.205,-.72],[.205,1.02],[.13,1.16]],.011);
   fins(p,X,skin,[[.13,1.36],[.33,1.6],[.33,1.79],[.13,1.84]],.009);
   band(p,black,1.9,.1,.008,.1,16)
  }else if(id===3){ // AIM-9X: thin body, seeker dome, small fixed foreplanes and clipped tail fins
   shell(p,light,[[-1.5,.047],[-1.36,.0635],[1.42,.0635]],14);
   shell(p,black,[[-1.6,.01],[-1.585,.027],[-1.55,.041],[-1.5,.047]],14);
   band(p,silver,-1.5,.049,.02,.051,14);
   for(const z of [-1.02,-.5,.96])band(p,dark,z,.0645,.018,.0645,14);
   band(p,brass,-.42,.0645,.035,.0645,14);band(p,0x8a5f3a,.2,.0645,.035,.0645,14);
   fins(p,X,skin,[[.055,-.98],[.15,-.85],[.15,-.78],[.055,-.76]],.005);
   fins(p,X,skin,[[.055,1.08],[.222,1.22],[.222,1.36],[.055,1.4]],.006);
   fins(p,X,dark,[[.055,1.4],[.09,1.4],[.09,1.46],[.055,1.46]],.012);
   band(p,black,1.42,.045,.006,.045,14)
  }else if(id>5){ // AGM-154: square body, wedge nose, six tail surfaces. 6 carries its wings folded, 7 has them out.
   shell(p,light,[[-1.42,.165,.165],[1.1,.165,.165],[1.62,.125,.13],[1.75,.12,.125]],boxy);
   shell(p,skin,[[-2.35,.012,.008],[-2.24,.056,.04],[-2,.11,.09],[-1.7,.15,.142],[-1.42,.165,.165]],boxy);
   for(const z of [-1.42,-.72,.5,1.08])band(p,dark,z,.167,.014,.167,boxy);
   band(p,brass,-1.2,.167,.04,.167,boxy);
   box(p,skin,0,.172,-.1,.15,.03,1.5);
   for(const d of [-1,1])id===6?
    slab(p,silver,[[d*.075,.196,-.62],[d*.16,.196,-.56],[d*.16,.196,.68],[d*.095,.196,.7]],.022):
    slab(p,silver,[[d*.05,.196,-.42],[d*1.345,.196,-.2],[d*1.345,.196,-.06],[d*.05,.196,-.16]],.022);
   fins(p,X,skin,[[.13,1.3],[.38,1.55],[.38,1.7],[.13,1.7]],.009);
   fins(p,sides,skin,[[.11,1.42],[.28,1.57],[.28,1.7],[.11,1.7]],.008);
   band(p,black,1.75,.09,.006,.09,12)
  }else if(id===4){ // GBU-32: 1000 lb bomb body, strap-on strakes, and a tapering guidance tail with four fins
   const green=0x5d6650;
   shell(p,green,[[-1.1,.02],[-1.07,.036],[-.96,.066],[-.8,.096],[-.6,.118],[-.4,.1285],[.22,.1285],[.5,.114]],16);
   shell(p,silver,[[-1.12,.013],[-1.06,.026]],10);
   shell(p,light,[[.42,.121],[.5,.12],[.94,.073],[1.08,.071]],14);
   band(p,dark,.42,.122,.018,.122,14);band(p,black,1.08,.05,.006,.05,12);
   band(p,0xd8b83e,-.86,.0885,.03,.094,16);
   for(const z of [-.38,.2])band(p,dark,z,.131,.035,.131,16);
   fins(p,X,light,[[.12,-.46],[.168,-.36],[.168,.18],[.12,.28]],.008);
   fins(p,X,light,[[.08,.66],[.182,.8],[.182,1.02],[.065,1.04]],.006);
   for(const z of [-.2,.1])box(p,carbon,0,.14,z,.03,.05,.05)
  }else{ // AIM-120C: long slim body, pointed radome, clipped mid-body wings and tail fins
   shell(p,0xd9dcd8,[[-1.1,.004],[-1.04,.017],[-.94,.034],[-.82,.048],[-.72,.0535]],14);
   shell(p,light,[[-.72,.0535],[1.08,.0535],[1.1,.046]],14);
   for(const z of [-.72,-.3,.4,.78])band(p,dark,z,.0545,.012,.0545,14);
   band(p,0xd8b83e,-.56,.0545,.028,.0545,14);band(p,0x8a5f3a,.46,.0545,.028,.0545,14);
   fins(p,X,light,[[.045,-.1],[.134,.07],[.134,.1],[.045,.12]],.005);
   fins(p,X,light,[[.045,.84],[.134,.94],[.134,1.03],[.045,1.05]],.005);
   for(const z of [-.45,.3])box(p,carbon,0,.066,z,.022,.04,.05);
   band(p,black,1.1,.036,.005,.036,12)
  }
  // Stencilled data plates on both flanks of the larger stores.
  const width={2:.1465,4:.1285,6:.1655,7:.1655}[id];
  if(width)for(const side of [-1,1]){
   box(p,carbon,side*width,0,-.28,.006,.06,.2);
   for(let j=0;j<6;j++)box(p,light,side*(width+.003),.005,-.36+j*.027,.004,(id+j)%3?.024:.04,.011);
   box(p,brass,side*(width+.003),0,-.195,.004,.044,.018)
  }
  return bake(p)
 }
 // Both leaves sample the same seam in aircraft coordinates. The small gap
 // keeps their bevels separate as they pivot. Each end also has a stepped cut.
 function doorSkin(plate,side){
  const outline=[[.814,-1.15],[.685,-1.15],[.60,-1.07],[.51,-1.15],
   [.30,-1.15],[.212,-1.07],[.126,-1.15],[.009,-1.15]];
  // Extend the fuselage finish into the end cuts, with a narrow recessed line.
  for(const end of [-1,1]){
   const points=[],indices=[];
   for(const [x,z] of outline){
    const px=(x===.009?0:x)*side,pz=-1.34-end*z;
    points.push([px,end<0?-1.03:-1.061,-1.34+end*1.255],
     [px,-1.084,pz+end*.013],[px,-1.021,pz+end*.013]);
    const i=points.length-6;
    if(i>=0)indices.push(i,i+1,i+3,i+1,i+4,i+3,i+1,i+2,i+4,i+2,i+5,i+4)
   }
   face(fixed,skin,points,indices)
  }
  const tooth=.38;
  for(let i=0;i<5;i++){
   const z=-.95+i*tooth;
   for(const [t,x] of [[0,0],[.16,.091],[.34,.091],[.66,-.091],[.84,-.091]])
    outline.push([.009+x*side,z+t*tooth])
  }
  outline.push([.009,.95],[.009,1.15],[.126,1.15],[.212,1.07],[.30,1.15],
   [.51,1.15],[.60,1.07],[.685,1.15],[.814,1.15]);
  const contour=outline.map(([x,z])=>new T.Vector2((x-.424)*side,z));
  const n=contour.length,tri=T.ShapeUtils.triangulateShape(contour,[]).flat();
  // Offset the perimeter along its corner bisectors, preserving the chevrons.
  function ringAt(inset,height){
   return contour.map((v,i)=>{
    const a=contour[(i+n-1)%n],b=contour[(i+1)%n];
    const u=v.clone().sub(a).normalize(),w=b.clone().sub(v).normalize();
    const d=inset*side/(1+u.dot(w));
    return [v.x+(u.y+w.y)*d,height,v.y-(u.x+w.x)*d]
   })
  }
  function bandBetween(a,b,col){
   const idx=[];
   for(let i=0;i<n;i++){
    const j=(i+1)%n;
    idx.push(i,j,i+n,j,j+n,i+n)
   }
   face(plate,col,a.concat(b),idx)
  }
  const edge=ringAt(0,-.014),back=ringAt(0,.018),chamfer=ringAt(.007,-.02);
  const border=ringAt(.039,-.02),field=ringAt(.047,-.02),inlay=ringAt(.055,.027);
  bandBetween(edge,back,dark);bandBetween(edge,chamfer,0x89949a);
  bandBetween(chamfer,border,0x7b878e);bandBetween(border,field,0x404950);
  face(plate,skin,field,tri);
  bandBetween(back,inlay,skin);face(plate,dark,inlay,tri)
 }
 // The well ends forward of the main undercarriage. Hinges swing out from the spine.
 box(fixed,carbon,0,-.431,-1.34,1.68,.08,2.39);
 for(const z of [-2.51,-.17])box(fixed,dark,0,-.734,z,1.68,.61,.048);
 box(fixed,dark,0,-.738,-1.34,.073,.55,2.34);
 // Recessed seals behind the central joint and the chevron end cuts.
 box(fixed,carbon,0,-1.019,-1.34,.219,.02,2.309);
 for(const z of [-2.45,-.23])box(fixed,carbon,0,-1.019,z,1.635,.02,.142);
 for(const side of [-1,1]){
  const x=side*.814;
  box(fixed,dark,x,-.74,-1.34,.047,.63,2.38);
  for(let j=0;j<7;j++){
   const z=-2.35+j*.335;
   box(fixed,silver,side*.772,-.73,z,.043,.55,.036);
   box(fixed,skin,side*.41,-.49,z,.74,.044,.034)
  }
  box(fixed,black,side*.406,-.535,-1.34,.18,.105,2.12);
  for(const d of [-1,1])box(fixed,silver,side*.406+d*.083,-.596,-1.34,.034,.042,2.09);
  // Recessed shuttle, guide rods and paired saddle clamps move as a single batch.
  for(const d of [-1,1]){
   const z=-1.34+d*.54;
   box(carriage,silver,side*.406,-.30,z,.067,.58,.083);
   box(carriage,dark,side*.406,-.592,z,.37,.065,.115);
   box(carriage,brass,side*.406,-.631,z,.22,.021,.093)
  }
  const door=group(root,x,-1.066,-1.34);doors.push(door);
  const plate=group(door,-side*.39,0,0);

  doorSkin(plate,side);
  for(let j=0;j<5;j++){
   const z=-.92+j*.46;
   box(plate,silver,.023*side,.04,z,.574,.026,.037);
   box(plate,carbon,side*.354,.032,z,.087,.079,.126);
   for(const d of [-1,1])box(plate,light,d*.279,-.021,z,.017,.004,.017)
  }
  for(let j=0;j<3;j++)box(plate,brass,-side*.25,-.023,.69+.068*j,.09,.007,.031).rotation.y=.4;
  // Inlaid service panel with contrasting bevel, ID bars and fasteners.
  box(plate,dark,0,-.021,-.44,.388,.006,.72);
  box(plate,silver,0,-.025,-.44,.365,.005,.696);
  box(plate,skin,0,-.029,-.44,.33,.004,.657);
  for(const k of [-1,1])for(const j of [-1,1])
   box(plate,carbon,k*.132,-.033,-.44+j*.28,.019,.007,.02);
  for(let j=0;j<5;j++)box(plate,dark,.035,-.022,.28+.051*j,.26,.008,.018);
  solid(door);
  mounts.push({id:side<0?4:5,side,at:vec(side*.408,side<0?-.8:-.735,-1.34)});
  // The store sits ahead of its pylon where its tail fins would meet a lowered flaperon.
  for(const [id,span,y,z,len,ahead,up] of [[2,2.55,-.706,.99,1,0,0],[6,3.64,-.526,1.39,.82,.29,0],[3,4.74,-.39,1.55,.5,.29,.066]]){
   const x=side*span,base=y+.216;
   cheek(fixed,skin,x,.081,[[.067,z-.44*len],[.067,z+.91*len],[base,z+.72*len],[base,z-.77*len]]);
   cheek(fixed,dark,x,.098,[[base+.04,z-.74*len],[base+.04,z+.74*len],[base-.061,z+.68*len],[base-.061,z-.79*len]]);
   for(const d of [-1,1]){
    box(fixed,silver,x,base-.049,z+d*.49*len,.234,.075,.174);
    box(fixed,carbon,x,base+.014,z+d*.49*len,.204,.063,.043)
   }
   mounts.push({id,side,at:vec(x,y+up,z-ahead)})
  }
 }
 // Centreline GAU-22/A pod between the main gear bays, clear of the store doors ahead of it.
 const belly=-1.05,hull=[[-1,.2],[1,.2],[1,-.28],[.74,-.78],[.36,-1],[-.36,-1],[-.74,-.78],[-1,-.28]];
 shell(fixed,skin,[[.15,.13,.2],[.5,.25,.3],[.95,.31,.37],[1.8,.31,.37],[2.55,.2,.24],[3,.03,.05]],hull,0,belly);
 for(const z of [.95,1.36,1.8])shell(fixed,dark,[[z,.3115,.3715],[z+.012,.3115,.3715]],hull,0,belly);
 shell(fixed,black,[[.11,.086],[.15,.086]],12,0,belly-.1);
 for(const side of [-1,1]){
  for(let j=0;j<4;j++)box(fixed,black,side*.308,belly-.13,1.46+j*.075,.012,.09,.035);
  for(const z of [1.02,1.29])box(fixed,silver,side*.309,belly-.05,z,.008,.016,.016)
 }
 // The nose fairing hinges at its lower edge and drops clear of the muzzles.
 const shutter=group(root,0,belly-.2,.15);
 shell(shutter,skin,[[-.22,.05,.07],[0,.13,.2]],hull,0,.2);
 solid(shutter);
 mounts.push({id:1,side:0,at:vec(0,belly-.1,0)});
 solid(fixed);solid(carriage);
 const batches=[null];
 for(let i=1;i<=7;i++){
  const batch=new T.InstancedMesh(model(i),coat,8);
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);batch.frustumCulled=false;
  batch.count=0;scene.add(batch);batches.push(batch)
 }
 const pose=new T.Object3D();
 function put(id,pos,rotation,scale=1,spin=0){
  const b=batches[id];
  pose.position.copy(pos);pose.quaternion.copy(rotation);pose.rotateX(spin);
  pose.scale.setScalar(scale);pose.updateMatrix();b.setMatrixAt(b.count++,pose.matrix)
 }
 function begin(open,cover=0){
  shutter.rotation.x=-1.75*smooth(cover);
  root.visible=s.cam;
  carriage.visible=open>0;
  carriage.position.y=-.48*smooth(clamp((open-.61)/.39));
  for(let i=1;i<=7;i++)batches[i].count=0;
  for(const d of doors)d.rotation.z=Math.sign(d.position.x)*smooth(open)*1.61
 }
 function finishFrame(){
  for(let i=1;i<=7;i++){
   const b=batches[i];b.visible=b.count>0;
   if(b.visible)b.instanceMatrix.needsUpdate=true
  }
 }
 return {root,carriage,shutter,mounts,doors,batches,begin,put,finishFrame}
}
