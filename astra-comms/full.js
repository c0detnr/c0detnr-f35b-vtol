// Save only audio. Keys never enter the cache or the exported archive.
const files=new Map(),manifest={},memory=new Map()
const cacheName='astra-pro-voices-1'
function openCache(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(cacheName,1)
  req.onupgradeneeded=()=>req.result.createObjectStore('pcm')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
}
function access(db,id,data){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('pcm',data?'readwrite':'readonly')
  const store=tx.objectStore('pcm')
  const req=data?store.put(data,id):store.get(id)
  tx.oncomplete=()=>resolve(req.result)
  tx.onabort=()=>reject(tx.error)
 })
}
function trim(a){
 let i=0,j=a.length
 while(i<j&&Math.abs(a[i])<.003)i++
 while(j>i&&Math.abs(a[j-1])<.003)j--
 if(j-i<600)throw Error('Boş veya çok kısa kayıt.')
 return a.slice(Math.max(0,i-600),j+850)
}
const table=Uint32Array.from({length:256},(_,c)=>{
 for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)
 return c
})
async function archive(entries){
 const local=[],central=[]
 let offset=0,size=0
 for(const [path,blob] of entries){
  const name=new TextEncoder().encode(path),data=new Uint8Array(await blob.arrayBuffer())
  let crc=-1
  for(const x of data)crc=(crc>>>8)^table[(crc^x)&255]
  const h=new DataView(new ArrayBuffer(30))
  h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(12,33,true)
  h.setUint32(14,~crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,name.length,true)
  const c=new DataView(new ArrayBuffer(46))
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true)
  new Uint8Array(c.buffer,6,26).set(new Uint8Array(h.buffer,4))
  c.setUint32(42,offset,true)
  local.push(h,name,data);central.push(c,name)
  offset+=30+name.length+data.length;size+=46+name.length
 }
 const end=new DataView(new ArrayBuffer(22))
 end.setUint32(0,0x06054b50,true);end.setUint16(8,entries.size,true);end.setUint16(10,entries.size,true)
 end.setUint32(12,size,true);end.setUint32(16,offset,true)
 return new Blob([...local,...central,end],{type:'application/zip'})
}
async function main(){
 const key=$('key').value.trim()
 $('key').value='';$('make').disabled=true
 let db
 try{
  try{db=await openCache()}catch{}
  for(const [role,voice,text,gap,id] of lines.slice(spans.length)){
   const token=JSON.stringify([id,voice,text,direction[voice]])
   $('info').textContent=(spans.length+1)+' / '+lines.length+' · '+voice+' · '+text
   let a=memory.get(token)||(db&&await access(db,token))
   if(!a){
    if(!key)throw Error('Eksik kayıtlar için OpenRouter anahtarını gir.')
    a=await take(key,voice,text,role)
    trim(a)
    memory.set(token,a)
    if(db)await access(db,token,a)
   }
   const b=role==='SYSTEM'?a:role==='PART'?radio(trim(a),true):radio(a)
   const silence=new Float32Array(Math.round(R*gap))
   const clean=new Float32Array(b.length)
   clean.set(role==='PART'?trim(a):a,b.length>a.length?2160:0)
   files.set('studio/'+id+'.wav',wav([a],a.length))
   files.set('game/'+id+'.wav',wav([b],b.length))
   manifest[id]={voice,role,text,start:n/R,seconds:b.length/R,path:'game/'+id+'.wav'}
   dry.push(clean,silence);chunks.push(b,silence)
   spans.push([n/R,(n+b.length)/R]);n+=b.length+silence.length
   $('bar').value=spans.length
  }
  files.set('manifest.json',new Blob([JSON.stringify(manifest,null,2)]))
  $('zip').href=URL.createObjectURL(await archive(files));$('zip').hidden=false
  player.src=$('save').href=URL.createObjectURL(wav(chunks,n))
  const link=document.createElement('a')
  link.href=URL.createObjectURL(wav(dry,n));link.download='ASTRA-Studio.wav';link.textContent='Efektsiz WAV'
  $('save').after(link)
  $('save').hidden=false;$('play').disabled=false;$('play').onclick=()=>{player.currentTime=0;player.play()}
  $('keybox').hidden=$('make').hidden=true
  $('info').textContent='57 kayıt hazır · '+(n/R).toFixed(1)+' sn'
 }catch(e){
  $('info').textContent=e.message+' '+spans.length+' / 57 tamamlandı. '+(db?'Kayıtlar tarayıcıda saklandı.':'Sekmeyi açık tut.')
  $('make').disabled=false;$('make').textContent='Devam et'
 }finally{db?.close()}
}
$('make').onclick=main
