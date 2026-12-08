#!/bin/bash
# lane/hoops-online: one gate hold — the static stage site on :3949, a local netd on :3950 (the real server/netd under the probe-only
# `ws` stand-in), the evidence driver, then both servers stopped BY PID. Run it as:
#   /home/user/wt/gate-run.sh 880 bash scripts/probes/hoops-online/hold.sh <siteDir> <outDir> [steps]
set -u
APP=$(cd "$(dirname "$0")/../../.." && pwd)
SITE=$1; OUT=$2; STEPS=${3:-sbs1,sbs3,cup,online}
mkdir -p "$OUT"
node "$APP/scripts/probes/hoops-gap/serve.mjs" "$SITE" 3949 > "$OUT/serve.log" 2>&1 & SERVE=$!
( cd "$APP/server/netd" && PORT=3950 PARTY_TICKET_SECRET=rig-secret exec node --import "$APP/scripts/probes/hoops-online/ws-shim-register.mjs" --import tsx src/index.ts ) > "$OUT/netd.log" 2>&1 & NETD=$!
trap 'kill $SERVE $NETD 2>/dev/null; wait $SERVE $NETD 2>/dev/null' EXIT
for i in $(seq 1 40); do curl -sf http://127.0.0.1:3950/healthz >/dev/null && curl -sf http://127.0.0.1:3949/stage.html >/dev/null && break; sleep 0.5; done
curl -s http://127.0.0.1:3950/healthz > "$OUT/healthz.json"
cd "$APP" && OUT="$OUT" STEPS="$STEPS" timeout 840 npx tsx scripts/probes/hoops-online/evidence.mts
