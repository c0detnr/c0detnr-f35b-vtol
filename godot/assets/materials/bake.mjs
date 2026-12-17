// node assets/materials/bake.mjs [game folder]: relief maps for the aircraft skin, from the same drawing code as the skin
// textures, and the tiling detail, smoke and foam textures. Run `godot --headless --path . --import` afterwards.
// Relief: RG = normal in UV space, B = roughness offset, A = cavity.
import {spawn} from 'node:child_process';
import {readFile,writeFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {deflateSync} from 'node:zlib';

const here=import.meta.dirname,game=resolve(process.argv[2]??join(here,'../../..'));
const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^n>>>1:n>>>1;return n>>>0});
const crc=b=>{let c=~0;for(const x of b)c=table[(c^x)&255]^c>>>8;return ~c>>>0};
function png(w,h,data){
 const row=w*4,raw=Buffer.alloc((row+1)*h),chunk=(type,body)=>{
  const b=Buffer.concat([Buffer.from(type),body]),n=Buffer.alloc(4),c=Buffer.alloc(4);n.writeUInt32BE(body.length);c.writeUInt32BE(crc(b));return Buffer.concat([n,b,c])};
 for(let y=0;y<h;y++){ // Sub filter: the maps are flat or smooth
  raw[y*(row+1)]=1;
  for(let x=0;x<row;x++)raw[y*(row+1)+1+x]=data[y*row+x]-(x>3?data[y*row+x-4]:0)
 }
 const head=Buffer.alloc(13);head.writeUInt32BE(w,0);head.writeUInt32BE(h,4);head.set([8,6,0,0,0],8);
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))])
}
const byte=v=>Math.max(0,Math.min(255,Math.round(v)));
const save=(name,w,h,data)=>writeFile(join(here,name+'.png'),png(w,h,data));

// Runs in the page: draws height (grey) and grime (grey) at twice the size of the skin textures.
function paint(source){
 const S=2,PI=Math.PI,mix=(a,b,t)=>a+(b-a)*t;let seed=91;const rand=()=>(seed=(1664525*seed+1013904223)>>>0)/4294967296;
 const sheet=(w,h,base)=>{const a=document.createElement('canvas');a.width=w;a.height=h;const c=a.getContext('2d',{willReadFrequently:true});c.fillStyle=base;c.fillRect(0,0,w,h);return c};
 const canvasTex=()=>({image:null});
 const skinMap=(w,h,draw)=>{
  const height=sheet(w*S,h*S,'#808080'),dirt=sheet(w*S,h*S,'#000'),aft=h===w?[0,1]:[1,0];
  for(const c of [height,dirt]){c.translate(w*S/2,h*S/2);c.scale(115*S,115*S);c.lineJoin='round'}
  const line=(c,pts,close,width,style)=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));if(close)c.closePath();c.lineWidth=width;c.strokeStyle=style;c.stroke()};
  const seam=(pts,wide=.05,close=false)=>{
   height.filter='blur(1px)';line(height,pts,close,wide,'#8e8e8e');height.filter='none';
   line(height,pts,close,.016,'#4a4a4a');line(height,pts,close,.008,'#101010');line(dirt,pts,close,.05,'#1c1c1c');line(dirt,pts,close,.012,'#e8e8e8');
   const ring=close?[...pts,pts[0]]:pts;
   for(let i=1;i<ring.length;i++){
    const [a,b]=[ring[i-1],ring[i]],l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.floor(l/.075),u=[(b[0]-a[0])/l,(b[1]-a[1])/l];
    for(let k=0;k<n&&l>.15;k++)for(const side of [-1,1]){ // countersunk fasteners on both sides of the joint
     const t=(k+.5)/n*l,x=a[0]+u[0]*t-u[1]*side*(wide/2+.014),y=a[1]+u[1]*t+u[0]*side*(wide/2+.014);
     height.fillStyle='#585858';height.beginPath();height.arc(x,y,.0075,0,7);height.fill();
     height.fillStyle='#787878';height.beginPath();height.arc(x,y,.0046,0,7);height.fill();
     dirt.fillStyle='#707070';dirt.beginPath();dirt.arc(x,y,.0062,0,7);dirt.fill()
    }
    for(let k=0;k<l*22;k++){ // fluid and dust drawn aft by the airflow
     const t=rand()*l,x=a[0]+u[0]*t,y=a[1]+u[1]*t,len=.05+rand()*rand()*.5,g=dirt.createLinearGradient(x,y,x+aft[0]*len,y+aft[1]*len);
     g.addColorStop(0,`rgba(255,255,255,${.03+rand()*.1})`);g.addColorStop(1,'rgba(255,255,255,0)');
     line(dirt,[[x,y],[x+aft[0]*len,y+aft[1]*len]],false,.004+rand()*.014,g)
    }
   }
  };
  const saw=(x0,y0,x1,y1,n,d=.07)=>{const pts=[],l=Math.hypot(x1-x0,y1-y0),a=-(y1-y0)/l*d,b=(x1-x0)/l*d;for(let i=0;i<=n*2;i++){const t=i/n/2,k=i%2;pts.push([mix(x0,x1,t)+a*k,mix(y0,y1,t)+b*k])}seam(pts)};
  const hex=(x,y,a,b,k=.12)=>seam([[x-a+k,y-b],[x+a-k,y-b],[x+a,y-b+k],[x+a,y+b-k],[x+a-k,y+b],[x-a+k,y+b],[x-a,y+b-k],[x-a,y-b+k]],.034,true);
  const noop=()=>{},fillRect=(x,y,a,b)=>{height.fillStyle='#303030';height.fillRect(x,y,a,b);dirt.fillStyle='#808080';dirt.fillRect(x,y,a,b)};
  draw(new Proxy({fillRect},{get:(o,k)=>o[k]??noop,set:()=>true}),{seam,saw,hex});
  const grey=c=>{const d=c.getImageData(0,0,w*S,h*S).data,o=new Uint8Array(d.length/4);for(let i=0;i<o.length;i++)o[i]=d[i*4];
   let t='';for(let i=0;i<o.length;i+=32768)t+=String.fromCharCode(...o.subarray(i,i+32768));return btoa(t)};
  return {w:w*S,h:h*S,height:grey(height),dirt:grey(dirt)}
 };
 return new Function('canvasTex','skinMap','mix','PI','rand',source+';return {top:topMap,side:sideSkin,belly:bellyMap}')(canvasTex,skinMap,mix,PI,rand)
}
const code=await readFile(join(game,'src/aircraft/airframe.js'),'utf8');
const source="const lining=()=>{};\n"+code.slice(code.indexOf('const topMap='),code.indexOf('const coat='));

