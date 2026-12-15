'use strict';
// Tail flags in menu order; the first is the default. paint() works in flag units: height 1, width = ratio.
const tailFlags=(()=>{
 const rect=(c,col,x,y,w,h)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
 const disc=(c,col,x,y,r)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,2*PI);c.fill()};
 // Five-point star with its first tip at angle a.
 const star=(c,x,y,r,a)=>{
  c.beginPath();
  for(let i=0;i<10;i++){const k=i%2?r*.381966:r;c.lineTo(x+k*Math.cos(a+i*PI/5),y+k*Math.sin(a+i*PI/5))}
  c.closePath();c.fill()
 };
 const lines=(c,col,width,...pts)=>{
  c.strokeStyle=col;c.lineWidth=width;c.beginPath();
  for(const [x,y,a,b] of pts){c.moveTo(x,y);c.lineTo(a,b)}
  c.stroke()
 };
 const bands=(...parts)=>c=>{let y=0;for(const [col,h] of parts){rect(c,col,0,y,1.5,h);y+=h}};
 const pales=(...cols)=>c=>cols.forEach((col,i)=>rect(c,col,i/2,0,.5,1));
 const third=1/3,sixth=1/6;
 function turkiye(c){
  const red='#e30a17';rect(c,red,0,0,1.5,1);
  disc(c,'#fff',.5,.5,.25);disc(c,red,.5625,.5,.2);
  c.fillStyle='#fff';star(c,.820833,.5,.125,PI)
 }
 function usa(c){
  for(let i=0;i<13;i++)rect(c,i%2?'#fff':'#b31942',0,i/13,1.9,1/13);
  rect(c,'#0a3161',0,0,.76,7/13);c.fillStyle='#fff';
  for(let j=0;j<9;j++)for(let i=j%2;i<11;i+=2)star(c,(i+1)*.76/12,(j+1)*7/130,.0308,-PI/2)
 }
 function uk(c){
  const diagonals=[[0,0,2,1],[2,0,0,1]],cross=[[1,0,1,1],[0,.5,2,.5]];
  rect(c,'#012169',0,0,2,1);lines(c,'#fff',.2,...diagonals);
  // The red saltire keeps to one side of each white arm, changing side at the centre.
  c.save();c.beginPath();
  for(const [x,y,a,b] of [[2,.5,2,1],[1,1,0,1],[0,.5,0,0],[1,0,2,0]]){c.moveTo(1,.5);c.lineTo(x,y);c.lineTo(a,b);c.closePath()}
  c.clip();lines(c,'#c8102e',2/15,...diagonals);c.restore();
  lines(c,'#fff',third,...cross);lines(c,'#c8102e',.2,...cross)
 }
 return [
  ['tr','Türkiye',1.5,turkiye],
  ['ua','Ukraine',1.5,bands(['#0057b7',.5],['#ffd700',.5])],
  ['ru','Russia',1.5,bands(['#fff',third],['#0039a6',third],['#d52b1e',third])],
  ['nl','Netherlands',1.5,bands(['#ae1c28',third],['#fff',third],['#21468b',third])],
  ['th','Thailand',1.5,bands(['#a51931',sixth],['#f4f5f8',sixth],['#2d2a4a',third],['#f4f5f8',sixth],['#a51931',sixth])],
  ['us','USA',1.9,usa],
  ['gb','United Kingdom',2,uk],
  ['jp','Japan',1.5,c=>{rect(c,'#fff',0,0,1.5,1);disc(c,'#bc002d',.75,.5,.3)}],
  ['it','Italy',1.5,pales('#008c45','#f4f5f0','#cd212a')],
  ['fr','France',1.5,pales('#000091','#fff','#e1000f')]
 ].map(([id,name,ratio,paint])=>({id,name,ratio,
  // Centred at its own proportions in a w x h area; the rest stays untouched.
  draw(c,w,h){
   const k=Math.min(h,w/ratio);
   c.save();c.translate((w-k*ratio)/2,(h-k)/2);c.scale(k,k);
   c.beginPath();c.rect(0,0,ratio,1);c.clip();paint(c);c.restore()
  }}))
})();
const flagTexture=canvasTex(768,512,tailFlags[0].draw),tailTexture=canvasTex(768,512,tailFlags[0].draw);
// Paints the player's fins only. Parked jets keep flagTexture. Unknown ids get the default; returns the id in use.
function setTailFlag(id){
 const f=tailFlags.find(f=>f.id===id)??tailFlags[0],c=tailTexture.image.getContext('2d');
 c.clearRect(0,0,768,512);f.draw(c,768,512);tailTexture.needsUpdate=true;return f.id
}
