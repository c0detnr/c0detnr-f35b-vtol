"""Build V9.1 without replacing the active V9 page or its archive."""
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
output = root / "c0detnr-Flight-Systems-V9.1.zip"
page = (root / "v91.html").read_text(encoding="utf8")
assets = re.findall(r'(?:src|href)="((?:src|vendor|v91)/[^"]+)"', page)
# The local radio server serves scripts only below src/ and vendor/.
def served(name):
    return "src/" + name if name.startswith("v91/") else name

with ZipFile(output, "w", ZIP_DEFLATED, compresslevel=9) as archive:
    archive.writestr("index.html", page.replace('src="v91/', 'src="src/v91/'))
    for name in assets + ["vendor/THREE-LICENSE", "docs/v91.md", "docs/kullanim.md",
                          "server.py", "start.sh", "start.bat", "radio.json"]:
        if (root / name).is_file():
            archive.write(root / name, served(name))
        else:
            assert name in ("start.bat", "radio.json"), name
    archive.mkdir("radio/")
with ZipFile(output) as archive:
    assert archive.testzip() is None
    assert all(served(asset) in archive.namelist() for asset in assets)
print(output, output.stat().st_size)
