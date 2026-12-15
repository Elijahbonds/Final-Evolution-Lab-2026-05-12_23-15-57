#!/bin/bash
# FINISH-P7 (lane/finish-p7, 2026-12-15; phase 7 of docs/PLAN-FINISH-10PHASE.md): one gate hold on the static zone page built BEFORE the
# hold (`/home/user/wt/cpu-run.sh 600 node scripts/probes/trim-3v3/build-site.mjs <site>`), served on :3967 and stopped by its own PID.
#   SITE=<site> /home/user/wt/gate-run.sh 900 bash scripts/probes/finish-p7/run.sh <outDir> <job> [<job> ...]
# Jobs (MODES=a,b,... for each):
#   sweep:<TAG>       scripts/probes/_perf-sweep.mts as the phone rows are measured (SEED 7, RASTER 4, 6 game s, THROTTLE 4, ?perf=off,
#                     upright and sideways); SWEEP_RUNS=<n> runs it n times (tags <TAG>, <TAG>-2, ...)
#   errors:<PROFILE>  scripts/probes/finish-p7/errors.mts (phone | phone-side | desktop): page errors while loading and playing
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift; mkdir -p "$OUT"
PORT=${PORT:-3967}
SITE=${SITE:?build the page first: SITE=<dir>}
[ -f "$SITE/zone.js" ] || { echo "no $SITE/zone.js"; exit 4; }
if curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then echo "port $PORT already serving: stop it first"; exit 3; fi
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 &
SRV=$!
JOBPID=
trap 'kill $SRV 2>/dev/null; [ -n "$JOBPID" ] && kill $JOBPID 2>/dev/null' EXIT
trap 'exit 143' TERM INT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/zone.html" && break; sleep 1; done
export CHROMIUM_EXE=${CHROMIUM_EXE:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
export PAGE="http://127.0.0.1:$PORT/zone.html"
run() { "$@" & JOBPID=$!; wait $JOBPID; JOBPID=; }
for job in "$@"; do
  IFS=: read -r kind tag <<< "$job"
  echo "== $kind $tag $(date +%T)"
  case $kind in
    sweep) for k in $(seq 1 ${SWEEP_RUNS:-1}); do t=$tag; [ "$k" -gt 1 ] && t=$tag-$k
             OUT="$OUT/sweep" TAG=$t SEED=7 RASTER=4 SECONDS=${GAME_S:-6} THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape} QUERY="?perf=off" \
               MODES=${MODES:?MODES} run timeout ${JOB_TIMEOUT:-880} npx tsx scripts/probes/_perf-sweep.mts; done ;;
    errors) OUT="$OUT/errors" PROFILE=$tag TAG=$tag${ERR_SUFFIX:-} MODES=${MODES:-} run timeout ${JOB_TIMEOUT:-880} npx tsx scripts/probes/finish-p7/errors.mts ;;
  esac
done
echo "end $(date +%T)"
