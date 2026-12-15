const {test}=require('node:test');
const {assert,noop,ctxStub}=require('./harness.cjs');
const weapons=['GAU-22/A','AGM-88G','AIM-9X','GBU-32 JDAM','AIM-120C','AGM-154 JSOW'];
function start(){action('reset');worldAtlasV5.start(s,'port');s.windOn=false}
function fly(seconds){for(let t=0;t<seconds;t+=.05){advanceClock(.05);render3d(s,.05)}}
test('stores page and overlay show the real weapon names',()=>{
 start();action('stores');viewPreset(3);render3d(s,1);
 weapons.forEach((name,i)=>{
  const words=[];action('store:'+(i+1));
  ctxStub.fillText=t=>words.push(String(t));render3d(s,.1);storesOverlay();ctxStub.fillText=noop;
  assert(words.some(w=>w.startsWith(name+'  ')),name+' overlay');
  weapons.forEach((n,k)=>assert(words.includes(k+1+' '+n),n+' page'));
  assert(!words.some(w=>/PULSE-25|COMET|VIPER|TITAN|NOVA|TALON/.test(w)))
 })
});
test('every weapon still fires from its station',()=>{
 for(let i=1;i<=6;i++){
  start();viewPreset(5);action('store:'+i);fly(1);action('preview');fly(.3);
  assert(stores.active,weapons[i-1]);fly(5);assert(!stores.active&&stores.state(stores.current)==='READY',weapons[i-1])
 }
});
test('bay stores fit between the doors and the gun pod clears the deck',()=>{
 const box=m=>{const g=stores.model.batches[m.id].geometry;g.computeBoundingBox();return g.boundingBox.clone().translate(m.at)};
 for(const m of stores.model.mounts.filter(m=>stores.definitions[m.id].internal)){
  const b=box(m);
  assert(b.min.z>-2.49&&b.max.z<-.19,'length '+m.id);
  assert(Math.min(Math.abs(b.min.x),Math.abs(b.max.x))>.03&&Math.max(Math.abs(b.min.x),Math.abs(b.max.x))<.79,'width '+m.id);
  assert(b.min.y>-1.02&&b.max.y<-.5,'height '+m.id)
 }
 s.orientation.identity();updateAirframe(s,0);aircraft.updateMatrixWorld(true);
 const root=new T.Box3().setFromObject(stores.model.root,true);
 assert(root.min.y-aircraft.position.y>-1.75)
});
test('starting weapon survives a reset and bad ids fall back to OFF',()=>{
 assert.equal(stores.setStart(3),3);start();assert.equal(stores.current.name,'AIM-9X');
 action('store:5');start();assert.equal(stores.current.name,'AIM-9X');
 for(const bad of [99,-1,1.5,'length','x',null,undefined,{}])assert.equal(stores.setStart(bad),0,String(bad));
 start();assert.equal(stores.current.name,'OFF')
});
test('ten flags in order, and unknown ids paint the default',()=>{
 assert.deepEqual(tailFlags.map(f=>f.name),['Türkiye','Ukraine','Russia','Netherlands','Thailand','USA','United Kingdom','Japan','Italy','France']);
 const paint=id=>{
  const log=[];for(const k of ['fillRect','arc','lineTo'])ctxStub[k]=(...a)=>log.push([k,ctxStub.fillStyle,...a]);
  const version=tailTexture.version,used=setTailFlag(id);assert(tailTexture.version>version);
  for(const k of ['fillRect','arc','lineTo'])delete ctxStub[k];return [used,JSON.stringify(log)]
 };
 const all=tailFlags.map(f=>paint(f.id));
 all.forEach(([used],i)=>assert.equal(used,tailFlags[i].id));
 assert.equal(new Set(all.map(a=>a[1])).size,10);
 for(const bad of ['xx','__proto__','',3,null,undefined,{}])assert.deepEqual(paint(bad),all[0])
});
test('the flag reads the right way round on both sides of both fins, and only on the player',()=>{
 const panel=fixedWings.children.find(o=>o.material.map===tailTexture).geometry,{position:p,normal:n,uv}=panel.attributes;
 for(let i=0;i<p.count;i+=4){
  const at=k=>vec().fromBufferAttribute(p,i+k),corner=(u,v)=>[0,1,2,3].find(k=>uv.getX(i+k)===u&&uv.getY(i+k)===v);
  const right=at(corner(1,0)).sub(at(corner(0,0))),up=at(corner(0,1)).sub(at(corner(0,0)));
  assert(up.y>0);assert(right.cross(up).dot(vec().fromBufferAttribute(n,i))>0)
 }
 ford.root.traverse(o=>assert(o.material?.map!==tailTexture))
});
