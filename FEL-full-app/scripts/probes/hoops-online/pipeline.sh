#!/bin/bash
# lane/hoops-online: a local netd (the real server/netd, probe-only `ws` stand-in) on :3950 for pipeline.mts, stopped by PID after.
#   bash scripts/probes/hoops-online/pipeline.sh <out.json> [extraOneWayMs]     (SCRIPT=quick-smoke.mts: the pickup-game smoke instead)
APP=$(cd "$(dirname "$0")/../../.." && pwd)
( cd "$APP/server/netd" && PORT=3950 PARTY_TICKET_SECRET=rig-secret exec node --import "$APP/scripts/probes/hoops-online/ws-shim-register.mjs" --import tsx src/index.ts ) > /dev/null 2>&1 & NETD=$!
trap 'kill $NETD 2>/dev/null; wait $NETD 2>/dev/null' EXIT
for i in $(seq 1 40); do curl -sf http://127.0.0.1:3950/healthz >/dev/null && break; sleep 0.25; done
cd "$APP" && EXTRA_MS=${2:-0} N=${N:-16} npx tsx scripts/probes/hoops-online/${SCRIPT:-pipeline.mts} "$1"
