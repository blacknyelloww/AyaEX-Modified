#!/usr/bin/env bash
# Packs the prebuilt AyaEX builds for a public release of AyaEX-PUBLIC/AyaEX
# (the client's source isn't public, only these builds):
#
#   deploy/public-release.sh [--release VERSION] [TAG]
#
# - AyaEX-Web-TAG.tar.gz: the WebAssembly app (Player, Studio, browser-hosted
#   server), as the stable client channel serves it (data/runtime/stable)
# - AyaEX-Server-linux-x64-TAG.tar.gz: Aya.Server and the files it runs with,
#   the same set deploy/release.sh sends to the VPS
# - AyaEX-Server-linux-arm64-TAG.tar.gz: the same for 64-bit Arm Linux: the
#   arm64 Aya.Server and libfmod (aya-dev build_server_arm64.sh, in
#   build/arm64-linux-rel/bin) with the x64 archive's data files
# - AyaEX-WiiU-TAG.wuhb and AyaEX-Switch-TAG.nro: the console apps offered on
#   /download (data/downloads)
# - SHA256SUMS and BUILD.txt (where each file came from)
#
# The archives unpack into an aya-dev/ folder laid out like the client's build
# tree, which MercuryCore and MercuryRCC expect beside them. With --release,
# everything comes from that deploy/release.sh release instead, so the public
# builds are the ones the VPS runs (its web app is the dev build it was made
# from). Either way the web archive has the stable channel's files, without
# Aya.App.js.symbols. TAG defaults to the release's version, or else today's
# date.
# Output goes to PUBLIC_RELEASES/TAG (../ayaex-public-releases by default);
# nothing is uploaded.
set -euo pipefail
CORE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORKSPACE="$(dirname "$CORE")"
AYA="$WORKSPACE/aya-dev"

release=""
if [[ "${1:-}" == --release ]]; then
	release="${2:?--release needs a version made by deploy/release.sh}"
	shift 2
fi
tag="${1:-${release:-$(date +%Y.%m.%d)}}"
if ! [[ "$tag" =~ ^[0-9A-Za-z][0-9A-Za-z._-]*$ ]]; then
	echo "not a tag: $tag" >&2
	exit 1
fi

if [[ -n "$release" ]]; then
	RELEASES="${RELEASES:-$WORKSPACE/mercury-releases}"
	if [[ -f "$CORE/deploy/vps.env" ]]; then
		RELEASES="$(set +u; source "$CORE/deploy/vps.env"; echo "${RELEASES:-$WORKSPACE/mercury-releases}")"
	fi
	rel="$RELEASES/$release"
	[[ -f "$rel/RELEASE" ]] || { echo "no release $release in $RELEASES" >&2; exit 1; }
	engine="$rel/aya-dev"
	web="$rel/aya-dev/build/wasm-app-rel/bin"
	consoles="$rel"
	weblabel="the release's dev build"
	from="release $release ($(grep -E '^aya-dev=' "$rel/RELEASE" | cut -d= -f2 | cut -c1-8))"
else
	engine="$AYA"
	[[ -e "$CORE/data/runtime/stable" ]] || { echo "no stable client in $CORE/data/runtime (aya/promote-stable.sh)" >&2; exit 1; }
	web="$(readlink -f "$CORE/data/runtime/stable")"
	consoles="$CORE/data/downloads"
	weblabel="stable runtime $(basename "$web")"
	from="this machine: aya-dev $(git -C "$AYA" rev-parse --short=8 HEAD) ($(git -C "$AYA" branch --show-current)), stable runtime $(basename "$web")"
fi
bin="$engine/build/x64-linux-rel/bin"
for f in "$bin/Aya.Server" "$bin/libfmod.so" "$bin/libfmod.so.13" "$bin/ClientSettings.json" "$bin/shaders" "$bin/platform" \
	"$engine/client/resources" "$web/Aya.App.html" "$web/Aya.App.wasm"; do
	[[ -e "$f" ]] || { echo "missing: $f" >&2; exit 1; }
done
# the arm64 server: the binary and FMOD from the arm64 build, the data files
# from the x64 one; a release made before there was an arm64 build goes out
# without it
armbin="$engine/build/arm64-linux-rel/bin"
armfiles=(Aya.Server libfmod.so libfmod.so.13)
arm64=1
for f in "${armfiles[@]}"; do
	[[ -e "$armbin/$f" ]] || arm64=0
done
if ((arm64)) && ! file -L "$armbin/Aya.Server" | grep -q "ARM aarch64"; then
	echo "$armbin/Aya.Server isn't an arm64 binary" >&2
	exit 1
