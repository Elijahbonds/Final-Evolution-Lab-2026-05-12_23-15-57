#!/bin/bash
# SANCTUARY-FINISH (lane/sanctuary-finish, 2026-12-17): one gate hold on the static pages built BEFORE the hold
# (`/home/user/wt/cpu-run.sh 600 node scripts/probes/sanctuary-finish/build.mjs <site>`), served on :3927 and stopped by its PID.
#   SITE=<site> /home/user/wt/gate-run.sh 900 bash scripts/probes/sanctuary-finish/run.sh <outDir> <job> [<job> ...]
# Jobs (<q> is the page's query after ?perf=off):
#   gsweep:<TAG>[:<q>]   the garden as the `sanctuary` phone row is measured (finish-p6's way: scripts/probes/_perf-sweep.mts, SEED 7,
#                        RASTER 4, THROTTLE 4, upright and sideways, CHECK=1 against the row), on garden.html; GAME_S game seconds (24
#                        by default: with &race=1 the run is under way from about 11 s)
#   zsweep:<TAG>[:<q>]   the same on the Coast (zone.html, MODES=coast_zone, against the `coast_zone` row); &drive=85,19 walks to the gate
#   race:<TAG>           ./race-rig.mts: the real page's Garden run on a phone, checked and pictured
#   shots:<TAG>          ./shots.mts: the story's end card, the Coast's gate card, the Coast's gate sign in 3D and the race in 3D
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift; mkdir -p "$OUT"
PORT=${PORT:-3927}
SITE=${SITE:?build the pages first: SITE=<dir>}
[ -f "$SITE/garden.js" ] && [ -f "$SITE/zone.js" ] || { echo "no pages in $SITE"; exit 4; }
if curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then echo "port $PORT already serving: stop it first"; exit 3; fi
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/garden.html" && break; sleep 1; done
export CHROMIUM_EXE=${CHROMIUM_EXE:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
for job in "$@"; do
  IFS=: read -r kind tag q <<< "$job"
  query="?perf=off"; [ -n "${q:-}" ] && query="?perf=off&$q"
  echo "== $kind $tag $query $(date +%T)"
  case $kind in
    gsweep) PAGE="http://127.0.0.1:$PORT/garden.html" OUT="$OUT/sweep" TAG=$tag SEED=7 RASTER=4 SECONDS=${GAME_S:-24} THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape} \
              QUERY="$query" MODES=sanctuary CHECK=1 timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/_perf-sweep.mts ;;
    zsweep) PAGE="http://127.0.0.1:$PORT/zone.html" OUT="$OUT/sweep" TAG=$tag SEED=7 RASTER=4 SECONDS=${GAME_S:-12} THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape} \
              QUERY="$query" MODES=coast_zone CHECK=1 timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/_perf-sweep.mts ;;
    race) PAGE="http://127.0.0.1:$PORT/play/sanctuary/index.html" OUT="$OUT/race-$tag" timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/sanctuary-finish/race-rig.mts ;;
    shots) BASE="http://127.0.0.1:$PORT" OUT="$OUT/shots-$tag" timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/sanctuary-finish/shots.mts ;;
  esac
  echo "== done $kind $tag $(date +%T)"
done
echo "end $(date +%T)"
