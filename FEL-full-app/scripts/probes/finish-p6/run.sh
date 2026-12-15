#!/bin/bash
# FINISH-P6 (lane/finish-p6, 2026-12-15; phase 6 of docs/PLAN-FINISH-10PHASE.md): one gate hold on the static garden page built BEFORE
# the hold (`/home/user/wt/cpu-run.sh 600 node scripts/probes/finish-p6/build-site.mjs <site>`), served on :3973 and stopped by its PID.
#   SITE=<site> /home/user/wt/gate-run.sh 900 bash scripts/probes/finish-p6/run.sh <outDir> <job> [<job> ...]
# Jobs (<q> is the page's query after ?perf=off, e.g. seed=1 or seed=1&feel=%7B...%7D; empty = the loaned partner):
#   sweep:<TAG>[:<q>]   scripts/probes/_perf-sweep.mts as the phone rows are measured (SEED 7, RASTER 4, 6 game s, THROTTLE 4, ?perf=off,
#                       upright and sideways, MODES=sanctuary); SWEEP_RUNS=<n> runs it n times (tags <TAG>, <TAG>-2, ...)
#   draws:<TAG>[:<q>]   scripts/probes/trim-3v3/draws.mts: every draw of every frame attributed to <pass>|<mesh>|<material>
#   shots:<TAG>[:<q>]   the same draws.mts, JOB=shots: frozen pictures at SHOT_AT game seconds (same seed, same moment)
#   care:<TAG>[:<q>]    scripts/probes/finish-p6/care.mts: each care action's answer in frames (turn, clip, sound) on the virtual clock
#   look:<TAG>[:<q>]    scripts/probes/finish-p6/care.mts JOB=look: the before/after sheet's pictures at phone size
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift; mkdir -p "$OUT"
PORT=${PORT:-3973}
SITE=${SITE:?build the page first: SITE=<dir>}
[ -f "$SITE/garden.js" ] || { echo "no $SITE/garden.js"; exit 4; }
if curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then echo "port $PORT already serving: stop it first"; exit 3; fi
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/garden.html" && break; sleep 1; done
export CHROMIUM_EXE=${CHROMIUM_EXE:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
export PAGE="http://127.0.0.1:$PORT/garden.html"
for job in "$@"; do
  IFS=: read -r kind tag q <<< "$job"
  query="?perf=off"; [ -n "${q:-}" ] && query="?perf=off&$q"
  echo "== $kind $tag $query $(date +%T)"
  case $kind in
    sweep) for k in $(seq 1 ${SWEEP_RUNS:-1}); do t=$tag; [ "$k" -gt 1 ] && t=$tag-$k
             OUT="$OUT/sweep" TAG=$t SEED=7 RASTER=4 SECONDS=${GAME_S:-6} THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape} QUERY="$query" \
               MODES=sanctuary timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/_perf-sweep.mts; done ;;
    draws) OUT="$OUT/draws" TAG=$tag QUERY="$query" MODES=sanctuary JOB=draws SEED=7 RASTER=4 SECONDS=${GAME_S:-6} timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/trim-3v3/draws.mts ;;
    shots) OUT="$OUT/shots" TAG=$tag QUERY="$query" MODES=sanctuary JOB=shots SEED=7 RASTER=4 timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/trim-3v3/draws.mts ;;
    care) OUT="$OUT/care" TAG=$tag QUERY="$query" timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/finish-p6/care.mts ;;
    look) OUT="$OUT/look" TAG=$tag QUERY="$query" JOB=look timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/finish-p6/care.mts ;;
  esac
  echo "== done $kind $tag $(date +%T)"
done
echo "end $(date +%T)"
