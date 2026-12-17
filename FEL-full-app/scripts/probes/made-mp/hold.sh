#!/bin/bash
# lane/made-mp: one gate hold — the rig page on :3939 and this worktree's netd on :3940 (under the probe-only `ws` stand-in), the
# loopback, everything stopped BY PID.
#   /home/user/wt/gate-run.sh 900 bash scripts/probes/made-mp/hold.sh <siteDir> <outDir>
set -u
APP=$(cd "$(dirname "$0")/../../.." && pwd)
SITE=$1; OUT=$2
mkdir -p "$OUT"
SHIM="$APP/scripts/probes/hoops-online/ws-shim-register.mjs"
node "$APP/scripts/probes/hoops-gap/serve.mjs" "$SITE" 3939 > "$OUT/serve.log" 2>&1 & SERVE=$!
( cd "$APP/server/netd" && PORT=3940 PARTY_TICKET_SECRET=rig-secret exec node --import "$SHIM" --import tsx src/index.ts ) > "$OUT/netd.log" 2>&1 & NETD=$!
trap 'kill $SERVE $NETD 2>/dev/null; wait $SERVE $NETD 2>/dev/null' EXIT
for i in $(seq 1 40); do curl -sf http://127.0.0.1:3940/healthz >/dev/null && curl -sf http://127.0.0.1:3939/made.html >/dev/null && break; sleep 0.5; done
curl -s http://127.0.0.1:3940/healthz > "$OUT/healthz.json"
cd "$APP" && SITE=http://127.0.0.1:3939 NETD=ws://127.0.0.1:3940 OUT="$OUT" timeout 800 npx tsx scripts/probes/made-mp/loopback.mts
