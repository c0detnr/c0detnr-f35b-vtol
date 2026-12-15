"""Pass an output folder to save the V9 visual checks. Requires Playwright and Chrome."""
import os
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = Path(sys.argv[1]).resolve()
OUTPUT.mkdir(exist_ok=True, parents=True)
CASES = {
    "cockpit": "",
    "pilot": "viewPreset(8)",
    "shoulder": "lookX=2.25;lookY=-.51",
    "lights": "viewPreset(4);action('lampTest')",
    "media": "viewPreset(0)",
    "engine": "viewPreset(9)",
    "reach": "viewPreset(9);render3d(s,1);run('bat');advanceClock(.21)",
    "yoke": "action('mouse');moveStick(85,128);advanceClock(.65)",
    "yoke-center": "action('mouse');viewPreset(5)",
    "deck": "viewPreset(5)",
    "flight": "worldAtlasV5.start(s,'isles');viewPreset(5);s.stickX=.31;advanceClock(1.3)",
    "rain": "weather.command('RAIN');weather.tick(2);action('quick');advanceClock(11)",
    "rain-side": "weather.command('RAIN');weather.tick(2);action('quick');advanceClock(11);lookX=.82",
    "night": "weather.command('NIGHT');action('quick');advanceClock(11)",
    "dusk": "weather.command('SUNSET');viewPreset(5)",
    "menu": "action('pause');action('desk:home')",
}


def check(browser):
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    errors = []
    page.on("pageerror", lambda e: errors.append(e.stack))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    # Drive the clock explicitly to repeat poses even with software WebGL.
    page.add_init_script("window.requestAnimationFrame=fn=>{window.next=fn}")
    page.goto(os.getenv("V9_URL", (ROOT / "index.html").as_uri()), timeout=90000)
    for _ in range(2):
        assert page.evaluate("s.ground&&!s.engine&&!s.cam&&s.brake&&!pause&&view===1")
        page.evaluate("next(last+20)")
        page.mouse.move(20, 50)
        assert page.evaluate("lookX<-.8")
        page.keyboard.press("m")
        page.mouse.move(250, 275)
        page.evaluate("next(last+200)")
        assert page.evaluate("s.pitchInput>.5&&s.rollInput>.5&&stick.rotation.z<-.15")
        page.keyboard.press("r")
        page.mouse.move(640, 360)
    page.evaluate("next(last+20)")
    page.mouse.move(1220, 610)
    page.evaluate("next(last+50)")
    assert page.evaluate("actualX>0&&actualX<lookX*.3&&actualY<0")
    page.evaluate("next(last+180)")
    assert page.evaluate("actualX>lookX*.65&&actualX<lookX")
    page.mouse.move(640, 360)
    page.evaluate("for(let i=0;i<6;i++)next(last+180)")
    assert page.evaluate("Math.abs(actualX)+Math.abs(actualY)<.0001")
    print("PASS smooth two-axis look and neutral return", flush=True)
    for name, setup in CASES.items():
        page.evaluate("""()=>{action('reset');weather.command('DAY');
            if(weather.rain)weather.command('RAIN');weather.tick(3);
            """ + setup + """;
            weather.tick(0);until=0;render3d(s,1);draw();
        }""")
        page.wait_for_timeout(300)
        assert page.locator("#error").is_hidden(), page.locator("#error").inner_text()
        assert not errors, errors
        page.screenshot(path=OUTPUT / (name + ".jpg"), quality=92, timeout=90000)
        print("PASS", name, flush=True)
    for w, h in [(1024, 768), (1920, 1080)]:
        page.set_viewport_size({"width": w, "height": h})
        page.evaluate("action('reset');viewPreset(5);resize();render3d(s,1)")
        bounds = page.evaluate("""()=>{
          draw();
          const data=ctx.getImageData(0,0,W,H).data;
          let left=W,top=H,right=0,bottom=0;
          for(let i=3;i<data.length;i+=4)if(data[i]){
            let x=(i>>2)%W,y=Math.floor((i>>2)/W);
            left=Math.min(left,x);top=Math.min(top,y);
            right=Math.max(right,x);bottom=Math.max(bottom,y)
          }
          return [left,top,right,bottom]
        }""")
        assert 0 < bounds[0] < bounds[2] < w*.31 and h*.48 < bounds[1] < bounds[3] < h, bounds
        page.keyboard.press("h")
        assert page.evaluate("draw();!ctx.getImageData(0,0,W,H).data.some(Boolean)")
        page.keyboard.press("h")
        assert page.evaluate("s.instruments===0")
        print("PASS HUD bounds and toggle", w, h, bounds)
    assert not errors, errors


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True,
                                args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])
    check(browser)
    browser.close()
