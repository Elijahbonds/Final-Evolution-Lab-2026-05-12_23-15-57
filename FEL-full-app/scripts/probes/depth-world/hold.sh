#!/bin/bash
# lane/depth-world: one hold of the shared gate lock = the esbuild page (re)built, served on $PORT (3989), the commands run, the
# server stopped by its PID. Run it through the wrapper:   /home/user/wt/gate-run.sh 1500 scripts/probes/depth-world/hold.sh <site> <cmd>...
# Each <cmd> is a shell line run from the app's root with PORT and SITE exported. BUILD=0 skips the bundle (the page in <site> is current).
SITE=$1; shift
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); export PORT=${PORT:-3989} SITE
T0=$(date +%s); echo "hold at $(date +%T)"
SRV=
cleanup() { [ -n "$SRV" ] && kill "$SRV" 2>/dev/null; echo "released at $(date +%T) after $(( $(date +%s) - T0 )) s"; }
trap cleanup EXIT; trap 'exit 143' TERM INT
cd "$APP"
# the bundle takes BOTH cpu-run slots, through the turnstile as cpu-run does, for its own duration only (coordinator 2026-12-01: builds
# were OOM-killed when tsc / vitest started mid-build); the slots are released before anything is measured
build() {
  ( exec 7>/home/user/wt/cpu-turnstile.lock; flock 7
    exec 8>/home/user/wt/cpu-slot-1.lock; flock 8; exec 9>/home/user/wt/cpu-slot-2.lock; flock 9; exec 7>&-
    ENTRY=../physics-arena/entry.mjs node scripts/probes/hoops-gap/build.mjs "$SITE" "${TAG:-dw}" 7>&- 8>&- 9>&- )
}
if [ "${BUILD:-1}" != 0 ]; then build || exit 1; fi
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > /dev/null 2>&1 & SRV=$!
sleep 1
for c in "$@"; do echo "== $c $(date +%T)"; bash -c "$c"; done
