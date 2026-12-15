"""Capture itch.io cover and screenshots from v91.html. Usage: python tools/itch_shots.py [name ...]"""
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "itch" / "images"
# name: (start region, weather, view preset, extra js, seconds to fly, size)
SHOTS = {
    "cover": ("isles", "SUNSET", 6, "orbit=2.6;elev=.16;distance=15", 4, (630, 500)),
    "screenshot-1": ("isles", "DAY", 5, "orbit=.5;elev=.12;distance=17", 4, None),
    "screenshot-2": ("snow", "DAY", 6, "orbit=.7;elev=-.06;distance=17", 4, None),
    "screenshot-3": ("rift", "SUNSET", 5, "orbit=-.6;elev=.1;distance=18", 4, None),
    "screenshot-4": ("road", "DAY", 1, "", 4, None),
    "screenshot-5": ("roof", "PINK", 6, "orbit=2.1;elev=.3;distance=21", 4, None),
    "screenshot-6": ("river", "DAY", 3, "", 4, None),
    "screenshot-7": ("ember", "NIGHT", 5, "orbit=.9;elev=.15;distance=17", 4, None),
    "screenshot-8": ("port", "SUNSET", 13, "", 4, None),
    "banner": ("high", "DAY", 6, "orbit=2.2;elev=.05;distance=22", 4, (1920, 480)),
}


def shoot(browser, name, region, mode, view, extra, seconds, size):
    w, h = size or (1920, 1080)
    page = browser.new_page(viewport={"width": w, "height": h},
                             device_scale_factor=2 if name == "cover" else 1)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto((ROOT / "v91.html").as_uri() + "?start=" + region, timeout=90000)
    page.wait_for_function("typeof s!=='undefined'&&s.engine&&!s.ground", timeout=90000)
    page.evaluate(f"""()=>{{s.autoQuality=false;s.quality=2;flightPerf.reset();resize();weather.command('{mode}');weather.tick(3);viewPreset({view});{extra}}}""")
    page.wait_for_timeout(seconds * 1000)
    # Exterior shots hide the HUD; cockpit shots keep the instruments.
    if view >= 5:
        page.evaluate("s.clean=true")
    page.wait_for_timeout(400)
    assert not errors, errors
    path = OUT / (name + (".png" if name in ("cover", "banner") else ".jpg"))
    page.screenshot(path=path, **({} if path.suffix == ".png" else {"quality": 90}))
    page.close()
    print("saved", path.name, flush=True)


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=False,
                                args=["--ignore-gpu-blocklist", "--window-position=0,0"])
    for name in sys.argv[1:] or SHOTS:
        shoot(browser, name, *SHOTS[name])
    browser.close()
