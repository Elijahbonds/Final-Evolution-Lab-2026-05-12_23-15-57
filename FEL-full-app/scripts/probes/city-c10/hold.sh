#!/bin/bash
# lane/city-c10: one gate hold — the static site on :3921, this worktree's netd on :3922 and the OLD netd (OLDDIR: a copy of
# origin/lane/finish-release's server/netd) on :3923, both under the probe-only `ws` stand-in; loopback.mts; everything stopped BY PID.
#   /home/user/wt/gate-run.sh 900 bash scripts/probes/city-c10/hold.sh <siteDir> <outDir> <oldNetdDir>
set -u
APP=$(cd "$(dirname "$0")/../../.." && pwd)
SITE=$1; OUT=$2; OLDDIR=$3
mkdir -p "$OUT"
SHIM="$APP/scripts/probes/hoops-online/ws-shim-register.mjs"
node "$APP/scripts/probes/hoops-gap/serve.mjs" "$SITE" 3921 > "$OUT/serve.log" 2>&1 & SERVE=$!
( cd "$APP/server/netd" && PORT=3922 PARTY_TICKET_SECRET=rig-secret exec node --import "$SHIM" --import tsx src/index.ts ) > "$OUT/netd.log" 2>&1 & NETD=$!
( cd "$OLDDIR" && PORT=3923 PARTY_TICKET_SECRET=rig-secret exec node --import "$SHIM" --import "$APP/node_modules/tsx/dist/loader.mjs" src/index.ts ) > "$OUT/netd-old.log" 2>&1 & OLDN=$!
trap 'kill $SERVE $NETD $OLDN 2>/dev/null; wait $SERVE $NETD $OLDN 2>/dev/null' EXIT
for i in $(seq 1 40); do curl -sf http://127.0.0.1:3922/healthz >/dev/null && curl -sf http://127.0.0.1:3923/healthz >/dev/null && curl -sf http://127.0.0.1:3921/c10.html >/dev/null && break; sleep 0.5; done
curl -s http://127.0.0.1:3922/healthz > "$OUT/healthz-new.json"; curl -s http://127.0.0.1:3923/healthz > "$OUT/healthz-old.json"
cd "$APP" && SITE=http://127.0.0.1:3921 NETD=ws://127.0.0.1:3922/party OLD=ws://127.0.0.1:3923/party OUT="$OUT" timeout 840 npx tsx scripts/probes/city-c10/loopback.mts
