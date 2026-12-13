'use strict';
const cfg=(()=>{
 const input=window.ASTRA_CONFIG||{};
 const fallback={dayDurationSeconds:90,autoTimeCycle:true,startHour:12,rainEnabled:false,
  rainIntensity:.5,windshieldDrops:true,radioVolume:.7,radioSpeakerEffect:true,
  radioExteriorVolume:.25,buttonVolume:.8,engineVolume:1,cameraShake:true,
  cameraSmoothing:true,afterburnerEffects:true};
 for(const [k,v] of Object.entries(fallback)){
  const value=input[k];
  if(typeof v==='boolean'?typeof value==='boolean':Number.isFinite(value)&&
    (k==='dayDurationSeconds'?value>=1:k==='startHour'?value>=0&&value<24:value>=0&&value<=1))fallback[k]=value
 }
 return fallback
})();

// Keep one decoder and one audio route. The existing MFD atlas samples only visible pages.
const radio=(()=>{
 const video=document.createElement('video');
 video.playsInline=true;video.preload='metadata';
 let tracks=[],selected=0,loaded='',list=false,offset=0,volume=cfg.radioVolume,muted=false;
 let status='',scanning=false,bus,filter,previousGain=-1,exterior;
 let resumeAfterPause=false,speaker,nextPosition=0,nextScan=0;
 const panelPosition=vec(),listenerRotation=new T.Quaternion();
 const time=t=>Number.isFinite(t)?Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'):'0:00';
 async function scan(background=false){
  if(scanning)return;
  nextScan=performance.now()+12000;
  if(location.protocol==='file:'){status='RUN ./start.sh';return}
  scanning=true;
  try{
   const res=await fetch('radio.json',{cache:'no-store'});
   if(!res.ok)throw Error();
   const data=await res.json(),index=data.findIndex(t=>t.url===loaded);
   tracks=data;
   if(index<0&&loaded){resumeAfterPause=false;video.pause();video.removeAttribute('src');video.load();loaded='';status=''}
   selected=Math.max(0,index);
   if(!background||offset>=tracks.length)offset=6*Math.floor(selected/6);
   if(status==='SERVER OFFLINE')status=''
  }catch{if(!loaded)status='SERVER OFFLINE'}
  finally{scanning=false;lastDisplay=-1}
 }
 function connect(){
  if(bus||!audio)return;
  const ac=audio.ac;
  video.volume=1;
  let chain=ac.createMediaElementSource(video);
  const eq=(type,hz,q,gain=0)=>{
   const f=ac.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=q;f.gain.value=gain;
   chain.connect(f);chain=f;return f
  };
  if(cfg.radioSpeakerEffect){
   eq('highpass',155,.69);eq('peaking',380,1.15,1.6);eq('peaking',1550,.88,2.1);
   const drive=ac.createWaveShaper();
   drive.curve=Float32Array.from({length:257},(_,i)=>Math.tanh((i/128-1)*.85)/.85);
   chain.connect(drive);
   const compressor=ac.createDynamicsCompressor();
   compressor.threshold.value=-18;compressor.ratio.value=2.4;compressor.attack.value=.01;
   drive.connect(compressor);
   speaker=ac.createPanner();speaker.panningModel='equalpower';
   compressor.connect(speaker);
   // Two quiet, differently timed reflections keep the music anchored to the dash.
   const cabinMix=ac.createGain();
   speaker.connect(cabinMix);
   for(const [delay,level,pan] of [[.008,.067,-.59],[.019,.046,.52]]){
    const reflection=ac.createDelay(.03),wet=ac.createGain(),side=ac.createStereoPanner();
    reflection.delayTime.value=delay;wet.gain.value=level;side.pan.value=pan;
    compressor.connect(reflection);reflection.connect(wet);wet.connect(side);side.connect(cabinMix)
   }
   chain=cabinMix
  }
  filter=eq('lowpass',cfg.radioSpeakerEffect?5900:21000,.63);
  bus=ac.createGain();bus.gain.value=0;filter.connect(bus);bus.connect(audio.master);
  updateAudio()
 }
 function updateAudio(){
  const g=muted?0:volume*(s.cam?cfg.radioExteriorVolume:1);
  if(!bus){
   if(loaded)video.volume=s.vol&&!pause&&!help&&!s.crash?g*s.volume:0;
   return
  }
  const t=audio.ac.currentTime;
  if(speaker&&(t>=nextPosition||exterior!==s.cam)){
   nextPosition=t+.04;
   if(s.cam)panelPosition.set(0,0,-1);
   else panelPosition.set(.09,-.4,-.83).sub(head.position).applyQuaternion(listenerRotation.copy(head.quaternion).invert());
   speaker.positionX.setTargetAtTime(panelPosition.x,t,.043);
   speaker.positionY.setTargetAtTime(panelPosition.y,t,.043);
   speaker.positionZ.setTargetAtTime(panelPosition.z,t,.043)
  }
  if(g!==previousGain){bus.gain.setTargetAtTime(g,t,.065);previousGain=g}
  if(exterior!==s.cam){
   exterior=s.cam;filter.frequency.setTargetAtTime(exterior?1550:cfg.radioSpeakerEffect?5900:21000,t,.08)
  }
 }
 function startVideo(){
  const url=loaded;
  video.play().catch(err=>{
   if(loaded===url&&err.name!=='AbortError')status=err.name==='NotAllowedError'?'PRESS PLAY':'UNSUPPORTED MEDIA'
  })
 }
 function syncPause(){
  if(pause||help||s.crash){
   if(loaded&&!video.paused&&!video.ended){resumeAfterPause=true;video.pause()}
  }else if(resumeAfterPause){
   resumeAfterPause=false;
   if(loaded&&!video.error)startVideo()
  }
 }
 function play(index){
  if(!tracks.length){scan();return}
  try{connect()}catch(error){console.warn('Radio output fallback',error)}
  selected=(index+tracks.length)%tracks.length;
  const url=tracks[selected].url;
  if(loaded!==url||video.error){loaded=url;video.src=url}
  updateAudio();
  status='';list=false;
  startVideo()
 }
 video.onended=()=>play(selected+1);
 video.onerror=()=>{if(loaded)status='UNSUPPORTED MEDIA'};
 function command(k){
  switch(k){
   case 'prev':play(selected-1);break;
   case 'next':play(selected+1);break;
   case 'play':if(video.paused||video.error)play(selected);else video.pause();break;
   case 'loop':video.loop=!video.loop;break;
   case 'mute':muted=!muted;updateAudio();break;
   case 'list':list=!list;if(list)scan();break;
   case 'up':offset=Math.max(0,offset-6);break;
   case 'down':if(offset+6<tracks.length)offset+=6;break;
   case 'scan':scan();break;
   default:if(k.startsWith('track:'))play(+k.slice(6))
  }
 }
 function slider(k,fraction){
  if(k==='rd:volume'){volume=fraction;muted=false;updateAudio()}
  else if(Number.isFinite(video.duration))video.currentTime=video.duration*fraction;
  lastDisplay=-1
 }
 function rail(k,y,value){
  box2(28,y-3,456,6,panelLine,3);box2(28,y-3,456*value,6,cyan,3);
  circle(28+456*value,y,8,white);zone('rd:'+k,k,28,y-19,456,38)
 }
 function title(str,x,y,width){
  c.save();c.beginPath();c.rect(x,y-16,width,32);c.clip();
  c.font='600 21px '+font;const w=c.measureText(str).width;
  const shift=w>width?(s.time*47)%(w+54):0;
  text(str,x-shift,y,21,white,'left');
  if(w>width)text(str,x-shift+w+54,y,21,white,'left');
  c.restore()
 }
 function draw(){
  if(performance.now()>=nextScan)scan(true);
  const count=tracks.length;
  digits((count?selected+1:0)+' / '+count,478,78,18,mint,'right');
  title(list?'LOCAL PLAYLIST':tracks[selected]?.title||'RADIO',26,78,328);
  box2(26,100,460,220,'#010608',3,panelLine);
  if(list){
   for(let j=offset;j<Math.min(offset+6,count);j++){
    const y=101+(j-offset)*36;
    if(j===selected)box2(28,y,455,35,'#174554');
    digits(j+1,52,y+18,17,cyan);title(tracks[j].title,83,y+18,394);
    zone('rd:track:'+j,'Track',26,y,460,36)
   }
   if(!count)digits(status||'NO MEDIA',256,210,23,amber);
   ['UP','SCAN','DOWN'].forEach((k,i)=>touch('rd:'+k.toLowerCase(),k,26+155*i,328,150,51))
  }else{
   if(video.readyState>=2&&video.videoWidth&&!status&&loaded){
    const f=Math.min(460/video.videoWidth,220/video.videoHeight),w=video.videoWidth*f,h=video.videoHeight*f;
    c.drawImage(video,256-w/2,210-h/2,w,h);
    const key='rd:focus:'+pane;
    zone(key,'Focus display',26,100,460,220);
    const focused=focusedPane===pane;
    if(hovered===key||video.paused){
     box2(369,273,106,36,'#05131ee6',3,cyan);
     digits(focused?'BACK':'ZOOM',422,292,18,cyan)
    }
   }else digits(status||(!count?'NO MEDIA':loaded?'LOADING':'PRESS PLAY'),256,210,22,cyan);
   digits(time(video.currentTime),28,337,18,gray,'left');digits(time(video.duration),484,337,18,gray,'right');
   rail('seek',364,video.currentTime/video.duration||0)
  }
  ['prev','play','next','loop','list','mute'].forEach((k,i)=>touch('rd:'+k,k==='play'&&!video.paused?'PAUSE':k.toUpperCase(),
   22+79*i,388,74,49,[false,!video.paused,false,video.loop,list,muted][i],18));
  digits('SPEAKER',28,458,16,gray,'left');digits(muted?'MUTED':pct(volume),484,458,18,mint,'right');
  rail('volume',487,volume)
 }
 scan();
 return {scan,command,slider,draw,syncPause,updateAudio,video,get muted(){return muted},get listing(){return list}}
})();
