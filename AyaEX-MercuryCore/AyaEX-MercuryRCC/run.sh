#!/usr/bin/env bash
# Build and start the RCC proxy and the Orbiter in the background for the
# Mercury Core + Aya deployment. On headless hosts, xvfb-run keeps a virtual
# display alive for the RCC proxy and its Aya.Server render process.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
mkdir -p "$ROOT/logs"

(cd "$ROOT/Proxy" && go build -o Proxy .)
(cd "$ROOT/Orbiter" && go build -o Orbiter .)

start() {
	local name="$1"
	local -a cmd=("./$name")
	local pidfile="$ROOT/logs/$name.pid" pid cwd args
	if [[ -f "$pidfile" ]]; then
		pid="$(cat "$pidfile")"
		if [[ -r "/proc/$pid/cmdline" ]]; then
			cwd="$(readlink -f "/proc/$pid/cwd" 2>/dev/null || true)"
			args="$(tr '\0' ' ' <"/proc/$pid/cmdline" 2>/dev/null || true)"
			if [[ "$cwd" == "$ROOT/$name" && "$args" == *"$name"* ]]; then
				echo "$name is already running (pid $pid)"
				return
			fi
		fi
		rm -f "$pidfile"
	fi
	if [[ "$name" == "Proxy" && -z "${DISPLAY:-}" ]]; then
		if ! command -v xvfb-run >/dev/null 2>&1; then
			echo "xvfb-run is required to render without a desktop display" >&2
			return 1
		fi
		cmd=(
			xvfb-run
			-a
			-s
			"-screen 0 1280x1024x24 +extension GLX -nolisten tcp -noreset"
			"./$name"
		)
	fi
	# exec keeps the background subshell's PID, so $! is the service itself
	(cd "$ROOT/$name" && exec setsid "${cmd[@]}" >>"$ROOT/logs/$name.log" 2>&1 </dev/null) &
	echo $! >"$ROOT/logs/$name.pid"
	echo "started $name (pid $(cat "$ROOT/logs/$name.pid")), log: logs/$name.log"
}

start Proxy
start Orbiter
