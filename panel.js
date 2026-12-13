const ui=document.querySelector('#ui'),ctx=ui.getContext('2d');
let W,H,U,c=ctx,hits=[],hovered='',pointer={x:-1,y:-1};
const white='#e6edf0',gray='#93a6b1',mint='#65ffc1',cyan='#60defa',amber='#ffc458',blackInk='#070c10';
const font='Arial, sans-serif',mono='"Liberation Mono",monospace';
function path(pts){c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath()}
function poly(p,col){path(p);c.fillStyle=col;c.fill()}
function line(x,y,X,Y,col,w=1){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
function box2(x,y,w,h,col,r=0,border='',lw=1){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=col;c.fill();if(border){c.strokeStyle=border;c.lineWidth=lw;c.stroke()}}
function text(t,x,y,size=14,col=white,align='center',bold=600,f=font){c.fillStyle=col;c.font=bold+' '+size+'px '+f;c.textBaseline='middle';c.textAlign=align;c.fillText(t,x,y)}
function digits(t,x,y,size,color=white,align='center'){text(t,x,y,size,color,align,600,mono)}
function arc(x,y,r,col,a=0,b=PI*2,w=1){c.beginPath();c.arc(x,y,r,a,b);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
function circle(x,y,r,col){c.beginPath();c.arc(x,y,r,0,PI*2);c.fillStyle=col;c.fill()}
function grad(y,h,...colors){let g=c.createLinearGradient(0,y,0,y+h);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g}
function screw(x,y,r=5){circle(x,y+1,r+2,'#090c0f');circle(x,y,r,grad(y-r,r*2,'#77818a','#343b43','#15191e'));let a=Math.sin(x+y)*r*.69,b=Math.cos(x+y)*r*.69;line(x-a,y-b,x+a,y+b,'#101416',1.7)}
function hit(k,x,y,w,h,label){
 let t=c.getTransform(),px=x*t.a+t.e,py=y*t.d+t.f,pw=w*t.a,ph=h*t.d;
 hits.push({k,x:px,y:py,w:pw,h:ph,label})
}
const left=[
 ['open','CANOPY','Kanopi • O'],['bat','BAT','Batarya • B'],['bus','BUS','Aviyonik güç'],['fuelOn','FUEL','Yakıt beslemesi'],
 ['engine','START','Motor aç / kapat • E'],['brake','PARK','Park freni • P'],['down','GEAR','İniş takımı • G'],['vtol','VTOL','Dikey uçuş • V'],
 ['flap','FLAPS','Düşük hız kaldırma'],['airbrake','SPD BRK','Hava freni • X'],['hover','HOVER','Havada sabitle • H'],['hold','ALT','İrtifa tut • L'],
 ['idle','IDLE','Gazı kes'],['full','MAX','Tam gaz'],['assist','ASSIST','Otomatik seviye'],['refuel','REFILL','Yakıt ikmali']
];
const right=[
 ['nav','NAV','Seyir ışıkları'],['strobe','STROBE','Flaşör'],['light','PANEL','Panel aydınlatması'],['hud','HUD','Ön cam göstergesi'],
 ['display','MFD','Merkez ekran'],['labels','MARK','Gemi işaretleri'],['range','RANGE','Harita menzili'],['near','NEAR','En yakın gemi'],
 ['prev','PREV','Önceki gemi'],['target','NEXT','Sonraki gemi • N'],['north','N UP','Haritada kuzey yukarı'],['test','TEST','Lamba testi'],
 ['dn','TRIM −','Burun aşağı trim'],['up','TRIM +','Burun yukarı trim'],['center','ZERO','Trim ve kolu sıfırla'],['vol','AUDIO','Ses']
];
function airIcon(x,y,col,w=1){c.save();c.translate(x,y);c.scale(w,w);poly([[0,-14],[3,-7],[3,-2],[13,6],[13,8],[2,5],[2,10],[6,13],[6,15],[0,13],[-6,15],[-6,13],[-2,10],[-2,5],[-13,8],[-13,6],[-3,-2],[-3,-7]],col);c.restore()}
function screenTitle(x,l,r){text(l,x+10,575,13,cyan,'left');digits(r,x+222,575,13,mint,'right');line(x+8,589,x+224,589,'#346078')}
function pfd(x){
 screenTitle(x,'PFD',String(heading()).padStart(3,0)+'°');
 let m=x+116;
 c.save();c.beginPath();c.rect(x+7,598,218,170);c.clip();c.translate(m,680);c.rotate(s.bank);c.translate(0,s.pitch*142);
 box2(-250,-270,500,270,grad(-150,150,'#0b5189','#328cca','#77bde1'));box2(-250,0,500,270,grad(0,135,'#ae8057','#65472e','#362719'));line(-225,0,225,0,white,2);
 for(let j=-8;j<=8;j++)if(j){let w=j%2?13:27;line(-w,12*j,w,12*j,white);if(!(j%2))digits(-j*5,39,12*j,10)}
 c.restore();
 for(let i of [-1,1]){line(m+i*8,680,m+i*38,680,'#ffdd68',3);line(m+i*8,680,m+i*8,687,'#ffdd68',3)}
 circle(m,680,3,amber);
 for(let i=0;i<2;i++){box2(x+7+i*162,660,56,38,blackInk,2,white);digits(i?feet():knots(),x+35+i*162,680,17,mint);digits(i?'FT':'KTS',x+35+i*162,647,12)}
 digits('V/S '+(s.vy>=0?'+':'')+s.vy.toFixed(1),x+10,792,15,mint,'left');digits('M/S',x+218,792,13,gray,'right')
}
function mapDisplay(x){
 let m=x+116,y=696,r=92,dir=s.north?0:s.heading;screenTitle(x,'NAV  /  '+names[s.target].toUpperCase(),s.range+' KM');
 for(let i=1;i<=3;i++)arc(m,y,i*r/3,'#265065');
 for(let i=0;i<36;i++){let a=i*PI/18-dir;line(m+Math.sin(a)*r,y-Math.cos(a)*r,m+Math.sin(a)*(i%3?88:83),y-Math.cos(a)*(i%3?88:83),gray)}
 digits('N',m-Math.sin(dir)*75,y-Math.cos(dir)*75,12,cyan);
 for(let i=0;i<5;i++){let t=target(i),a=t.angle-dir,d=Math.min(r,t.d/s.range*.092),X=m+Math.sin(a)*d,Y=y-Math.cos(a)*d;
 if(i===s.target){c.setLineDash([4,4]);line(m,y,X,Y,amber,1.7);c.setLineDash([]);arc(X,Y,10,amber)}
 box2(X-3,Y-6,6,12,i===s.target?amber:cyan,2)
 }
 c.save();c.translate(m,y);c.rotate(s.heading-dir);airIcon(0,0,white,.84);c.restore();
 digits((target().d/1000).toFixed(2)+' KM',m,803,14,amber)
}
function systems(x){
 screenTitle(x,'ENGINE',s.engine?s.rpm<.98?'SPOOL':'RUN':'OFF');
 for(let i=0;i<2;i++){
 let a=x+60+i*112,y=649,v=i?s.power:s.rpm*(.57+.43*s.thrust);
 arc(a,y,40,'#27414d',2.42,7,7);if(v)arc(a,y,40,i?cyan:mint,2.42,2.42+4.58*v,7);
 for(let j=0;j<=10;j++){let b=2.42+j*.458;line(a+Math.cos(b)*30,y+Math.sin(b)*30,a+Math.cos(b)*34,y+Math.sin(b)*34,gray)}
 digits(Math.round(v*100),a,y,24);digits(i?'THR %':'RPM %',a,y+29,12,gray)
 }
 for(let i=0;i<3;i++){
 let v=[s.fuel/100,s.vector,s.gear][i],y=710+i*38;
 text(['FUEL','VTOL','GEAR'][i],x+12,y,12,gray,'left');box2(x+61,y-4,90,8,'#263a45');box2(x+61,y-4,90*v,8,i===1?cyan:mint);
 digits([Math.round(s.fuel)+'%',Math.round(s.vector*90)+'°',s.gear===1?'DN':s.gear===0?'UP':'MOV'][i],x+219,y,14,white,'right')
 }
}
const smoke='#09151feb',rim='#cedff442';
function overlays(){
 c.save();c.scale(U,U);const w=W/U,h=H/U;
 box2(24,23,236,56,smoke,9,rim);
 for(let i=0;i<3;i++)poly([[41+i*10,64],[57+i*10,38],[65+i*10,38],[49+i*10,64]],i===2?white:cyan);
 text('ASTRA',94,52,23,white,'left',800);line(184,39,184,64,rim);digits('VX-35',221,52,14,cyan);
 const chip=(key,l,k,x,width,on=false)=>{box2(x,23,width,56,hovered===key?'#254153':smoke,9,on?cyan:rim);
 if(k){box2(x+13,37,28,28,on?cyan:'#263747',5,rim);digits(k,x+27,52,16,on?blackInk:white)}
 if(key==='pause'&&!pause){for(let dx of [20,31])box2(x+dx,42,4,18,white,1)}
 else text(l,x+(k?width/2+18:width/2),52,k?16:20,on?cyan:white);hit(key,x,23,width,56,'')};
 chip('mouse',s.mouse?'Uçuş':'Kokpit','M',w-484,158,s.mouse);chip('cam',s.cam?'İç görünüm':'Dış görünüm','C',w-316,164);chip('help','?',null,w-142,54);chip('pause',pause?'▶':'Ⅱ',null,w-78,54);
 if(s.mouse&&!pause&&!help&&!s.crash){let x=w/2,y=h*.45;arc(x,y,67,'#ffffff38');line(x,y,x+s.stickX*67,y+s.stickY*67,white,1.4);circle(x+s.stickX*67,y+s.stickY*67,5,cyan)}
 let [k,hint]=step(),toast=performance.now()<until;
 let y=h-58;
 if((s.ground||toast||s.crash||!s.engine)&&!help&&!pause){
 box2(w/2-374,y,748,46,smoke,8,rim);circle(w/2-351,y+23,4.5,s.engine?mint:amber);
 digits(s.crash?'RESET':!s.engine?'COLD START':s.rpm<.95?'STARTING':s.ground?'DECK':s.vtol?'VTOL':'FLIGHT',w/2-335,y+24,14,s.engine?mint:amber,'left');
 line(w/2-212,y+10,w/2-212,y+36,rim);
 text(toast?msg:hint,w/2-189,y+24,(toast?msg:hint).length>40?14:16,toast?cyan:white,'left');
 if(!s.engine&&!s.crash){box2(w/2+198,y+6,168,34,hovered==='quick'?'#335566':'#213b48',6,'#4d8796');text('K   Hızlı çalıştır',w/2+282,y+24,15,cyan);hit('quick',w/2+198,y+6,168,34,'')}
 else if(!s.crash)digits(Math.round(s.fuel)+'%   /   '+heading()+'°',w/2+350,y+24,14,gray,'right');
 }
 if(help||pause||s.crash){
 hits=[];box2(0,0,w,h,'#0309139e');let dh=help?690:235;
 c.translate(w/2,h/2);box2(-345,-dh/2,690,dh,'#0e1b27',16,'#4f6675');
 text(help?'Uçuş rehberi':s.crash||'Duraklatıldı',0,-dh/2+48,26);
 if(help){
 const rows=[['M','Kokpit tıklaması / fareyle uçuş'],['Fare','Yukarı it → burun aşağı, geri çek → yüksel'],['C  /  sağ sürükle','Kamera değiştir / etrafa bak • tekerlekle yaklaş'],['K  /  O','Otomatik çalıştır / kanopi'],['P  /  Boşluk','Park freni / tekerlek freni'],['W · S  /  A · D','Gaz artır · azalt / sola · sağa dön'],['V  /  H','VTOL aç · kapat / havada sabitle'],['G  /  X  /  L','İniş takımı / hava freni / irtifa tut'],['1 · 2 · 3 · 4','Pilot / sol / orta / sağ konsol'],['5 · 6 · 7','Takip / gövde / motor görünümü'],['8 · 9 · 0','Alt panel / gaz kolu / kumanda kolu'],['F  /  Q','Arayüzü gizle / performans modu'],['N  /  R  /  Esc','Sonraki gemi / sıfırla / duraklat']];
 rows.forEach(([a,b],i)=>{digits(a,-307,-271+i*28.4,16,cyan,'left');text(b,-125,-271+i*28.4,16,white,'left',400)});
 line(-310,86,310,86,rim);text('Dikey kalkış',-305,116,17,amber,'left');text('K → V → 90° bekle → P → W ile yüksel. H ile askıda kal.',-305,144,16,white,'left');
 text('Pist kalkışı ve iniş',-305,181,17,amber,'left');text('K → P → W tam gaz. M ile uç, inişte takımı aç ve frenle.',-305,209,16,white,'left');
 }else text(s.crash?'Güverteye dönüp tekrar deneyebilirsin.':'Uçuşu kaldığın yerden sürdürebilirsin.',0,-6,17,gray);
 box2(-137,dh/2-73,274,49,cyan,7);text(help?'Kapat':s.crash?'R   Tekrar başla':'Devam et',0,dh/2-48,17,blackInk);hit(help?'help':s.crash?'reset':'pause',-137,dh/2-73,274,49,'')
 }
 c.restore()
}
function draw(){
 c.clearRect(0,0,W,H);hits=[];
 if(!s.clean&&!pause&&!help&&!s.crash){
  if(s.labels&&s.bat&&s.bus){
   let t=target(),pos=vec(ships[s.target][0],deck+24,ships[s.target][1]).project(camera);
   let visible=pos.z<1&&pos.z>0&&Math.abs(pos.x)<.94&&pos.y>-.1&&pos.y<.78;
   if(t.d>180&&visible){
    c.save();c.translate((pos.x+1)*.5*W,(1-pos.y)*.5*H-25*U);c.scale(U,U);
    box2(-81,-22,162,27,'#081826c4',5,rim);
    digits(names[s.target].toUpperCase()+'  '+(t.d/1000).toFixed(1)+' KM',0,-8,14,white);
    poly([[-6,9],[6,9],[0,16]],amber);c.restore()
   }
  }
  if(s.cam){
   c.save();c.translate(W/2,H-(s.ground||performance.now()<until?111:60)*U);c.scale(U,U);
   box2(-448,-35,896,75,smoke,10,rim);
   let cols=[['HIZ',knots()+' KT'],['İRTİFA',feet()+' FT'],['DİKEY',s.vy.toFixed(1)+' M/S'],['GAZ',Math.round(s.power*100)+'%'],['VTOL',Math.round(s.vector*90)+'°'],['TAKIM',s.gear===1?'AÇIK':s.gear?'…':'KAPALI'],['YÜK',s.load.toFixed(1)+' G']];
   cols.forEach(([l,v],i)=>{let x=(i-3)*126;text(l,x,-13,12,gray);digits(v,x,14,18,mint)});c.restore()
  }
  if(s.stall){box2(W/2-75*U,85*U,150*U,34*U,'#871e16',3);digits('STALL',W/2,102*U,18*U)}
 }
 if(!s.clean||pause||help||s.crash)overlays();
 let b=pick(pointer.x,pointer.y);hovered=b?.k||'';
 ui.style.cursor=b?'pointer':s.mouse?'crosshair':drag?'grabbing':'default';
 if(!s.clean&&b?.label){
  c.save();c.scale(U,U);let x=clamp(pointer.x/U,154,W/U-154),y=Math.max(3,pointer.y/U-52);
  box2(x-151,y,302,34,smoke,6,rim);text(b.label,x,y+18,15);c.restore()
 }
}
function pick(x,y){
 return hits.findLast(a=>x>=a.x&&x<=a.x+a.w&&y>=a.y&&y<=a.y+a.h)||pick3D(x,y)
}
