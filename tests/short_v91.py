"""Short real-time browser check. Run with Python, Playwright and Chrome."""
from pathlib import Path
import sys
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
    for name in sys.argv[1:] or ["v91.html"]:
        page = browser.new_page(viewport={"width":1920,"height":1080})
        errors = []
        page.on("console", lambda msg: errors.append(msg.text) if msg.type=="error" else None)
        page.on("pageerror", lambda err: errors.append(err.stack))
        rainy = bool(os.getenv("RAIN_FLIGHT"))
        scenario = "?start=road" if rainy else "?start=carrier"
        page.goto((root / name).as_uri()+scenario)
        page.wait_for_selector("#loading",state="hidden",timeout=60000)
        assert not errors, errors
        if rainy:
            page.evaluate("weather.command('NIGHT');weather.command('RAIN');weather.tick(2)")
        else:
            page.evaluate("weather.command('DAY');weather.tick(0)")
        page.keyboard.press("5")
        page.wait_for_timeout(6500)
        print(name, scenario, page.evaluate("""async()=>{
          const gl=document.querySelector('#world').getContext('webgl2');
          const ext=gl.getExtension('WEBGL_debug_renderer_info');
          const gpu=ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
          const tick=()=>new Promise(requestAnimationFrame);
          const start=await tick();let t=start,n=0,worst=0;
          do{const next=await tick();worst=Math.max(worst,next-t);t=next;n++}while(t-start<5000);
          return {gpu, fps:n*1000/(t-start),worst,frames:n,width:gl.drawingBufferWidth}
        }"""),flush=True)
        if name=="v91.html":
            assert page.evaluate("document.querySelector('#ui').width===1920")
            page.keyboard.press("q")
            page.wait_for_timeout(300)
            assert page.evaluate("document.querySelector('#world').width===1207")
            page.keyboard.press("F2")
            page.wait_for_timeout(500)
            assert page.locator("#error").is_hidden()
        assert not errors,errors
        page.close()
    browser.close()
