#!/bin/sh
# Runs every tests/*_test.gd without a display. One line per test, non-zero exit code on any failure.
cd "$(dirname "$0")/.." || exit 2
# Settings and scores written by the tests must not reach the player's own.
tmp=$(mktemp -d) || exit 2
log="$tmp/test.log"
trap 'rm -rf "$tmp"' EXIT
failed=0
for test in tests/*_test.gd; do
	XDG_DATA_HOME="$tmp/${test##*/}" timeout 300 godot --headless --audio-driver Dummy --path . --script "res://$test" >"$log" 2>&1
	code=$?
	# Godot exits with 0 after a script that does not compile.
	if [ $code -eq 0 ] && ! grep -qE 'SCRIPT ERROR|Failed to load script' "$log"; then
		echo "PASS $test"
	else
		detail=$(grep -m 1 -E 'SCRIPT ERROR|Failed to load script|^FAIL|^ERROR' "$log")
		printf 'FAIL %s (exit %s)%s\n' "$test" "$code" "${detail:+ - $detail}"
		failed=1
	fi
done
exit $failed
