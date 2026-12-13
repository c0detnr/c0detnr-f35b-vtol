import io
import json
import tempfile
import unittest
from pathlib import Path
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

    def test_v3_resources(self):
        root = Path(__file__).resolve().parent
        for name in ("v89.html", "v88.html", "v87.html", "v86.html", "v85.html", "v84.html", "v83.html", "v8.html", "v7.html", "v6.html", "v3.html", "v3-model.js", "v3-airframe.js", "v3-training.js", "v3-flightdeck.js"):
            header, body = get(root, "/" + name)
            self.assertIn(b"200 OK", header)
            self.assertEqual(body, (root / name).read_bytes())
        self.assertIn(b"404", get(root, "/model/export.py")[0])

    def test_manual(self):
        root = Path(__file__).resolve().parent
        for name in ("index.html", "kapak.webp", "public-sans-latin.woff2"):
            self.assertIn(b"200 OK", get(root, "/manual/" + name)[0])
        self.assertIn(b"404", get(root, "/manual/public-sans-OFL.txt")[0])


if __name__ == "__main__":
    unittest.main()
