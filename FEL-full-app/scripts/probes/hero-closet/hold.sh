#!/bin/bash
# hero-closet: one gate hold of ./shots.mts on the static 1v1 page; the server is stopped by its own PID.
#   SITE=<dir> SIDES=red:0,red:2 /home/user/wt/gate-run.sh 890 bash scripts/probes/hero-closet/hold.sh <outDir> desktop portrait      (KEEP=1: the site as built)   RUN=screens.mts HTML=screens.html: ./screens.mts (build ./build-screens.mjs first, KEEP=1)
set -u
cd "$(dirname "$0")/../../.."; OUT=$1; shift; mkdir -p "$OUT"; PORT=${PORT:-3985}; RUN=${RUN:-shots.mts} HTML=${HTML:-zone.html}; END=$(( $(date +%s) + ${HOLD_SEC:-860} ))
[ -n "${KEEP:-}" ] || ENTRY=scripts/probes/hero-closet/entry.ts node scripts/probes/models-q/build-site.mjs "$SITE" || exit 4
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 & SRV=$!
PIDS=(); trap 'kill $SRV 2>/dev/null; for p in "${PIDS[@]:-}"; do kill $p 2>/dev/null; done' EXIT; trap 'exit 143' TERM INT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/zone.html" && break; sleep 1; done
for prof in "$@"; do PAGE="http://127.0.0.1:$PORT/$HTML" OUT="$OUT" PROFILE=$prof timeout $(( END - $(date +%s) )) npx tsx scripts/probes/hero-closet/$RUN > "$OUT/log-$prof.txt" 2>&1 & PIDS+=($!); done
for p in "${PIDS[@]}"; do wait $p; done; echo "end $(date +%T)"
