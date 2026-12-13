#!/bin/sh
# itch.io HTML5 paketini üretir: itch/f35-vtol-v7-web.zip
set -eu
cd "$(dirname "$0")/.."
page=legacy/v7.html
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
# v7.html bütün betikleri içinde taşır; harici betik eklenirse paket eksik kalır.
if grep -qi '<script[^>]* src=' "$page"; then echo "$page harici betik istiyor" >&2; exit 1; fi
cp "$page" "$out/index.html"
# radio/ klasöründeki klipler telif nedeniyle pakete girmez; liste boş yayınlanır.
echo '[]' > "$out/radio.json"
rm -f itch/f35-vtol-v7-web.zip
(cd "$out" && zip -qr - .) > itch/f35-vtol-v7-web.zip
unzip -l itch/f35-vtol-v7-web.zip
