#!/bin/bash
# grade-b (2026-12-22): the phone re-sweep of the rows grade-rig's rig read over, measured as every row is (scripts/probes/_perf-sweep.mts
# on the static page ./sweep-entry.mjs: 390 x 844 and 844 x 390, DPR 3, the mobile tier, 4x CPU, SwiftShader, ?perf=off, RASTER 4,
# 6 game seconds; the worst frame per metric), RUNS times per mode (default 3: the report reads the worst of the three). Inside one
# gate hold: it builds the page, serves it on $PORT and stops the server by its PID.
#   PORT=3991 /home/user/wt/gate-run.sh 900 scripts/probes/grade-rig/sweep.sh <siteDir> <outDir> <mode,mode,…>
SITE=$1; OUT=$2; MODES_LIST=$3
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); cd "$APP"
PORT=${PORT:-3991}
[ -f "$SITE/gb.js" ] || ENTRY=../grade-rig/sweep-entry.mjs node scripts/probes/hoops-gap/build.mjs "$SITE" gb || exit 1
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > /dev/null 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 1
export PAGE="http://127.0.0.1:${PORT}/gb.html" RASTER=4 SECONDS=${GAME_S:-6} THROTTLE=4 OUT PROFILES=${PROFILES:-portrait,landscape}
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
mkdir -p "$OUT"
t0=$(date +%s)
# PAR=<n> sweeps at once (each its own browser; default 3, as the grade rig's PAR), every mode RUNS times (seeds 7, 8, 9 …)
PIDS=(); JOBS=(); for r in $(seq 1 "${RUNS:-3}"); do for m in ${MODES_LIST//,/ }; do JOBS+=("$m $r"); done; done
one() {
  local m=$1 r=$2
  echo "== $m run $r $(date +%T)"
  local left=$(( ${BUDGET_S:-720} + 120 - ($(date +%s) - t0) ))   # a job never outlives the hold
  SEED=$((6 + r)) TAG=r$r-$m QUERY="?perf=off" MODES=$m timeout $(( left < 600 ? left : 600 )) npx tsx scripts/probes/_perf-sweep.mts > "$OUT/$m-r$r.log" 2>&1
  echo "   $m run $r: $(grep -E 'work p50|FAILED' "$OUT/$m-r$r.log" | tr '\n' ' ' | cut -c1-300)"
}
for j in "${JOBS[@]}"; do
  [ $(( $(date +%s) - t0 )) -gt "${BUDGET_S:-720}" ] && { echo "budget: stop before $j"; break; }
  while [ "$(jobs -rp | wc -l)" -gt "${PAR:-3}" ]; do sleep 2; done   # the server is one of the jobs
  one $j & PIDS+=($!)
done
wait "${PIDS[@]}"   # the sweeps, not the server (the trap stops it)