fi
# the console apps, published as AyaEX-<name>-TAG.<ext>; a release made before
# an app was offered on /download goes out without it
declare -A apps=([WiiU]=AyaEX.wuhb [Switch]=Aya.Switch.nro)

OUT="${PUBLIC_RELEASES:-$WORKSPACE/ayaex-public-releases}/$tag"
if [[ -e "$OUT" ]]; then
	echo "$OUT already exists" >&2
	exit 1
fi
mkdir -p "$(dirname "$OUT")"
tmp="$(mktemp -d "$(dirname "$OUT")/.$tag.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT
echo "AyaEX public release $tag from $from"

# stage the aya-dev/ tree with links, not copies
stage="$tmp/stage"
mkdir -p "$stage/web/aya-dev/build/wasm-app-rel/bin" "$stage/server/aya-dev/build/x64-linux-rel/bin" "$stage/server/aya-dev/client"
# the files the stable channel has (aya/promote-stable.sh, what Caddyfile.aya
# serves from /runtime), without the symbols
for f in Aya.App.html Aya.App.js Aya.App.wasm Aya.App.data Aya.App.Brand.png Aya.GameWebRtc.js \
	Aya.App.StreamingFrame.js Aya.Diagnostics.js welcome.html aya-studio.png; do
	if [[ -e "$web/$f" ]]; then
		ln -s "$web/$f" "$stage/web/aya-dev/build/wasm-app-rel/bin/$f"
	fi
done
for f in Aya.Server libfmod.so libfmod.so.13 ClientSettings.json shaders platform; do
	ln -s "$bin/$f" "$stage/server/aya-dev/build/x64-linux-rel/bin/$f"
done
ln -s "$engine/client/resources" "$stage/server/aya-dev/client/resources"
if ((arm64)); then
	mkdir -p "$stage/server-arm64/aya-dev/build/arm64-linux-rel/bin" "$stage/server-arm64/aya-dev/client"
	for f in "${armfiles[@]}"; do
		ln -s "$armbin/$f" "$stage/server-arm64/aya-dev/build/arm64-linux-rel/bin/$f"
	done
	for f in ClientSettings.json shaders platform; do
		ln -s "$bin/$f" "$stage/server-arm64/aya-dev/build/arm64-linux-rel/bin/$f"
	done
	ln -s "$engine/client/resources" "$stage/server-arm64/aya-dev/client/resources"
fi

pack() { # name, staged dir
	# --dereference follows the staging links (the build trees have no
	# symlinks of their own)
	nice -n 19 tar --create --dereference --sort=name --owner=0 --group=0 --numeric-owner \
		--exclude='*.symbols' -C "$2" aya-dev | nice -n 19 gzip -6 >"$tmp/$1"
	echo "  $1 ($(du -h "$tmp/$1" | cut -f1))"
}
pack "AyaEX-Web-$tag.tar.gz" "$stage/web"
pack "AyaEX-Server-linux-x64-$tag.tar.gz" "$stage/server"
if ((arm64)); then
	pack "AyaEX-Server-linux-arm64-$tag.tar.gz" "$stage/server-arm64"
	if [[ "$armbin/Aya.Server" -ot "$bin/Aya.Server" ]]; then
		echo "  note: the arm64 Aya.Server is older than the x64 one (aya-dev build_server_arm64.sh rebuilds it)"
	fi
else
	echo "  no arm64 server in $armbin: left out"
fi
rm -rf "$stage"
{
	echo "AyaEX $tag"
	echo "made $(date -Iseconds) from $from"
	echo "web: $weblabel"
	echo "server: Aya.Server $(date -r "$bin/Aya.Server" -Iseconds)"
	if ((arm64)); then
		echo "server arm64: Aya.Server $(date -r "$armbin/Aya.Server" -Iseconds)"
	fi
} >"$tmp/BUILD.txt"
for app in WiiU Switch; do
	src="$consoles/${apps[$app]}"
	if [[ -f "$src" ]]; then
		cp "$src" "$tmp/AyaEX-$app-$tag.${src##*.}"
		echo "  AyaEX-$app-$tag.${src##*.}"
		echo "$app: ${apps[$app]} $(date -r "$src" -Iseconds)" >>"$tmp/BUILD.txt"
	else
		echo "  no $app app (${apps[$app]}) in $consoles: left out"
	fi
done
(cd "$tmp" && sha256sum AyaEX-* >SHA256SUMS)
mv "$tmp" "$OUT"
trap - EXIT
chmod 755 "$OUT"
echo "release files: $OUT"
