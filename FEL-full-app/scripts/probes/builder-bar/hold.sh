#!/bin/bash
# lane/builder-bar: one gate hold: build the page (BUILD=1), serve it on 3985, take PLAN's pictures.
#   SITE=<dir> PLAN=<plan.json> [BUILD=1] /home/user/wt/gate-run.sh 890 bash scripts/probes/builder-bar/hold.sh <outDir> portrait desktop
set -u
cd "$(dirname "$0")/../../.."; OUT=$1; shift; mkdir -p "$OUT"; PORT=${PORT:-3985}; END=$(( $(date +%s) + ${HOLD_SEC:-860} ))
[ -z "${BUILD:-}" ] || node scripts/probes/builder-bar/build.mjs "$SITE" || exit 4
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 & SRV=$!
PIDS=(); trap 'kill $SRV 2>/dev/null; for p in "${PIDS[@]:-}"; do kill $p 2>/dev/null; done' EXIT; trap 'exit 143' TERM INT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/studio.html" && break; sleep 1; done
for prof in "$@"; do PAGE="http://127.0.0.1:$PORT/studio.html" OUT="$OUT" PROFILE=$prof timeout $(( END - $(date +%s) )) npx tsx scripts/probes/builder-bar/shots.mts > "$OUT/log-$prof.txt" 2>&1 & PIDS+=($!); done
for p in "${PIDS[@]}"; do wait $p; done; echo "end $(date +%T)"
