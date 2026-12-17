import {createServer} from 'node:http';
import {spawn, spawnSync} from 'node:child_process';
import {mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {extname, join, resolve} from 'node:path';

const [referenceArg, outputArg] = process.argv.slice(2);
if (!referenceArg || !outputArg) throw Error('Usage: node godot/tools/golden_screens.mjs REF OUTPUT');
const reference = resolve(referenceArg);
const output = resolve(outputArg);
const original = join(output, 'js');
await mkdir(original, {recursive: true});
const profile = await mkdtemp(join(output, 'chrome-'));
const types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg'};
const server = createServer(async (req, res) => {
	try {
		const url = new URL(req.url, 'http://localhost');
		const path = resolve(reference, '.' + url.pathname);
		if (!path.startsWith(reference + '/')) throw Error('Path outside reference');
		let body = await readFile(path);
		if (url.pathname === '/v91/scene.js') {
			body = body.toString().replace('return t}', '(window.goldenTextures??=[]).push(t);return t}');
		}
		res.setHeader('Content-Type', types[extname(path)] || 'application/octet-stream');
		res.end(body);
	} catch {
		res.writeHead(404).end();
	}
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
let browser;
let ws;
try {
	browser = spawn('chromium', [
		'--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking',
		'--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
		'--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
	], {stdio: 'ignore'});
	let port;
	for (let i = 0; i < 100 && !port; i++) {
		try { port = +(await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; }
		catch { await new Promise((done) => setTimeout(done, 100)); }
	}
	if (!port) throw Error('Chrome debugger did not start');
	const tabs = await (await fetch('http://127.0.0.1:' + port + '/json')).json();
	ws = new WebSocket(tabs.find((tab) => tab.type === 'page').webSocketDebuggerUrl);
	await new Promise((done, fail) => {
		ws.addEventListener('open', done, {once: true});
		ws.addEventListener('error', fail, {once: true});
	});
	let serial = 0;
	const pending = new Map();
	ws.addEventListener('message', ({data}) => {
		const message = JSON.parse(data);
		if (message.method === 'Runtime.exceptionThrown')
			console.error(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
		const callback = pending.get(message.id);
		if (callback) {
			pending.delete(message.id);
			if (message.error) callback.reject(Error(message.error.message));
			else callback.done(message.result);
		}
	});
	function cdp(method, params = {}) {
		return new Promise((done, reject) => {
			const id = ++serial;
			pending.set(id, {done, reject});
			ws.send(JSON.stringify({id, method, params}));
		});
	}
	async function evaluate(expression) {
		const reply = await cdp('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
		if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception.description);
		return reply.result.value;
	}
	async function png(name, expression) {
		const uri = await evaluate(expression);
		await writeFile(join(original, name + '.png'), Buffer.from(uri.split(',')[1], 'base64'));
	}
	await cdp('Page.enable');
	await cdp('Runtime.enable');
	await cdp('Emulation.setDeviceMetricsOverride', {width: 1600, height: 900, deviceScaleFactor: 1, mobile: false});
	await cdp('Page.addScriptToEvaluateOnNewDocument', {
		source: 'window.requestAnimationFrame = () => 0;',
	});
	await cdp('Page.navigate', {url: 'http://127.0.0.1:' + server.address().port + '/v91.html?start=isles'});
	for (let i = 0; i < 150; i++) {
		if (await evaluate('typeof startFlight==="function" && typeof optics==="object" && typeof menu==="object" && typeof s==="object"')) break;
		if (i === 149) throw Error('Reference game did not initialize');
		await new Promise((done) => setTimeout(done, 100));
	}

	await evaluate(`window.capturePanel=()=>{
		renderPanels();
		const result=document.createElement('canvas');
		result.width=1536;result.height=568;
		const draw=result.getContext('2d');
		if(typeof deepImage!=='undefined')draw.drawImage(deepImage.image,0,0);
		draw.drawImage(screenImage.image,0,0);
		return result.toDataURL()
	};window.setStart=name=>{
		action('reset');worldAtlasV5.start(s,name);
		s.display=true;s.boot=3;s.live=true;s.avionics=true;
		s.time=4;s.pages=[0,0,0];resize();
	}; setStart('isles');s.live=false`);
	await png('cold', 'capturePanel()');
	await evaluate("setStart('isles')");
	for (const [page, name] of Object.entries({0:'pfd',1:'nav',2:'eng',3:'fuel',4:'elec',5:'vtol',6:'check',7:'sys',8:'rd',10:'stores',11:'eots'})) {
		await png(name, `s.pages=[${page},${page},${page}];capturePanel()`);
	}
	for (const start of ['isles', 'approach', 'roof']) {
		await png('hud_' + start, `(()=>{
			setStart('${start}');s.hud=true;s.hudSize=180;
			s.orientation.setFromEuler(new T.Euler(.07,-.6,-.4));
			s.velocity.set(3,5,-140).applyAxisAngle(axisY,-.6);
			viewPreset(1);sym.visible=true;screenFrustum.intersectsObject=()=>true;
			refreshDisplays();return hTex.image.toDataURL()
		})()`);
		await png('overlay_' + start, `s.cam=true;s.mouse=true;s.stickX=.5;s.stickY=-.25;s.instruments=0;c=ctx;draw();ui.toDataURL()`);
	}
	await png('fault', 's.health.glass=.6;s.health.bus=.5;s.cam=false;s.pages=[7,0,2];capturePanel()');
	await png('night', 'weather.begin("NIGHT",0);s.cam=true;c=ctx;draw();ui.toDataURL()');
	await evaluate('weather.begin("DAY");updateLamps(false,false);vx35.update(0,false)');
	for (const [name, width, height] of [['hud_sheen',512,256], ['hud_numerals',1024,320], ['annunciators',1536,80], ['side_readout',768,104]]) {
		await png(name, `goldenTextures.find(t=>t.image.width===${width}&&t.image.height===${height}${name=== 'hud_sheen'?'&&t.repeat.x>1':''}).image.toDataURL()`);
	}
	await evaluate(`document.querySelector('#loading')?.remove();document.querySelector('#world').style.visibility='hidden';
		ui.style.visibility='hidden';menu.show('pause');document.fonts.ready.then(()=>true)`);
	for (const name of ['pause', 'crash']) {
		if (name === 'crash') await evaluate("s.crash='Hard landing';menu.show('crash')");
		const shot = await cdp('Page.captureScreenshot', {format: 'png'});
		await writeFile(join(original, name + '.png'), Buffer.from(shot.data, 'base64'));
	}
} finally {
	ws?.close();
	if (browser && browser.exitCode === null) {
		browser.kill();
		await new Promise((done) => browser.once('exit', done));
	}
	server.closeAllConnections();
	server.close();
	await rm(profile, {recursive: true, force: true, maxRetries: 3});
}
const godot = join(output, 'godot');
const paired = join(output, 'paired');
await mkdir(paired, {recursive: true});
const completed = new Set(await readdir(godot));
for (const name of await readdir(original)) {
	if (!completed.has(name)) throw Error('Missing Godot capture: ' + name);
	const native = join(godot, name);
	const menu = name === 'pause.png' || name === 'crash.png';
	const backdrop = menu ? ['-background', '#122332', '-alpha', 'remove', '-alpha', 'off'] : [];
	const result = spawnSync('magick', [
		join(original, name), '(', native, '-alpha', 'disassociate', native,
		'-compose', 'CopyAlpha', '-composite', ...backdrop, ')', '+append', join(paired, name),
	]);
	if (result.status) throw Error(result.stderr.toString());
}
