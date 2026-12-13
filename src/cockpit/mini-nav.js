// The external repeater uses the same terrain, route and heading as the NAV page.
const miniNav=(()=>{
 const face=document.createElement('canvas');face.width=face.height=400;
 const brush=face.getContext('2d');
 let last=-1,zoom,up,source;
 return ()=>{
  if(!s.cam||!s.miniNav||view!==5)return;
  const dir=s.north?0:s.heading;
  if(source!==s||s.time<last||s.time-last>1/15||s.range!==zoom||up!==s.north){
   brush.clearRect(0,0,400,400);
   worldAtlasV5.map(brush,s,200,200,197,dir);
   source=s;last=s.time;up=s.north;zoom=s.range
  }
  c.save();c.scale(U,U);c.translate(W/U-129,108);c.scale(.69,.69);
  circle(0,0,119,'#04111aef');c.drawImage(face,-116,-116,232,232);
  arc(0,0,114,'#a7d8e4',0,PI*2,2);
  for(let i=0;i<4;i++){
   const a=PI*i/2-dir,x=99*Math.sin(a),y=-99*Math.cos(a);
   circle(x,y,11,'#03131edb');digits('NESW'[i],x,y+1,15,i?white:cyan)
  }
  const b=hudDestination(),a=b.angle-dir,d=Math.min(111,b.d*114/(s.range*1000));
  const x=Math.sin(a)*d,y=-Math.cos(a)*d;
  c.setLineDash([5,5]);line(0,0,x,y,'#ffd069bf',1.5);c.setLineDash([]);
  circle(x,y,5,amber);
  c.save();c.rotate(s.heading-dir);airIcon(0,0,blackInk,1.26);airIcon(0,0,white,1);c.restore();
  bevelUI(-104,121,208,30);
  digits('F3   '+s.range+' KM   '+(s.north?'N UP':'HDG'),0,137,15,ice);
  c.restore()
 }
})();
