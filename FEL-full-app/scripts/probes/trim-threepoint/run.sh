#!/bin/bash
# TRIM-THREEPOINT (lane/trim-threepoint, 2026-12-03; trim-meshes' run.sh on this lane's port, MODES threepoint): one gate hold: build the
# static zone page (both cpu-run slots held for the bundle only, as depth-world/hold.sh does), serve it on :3995 (stopped by its own PID),
# then run each job given.
#   /home/user/wt/gate-run.sh 1790 bash scripts/probes/trim-threepoint/run.sh <outDir> <job> [<job> ...]
# Jobs:
#   draws:<TAG>[:<feel json>]   trim-meshes/meshes.mts (where every draw and every active mesh goes), upright and sideways, RUNS (default 1)
#   ab:<TAG>[:<feel json>]      ab.mts: at each SHOT_AT moment the same frozen frame rendered with this lane's trims on and off
#   shots:<TAG>[:<feel json>]   ab.mts JOB=shots: lossless pictures of the frozen SHOT_AT frames (compare two loads: the trims on and off)
#   diag:<TAG>[:<feel json>]    ab.mts JOB=diag: each active mesh at the frozen SHOT_AT moments, its bounds against the frustum and its pixels
#   eval:<TAG>                  ab.mts JOB=eval: the page expression EXPR (`sc` is the scene) read at game second SHOT_AT[0] (a diagnostic)
#   trace:<TAG>[:<feel json>]   ab.mts JOB=trace: each re-bake of the phone shadow map in 6 game s, and the static caster that caused it
#   sweep:<TAG>[:<feel json>]   _perf-sweep.mts as the phone row is measured: SEED 7, RASTER 4, 6 game s, ?perf=off, upright and
#                               sideways, MODES (default threepoint)
# A feel json is passed as ?feel= (e.g. {"perf.threePointTrim":0}). SITE=<dir> serves a page built earlier.
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift; mkdir -p "$OUT"
PORT=${PORT:-3995}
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
# the hold's own timeout ends this script: the job running is stopped with it (by its PID), or its browser outlives the hold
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
    draws) OUT="$OUT" TAG=$tag QUERY="$q" MODES=${MODES:-threepoint} JOB=draws run timeout 1500 npx tsx scripts/probes/trim-meshes/meshes.mts ;;
    ab) OUT="$OUT" TAG=$tag QUERY="$q" MODES=${MODES:-threepoint} JOB=ab run timeout 1500 npx tsx scripts/probes/trim-threepoint/ab.mts ;;
    trace) OUT="$OUT" TAG=$tag QUERY="$q" MODES=${MODES:-threepoint} JOB=trace run timeout 1500 npx tsx scripts/probes/trim-threepoint/ab.mts ;;
    eval) OUT="$OUT" TAG=$tag QUERY="$q" MODES=${MODES:-threepoint} JOB=eval run timeout 1500 npx tsx scripts/probes/trim-threepoint/ab.mts ;;
    shots) OUT="$OUT" TAG=$tag QUERY="$q" MODES=${MODES:-threepoint} JOB=shots run timeout 1500 npx tsx scripts/probes/trim-threepoint/ab.mts ;;
    diag) OUT="$OUT" TAG=$tag QUERY="$q" MODES=${MODES:-threepoint} JOB=diag run timeout 1500 npx tsx scripts/probes/trim-threepoint/ab.mts ;;
    sweep) OUT="$OUT/sweep" TAG=$tag QUERY="$q" MODES=${MODES:-threepoint} run timeout 1500 npx tsx scripts/probes/_perf-sweep.mts ;;
  esac
done
echo "end $(date +%T)"
