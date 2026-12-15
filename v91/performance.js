// The manual preset controls asset quality. AUTO adjusts only transient costs.
// Long frames are recorded separately so one hitch cannot resize the canvas.
const flightPerf=(()=>{
 const dev=new URLSearchParams(location.search).get('dev')==='1';
 const scales=[1,1,1,1,.88,.76,.65,.55];
 let level=0,elapsed=0,frames=0,stable=0,low=0,cpu=0,gpu=null,stream=0;
 const history=[],stalls=[];
 let test=null;
 function benchmark(){
  if(dev)test={time:0,count:0,worst:0}
 }
 const gl=dev&&renderer.getContext?.();
 const timer=gl&&gl.getExtension('EXT_disjoint_timer_query_webgl2');
 let pending=null,query=null,started=0;
 function reset(){level=elapsed=frames=stable=0}
 function adjust(ms){
  if(!s.autoQuality||ms<=0||document.hidden||pause||help||s.crash){
   elapsed=frames=stable=0;return
  }
  elapsed+=Math.min(ms,70);frames++;
  if(elapsed<750||frames<6)return;
  const mean=elapsed/frames;
  elapsed=frames=0;

  stable=mean<17.4?stable+1:0;
  if(mean>18.6)level=Math.min(scales.length-1,level+1);
  else if(stable>=8){level=Math.max(0,level-1);stable=0}

 }
 function begin(ms){
  adjust(ms);
  if(!dev)return;
  started=performance.now();
  if(ms>0&&!document.hidden&&!pause&&!help){
   if(test&&test.time<5000){
    test.time+=ms;test.count++;test.worst=Math.max(test.worst,ms)
   }
   history.push(ms);if(history.length>240)history.shift();
   if(ms>=50){
    stalls.push({at:Math.round(started),ms:Math.round(ms)});
    if(stalls.length>64)stalls.shift()
   }
  }
  if(!timer)return;
  if(pending&&gl.getQueryParameter(pending,gl.QUERY_RESULT_AVAILABLE)){
   gpu=gl.getParameter(timer.GPU_DISJOINT_EXT)?null:gl.getQueryParameter(pending,gl.QUERY_RESULT)/1e6;
   gl.deleteQuery(pending);pending=null
  }
  if(!pending){
   query=gl.createQuery();if(query)gl.beginQuery(timer.TIME_ELAPSED_EXT,query)
  }
 }
 function end(){
  if(!dev)return;
  if(query){gl.endQuery(timer.TIME_ELAPSED_EXT);pending=query;query=null}
  cpu=performance.now()-started
 }
 function sample(){
  if(!dev||!history.length)return;
  const sorted=history.slice().sort((a,b)=>b-a),n=Math.ceil(sorted.length*.01);
  low=Math.round(1000*n/sorted.slice(0,n).reduce((a,b)=>a+b,0))
 }
 function draw(){
  if(!dev)return;
  box2(21,54,480,141,smoke,2,rim);
  const label=(str,y)=>digits(str,32,y,13,mint,'left');
  label('1% LOW '+low+'   CPU '+cpu.toFixed(1)+' ms   GPU '+(gpu===null?'N/A':gpu.toFixed(1)+' ms'),73);
  label('WORLD '+renderer.domElement.width+'px   STREAM '+stream.toFixed(0)+' ms   STALLS '+stalls.length,94);
  if(test)label(test.time<5000?'TEST  '+(test.time/1000).toFixed(1)+' / 5 s':
   '5s AVG  '+(1000*test.count/test.time).toFixed(1)+' FPS    MAX  '+test.worst.toFixed(1)+' ms',181);
  c.fillStyle=mint;
  history.forEach((ms,i)=>{
   const h=Math.min(58,ms);
   c.fillStyle=ms>25?'#ffaf56':mint;c.fillRect(29+i*1.92,162-h,1.8,h)
  })
 }
 return {benchmark,begin,end,reset,draw,sample,dev,stalls,loaded:ms=>{stream=ms},
  get scale(){return s.cam?scales[level]:Math.max(.88,scales[level])},
  get shadows(){return s.quality>0&&level<1},
  get denseTraffic(){return s.quality>0&&level<2},
  get fullWeather(){return s.quality>0&&level<3},
  get shaderBudget(){return s.quality?level:3},
  get name(){return s.autoQuality?'AUTO':['LOW','MED','HIGH'][s.quality]}}
})();
