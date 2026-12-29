#!/bin/bash
# models-q: one gate hold of ./lod-ab.mts, PAR pages at once, on the static page (./build-site.mjs), the server stopped by its own PID.
#   SITE=<siteDir> /home/user/wt/gate-run.sh 890 bash scripts/probes/models-q/ab.sh <outDir> <mode>:<profile> [...]
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift; mkdir -p "$OUT"; PORT=${PORT:-3985}; END=$(( $(date +%s) + ${HOLD_SEC:-850} ))
curl -s -o /dev/null "http://127.0.0.1:$PORT/" && { echo "port $PORT already serving"; exit 3; }
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 & SRV=$!
PIDS=(); trap 'kill $SRV 2>/dev/null; for p in "${PIDS[@]:-}"; do kill $p 2>/dev/null; done' EXIT; trap 'exit 143' TERM INT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/zone.html" && break; sleep 1; done
for it in "$@"; do
  while [ "$(jobs -rp | grep -vx "$SRV" | wc -l)" -ge "${PAR:-2}" ]; do sleep 2; done
  left=$(( END - $(date +%s) )); [ $left -lt ${MIN_LEFT:-150} ] && { echo "SKIPPED (hold ending): $it"; continue; }
  PAGE="http://127.0.0.1:$PORT/zone.html" OUT="$OUT" MODES=${it%%:*} PROFILES=${it#*:} timeout $left npx tsx scripts/probes/models-q/lod-ab.mts > "$OUT/log-${it/:/-}.txt" 2>&1 & PIDS+=($!)
  echo "== $it $(date +%T)"
done
for p in "${PIDS[@]:-}"; do wait $p; done; echo "end $(date +%T)"
