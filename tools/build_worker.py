"""Rebuild src/world/worker-source.js after editing geography.js or generator.js.

The world mesh worker starts from this string, because browsers block worker files on file:// pages.
"""
import json
from pathlib import Path

WORLD = Path(__file__).resolve().parent.parent / "src" / "world"


def build():
    code = "\n".join((WORLD / name).read_text(encoding="utf-8") for name in ("geography.js", "generator.js"))
    return ("// Generated from geography.js and generator.js by tools/build_worker.py\n"
            "window.atlasWorkerSource=" + json.dumps(code, ensure_ascii=False) + ";\n")


if __name__ == "__main__":
    (WORLD / "worker-source.js").write_text(build(), encoding="utf-8")
