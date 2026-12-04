#!/bin/bash
# ART-PIPELINE (lane/art-pipeline, 2026-12-04; art plan phase 2): the hoops phone rows and the LOD pictures, perf.autoLod on and off.
# trim-threepoint/run.sh's shape on this lane's port (:3757): one gate hold builds the static zone page (both cpu-run slots held for the
# bundle only), serves it (stopped by its own PID), then runs each job given.
#   /home/user/wt/gate-run.sh 1790 bash scripts/probes/art-pipeline/run.sh <outDir> <job> [<job> ...]
# Jobs:
#   sweep:<TAG>[:<feel json>]   _perf-sweep.mts as the phone rows are measured: SEED 7, RASTER 4, 6 game s, ?perf=off, upright and
#                               sideways, MODES (default the four hoops rows: onevone,threevthree,threepoint,dunk)
#   shots:<TAG>[:<feel json>]   shots.mts JOB=shots: the mid-court and close-up frames at game second SHOT_AT (default 3)
#   pop:<TAG>[:<feel json>]     shots.mts JOB=pop: the same, plus an opponent at a series of sizes on screen, LOD2 against LOD3
#   cloth:<TAG>[:<feel json>]   shots.mts JOB=cloth: the cloth springs' largest lag over SHOT_AT game seconds, and the nearest body whole
# A feel json is passed as ?feel= (e.g. {"perf.autoLod":0}). SITE=<dir> serves a page built earlier.
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift; mkdir -p "$OUT"
PORT=${PORT:-3757}
if curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then echo "port $PORT already serving: stop it first"; exit 3; fi
SITE=${SITE:-$OUT/site}
if [ ! -f "$SITE/zone.js" ]; then
  ( exec 7>/home/user/wt/cpu-turnstile.lock; flock 7
    exec 8>/home/user/wt/cpu-slot-1.lock; flock 8; exec 9>/home/user/wt/cpu-slot-2.lock; flock 9; exec 7>&-
    node scripts/probes/trim-3v3/build-site.mjs "$SITE" 7>&- 8>&- 9>&- ) || exit 4
fi
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 &
SRV=$!
JOBPID=
trap 'kill $SRV 2>/dev/null; [ -n "$JOBPID" ] && kill $JOBPID 2>/dev/null' EXIT
trap 'exit 143' TERM INT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/zone.html" && break; sleep 1; done
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
export CHROMIUM_EXE=${CHROMIUM_EXE:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
export PAGE="http://127.0.0.1:$PORT/zone.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape}
for job in "$@"; do
  IFS=: read -r kind tag feel <<< "$job"
  q="?perf=off"; [ -n "${feel:-}" ] && q="?perf=off&feel=$(enc "$feel")"
  echo "== $kind $tag $(date +%T)"
  run() { "$@" & JOBPID=$!; wait $JOBPID; JOBPID=; }
  case $kind in
    sweep) OUT="$OUT/sweep" TAG=$tag QUERY="$q" MODES=${MODES:-onevone,threevthree,threepoint,dunk} run timeout ${SWEEP_TIMEOUT:-3300} npx tsx scripts/probes/_perf-sweep.mts ;;
    shots) OUT="$OUT/shots" TAG=$tag QUERY="$q" MODES=${MODES:-threevthree,onevone} JOB=shots THROTTLE=1 run timeout 1500 npx tsx scripts/probes/art-pipeline/shots.mts ;;
    cloth) OUT="$OUT/shots" TAG=$tag QUERY="$q" MODES=${MODES:-onevone} JOB=cloth THROTTLE=1 SHOT_AT=${CLOTH_AT:-5} run timeout 1500 npx tsx scripts/probes/art-pipeline/shots.mts ;;
    pop) OUT="$OUT/shots" TAG=$tag QUERY="$q" MODES=${MODES:-threevthree} JOB=pop THROTTLE=1 run timeout 1500 npx tsx scripts/probes/art-pipeline/shots.mts ;;
  esac
done
echo "end $(date +%T)"
