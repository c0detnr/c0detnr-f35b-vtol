'use strict';
function storesPanel(){
 const d=stores.current,status=stores.state(d),ready=status==='READY';
 const left=Math.max(0,d.readyAt-s.time,d.hot?(d.heat-.28)/d.cool:0);
 header('STORES   /   ∞',status,ready?mint:d.id?amber:gray);
 // Registration marks and airframe plan view. Station IDs follow the model mounts.
 const cx=158,cy=223;
 c.save();c.translate(cx,cy);c.scale(1,.83);
 for(const side of [-1,1]){
  c.save();c.scale(side,1);
  const half=[[0,-128],[10,-100],[14,-64],[25,-49],[30,-17],[117,37],[117,57],[43,53],
    [34,71],[77,100],[77,115],[18,101],[14,112],[0,112]];
  poly(half,'#193541');c.strokeStyle='#77a2b3';c.lineWidth=2;c.stroke();
  line(29,-15,33,69,'#60828d',2);line(41,45,116,49,'#60828d',2);
  poly([[20,57],[28,49],[46,95],[37,92]],'#597987');
  line(34,4,108,40,panelLine,2);
  c.restore()
 }
 poly([[0,-101],[9,-79],[8,-50],[0,-41],[-8,-50],[-9,-79]],'#87b9c6');
 box2(-11,95,22,18,'#536c79',2);
 for(const m of stores.model.mounts){
  const selected=m.id===d.id,inside=stores.definitions[m.id].internal;
  const x=m.id===1?-24:inside?m.side*12:Math.round(m.at.x*22),y=m.id===1?-61:inside?-5:Math.round(m.at.z*18);
  const col=selected?mint:'#b6ced5',h=[0,35,61,49,57,52,53][m.id];
  box2(x-9,y-h/2,18,h,selected?'#15614c':panelBg,3,col,2);
  digits(m.id,x,y,19,col);
  zone('store:'+m.id,stores.definitions[m.id].name,cx+x-11,cy+(y-h/2)*.83,22,h*.83)
 }
 c.restore();
 const wait=stores.flareWait;
 touch('flares',wait?'FLARE   '+wait.toFixed(1)+' s':'FLARE   ⇧ F',20,327,255,42,!wait,22);
 for(let i=1;i<stores.definitions.length;i++){
  const item=stores.definitions[i],y=114+(i-1)*43;
  touch('store:'+i,i+' '+item.name,294,y,198,39,d===item,23);
  if(item.heat)box2(298,y+35,190*item.heat,4,item.hot?amber:cyan)
 }
 bar('HEAT',pct(d.heat),d.heat,389,d.heat>.75?amber:mint);
 bar('WAIT',left>0?left.toFixed(1)+' s':d.id?'0.0 s':'—',d.wait?left/d.wait:0,425,cyan);
 touch('store:0','OFF',19,451,80,51,!d.id,23);
 touch('bay','BAY '+pct(stores.open),106,451,163,51,stores.open>0,22);
 touch('preview','Y   ACTIVATE',276,451,216,51,ready,23)
}
function storesOverlay(){
 if(pause||help||s.crash||s.clean||reading||inspection)return;
 const d=stores.current,status=stores.state(d);
 const y=s.cam?(perfVisible?124:89):perfVisible?60:18,col=status==='READY'?mint:amber;
 const wait=stores.flareWait;
 if(!stores.mode&&!stores.open&&!wait)return;
 c.save();c.scale(U,U);
 if(wait){
  const row=y+(stores.mode||stores.open?54:0);
  box2(22,row,273,30,smoke,3,rim);digits('FLARE',35,row+15,16,amber,'left');
  digits(wait.toFixed(1)+' s',282,row+15,16,white,'right');
  box2(111,row+13,95,4,panelLine);box2(111,row+13,95*(1-wait/1.55),4,cyan);
  if(!stores.mode&&!stores.open){c.restore();return}
 }
 box2(22,y,273,50,smoke,3,rim);
 digits(d.id?d.name+'  ∞':'BAY',35,y+19,18,white,'left');
 digits(d.id?status:pct(stores.open),282,y+19,16,col,'right');
 box2(35,y+36,118,4,panelLine);box2(35,y+36,118*d.heat,4,amber);
 box2(164,y+36,118,4,panelLine);box2(164,y+36,118*(d.wait?clamp(1-(d.readyAt-s.time)/d.wait):stores.open),4,cyan);
 c.restore()
}
