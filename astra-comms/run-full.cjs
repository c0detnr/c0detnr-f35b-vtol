// Node 22+ command line runner for the same self-contained page.
const fs=require('node:fs'), path=require('node:path'),vm=require('node:vm')
const source=fs.readFileSync(path.join(__dirname,'ASTRA-Full.html'),'utf8').split('<script>')[1].split('</script>')[0]
const ui={}
const document={getElementById:id=>ui[id]??={insertAdjacentHTML(){},after(){},set textContent(t){console.log(t)}},createElement:()=>({})}
const mock=process.argv.includes('--test')
const dir=path.join(__dirname,mock?'test-output':'full-output')
const cache=path.join(dir,'cache')
let calls=0,fail=true
async function run(){
 if(!mock){
  await require('node:dns').promises.lookup('openrouter.ai')
  if(!process.env.OPENROUTER_API_KEY)throw Error('OPENROUTER_API_KEY gerekli.')
 }
 fs.mkdirSync(cache,{recursive:true})
 const context=vm.createContext({document,URL,Blob,TextEncoder,AbortSignal,console,fetch:mock?async(url,opts)=>{
  if(JSON.parse(opts.body).model!=='google/gemini-2.5-pro-tts')throw Error('Model')
  if(++calls===3&&fail){fail=false;return new Response('',{status:429})}
  return new Response(Int16Array.from({length:12000},(_,i)=>Math.sin(i/10)*8000),{headers:{'Content-Type':'audio/pcm'}})
 }:fetch})
 vm.runInContext(source,context)
 context.openCache=async()=>({close(){}})
 context.access=async(db,id,data)=>{
  const file=path.join(cache,require('node:crypto').createHash('sha256').update(id).digest('hex'))
  if(data){fs.writeFileSync(file+'.tmp',new Uint8Array(data.buffer,data.byteOffset,data.byteLength));fs.renameSync(file+'.tmp',file)}
  else if(fs.existsSync(file))return new Float32Array(Uint8Array.from(fs.readFileSync(file)).buffer)
 }
 async function start(){
  document.getElementById('key').value=mock?'test':process.env.OPENROUTER_API_KEY
  await ui.make.onclick()
 }
 await start()
 if(mock&&calls===3)await start()
 if(!ui.zip?.href)throw Error('Üretim tamamlanmadı.')
 for(const [id,name] of [['zip','ASTRA-Voices.zip'],['save','ASTRA-Reel.wav']]){
  const blob=require('node:buffer').resolveObjectURL(ui[id].href)
  fs.writeFileSync(path.join(dir,name),new Uint8Array(await blob.arrayBuffer()))
 }
 if(mock)console.log('Mock requests:',calls)
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
