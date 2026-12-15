#!/bin/sh
# itch.io HTML5 paketini üretir: itch/f35-vtol-v91-web.zip (v91.html → index.html)
set -eu
cd "$(dirname "$0")/.."
exec python tools/package_itch.py
