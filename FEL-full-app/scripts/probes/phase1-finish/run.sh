#!/bin/bash
# PHASE1-FINISH (lane/phase1-finish, 2026-12-04; owner card v14): one gate hold on a page built BEFORE the hold (the static zone page is
# built with /home/user/wt/cpu-run.sh, one cpu slot, outside the gate: `cpu-run.sh node scripts/probes/trim-3v3/build-site.mjs <site>`),
# served on :3981 (stopped by its own PID), then each job given.
#   SITE=<site> /home/user/wt/gate-run.sh 1790 bash scripts/probes/phase1-finish/run.sh <outDir> <job> [<job> ...]
# Jobs (MODES default threepoint; a feel json is passed as ?feel=):
#   draws:<TAG>[:<feel>]   trim-meshes/meshes.mts: where every draw and active mesh goes, the worst frame's active list
#   eval:<TAG>             trim-threepoint/ab.mts JOB=eval: the page expression EXPR (`sc` = the scene) at game second SHOT_AT[0]
#   set:<TAG>[:<feel>]     phase1-finish/ab.mts JOB=set: the set batch on / on / off / off / on, one frozen frame, one task
#   sock:<TAG>[:<feel>]    phase1-finish/ab.mts JOB=sock: the sock joined / alone / joined again, the game clock stopped
#   sweep:<TAG>[:<feel>]   _perf-sweep.mts as the phone rows are measured: SEED 7, RASTER 4, 6 game s, ?perf=off, upright and sideways, RUNS
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift; mkdir -p "$OUT"
PORT=${PORT:-3981}
SITE=${SITE:?build the page first: SITE=<dir>}
[ -f "$SITE/zone.js" ] || { echo "no $SITE/zone.js"; exit 4; }
if curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then echo "port $PORT already serving: stop it first"; exit 3; fi
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 &
SRV=$!
JOBPID=
trap 'kill $SRV 2>/dev/null; [ -n "$JOBPID" ] && kill $JOBPID 2>/dev/null' EXIT
trap 'exit 143' TERM INT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/zone.html" && break; sleep 1; done
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
export CHROMIUM_EXE=${CHROMIUM_EXE:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
export PAGE="http://127.0.0.1:$PORT/zone.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape}
run() { "$@" & JOBPID=$!; wait $JOBPID; JOBPID=; }
for job in "$@"; do
  IFS=: read -r kind tag feel <<< "$job"
  q="?perf=off"; [ -n "${feel:-}" ] && q="?perf=off&feel=$(enc "$feel")"
  echo "== $kind $tag $(date +%T)"
  case $kind in
    draws) OUT="$OUT" TAG=$tag QUERY="$q" MODES=${MODES:-threepoint} JOB=draws run timeout 1500 npx tsx scripts/probes/trim-meshes/meshes.mts ;;
    eval) OUT="$OUT" TAG=$tag QUERY="$q" MODES=${MODES:-threepoint} JOB=eval run timeout 1500 npx tsx scripts/probes/trim-threepoint/ab.mts ;;
    set|sock) OUT="$OUT" TAG=$tag QUERY="$q" MODES=${MODES:-threepoint} JOB=$kind run timeout 1500 npx tsx scripts/probes/phase1-finish/ab.mts ;;
    sweep) OUT="$OUT/sweep" TAG=$tag QUERY="$q" MODES=${MODES:-threepoint} run timeout 1700 npx tsx scripts/probes/_perf-sweep.mts ;;
  esac
done
echo "end $(date +%T)"
