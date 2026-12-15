"""Produce the self-contained free-flight release from the active page."""
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
PAGE = (ROOT / "index.html").read_text(encoding="utf8")
assets = re.findall(r'(?:src|href)="((?:src|vendor)/[^"]+)"', PAGE)
files = ["index.html", *assets, "vendor/THREE-LICENSE", "docs/kullanim.md",
         "start.bat", "start.sh", "server.py", "radio.json"]
if __name__ == "__main__":
    output = ROOT / "c0detnr-Flight-Systems-V9.zip"
    with ZipFile(output, "w", ZIP_DEFLATED, compresslevel=9) as package:
        for name in files:
            package.write(ROOT / name, name)
        package.mkdir("radio/")
    with ZipFile(output) as package:
        assert package.testzip() is None
        assert set(files) <= set(package.namelist())
    print(output, output.stat().st_size, "bytes")
