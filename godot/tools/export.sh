#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")/.."

mkdir -p export/linux export/windows
godot --headless --audio-driver Dummy --import
godot --headless --audio-driver Dummy --export-release Linux
godot --headless --audio-driver Dummy --export-release Windows

cd export
zip -q -FS linux.zip linux/f35-astra.x86_64 linux/libastra.linux.x86_64.so
zip -q -FS windows.zip windows/f35-astra.exe windows/libastra.windows.x86_64.dll
