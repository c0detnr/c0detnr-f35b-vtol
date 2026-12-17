"""Serve the local c0detnr Flight Systems app and its radio playlist."""

import argparse
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import stat
from threading import Thread
from urllib.parse import quote, unquote
import webbrowser


ROOT = Path(__file__).resolve().parent
if os.name != "nt":
    DIRECTORY_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
    FILE_FLAGS = os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW
JS = "text/javascript; charset=utf-8"
HTML = "text/html; charset=utf-8"
SOURCE_TYPES = {".js": JS, ".css": "text/css; charset=utf-8"}
LEGACY_VERSIONS = ("3", "4", "6", "7", "8", "83", "84", "85", "86", "87", "88")
# Old pages keep their root URLs, so their relative paths and bookmarks still work.
LEGACY_PAGES = {"first-improvtest.html", "v2.html", *(f"v{version}.html" for version in LEGACY_VERSIONS)}
MANUAL_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
}


def resolve(parts):
    """Map URL parts to (file parts, content type), or None when the file is not public."""
    name = parts[-1]
    suffix = Path(name).suffix
    if parts in {("",), ("index.html",), ("v89.html",), ("v9.html",)}:
        return ("index.html",), HTML
    if parts == ("v91.html",):
        return parts, HTML
    if len(parts) == 2 and parts[0] == "v91" and suffix == ".js":
        return parts, JS
    if parts in {("v91", "menu.css"), ("v91", "assets", "barlow-condensed.css")}:
        return parts, SOURCE_TYPES[".css"]
    if parts[:-1] == ("v91", "assets") and suffix == ".jpg":
        return parts, "image/jpeg"
    if parts == ("vendor", "three.min.js"):
        return parts, JS
    if parts[0] == "src" and len(parts) > 1 and suffix in SOURCE_TYPES:
        return parts, SOURCE_TYPES[suffix]
    if len(parts) == 2 and parts[0] == "radio" and suffix.lower() == ".mp4":
        return parts, "video/mp4"
    if len(parts) == 2 and parts[0] == "manual" and suffix in MANUAL_TYPES:
        return parts, MANUAL_TYPES[suffix]
    if len(parts) == 1 and name in LEGACY_PAGES:
        return ("legacy", name), HTML
    if len(parts) == 1 and (name == "config.js" or name.startswith(("v3", "v4")) and suffix == ".js"):
        return ("legacy", name), JS
    return None


def windows_child(parent, name):
    # Windows lacks dir_fd and O_NOFOLLOW. Reject devices and reparse points.
    child = parent / name
    if ":" in name or name.rstrip(" .") != name or child.is_reserved():
        raise PermissionError(name)
    if child.lstat().st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT:
        raise PermissionError(name)
    return child


@contextmanager
def open_directory(root, *names):
    if os.name == "nt":
        directory = Path(root)
        for name in names:
            directory = windows_child(directory, name)
            if not directory.is_dir():
                raise NotADirectoryError(name)
        yield directory
        return
    fd = os.open(root, DIRECTORY_FLAGS)
    try:
        for name in names:
            parent = fd
            fd = os.open(name, DIRECTORY_FLAGS, dir_fd=parent)
            os.close(parent)
        yield fd
    finally:
        os.close(fd)


def media_range(value, total):
    match = re.fullmatch(r"bytes=([0-9]*)-([0-9]*)", value, re.IGNORECASE)
    if not match:
        return None
    first, last = match.groups()
    if not total or not (first or last):
        raise ValueError
    if first:
        start = int(first)
        end = min(int(last), total - 1) if last else total - 1
    else:
        start = max(total - int(last), 0)
        end = total - 1
    if not 0 <= start <= end:
        raise ValueError
    return start, end


class AstraHandler(BaseHTTPRequestHandler):
    root = ROOT

    def do_GET(self):
        self.serve(send_body=True)

    def do_HEAD(self):
        self.serve(send_body=False)

    def serve(self, send_body):
        try:
            path = unquote(self.path.partition("?")[0], errors="strict")
        except UnicodeError:
            self.send_error(400)
            return

        if path == "/radio.json":
            self.serve_playlist(send_body)
            return

        parts = tuple(path[1:].split("/")) if path.startswith("/") else ()
        if not parts or any((not part and path != "/") or part in {".", ".."} or "\\" in part or "\0" in part for part in parts):
            self.send_error(404)
            return
        target = resolve(parts)
        if target is None:
            self.send_error(404)
            return
        (*folders, name), content_type = target

        try:
            with open_directory(self.root, *folders) as directory:
                if os.name == "nt":
                    file_fd = os.open(windows_child(directory, name), os.O_RDONLY | os.O_BINARY)
                else:
                    file_fd = os.open(name, FILE_FLAGS, dir_fd=directory)
        except OSError:
            self.send_error(404)
            return
        info = os.fstat(file_fd)
        if not stat.S_ISREG(info.st_mode):
            os.close(file_fd)
            self.send_error(404)
            return
        with os.fdopen(file_fd, "rb") as file:
            self.serve_file(file, info.st_size, content_type, send_body)

    def serve_playlist(self, send_body):
        playlist = []
        try:
            with open_directory(self.root, "radio") as directory:
                with os.scandir(directory) as entries:
                    for entry in entries:
                        path = Path(entry.name)
                        if path.suffix.lower() != ".mp4" or not entry.is_file(follow_symlinks=False):
                            continue
                        try:
                            url = "/radio/" + quote(entry.name, safe="")
                        except UnicodeEncodeError:
                            continue
                        playlist.append({"title": path.stem, "url": url})
        except FileNotFoundError:
            pass
        except OSError:
            self.send_error(404)
            return

        playlist.sort(key=lambda item: (item["title"].casefold(), item["url"]))
        body = json.dumps(playlist, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if send_body:
            self.wfile.write(body)

    def serve_file(self, file, total, content_type, send_body):
        request_range = self.headers.get("Range") if send_body else None
        try:
            bounds = media_range(request_range, total) if request_range else None
        except ValueError:
            self.send_response(416)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Range", f"bytes */{total}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        if bounds:
            start, end = bounds
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {start}-{end}/{total}")
        else:
            start, end = 0, total - 1
            self.send_response(200)
        remaining = end - start + 1
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(remaining))
        self.send_header("Accept-Ranges", "bytes")
        self.end_headers()
        if not send_body:
            return
        file.seek(start)
        try:
            while remaining:
                block = file.read(min(remaining, 64 * 1024))
                if not block:
                    break
                self.wfile.write(block)
                remaining -= len(block)
        except (BrokenPipeError, ConnectionResetError):
            pass


def open_browser(url):
    if not webbrowser.open(url):
        print("Varsayılan tarayıcı açılamadı. Yukarıdaki adresi kullanın.", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000, help="local port (default: 8000)")
    parser.add_argument("--open", action="store_true", help="open the game in the default browser")
    parser.add_argument("--version", choices=LEGACY_VERSIONS, help="old version to launch (default: the current game)")
    args = parser.parse_args()
    if not 0 <= args.port <= 65535:
        parser.error("--port must be between 0 and 65535")
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), AstraHandler)
    except OSError as error:
        parser.exit(1, f"{error}\n")

    with server:
        url = f"http://127.0.0.1:{server.server_port}/" + (f"v{args.version}.html" if args.version else "")
        print(url, flush=True)
        if args.open:
            Thread(target=open_browser, args=(url,), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
