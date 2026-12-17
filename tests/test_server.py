import io
import json
import tempfile
import unittest
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / "tools")]
from build_worker import build
from server import AstraHandler


class Request:
    def __init__(self, path, headers):
        self.data = f"GET {path} HTTP/1.0\r\n{headers}\r\n\r\n".encode()
        self.buffer = io.BytesIO()

    def makefile(self, *args):
        return io.BytesIO(self.data)

    def sendall(self, data):
        self.buffer.write(data)


def get(root, path, headers=""):
    class Handler(AstraHandler):
        def log_message(self, *args):
            pass
    Handler.root = root
    request = Request(path, headers)
    Handler(request, ("127.0.0.1", 1000), None)
    return request.buffer.getvalue().split(b"\r\n\r\n", 1)


class MediaTests(unittest.TestCase):
    def test_media(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            radio = root / "radio"
            radio.mkdir()
            self.assertEqual(json.loads(get(root, "/radio.json")[1]), [])
            (radio / "İzmir & Çeşme #1 %.MP4").write_bytes(b"abcdefghij")
            (radio / "skip.txt").touch()
            (radio / "skip.mp4").symlink_to(root / "server.py")
            track, = json.loads(get(root, "/radio.json")[1])
            self.assertEqual(track["title"], "İzmir & Çeşme #1 %")
            for spec, expected in [("2-4", b"cde"), ("7-", b"hij"), ("-2", b"ij")]:
                head, body = get(root, track["url"], "Range: bytes=" + spec)
                self.assertIn(b"206 Partial Content", head)
                self.assertEqual(body, expected)
            self.assertIn(b"416", get(root, track["url"], "Range: bytes=11-")[0])
            for path in ("/radio/%2e%2e/v3.html", "/radio/skip.mp4", "/server.py"):
                self.assertIn(b"404", get(root, path)[0])

    def test_v91_cockpit(self):
        header, page = get(ROOT, "/v91.html")
        self.assertIn(b"200 OK", header)
        scripts = re.findall(r'<script src="(v91/[^"]+)"', page.decode())
        self.assertLess(scripts.index("v91/cockpit-model.js"), scripts.index("v91/cockpit.js"))
        self.assertLess(scripts.index("v91/vx35.js"), scripts.index("v91/cockpit.js"))
        self.assertLess(scripts.index("v91/hud.js"), scripts.index("v91/cockpit.js"))
        styles = ["v91/menu.css", "v91/assets/barlow-condensed.css"]
        photos = [p.relative_to(ROOT).as_posix() for p in (ROOT / "v91/assets").glob("*.jpg")]
        for name in scripts + styles + photos:
            header, body = get(ROOT, "/" + name)
            self.assertIn(b"200 OK", header, name)
            self.assertEqual(body, (ROOT / name).read_bytes())

    def test_game_files(self):
        page = (ROOT / "index.html").read_bytes()
        for path in ("/", "/index.html", "/v89.html", "/v9.html"):
            header, body = get(ROOT, path)
            self.assertIn(b"200 OK", header)
            self.assertEqual(body, page)
        for name in re.findall(r'(?:src|href)="((?:src|vendor)/[^"]+)"', page.decode()):
            header, body = get(ROOT, "/" + name)
            self.assertIn(b"200 OK", header, name)
            self.assertEqual(body, (ROOT / name).read_bytes())
        for path in ("/model/export.py", "/src", "/src/", "/src//config.js", "/src/%2e%2e/server.py",
                     "/legacy/v7.html", "/tests/game.test.cjs", "/vendor/THREE-LICENSE"):
            self.assertIn(b"404", get(ROOT, path)[0], path)

    def test_legacy_files(self):
        for name in ("v88.html", "v87.html", "v86.html", "v85.html", "v84.html", "v83.html", "v8.html", "v7.html",
                     "v6.html", "v4.html", "v3.html", "v2.html", "first-improvtest.html", "config.js", "v3-model.js",
                     "v3-airframe.js", "v3-training.js", "v3-flightdeck.js", "v4-stores.js"):
            header, body = get(ROOT, "/" + name)
            self.assertIn(b"200 OK", header, name)
            self.assertEqual(body, (ROOT / "legacy" / name).read_bytes())

    def test_worker_source(self):
        self.assertEqual((ROOT / "src/world/worker-source.js").read_text(encoding="utf-8"), build(),
                         "run python3 tools/build_worker.py")

    def test_manual(self):
        for name in ("index.html", "kapak.webp", "public-sans-latin.woff2"):
            self.assertIn(b"200 OK", get(ROOT, "/manual/" + name)[0])
        self.assertIn(b"404", get(ROOT, "/manual/public-sans-OFL.txt")[0])


if __name__ == "__main__":
    unittest.main()
