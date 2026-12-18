#!/usr/bin/env bash
# Configure and start the AyaEX website in GitHub Codespaces.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

: "${CODESPACE_NAME:?Run this script from a GitHub Codespace}"

port=8010
forwarding_domain="${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
host="${CODESPACE_NAME}-${port}.${forwarding_domain}"

if [[ ! -e "$ROOT/Site/.env" ]]; then
	cp "$ROOT/Site/.env.example" "$ROOT/Site/.env"
	echo "Created Site/.env from Site/.env.example"
fi

"$ROOT/aya/setup-data.sh"
"$ROOT/aya/set-domain.sh" --no-restart "https://$host"

cd "$ROOT"
docker compose up -d --build

rcc_root="$ROOT/AyaEX-MercuryRCC"
if [[ ! -d "$rcc_root" ]]; then
	rcc_root="$ROOT/../MercuryRCC"
fi
server_bin=""
for candidate in \
	"$rcc_root/.runtime/aya-dev/build/x64-linux-rel/bin/Aya.Server" \
	"$rcc_root/.runtime/aya-dev/build/arm64-linux-rel/bin/Aya.Server" \
	"$ROOT/../aya-dev/build/x64-linux-rel/bin/Aya.Server" \
	"$ROOT/../aya-dev/build/arm64-linux-rel/bin/Aya.Server"; do
	if [[ -x "$candidate" ]]; then
		server_bin="$candidate"
		break
	fi
done

if [[ -f "$rcc_root/Proxy/.env" && -f "$rcc_root/Orbiter/.env" && -n "$server_bin" ]]; then
	"$rcc_root/run.sh"
else
	echo "Gameplay needs configured RCC services and an Aya.Server runtime; see aya/README.md."
fi

echo
echo "Forward port $port from the Codespaces Ports tab, then open: https://$host"
echo "Keep the port private unless you intend to share the site."
