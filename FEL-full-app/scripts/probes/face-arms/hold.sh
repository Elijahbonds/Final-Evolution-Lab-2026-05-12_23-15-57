#!/bin/bash
# face-arms: one gate hold of ./bench.mts, him and her on a phone and a computer; the server is stopped by its own PID. ./sheet.py lays the pictures out.
#   SITE=<dir> /home/user/wt/gate-run.sh 890 bash scripts/probes/face-arms/hold.sh <outDir>      (KEEP=1, or a file AS-BUILT in SITE: the site as it stands)
set -u
cd "$(dirname "$0")/../../.."; OUT=$1; mkdir -p "$OUT"; PORT=${PORT:-3989}; END=$(( $(date +%s) + 865 ))
[ -n "${KEEP:-}" ] || [ -e "$SITE/AS-BUILT" ] || ENTRY=scripts/probes/hero-closet/entry.ts node scripts/probes/models-q/build-site.mjs "$SITE" || exit 4
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 & SRV=$!
PIDS=(); trap 'kill $SRV 2>/dev/null; for p in "${PIDS[@]:-}"; do kill $p 2>/dev/null; done' EXIT; trap 'exit 143' TERM INT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/zone.html" && break; sleep 1; done
# <outDir>/jobs.txt, one page a line: <folder under outDir> <page in SITE> <profile> <who> <regex of shots> <feel json, no spaces> <files json, no spaces: bench.mts FILES>. Without one: all of it, both bodies, both devices
JOBS="$OUT/jobs.txt"; [ -e "$JOBS" ] || { JOBS="$OUT/jobs-all.txt"; for prof in portrait small; do for who in fresh woman0; do echo ". zone.html $prof $who . {}"; done; done > "$JOBS"; }
while read -r dir html prof who only feel files; do [ -n "$dir" ] || continue; mkdir -p "$OUT/$dir"; PAGE="http://127.0.0.1:$PORT/$html" OUT="$OUT/$dir" PROFILE=$prof SIDES=$who ONLY=$only FEEL=${feel:-"{}"} FILES=${files:-"{}"} timeout $(( END - $(date +%s) )) npx tsx scripts/probes/face-arms/bench.mts > "$OUT/$dir/log-$prof-$who.txt" 2>&1 & PIDS+=($!); done < "$JOBS"
for p in "${PIDS[@]}"; do wait $p; done; echo "end $(date +%T)"
