#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
revision=7d69bf214ce5f4bd2a75ce9047f606bdd536e679
if [[ ! -d godot-cpp/.git ]]; then
	git init godot-cpp
	git -C godot-cpp fetch --depth 1 https://github.com/godotengine/godot-cpp.git "$revision"
	git -C godot-cpp switch --detach FETCH_HEAD
fi
scratch=${ASTRA_BUILD_SCRATCH:-/tmp/claude-1000/s/336041386380/scratchpad/astra-native}
mkdir -p "$scratch"
export UV_CACHE_DIR=${UV_CACHE_DIR:-$scratch/uv}
if [[ ! -x "$scratch/venv/bin/scons" ]]; then
	uv venv "$scratch/venv"
	uv pip install --python "$scratch/venv/bin/python" scons
fi
platform=()
if [[ ${1:-} == --windows ]]; then
	shift
	zig_version=0.15.2
	if [[ $("$scratch/venv/bin/python" -m ziglang version 2>/dev/null || true) != "$zig_version" ]]; then
		uv pip install --python "$scratch/venv/bin/python" "ziglang==$zig_version"
	fi
	target_bin="$scratch/zig-$zig_version/bin"
	mkdir -p "$target_bin"
	for spec in 'gcc cc -target x86_64-windows-gnu' 'g++ c++ -target x86_64-windows-gnu' 'gcc-ar ar' 'gcc-ranlib ranlib'; do
		read -r tool args <<< "$spec"
		wrapper="$target_bin/x86_64-w64-mingw32-$tool"
		cat > "$wrapper" <<WRAPPER
#!/usr/bin/env bash
export ZIG_GLOBAL_CACHE_DIR="$scratch/zig-cache-$zig_version"
exec "$scratch/venv/bin/python" -m ziglang $args "\$@"
WRAPPER
		chmod +x "$wrapper"
	done
	platform=(platform=windows use_mingw=yes use_static_cpp=no mingw_prefix="$scratch/zig-$zig_version")
fi
# Web: needs emsdk 4.0.11 (Godot 4.7.2 template version) on PATH; ./build.sh platform=web threads=no
exec "$scratch/venv/bin/scons" -j "${ASTRA_BUILD_JOBS:-6}" api_version=4.7 arch=x86_64 target=template_release optimize=speed lto=full build_profile="$PWD/build_profile.json" "${platform[@]}" "$@"
