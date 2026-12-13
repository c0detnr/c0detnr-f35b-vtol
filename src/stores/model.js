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
       silver=0x899399,brass=0xc29b58,ice=0x78c6cc;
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
 // Cross sections along local Z. Each shell has its own shoulder, waist and end caps.
 function shell(parent,color,sections,sides=10,x=0,y=0){
  const pts=[],idx=[];
  for(const [z,w,h=w] of sections){
   for(let i=0;i<sides;i++){
    const a=(i+.5)*2*PI/sides;
    pts.push([x+w*Math.sin(a),y+h*Math.cos(a),z])
   }
  }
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
 function vanes(p,n,r,z,w,h,col,offset=0){
  for(let i=0;i<n;i++){
   const a=group(p);a.rotation.z=i*PI*2/n+offset;
   cheek(a,col,0,.014,[[r,z],[r+h,z+w*.56],[r+h,z+w],[r,z+w*.84]])
  }
 }
 function model(id){
  const p=new T.Group();
  if(id===1){
   // Flush shoulder aperture. Its shutter is a separate rigid panel.
   shell(p,carbon,[[-.06,.077,.037],[.048,.11,.059],[.53,.125,.057],[.66,.09,.04]],8);
   band(p,dark,-.068,.066,.042,.041,10);
   band(p,silver,-.069,.053,.009,.033,10);
   band(p,black,-.07,.05,.008,.029,10);
   for(const side of [-1,1])box(p,dark,.103*side,.018,.31,.019,.043,.42);
   return bake(p)
  }else if(id===2){ // COMET • ceramic forward shell, segmented collar and swept shoulders
   shell(p,light,[[-1.62,.022],[-1.48,.093],[-1.21,.158],[-.98,.18],[1.17,.18],[1.39,.143]],12);
   shell(p,skin,[[-1.635,.016],[-1.5,.09],[-1.28,.15],[-1.17,.169]],12);
   band(p,dark,-1.17,.171,.06,.171,12);
   band(p,brass,-.94,.184,.072,.184,12);
   band(p,silver,.58,.184,.47,.184,12);
   vanes(p,4,.14,-.62,1.28,.126,silver,PI/4);
   vanes(p,4,.135,.81,.64,.245,skin,PI/4);
   for(let j=0;j<3;j++)band(p,carbon,1.07+j*.05,.183,.022,.183,12);
   band(p,dark,1.34,.157,.11);band(p,black,1.45,.132,.01);band(p,brass,1.462,.08,.008)
  }else if(id===3){ // VIPER • satin grey, smoked tip, two-tone swept facets
   shell(p,light,[[-1.35,.036],[-1.17,.094],[-.91,.129],[.94,.129],[1.16,.106]],12);
   shell(p,carbon,[[-1.38,.022],[-1.32,.066],[-1.17,.099],[-1.02,.12]],12);
   band(p,silver,-1.02,.125,.094,.125,12);
   band(p,brass,-.84,.132,.043,.132,12);
   band(p,skin,.64,.132,.39,.132,12);
   vanes(p,4,.099,.55,.63,.215,skin,PI/4);
   vanes(p,4,.092,-.76,.36,.108,dark,PI/4);
   for(const z of [-.42,.44,1.02])band(p,carbon,z,.133,.018,.133,12);
   band(p,dark,1.07,.12,.115,.12,12);
   band(p,black,1.18,.089,.012,.089,12);
   for(const d of [-1,1])box(p,silver,d*.117,-.035,.08,.026,.025,1.05)
  }else if(id===6){ // TALON • graphite facets and a broad swept silhouette
   shell(p,skin,[[-1.44,.018,.02],[-1.12,.136,.088],[-.78,.172,.15],[.81,.172,.15],[1.21,.12,.12]],8);
   shell(p,dark,[[-1.45,.02,.02],[-1.12,.142,.096],[-.92,.165,.131]],8);
   for(const d of [-1,1]){
    const wing=group(p);wing.rotation.z=d*1.39;
    cheek(wing,silver,0,.018,[[.1,-.61],[.39,.55],[.395,.88],[.12,.64]]);
    cheek(wing,carbon,0,.019,[[.32,.317],[.39,.55],[.395,.88],[.321,.814]]);
    box(p,light,d*.139,-.056,.008,.047,.024,1.34)
   }
   vanes(p,4,.08,.72,.54,.18,dark,PI/4);
   band(p,brass,-.68,.177,.053,.154,8);
   band(p,carbon,.62,.178,.08,.155,8);
   band(p,silver,1.12,.138,.092,.133,8);
   band(p,black,1.209,.101,.013,.101,8);
  }else if(id===4){ // TITAN • wide faceted carapace, lock bands and four corner skids
   shell(p,dark,[[-1.02,.146,.09],[-.87,.25,.17],[-.57,.29,.203],[.61,.29,.203],[.94,.23,.15],[1,.13,.1]],8);
   for(const z of [-.57,.37]){
    band(p,silver,z,.30,.195,.214,8);band(p,brass,z+.075,.305,.045,.218,8)
   }
   for(const d of [-1,1]){
    cheek(p,skin,d*.264,.029,[[-.063,-.72],[.066,-.56],[.066,.6],[-.033,.79],[-.066,.63]]);
    for(const k of [-1,1])box(p,carbon,d*.165,k*.16,0,.072,.053,1.49)
   }
   for(let j=0;j<5;j++)box(p,silver,0,-.191,-.24+j*.114,.16,.02,.05)
  }else{ // NOVA • fluted petals around an inset array
   shell(p,carbon,[[-.9,.11],[-.67,.212],[.64,.212],[.89,.127]],12);
   for(let i=0;i<6;i++){
    const petal=group(p);petal.rotation.z=i*PI/3;
    shell(p,i%2?light:silver,[[-.76,.03,.022],[-.54,.106,.074],[.45,.106,.074],[.76,.057,.026]],6,0,.183);
    box(p,dark,0,.247,-.06,.052,.012,.83);
    box(p,ice,0,.255,.245,.025,.008,.14)
   }
   for(const z of [-.54,.39])band(p,dark,z,.267,.122,.267,12);
   band(p,ice,.825,.16,.033,.16,12)
  }
  // A recessed data plate, serial bars and inspection marks on both flanks.
  const width=[0,0,.175,.126,.273,.255,.16][id],z=[0,0,.22,-.236,0,-.18,-.32][id];
  for(const side of [-1,1]){
   box(p,carbon,side*width,0,z,.008,.072,.222);
   for(let j=0;j<6;j++){
    const l=(id+j)%3===0?.048:.027;
    box(p,light,side*(width+.005),.005,z-.081+j*.027,.004,l,.011)
   }
   box(p,brass,side*(width+.005),0,z+.087,.004,.055,.023);
   for(const k of [-1,1])box(p,dark,side*width,.025,z+k*.145,.008,.017,.018)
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
  mounts.push({id:side<0?4:5,side,at:vec(side*.408,-.814,-1.34)});
  for(const [id,span,y,z,len] of [[2,2.55,-.706,.99,1],[6,3.64,-.526,1.39,.82],[3,4.74,-.39,1.82,.63]]){
   const x=side*span,base=y+.216;
   cheek(fixed,skin,x,.081,[[.067,z-.44*len],[.067,z+.91*len],[base,z+.72*len],[base,z-.77*len]]);
   cheek(fixed,dark,x,.098,[[base+.04,z-.74*len],[base+.04,z+.74*len],[base-.061,z+.68*len],[base-.061,z-.79*len]]);
   for(const d of [-1,1]){
    box(fixed,silver,x,base-.049,z+d*.49*len,.234,.075,.174);
    box(fixed,carbon,x,base+.014,z+d*.49*len,.204,.063,.043)
   }
   mounts.push({id,side,at:vec(x,y,z)})
  }
 }
 // Follow the slope of the ZM144 shoulder, clear of the canopy and fan.
 const shoulder=vec(-1.222,.465,-2.979),tilt=.318;
 const bed=group(fixed,...shoulder.toArray());
 bed.rotation.z=tilt;
 shell(bed,skin,[[-.176,.094,.019],[-.055,.171,.061],[.54,.21,.085],[.87,.171,.066],[1.28,.046,.038]],8,0,-.063);
 box(bed,black,0,.021,.351,.244,.018,.605);
 for(const side of [-1,1]){
  box(bed,skin,.139*side,.031,.319,.047,.066,.696);
  box(bed,silver,.127*side,.066,.344,.009,.005,.56);
 }
 const pivot=group(root,...shoulder.toArray());pivot.rotation.z=tilt;
 const shutter=group(pivot,0,.067,.679);
 shell(shutter,skin,[[-.754,.114,.009],[-.684,.153,.021],[-.042,.153,.019],[.018,.129,.011]],8);
 // Bevel the front lip into the skin so the aperture vanishes when shut.
 cheek(shutter,skin,0,.111,[[-.011,-.709],[.006,-.745],[-.064,-.829],[-.071,-.741]]);
 box(shutter,carbon,0,-.016,-.348,.236,.01,.64);
 for(const side of [-1,1]){
  box(shutter,dark,.12*side,.018,-.36,.008,.005,.58);
  for(const z of [-.1,-.625])box(shutter,silver,.101*side,.021,z,.016,.003,.016)
 }
 solid(shutter);
 const at=vec(0,.027,0).applyQuaternion(pivot.quaternion).add(shoulder);
 mounts.push({id:1,side:-1,at});
 solid(fixed);solid(carriage);
 const batches=[null];
 for(let i=1;i<=6;i++){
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
  shutter.rotation.x=.34*smooth(cover);
  root.visible=s.cam;
  carriage.visible=open>0;
  carriage.position.y=-.48*smooth(clamp((open-.61)/.39));
  for(let i=1;i<=6;i++)batches[i].count=0;
  for(const d of doors)d.rotation.z=Math.sign(d.position.x)*smooth(open)*1.61
 }
 function finishFrame(){
  for(let i=1;i<=6;i++){
   const b=batches[i];b.visible=b.count>0;
   if(b.visible)b.instanceMatrix.needsUpdate=true
  }
 }
 return {root,carriage,shutter,mounts,doors,batches,begin,put,finishFrame}
}
