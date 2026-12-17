// Usage: node export.mjs [game folder with v91.html] [--cockpit] [--shots=/abs/dir]
// --cockpit writes only the cockpit, its textures and its part of the manifest.
// Serves the browser game, opens it in headless Chromium, runs dump.js inside it and stores what it uploads.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFile,writeFile,mkdir,copyFile,readdir,rm} from 'node:fs/promises';
import {join,dirname,extname,resolve,sep} from 'node:path';
import {tmpdir} from 'node:os';

const here=import.meta.dirname,assets=resolve(here,'../../assets');
const game=resolve(process.argv.slice(2).find(a=>!a.startsWith('--'))??resolve(here,'../../..'));
const shots=process.argv.find(a=>a.startsWith('--shots='))?.slice(8);
const cockpit=process.argv.includes('--cockpit');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.json':'application/json','.svg':'image/svg+xml'};

const written=new Set();
const server=createServer(async(req,res)=>{
 const path=decodeURIComponent(new URL(req.url,'http://x').pathname);
 if(req.method==='PUT'){
  const chunks=[];for await(const c of req)chunks.push(c);
  const [,,kind,name]=path.split('/'),folder=kind==='shots'?shots:join(assets,kind);
  if(!/^[\w.-]+$/.test(name)||!folder||!['models','textures','shots'].includes(kind)){res.writeHead(400).end();return}
  await mkdir(folder,{recursive:true});await writeFile(join(folder,name),Buffer.concat(chunks));written.add(name);res.end();return
 }
 const file=path==='/out/models/manifest.json'?join(assets,'models/manifest.json'):join(game,path);
 if(!file.startsWith(game+sep)&&!file.startsWith(assets+sep)){res.writeHead(403).end();return}
 try{res.writeHead(200,{'content-type':types[extname(file)]??'application/octet-stream'}).end(await readFile(file))}
 catch{res.writeHead(404).end()}
}).listen(0,'127.0.0.1');
await new Promise(r=>server.once('listening',r));

const profile=join(tmpdir(),'astra-export-'+process.pid);
const chrome=spawn(process.env.CHROME??'chromium',['--headless=new','--no-first-run','--use-angle=gl','--enable-gpu','--ignore-gpu-blocklist','--remote-debugging-port=0',
 '--user-data-dir='+profile,'--window-size=1600,900','about:blank'],{stdio:['ignore','ignore','pipe']});
const quit=async code=>{chrome.kill();server.closeAllConnections();server.close();await new Promise(r=>setTimeout(r,500));await rm(profile,{recursive:true,force:true});process.exit(code)};
try{
 const endpoint=await new Promise((done,fail)=>{
  let log='';chrome.once('exit',()=>fail(Error('Chromium stopped: '+log)));
  chrome.stderr.on('data',d=>{log+=d;const m=log.match(/ws:\/\/([^/]+)\//);if(m)done(m[1])})
 });
 const pages=await (await fetch(`http://${endpoint}/json`)).json();
 const ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 await new Promise(r=>ws.onopen=r);
 let id=0;const waiting=new Map();
 ws.onmessage=e=>{
  const m=JSON.parse(e.data);
  if(m.id){waiting.get(m.id)(m);waiting.delete(m.id)}
  else if(m.method==='Runtime.exceptionThrown')console.error('page:',m.params.exceptionDetails.exception?.description)
 };
 const send=(method,params={})=>new Promise(r=>{waiting.set(++id,r);ws.send(JSON.stringify({id,method,params}))});
 const run=async expression=>{
  const {result,error}=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(error||result.exceptionDetails)throw Error(error?.message??result.exceptionDetails.exception?.description??result.exceptionDetails.text);
  return result.result.value
 };
 await send('Runtime.enable');
 await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/v91.html?start=deck`});
 for(let i=0;!await run(`document.readyState==='complete'&&!document.querySelector('#loading')&&typeof crewRig==='object'`).catch(()=>false);i++){
  if(i>240)throw Error('The game did not become ready');
  await new Promise(r=>setTimeout(r,500))
 }
 console.log(await run(`(${await readFile(join(here,'dump.js'),'utf8')})(${!!shots},${cockpit})`));

 if(!cockpit){
 // Fonts: the menu font is embedded in its style sheet, the canvas fonts are what fontconfig gives Chromium here.
 const fonts=join(assets,'fonts');await mkdir(fonts,{recursive:true});
 const css=await readFile(join(game,'v91/assets/barlow-condensed.css'),'utf8');
 for(const block of css.match(/@font-face\s*{[^}]*}/g))
  await writeFile(join(fonts,`BarlowCondensed-${block.match(/font-weight:\s*(\d+)/)[1]}.woff2`),Buffer.from(block.match(/base64,([A-Za-z0-9+/=]+)/)[1],'base64'));
 await writeFile(join(fonts,'BarlowCondensed-OFL.txt'),css.match(/\/\*([\s\S]*?)\*\//)[1].trim()+'\n');
 for(const f of ['LiberationSans-Regular','LiberationSans-Bold','LiberationMono-Regular','LiberationMono-Bold'])
  await copyFile(`/usr/share/fonts/liberation/${f}.ttf`,join(fonts,f+'.ttf'));
 await copyFile('/usr/share/licenses/ttf-liberation/LICENSE',join(fonts,'Liberation-OFL.txt'));
 for(const f of ['Regular','Bold'])await copyFile(`/usr/share/fonts/TTF/JetBrainsMonoNerdFont-${f}.ttf`,join(fonts,`JetBrainsMono-${f}.ttf`));
 await copyFile('/usr/share/licenses/ttf-jetbrains-mono-nerd-basic/OFL.txt',join(fonts,'JetBrainsMono-OFL.txt'));

 const start=join(assets,'start');await mkdir(start,{recursive:true});
 for(const f of await readdir(join(game,'v91/assets')))if(f.endsWith('.jpg'))await copyFile(join(game,'v91/assets',f),join(start,f));
 }

 // Import settings. Files that Godot has already seen keep their uid and get these values.
 const setup=async(file,importer,params)=>{
  const old=await readFile(file+'.import','utf8').catch(()=>`[remap]\n\nimporter="${importer}"\n\n[deps]\n\n[params]\n\n`);
  let text=old;
  for(const [k,v] of Object.entries(params)){
   const row=k+'='+JSON.stringify(v),at=new RegExp('^'+k+'=.*$','m');
   text=at.test(text)?text.replace(at,row):text+row+'\n'
  }
  if(text!==old||!old.includes('uid='))await writeFile(file+'.import',text)
 };
 const packed=/^(top|side|belly|deck|distant_deck)\.png$/;
 for(const f of written)if(f.endsWith('.png')&&!f.endsWith('_js.png'))await setup(join(assets,'textures',f),'texture',{
  'compress/mode':packed.test(f)?2:0,'compress/high_quality':packed.test(f),'mipmaps/generate':true,
  'process/fix_alpha_border':f!=='noise.png','detect_3d/compress_to':0});
 for(const f of written)if(f.endsWith('.glb'))await setup(join(assets,'models',f),'scene',{
  'nodes/apply_root_scale':true,'meshes/ensure_tangents':false,'meshes/generate_lods':f!=='cockpit.glb','meshes/force_disable_compression':true,
  'animation/import':false,'import_script/path':'res://tools/export_scene/post_import.gd'});
 await quit(0)
}catch(e){console.error(e);await quit(1)}
