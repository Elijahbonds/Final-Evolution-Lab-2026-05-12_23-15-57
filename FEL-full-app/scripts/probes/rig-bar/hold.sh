#!/bin/bash
# rig-bar: one gate hold of ./play.mts on the static 1v1 page; the server is stopped by its own PID.
#   SITE=<dir> /home/user/wt/gate-run.sh 890 bash scripts/probes/rig-bar/hold.sh <outDir> desktop portrait
set -u
cd "$(dirname "$0")/../../.."; OUT=$1; shift; mkdir -p "$OUT"; PORT=${PORT:-3983}; END=$(( $(date +%s) + ${HOLD_SEC:-860} ))
curl -s -o /dev/null "http://127.0.0.1:$PORT/" && { echo "port $PORT already serving"; exit 3; }
[ -n "${KEEP:-}" ] || SITE_ENV=development node scripts/probes/models-q/build-site.mjs "$SITE" || exit 4   # KEEP=1: serve the site as it was built
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 & SRV=$!
PIDS=(); trap 'kill $SRV 2>/dev/null; for p in "${PIDS[@]:-}"; do kill $p 2>/dev/null; done' EXIT; trap 'exit 143' TERM INT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/zone.html" && break; sleep 1; done
for prof in "$@"; do for side in ${SIDES:-0 1}; do left=$(( END - $(date +%s) )); PAGE="http://127.0.0.1:$PORT/zone.html" OUT="$OUT" PROFILE=$prof SIDES=$side timeout $left npx tsx scripts/probes/rig-bar/play.mts > "$OUT/log-$prof-$side.txt" 2>&1 & PIDS+=($!); done; done
BAD=0; for p in "${PIDS[@]}"; do wait $p || BAD=1; done; echo "end $(date +%T) $([ $BAD = 0 ] && echo clean || echo NOT CLEAN)"; exit $BAD
