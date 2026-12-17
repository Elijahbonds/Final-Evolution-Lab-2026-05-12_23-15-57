#!/bin/bash
# lane/hoops-powers: one gate hold — the static stage site on :3951 (this lane's port), the evidence driver, then the server stopped BY PID.
#   /home/user/wt/gate-run.sh 880 bash scripts/probes/hoops-powers/hold.sh <siteDir> <outDir> <steps>
set -u
APP=$(cd "$(dirname "$0")/../../.." && pwd)
SITE=$1; OUT=$2; STEPS=${3:-select}
mkdir -p "$OUT"
node "$APP/scripts/probes/hoops-gap/serve.mjs" "$SITE" 3951 > "$OUT/serve.log" 2>&1 & SERVE=$!
trap 'kill $SERVE 2>/dev/null; wait $SERVE 2>/dev/null' EXIT
for i in $(seq 1 40); do curl -sf http://127.0.0.1:3951/stage.html >/dev/null && break; sleep 0.5; done
cd "$APP" && OUT="$OUT" STEPS="$STEPS" BASE=http://127.0.0.1:3951 timeout 850 npx tsx scripts/probes/hoops-powers/evidence.mts
