"""Build V9.1 without replacing the active V9 page or its archive."""
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
output = root / "c0detnr-Flight-Systems-V9.1.zip"
page = (root / "v91.html").read_text(encoding="utf8")
assets = re.findall(r'(?:src|href)="((?:src|vendor|v91)/[^"]+)"', page)
assets.extend(p.relative_to(root).as_posix() for p in sorted((root / "v91/assets").glob("start-*.jpg")))

# Scripts retain the distribution layout. Menu assets use the same URLs as the source page.
def served(name):
    return "src/" + name if name.startswith("v91/") and name.endswith(".js") else name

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
