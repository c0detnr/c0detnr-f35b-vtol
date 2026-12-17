const test=require('node:test'),{assert,ctxStub}=require('./harness.cjs');

// Where a direction in the aircraft frame crosses the combiner, in HUD canvas units from its centre.
function onGlass(x,y){
 cabin.updateMatrixWorld(true);
 const sight=new T.Raycaster(head.position.clone(),vec(x,y,-1).normalize());
 const hit=sight.intersectObject(sym)[0];
 return hit&&sym.worldToLocal(hit.point.clone()).multiplyScalar(hudUnits)
}
// Extents of everything written on the readout canvas, in the same units.
function readoutExtents(){
 const old={fillText:ctxStub.fillText,roundRect:ctxStub.roundRect},box=[0,0,0,0];
 const grow=(l,t,r,b)=>{box[0]=Math.min(box[0],l);box[1]=Math.max(box[1],-t);box[2]=Math.max(box[2],r);box[3]=Math.min(box[3],-b)};
 const size=()=>+/(\d+)px/.exec(ctxStub.font)[1];
 const panels=renderPanels;renderPanels=()=>{};
 ctxStub.fillText=(t,x,y,limit=1e9)=>{const w=Math.min(limit,String(t).length*size()*.6)/2;grow(x-w,y-size()/2,x+w,y+size()/2)};
 ctxStub.roundRect=(x,y,w,h)=>grow(x,y,x+w,y+h);
 refreshDisplays();renderPanels=panels;Object.assign(ctxStub,old);return box
}
function fly(start){
 action('reset');worldAtlasV5.start(s,start);viewPreset(1);s.lookFollow=false;manualLook=true;s.motion=false;render3d(s,1)
}

test('HUD symbology is seen through the glass and moves against it with the head',()=>{
 fly('isles');
 const centre=onGlass(0,0),still=sym.material.uniforms.slide.value.clone();
 assert(Math.abs(centre.x)<1);
 for(const [pose,sign] of [[()=>{lookX=.35},1],[()=>{lookX=-.35},-1],[()=>{lookX=0;leanOffset.x=.11},1]]){
  pose();render3d(s,1);
  const boresight=onGlass(0,0),text=sym.material.uniforms.slide.value;
  assert(boresight.x*sign>15,'distant symbology did not shift on the glass');
  assert((text.x-still.x)*sign>12,'readouts stayed glued to the glass');
  assert(Math.abs(text.x)<=Math.abs(boresight.x)+.01)
 }
});

test('HUD readouts stay inside the glass in every profile, size and head position',()=>{
 const half=hudPane.map(v=>v/2*hudUnits);
 for(const [start,prepare] of [['isles',()=>{}],['approach',()=>{}],['roof',()=>action('hover')]]){
  fly(start);prepare();
  const [l,t,r,b]=readoutExtents();
  assert(r>300&&t>150,'readouts were not drawn');
  for(const size of [100,140,180])for(const look of [[0,0],[1.1,.2],[-1.1,-.4]])for(const lean of [[0,0,0],[.11,.09,-.145],[-.11,-.055,.035]]){
   s.hudSize=size;[lookX,lookY]=look;leanOffset.set(...lean);render3d(s,1);
   const {x,y}=sym.material.uniforms.slide.value;
   assert(l+x>-half[0]&&r+x<half[0]&&b+y>-half[1]&&t+y<half[1],[start,size,look,lean].join(' '))
  }
 }
});

test('the flight path marker sits on the true flight path at any HUD size',()=>{
 fly('isles');
 for(const size of [100,140,180]){
  s.hudSize=size;s.orientation.setFromEuler(new T.Euler(.07,-.6,-.4,'YXZ'));
  s.velocity.set(3,5,-140).applyAxisAngle(axisY,-.6);render3d(s,.0001);
  const way=s.velocity.clone().applyQuaternion(s.orientation.clone().invert()),{marker,angle}=sym.material.uniforms;
  assert(Math.abs(marker.value.x/angle.value-way.x/-way.z)<.001&&Math.abs(marker.value.y/angle.value-way.y/-way.z)<.001)
 }
 s.hudSize=140;s.motion=true;action('reset')
});

test('VX35 has one coated HUD, with a fixed lower mount and independent brightness',()=>{
 fly('isles');
 const root=vx35.nodes.HUD,mount=sym.parent;
 assert.equal(mount.parent,root);
 assert.equal(mount.rotation.x,-9*rad);
 const panes=[];
 root.traverse(o=>{if(o.material?.transparent)panes.push(o)});
 assert.equal(panes.length,2);
 const glass=panes.find(o=>o!==sym);assert.equal(glass.geometry,sym.geometry);
 const bottom=()=>mount.localToWorld(vec(0,-.143,0));
 s.hudSize=100;s.hudAuto=false;s.hudBright=.35;updateHud();
 const fixed=bottom();assert.equal(sym.material.uniforms.power.value,.35);
 s.hudSize=180;s.hudBright=.8;updateHud();
 assert.equal(root.scale.x,1.8);assert(bottom().distanceTo(fixed)<1e-7);
 assert.equal(sym.material.uniforms.power.value,.8)
});
