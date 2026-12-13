"""Isolated V5 preview. Compose the current flight page in memory on each request."""
import argparse
import json
from pathlib import Path
import sys
from threading import Thread
from http.server import ThreadingHTTPServer
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parents[1]))
from server import AstraHandler, open_browser

ASSETS = {"/world-v5/" + name: HERE / name for name in
          ("geography.js", "generator.js", "world.js")}


def compose(base):
    html = (HERE.parent / (base + ".html")).read_text(encoding="utf-8")

    def inject(anchor, value):
        nonlocal html
        if html.count(anchor) != 1:
            raise ValueError(f"{base} bağlantı noktası değişmiş: {anchor[:60]}")
        html = html.replace(anchor, value)

    inject('<script data-module="game.js">', '''<script src="world-v5/geography.js"></script>
<script src="world-v5/world.js"></script>
<script data-module="game.js">''')
    inject("s.floor=i<0?0:deck;", """const groundV5=i<0?worldAtlasV5.contact(s.x,s.z,s.y):null;
 s.floor=i<0?groundV5.y:deck;
 if(i<0 && s.y<s.floor-.2){s.crash=groundV5.reason;return}""")
    inject("if(i<0)s.crash='Sea impact';",
           "if(i<0&&(!groundV5.landable||(!s.ground&&groundV5.pad&&s.v>9)))s.crash=groundV5.reason;")
    inject("say(names[i]+' • Landing '", "say((i<0?groundV5.name:names[i])+' • Landing '")
    inject("surface(camera.position.x,camera.position.z)>=0?deck:0",
           "surface(camera.position.x,camera.position.z)>=0?deck:worldAtlasV5.contact(camera.position.x,camera.position.z,camera.position.y).y")
    inject("renderer.render(scene,camera);", "worldAtlasV5.render(s);")
    inject("for(let i=1;i<=3;i++)arc(m,y,i*r/3,panelLine",
           "worldAtlasV5.map(c,s,m,y,r,dir);for(let i=1;i<=3;i++)arc(m,y,i*r/3,panelLine")
    inject("s.fuel=Math.max(0,s.fuel-dt*s.flow);",
           "if(!worldAtlasV5.freeFuel)s.fuel=Math.max(0,s.fuel-dt*s.flow);")
    inject("requestAnimationFrame(frame);\n\n</script>", "worldAtlasV5.start(s);requestAnimationFrame(frame);\n\n</script>")
    return html.replace("<title>", "<title>V5 · Ege / ", 1).encode()


class Preview(AstraHandler):
    def serve(self, send_body):
        path = urlsplit(self.path).path
        if path in ("/", "/v5.html"):
            try:
                content = compose(self.server.base)
            except (ValueError, OSError) as exc:
                self.send_error(503, "V5 source changed", explain=str(exc))
                return
            mime = "text/html"
        elif path in ASSETS:
            content = ASSETS[path].read_bytes()
            mime = "text/javascript"
        else:
            return super().serve(send_body)
        self.send_response(200)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if send_body:
            self.wfile.write(content)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", choices=["v3", "v4"], default="v3")
    parser.add_argument("--port", type=int, default=8055)
    parser.add_argument("--no-open", action="store_true")
    parser.add_argument("--offline", action="store_true", help="generate a file preview instead of serving")
    parser.add_argument("--start", choices=["deck", "bay", "high", "roof", "snow", "road", "river"], default="deck")
    parser.add_argument("--free-fuel", action="store_true")
    args = parser.parse_args()
    query = "?start=" + args.start + ("&fuel=free" if args.free_fuel else "")
    http = None
    compose(args.base)
    if not args.offline:
        try:
            http = ThreadingHTTPServer(("127.0.0.1", args.port), Preview)
        except PermissionError:
            print("Yerel sunucu açılamadı. Çevrimdışı önizleme oluşturuluyor.")
    if http is None:
        code = "\n".join(ASSETS["/world-v5/" + name].read_text() for name in
                         ("geography.js", "generator.js"))
        page = compose(args.base).decode().replace("<head>", '<head><base href="../">', 1)
        page = page.replace('<script src="world-v5/world.js">',
                            '<script>window.atlasDefaultStart=' + json.dumps(args.start) +
                            ';window.atlasWorkerSource=' + json.dumps(code) +
                            ';</script><script src="world-v5/world.js">')
        output = HERE / "preview.html"
        output.write_text(page)
        url = output.as_uri() + query
        print(url)
        if not args.no_open:
            open_browser(url)
        sys.exit(0)
    with http:
        http.base = args.base
        url = f"http://127.0.0.1:{http.server_port}/v5.html{query}"
        print(url, flush=True)
        if not args.no_open:
            Thread(target=open_browser, args=(url,), daemon=True).start()
        try:
            http.serve_forever()
        except KeyboardInterrupt:
            pass
