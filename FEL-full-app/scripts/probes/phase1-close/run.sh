#!/bin/bash
# PHASE1-CLOSE (lane/phase1-close, 2026-12-04; Phase 1's done line): one gate hold on a page built BEFORE the hold (the static zone page,
# built with /home/user/wt/cpu-run.sh, one cpu slot, outside the gate: `cpu-run.sh node scripts/probes/trim-3v3/build-site.mjs <site>`),
# served on :3975 (stopped by its own PID), then each job given. phase1-finish/run.sh's shape on this lane's port.
#   SITE=<site> /home/user/wt/gate-run.sh 3500 bash scripts/probes/phase1-close/run.sh <outDir> <job> [<job> ...]
# Jobs (MODES default threepoint; a feel json is passed as ?feel=):
#   census:<TAG>[:<feel>]  phase1-close/particles.mts JOB=census: every frame's live particles by system, RUNS runs a side; GAME_S=<s> plays longer than the rows' 6 s
#   shot:<TAG>[:<feel>]    phase1-close/particles.mts JOB=shot: the frozen SHOT_AT frames with and without the particles drawn; or SHOT_WHEN=<system name regex>: the first frames such a system is live
#   sweep:<TAG>[:<feel>]   _perf-sweep.mts as the phone rows are measured: SEED 7, RASTER 4, 6 game s, ?perf=off, upright and sideways;
#                          SWEEP_RUNS=<n> runs it n times in the one hold (tags <TAG>, <TAG>-2, …)
#   scene:<TAG>[:<feel>]   hoops-p08/scene-census.mts (upright): every active mesh of the worst frame, by body, for the Dunk's scene guard
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift; mkdir -p "$OUT"
PORT=${PORT:-3975}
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
export PAGE="http://127.0.0.1:$PORT/zone.html" SEED=7 RASTER=4 SECONDS=${GAME_S:-6} THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape}
run() { "$@" & JOBPID=$!; wait $JOBPID; JOBPID=; }
for job in "$@"; do
  IFS=: read -r kind tag feel <<< "$job"
  q="?perf=off"; [ -n "${feel:-}" ] && q="?perf=off&feel=$(enc "$feel")"
  echo "== $kind $tag $(date +%T)"
  case $kind in
    census|shot) OUT="$OUT" TAG=$tag SEL=${SEL:-all} SHOT_WHEN="${SHOT_WHEN:-}" SHOT_N=${SHOT_N:-1} SHOT_MAXG=${SHOT_MAXG:-40} SHOT_AFTER=${SHOT_AFTER:-0} QUERY="$q" MODES=${MODES:-threepoint} JOB=$kind run timeout ${JOB_TIMEOUT:-5200} npx tsx scripts/probes/phase1-close/particles.mts ;;
    sweep) for k in $(seq 1 ${SWEEP_RUNS:-1}); do t=$tag; [ "$k" -gt 1 ] && t=$tag-$k; OUT="$OUT/sweep" TAG=$t QUERY="$q" MODES=${MODES:-threepoint} run timeout ${JOB_TIMEOUT:-5200} npx tsx scripts/probes/_perf-sweep.mts; done ;;
    scene) OUT="$OUT/scene" TAG=$tag FEEL="${feel:-}" MODES=${MODES:-dunk} run timeout ${JOB_TIMEOUT:-5200} npx tsx scripts/probes/hoops-p08/scene-census.mts ;;
  esac
done
echo "end $(date +%T)"
