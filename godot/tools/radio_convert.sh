#!/usr/bin/env bash
set -uo pipefail

if [[ $# -ne 1 || ! -d $1 ]]; then
    printf 'Usage: %s <radio directory>\n' "${0##*/}" >&2
    exit 2
fi
if ! command -v ffmpeg >/dev/null; then
    printf 'ffmpeg is required.\n' >&2
    exit 127
fi

folder=$(cd -- "$1" && pwd -P) || exit 1
shopt -s nullglob nocaseglob
result=0
tmp=
trap 'if [[ -n $tmp ]]; then rm -f -- "$tmp"; fi' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
for input in "$folder"/*.mp4 "$folder"/*.m4a; do
    output=${input%.*}.ogg
    if [[ -e $output ]]; then
        continue
    fi
    tmp=$(mktemp -- "$folder/.radio-XXXXXXXX") || exit 1
    if ffmpeg -nostdin -hide_banner -loglevel error -y -i "$input" -map 0:a:0 -c:a libvorbis -q:a 5 -f ogg "$tmp"; then
        if ! ln -- "$tmp" "$output" && [[ ! -e $output ]]; then
            result=1
        fi
    else
        result=1
    fi
    rm -f -- "$tmp"
    tmp=
done
exit "$result"
