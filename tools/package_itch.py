"""Build the itch.io browser package from v91.html: itch/f35-vtol-v91-web.zip."""
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
output = root / "itch" / "f35-vtol-v91-web.zip"
page = (root / "v91.html").read_text(encoding="utf8")
assets = list(dict.fromkeys(
    re.findall(r'(?:src|href)="((?:src|vendor|v91)/[^"]+)"', page)
    + sorted(p.relative_to(root).as_posix() for p in (root / "v91" / "assets").glob("start-*.jpg"))
))

with ZipFile(output, "w", ZIP_DEFLATED, compresslevel=9) as archive:
    archive.writestr("index.html", page)
    for name in assets + ["vendor/THREE-LICENSE"]:
        archive.write(root / name, name)
    # Radio clips are copyrighted and stay out of the package; the playlist ships empty.
    archive.writestr("radio.json", "[]")
with ZipFile(output) as archive:
    assert archive.testzip() is None
    assert set(assets) <= set(archive.namelist())
print(output, len(assets) + 3, "files", output.stat().st_size, "bytes")
