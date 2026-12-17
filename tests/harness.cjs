// Loads the game page into a mock browser. require('./harness.cjs') first; game globals are then in scope.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
process.chdir(__dirname+'/..');
const page=fs.readFileSync('v91.html','utf8');
global.Worker=class {
 constructor(){
  const self={postMessage:data=>this.onmessage({data})};
  vm.runInNewContext(global.atlasWorkerSource,{self,importScripts(){}});
  this.worker=self
 }
 postMessage(request){setImmediate(()=>this.worker.onmessage({data:request}))}
};
const noop=()=>{};
const pixels=(x,y,w,h)=>({data:new Uint8ClampedArray((w||x)*(h||y)*4)});
const ctxStub=new Proxy({
 createRadialGradient:()=>({addColorStop:noop}),createLinearGradient:()=>({addColorStop:noop}),
 getTransform:()=>({a:1,d:1,e:0,f:0}),getImageData:pixels,createImageData:pixels
},{get:(o,k)=>o[k]??noop});
global.window=global;
Object.assign(global,{innerWidth:1600,innerHeight:900,devicePixelRatio:1,requestAnimationFrame:noop,
 document:{createElement:()=>({getContext:()=>ctxStub}),querySelector:()=>({getContext:()=>ctxStub,style:{}})}});
document.createElementNS=(_,tag)=>{
 assert.equal(tag,'img');
 return {addEventListener:noop,removeEventListener:noop}
};
ctxStub.measureText=t=>({width:t.length*12});
const media={decoders:0};
const create=document.createElement;
document.createElement=tag=>{
 if(tag!=='video')return create();
 media.decoders++;
 return {paused:true,readyState:3,currentTime:0,duration:100,videoWidth:320,videoHeight:180,
  play(){this.paused=false;return Promise.resolve()},pause(){this.paused=true},removeAttribute:noop,load:noop}
};
global.location={protocol:'http:',search:''};
global.fetch=async()=>({ok:true,json:async()=>['İzmir / Çeşme','B'].map((title,i)=>({title,url:'/radio/'+i+'.mp4'}))});
for(const [,attrs,inline] of page.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){
 const src=attrs.match(/src="([^"]+)"/)?.[1];
 const code=src?fs.readFileSync(src,'utf8'):inline;
 new vm.Script(code,{filename:src||attrs});
 vm.runInThisContext(code.replace(/const renderer=new T.WebGLRenderer.*;/,`const renderer={
  shadowMap:{},getRenderTarget(){return null},setRenderTarget(){},clear(){},clearDepth(){},capabilities:{getMaxAnisotropy:()=>8},
  info:{reset(){}},domElement:{width:1600,height:900},
  render:(root,camera)=>{root.updateMatrixWorld();camera.updateMatrixWorld()},setSize(){},setPixelRatio(){}};`),{filename:src||attrs})
}
module.exports={fs,vm,assert,noop,ctxStub,media};