const profile=join(tmpdir(),'astra-bake-'+process.pid);
const chrome=spawn(process.env.CHROME??'chromium',['--headless=new','--no-first-run','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
const endpoint=await new Promise(done=>{let log='';chrome.stderr.on('data',d=>{log+=d;const m=log.match(/ws:\/\/([^/]+)\//);if(m)done(m[1])})});
const pages=await (await fetch(`http://${endpoint}/json`)).json();
const ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
const answer=new Promise(r=>ws.onmessage=e=>r(JSON.parse(e.data)));
ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:`(${paint})(${JSON.stringify(source)})`,returnByValue:true}}));
const {result}=await answer;ws.close();chrome.kill();
if(result.exceptionDetails)throw Error(result.exceptionDetails.exception.description);
await new Promise(r=>setTimeout(r,500));await rm(profile,{recursive:true,force:true});

for(const [name,sheet] of Object.entries(result.result.value)){
 const {w,h}=sheet,height=Buffer.from(sheet.height,'base64'),dirt=Buffer.from(sheet.dirt,'base64'),copies=name==='side'?2:1,o=Buffer.alloc(w*h*4);
 const at=(x,y)=>height[Math.max(0,Math.min(h-1,y))*w+Math.max(0,Math.min(w-1,x))];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,dx=(at(x+1,y)-at(x-1,y))/255*1.5,dy=(at(x,y+1)-at(x,y-1))/255*1.5,l=Math.hypot(dx,dy,1);
  o[i*4]=byte(127.5-dx/l*127.5);o[i*4+1]=byte(127.5-dy/l*127.5);
  o[i*4+2]=byte(128+dirt[i]*.35-(height[i]>134?26:0));o[i*4+3]=byte(255-dirt[i]*.62)
 }
 await save(name+'_relief',w,h*copies,copies>1?Buffer.concat([o,o]):o)
}

// Tiling value noise.
const hash=(i,j,k)=>{let h=Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(k,2147483647-k*7919);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296};
const noise=(x,y,n,k)=>{const i=Math.floor(x*n),j=Math.floor(y*n),u=x*n-i,v=y*n-j,f=t=>t*t*(3-2*t),q=(a,b)=>hash((a%n+n)%n,(b%n+n)%n,k),a=f(u),b=f(v);
 return (q(i,j)*(1-a)+q(i+1,j)*a)*(1-b)+(q(i,j+1)*(1-a)+q(i+1,j+1)*a)*b};
const fbm=(x,y,n,k,octaves)=>{let v=0,a=.5,t=0;for(let o=0;o<octaves;o++,n*=2,a*=.55){v+=a*noise(x,y,n,k+o);t+=a}return v/t};
const tile=(n,at)=>{const o=Buffer.alloc(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++)o.set(at((x+.5)/n,(y+.5)/n).map(byte),(y*n+x)*4);return o};
const slope=(f,x,y,e,k)=>[(f(x+e,y)-f(x-e,y))*k,(f(x,y+e)-f(x,y-e))*k];
const ease=(a,b,t)=>{t=Math.max(0,Math.min(1,(t-a)/(b-a)));return t*t*(3-2*t)};

// detail: RG = fine normal, B = broad mottling, A = fine grain. Skin, deck and hull paint share it.
const fine=(x,y)=>fbm(x,y,64,3,3);
await save('detail',512,512,tile(512,(x,y)=>{const [a,b]=slope(fine,x,y,1/512,420);return [127.5-a,127.5-b,255*ease(.28,.72,fbm(x,y,4,11,6)),255*fbm(x,y,96,23,2)]}));
// foam: R = web of foam, G = fine bubbles, B = broad patches.
const cells=(x,y,n,k)=>{let d=9;const i=Math.floor(x*n),j=Math.floor(y*n);for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const p=((i+a)%n+n)%n,q=((j+b)%n+n)%n;d=Math.min(d,Math.hypot(i+a+hash(p,q,k)-x*n,j+b+hash(p,q,k+9)-y*n))}return d};
await save('foam',512,512,tile(512,(x,y)=>{
 const w=(fbm(x,y,8,41,3)-.5)*.09,web=cells(x+w,y-w,12,5)*.6+cells(x-w,y+w,25,6)*.4;
 return [255*ease(.35,.85,web)*(.55+.45*fbm(x,y,16,44,3)),255*ease(.3,.8,cells(x,y,70,8)),255*fbm(x,y,4,47,5),255]}));
// smoke: 2 x 2 puffs. RG = normal, B = inner density for heat, A = cover.
const puff=(x,y,k)=>{const u=x*2-1,v=y*2-1,r=Math.hypot(u,v),lump=fbm(x*.5+k*.21,y*.5+k*.37,7,60+k*9,5);return Math.max(0,Math.sqrt(Math.max(0,1-r*r))*.75+(lump-.5)*1.5)*ease(1,.62,r+(lump-.5)*.35)};
await save('smoke',512,512,tile(512,(x,y)=>{
 const k=(x>.5?1:0)+(y>.5?2:0),u=x*2%1,v=y*2%1,f=(a,b)=>puff(a,b,k),[a,b]=slope(f,u,v,1/128,3.2),l=Math.hypot(a,b,1),d=f(u,v);
 return [127.5-a/l*127.5,127.5-b/l*127.5,255*ease(.25,.95,d),255*Math.min(1,d*1.25)**1.35*ease(1,.15,Math.hypot(u*2-1,v*2-1))]}));
const params={'compress/mode':2,'compress/high_quality':true,'mipmaps/generate':true,'process/fix_alpha_border':false,'detect_3d/compress_to':0,'process/premult_alpha':false};
for(const name of ['top_relief','side_relief','belly_relief','detail','foam','smoke']){
 const file=join(here,name+'.png.import'),old=await readFile(file,'utf8').catch(()=>'');
 if(!old.includes('uid='))await writeFile(file,'[remap]\n\nimporter="texture"\n\n[deps]\n\n[params]\n\n'+Object.entries(params).map(([k,v])=>k+'='+v).join('\n')+'\n')
}
console.log('baked');
