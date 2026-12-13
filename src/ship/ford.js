'use strict';
// USS Gerald R. Ford, ship 0. model/ford.py builds the geometry, this file paints it and answers collision queries.
const ford=(()=>{
 const WIDE=84,LONG=336,white='#dcdcd2',gold='#d8a12c';
 // The landing area is angled to port. Local -y runs up the deck from the ramp.
 const ramp=[4.5,164],skew=-Math.atan2(33.5,233.8);
 const track=(d,off=0)=>[ramp[0]+Math.sin(skew)*d+Math.cos(skew)*off,ramp[1]-Math.cos(skew)*d+Math.sin(skew)*off];
 const deckMap=canvasTex(1536,6144,(c,w,h)=>{
  const grain=document.createElement('canvas');grain.width=grain.height=256;
  const g=grain.getContext('2d'),d=g.createImageData(256,256);
  for(let i=0;i<d.data.length;i+=4){d.data[i]=d.data[i+1]=d.data[i+2]=rand()<.5?0:255;d.data[i+3]=rand()*26}
  g.putImageData(d,0,0);
  c.scale(w/WIDE,h/LONG);c.translate(WIDE/2,LONG/2); // metres from here on
  const rect=(x,z,a,b,col)=>{c.fillStyle=col;c.fillRect(x,z,a,b)};
  const at=(x,z,turn,draw)=>{c.save();c.translate(x,z);c.rotate(turn);draw();c.restore()};
  const line=(x0,z0,x1,z1,col,wide,dash=[])=>{
   c.strokeStyle=col;c.lineWidth=wide;c.setLineDash(dash);c.beginPath();c.moveTo(x0,z0);c.lineTo(x1,z1);c.stroke();c.setLineDash([])
  };
  const blot=(x,z,a,b,turn,rgb,alpha)=>at(x,z,turn,()=>{
   c.scale(a,b);const f=c.createRadialGradient(0,0,0,0,0,1);
   f.addColorStop(0,`rgba(${rgb},${alpha})`);f.addColorStop(.55,`rgba(${rgb},${alpha*.62})`);f.addColorStop(1,`rgba(${rgb},0)`);
   c.fillStyle=f;c.fillRect(-1,-1,2,2)
  });
  rect(-42,-168,WIDE,LONG,'#4a4e54');
  // Non-skid is renewed in blocks, so the tone changes from patch to patch.
  for(let x=-42;x<42;x+=12)for(let z=-168;z<168;z+=15)rect(x,z,12,15,rand()<.5?`rgba(255,255,255,${rand()*.035})`:`rgba(0,0,0,${rand()*.1})`);
  for(let i=0;i<330;i++)blot(rand()*84-42,rand()*336-168,1+rand()*5,1+rand()*8,rand()*3,rand()<.35?'150,140,126':'16,18,22',.05+rand()*.1);
  for(let x=-42;x<42;x+=3.05)rect(x,-168,.06,LONG,'#1b1f2455');
  for(let z=-168;z<168;z+=12.2)rect(-42,z,WIDE,.08,'#1b1f2466');
  // Aircraft tie-down points.
  for(let x=-40.6;x<42;x+=2.6)for(let z=-166.8;z<168;z+=2.6){rect(x-.15,z-.15,.3,.3,'#1d2125');rect(x-.14,z-.025,.28,.05,'#8b9095');rect(x-.025,z-.14,.05,.28,'#8b9095')}
  at(...ramp,skew,()=>{
   // Rubber laid down by arrested landings.
   for(const side of [-1,1])blot(side*2.4,-95,4.6,78,0,'12,13,15',.4);
   for(let i=0;i<520;i++)rect((rand()-.5+rand()-.5)*13,-25-rand()*150,.16+rand()*.24,4+rand()*30,`rgba(10,11,13,${.05+rand()*.13})`);
   for(const side of [-1,1]){
    rect(side*9.6-.4,-260,.8,262,white);rect(side*12-.22,-260,.44,262,white);
    for(let z=-12;z>-250;z-=22)rect(side*10.8-1.2,z,2.4,3.2,white)
   }
   for(let z=0,i=0;z>-250;z-=9.2,i++)rect(-.42,z-8.6,.84,8.6,i%3===1?gold:white);
   line(15.2,0,15.2,-190,'#c4473b',.22,[1.6,1.1]);line(15.5,0,15.5,-190,white,.12,[1.6,1.1]);
   line(-17,-30,-17,-190,'#d9d9d088',.14,[2,2])
  });
  // Electromagnetic catapults: two on the bow, two on the waist.
  const catapult=(x0,z0,x1,z1,ticks)=>at(x0,z0,Math.atan2(x1-x0,z0-z1),()=>{
   const l=Math.hypot(x1-x0,z1-z0);
   rect(-1.1,-l,2.2,l,'#5d6165');rect(-.62,-l,1.24,l,ticks?'#a9aba5':'#8d7f6b');rect(-.07,-l,.14,l,'#0d0f11');
   line(-1.1,0,-1.1,-l,'#24282c',.07);line(1.1,0,1.1,-l,'#24282c',.07);
   if(ticks)for(let z=-4;z>-l;z-=1.5)for(const side of [-1,1])rect(side*1.75-.5,z,1,.12,'#b9bbb5aa');
   blot(0,-4,3,11,0,'14,14,16',.5)
  });
  catapult(15.1,-59,7.1,-163,true);catapult(-5.3,-56,-7.3,-161,true);
  catapult(-20.4,53,-27,-68);catapult(-31.7,54,-31.7,-50);
  // Jet blast deflectors, stained by exhaust.
  for(const [x,z,a] of [[17,-37,0],[-4.2,-36,0],[-20,57,-.06],[-31.5,72,0]])at(x,z,a,()=>{
   blot(0,7,8,11,0,'20,17,14',.55);rect(-5.4,-2.5,10.8,5,'#5c4d3c');
   const f=c.createLinearGradient(-5.4,0,5.4,0);f.addColorStop(0,'#17151300');f.addColorStop(.5,'#171513d0');f.addColorStop(1,'#17151300');
   c.fillStyle=f;c.fillRect(-5.4,-2.5,10.8,5);c.strokeStyle='#a8814d';c.lineWidth=.16;c.strokeRect(-5.4,-2.5,10.8,5);
   for(let i=1;i<6;i++)rect(-5.4+i*1.8,-2.5,.05,5,'#0d0d0d')
  });
  // Deck-edge elevators and weapons elevators.
  for(const [x,z,a,b] of [[18,-24.5,16.4,24.5],[18,51.8,16.4,24.9],[-38,94,17,23.5]]){
   rect(x,z,a,b,'#0a0d1030');c.lineWidth=.3;c.strokeStyle='#c3543f';c.setLineDash([1,.7]);c.strokeRect(x,z,a,b);c.setLineDash([]);
   c.lineWidth=.07;c.strokeStyle='#0b0d0f';c.strokeRect(x-.35,z-.35,a+.7,b+.7)
  }
  for(const z of [44,12.6,-29])for(const k of [0,.5]){c.lineWidth=.14;c.strokeStyle=white;c.strokeRect(19.4+k,z-6.6+k,3.2-2*k,6.4-2*k)}
  // Helicopter spots on the waist.
  for(const [z,n] of [[34,6],[-6,5],[-37,4]]){
   c.beginPath();c.arc(-31.7,z,4.6,0,7);c.strokeStyle=white+'bb';c.lineWidth=.2;c.stroke();
   line(-38,z,-25.4,z,white+'bb',.16);at(-28,z-1,0,()=>{c.scale(.02,.02);c.fillStyle=white;c.font='bold 100px sans-serif';c.fillText(n,0,0)})
  }
  for(const x of [-.6,6.2])line(x-4,-40,x-3,-141,white+'b0',.14,[1.5,1.3]);
  line(17.2,49,17.2,-25,white+'a0',.14,[1.5,1.3]);
  // Bow number, read from astern.
  at(0,-150.5,0,()=>{
   c.scale(.105,.105);c.font='900 100px sans-serif';c.textAlign='center';c.lineWidth=5;c.strokeStyle=white;c.strokeText('78',0,0)
  });
  rect(-16,163.2,37,2,white);rect(ramp[0]-1,160,2,5,gold);
  for(const [x0,z0,x1,z1] of fordDeck.map((p,i)=>[...p,...fordDeck[(i+1)%fordDeck.length]]))line(x0,z0,x1,z1,white+'90',.5);
  // Soft contact shadows under the island, the crane and parked aircraft.
  for(const s of [1,.6])blot(25,88.6,12*s,17*s,0,'4,6,9',.75);
  blot(24,107,9,5,0,'4,6,9',.5);blot(31.3,112,5,6,0,'4,6,9',.6);
  for(const [x,z,yaw] of fordParked)at(x,z,-yaw,()=>{blot(0,0,2.9,9,0,'4,6,9',.62);blot(0,1.2,7,3.8,0,'4,6,9',.55)});
  c.fillStyle=c.createPattern(grain,'repeat');c.setTransform(1,0,0,1,0,0);c.fillRect(0,0,w,h)
 });
 const letters=(w,h,size,col,...rows)=>canvasTex(w,h,c=>{
  c.fillStyle=col;c.font='900 '+size+'px sans-serif';c.textAlign='center';c.textBaseline='middle';
  rows.forEach((t,i)=>c.fillText(t,w/2,h*(i+.54)/rows.length,w*.97))
 });
 const print=map=>new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,side:T.DoubleSide,roughness:.7,emissive:0xffffff,emissiveMap:map,emissiveIntensity:0});
 const stripes=canvasTex(494,260,(c,w,h)=>{
  for(let i=0;i<13;i++){c.fillStyle=i%2?'#f4f4f0':'#b22234';c.fillRect(0,i*h/13,w,h/13+1)}
  c.fillStyle='#3c3b6e';c.fillRect(0,0,w*.4,h*7/13);c.fillStyle='#fff';
  for(let j=0;j<9;j++)for(let i=0;i<(j%2?5:6);i++){c.beginPath();c.arc(w*.4*(i*2+1+j%2)/12,h*7/13*(j+1)/10,4.4,0,7);c.fill()}
 });
 const grit=noise.clone();grit.repeat.set(54,216);
 const tinted=(flatShading,roughness=.74,metalness=.12)=>new T.MeshStandardMaterial({vertexColors:true,flatShading,roughness,metalness,side:T.DoubleSide});
 const numerals=print(letters(512,512,400,'#eceee8','78')),shipName=print(letters(1024,96,78,'#c9cecf','GERALD R. FORD'));
 const windows=tinted(true,.12,.6);windows.emissive.setHex(0xffa856);
 const shapes=tinted(true),lampGlow=new T.MeshBasicMaterial({vertexColors:true});
 const jetDark=metal(0x23292e,.35,.5);
 const root=group(scene,ships[0][0],deck,ships[0][1]);root.name='USS Gerald R. Ford';
 const parts=loadAstraModel(fordGlb,root,{
  Flat:shapes,Fine:shapes,Soft:tinted(false),Glass:windows,FineLamp:lampGlow,
  deck:new T.MeshStandardMaterial({map:deckMap,roughness:.94,metalness:.03,bumpMap:grit,bumpScale:.6}),
  78:numerals,name:shipName,blast:print(letters(1024,236,94,'#d9902c','BEWARE OF JET BLAST','PROPELLERS AND ROTORS')),
  ensign:new T.MeshStandardMaterial({map:stripes,side:T.DoubleSide}),
  paint,sidePaint,bellyPaint,plain,flag,tailNumber,serial,jetDark
 });
 fordGlb=null;
 root.traverse(o=>{if(o.isMesh)o.castShadow=false});
 const fine=[parts.Fine,parts.FineLamp],pose=new T.Object3D(),jets=group(root);
 for(const part of parts.Jet.children){
  const copies=new T.InstancedMesh(part.geometry,part.material,fordParked.length);
  fordParked.forEach(([x,z,yaw],i)=>{
   pose.position.set(x,2.17,z);pose.rotation.y=yaw;pose.updateMatrix();copies.setMatrixAt(i,pose.matrix)
  });
  jets.add(copies)
 }
 parts.Jet.removeFromParent();
 // Night lighting: landing area edges and centre line, then the dark deck edge. Offsets from the ship, then RGB.
 const lights=[];
 for(let d=0;d<=234;d+=9){
  const tone=d===0?[.1,1,.56]:d===234?[1,.15,.07]:[.54,.8,1];
  for(const off of [-12.6,12.6])lights.push([...track(d,off),...tone]);
  lights.push([...track(d),...(d<27?[1,.7,.25]:[.8,.85,.9])])
 }
 fordDeck.forEach(([x,z],i)=>{
  const [a,b]=fordDeck[(i+1)%fordDeck.length],n=Math.max(1,Math.round(Math.hypot(a-x,b-z)/18));
  for(let k=0;k<n;k++)lights.push([mix(x,a,k/n),mix(z,b,k/n),.13,.3,.95])
 });
 function on(x,z){
  let inside=false;
  for(let i=0,j=fordDeck.length-1;i<fordDeck.length;j=i++){
   const [a,b]=fordDeck[i],[c,d]=fordDeck[j];
   if(b>z!==d>z&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
  }
  return inside
 }
 // Margins include half of the player's wingspan.
 function hit(x,z,h){
  if(Math.abs(x-25)<12.5&&Math.abs(z-86)<18.5&&h<26||Math.hypot(x-25,z-88)<9&&h<47||Math.abs(x-28)<9&&Math.abs(z-109)<9&&h<8)return 'Tower impact';
  if(h<3.7&&fordParked.some(([a,b])=>Math.hypot(x-a,z-b)<11))return 'Parking area collision'
 }
 function update(){
  const range=Math.hypot(camera.position.x-root.position.x,camera.position.y-deck,camera.position.z-root.position.z);
  root.visible=range<30000;jets.visible=range<(economy?1400:4000);
  for(const part of fine)part.visible=range<(economy?420:1300);
  numerals.emissiveIntensity=shipName.emissiveIntensity=weather.dark*.8;windows.emissiveIntensity=weather.dark*.3
 }
 return {root,parts,jets,lights,on,hit,update,track}
})();
