#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"

if [[ -x godot/export/linux/f35-astra.x86_64 ]]; then
	exec ./godot/export/linux/f35-astra.x86_64 "$@"
fi
exec godot --path godot "$@"
