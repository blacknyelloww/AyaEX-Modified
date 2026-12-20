#!/usr/bin/env bash
# Stop the Orbiter, the RCC proxy and the Aya.Server instances the proxy started.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

collect_children() {
	local parent="$1" child
	while IFS= read -r child; do
		[[ -n "$child" ]] || continue
		pids+=("$child")
		collect_children "$child"
	done < <(pgrep -P "$parent" || true)
}

stop_tree() {
	local root="$1" pid
	local -a pids=("$root")
	collect_children "$root"
	kill "${pids[@]}" 2>/dev/null || true
	sleep 2
	for pid in "${pids[@]}"; do
		kill -0 "$pid" 2>/dev/null && kill -9 "$pid" 2>/dev/null || true
	done
}

for name in Orbiter Proxy; do
	pidfile="$ROOT/logs/$name.pid"
	if [[ -f "$pidfile" ]]; then
		pid="$(cat "$pidfile")"
		if kill -0 "$pid" 2>/dev/null; then
			stop_tree "$pid"
			echo "stopped $name"
		fi
		rm -f "$pidfile"
	fi
done
# gameservers running in containers (GAMESERVER_IMAGE in Proxy/.env)
containers="$(docker ps --quiet --filter label=mercury.gameserver 2>/dev/null || true)"
if [[ -n "$containers" ]]; then
	docker stop --time 5 $containers >/dev/null && echo "stopped gameserver containers"
fi
