#!/bin/bash
# MODELS-C (lane/models-c, 2026-12-21; models pass phases 2-5 and 10): the phone rows the creature knobs touch, knob off and knob on, on the
# static pages built BEFORE the hold, served on this lane's port (3957) and stopped by its PID:
#   /home/user/wt/cpu-run.sh 600 bash -c 'node scripts/probes/sanctuary-finish/build.mjs <site> && ENTRY=perf-entry.mjs node scripts/probes/hoops-gap/build.mjs <site> perf'
#   SITE=<site> /home/user/wt/gate-run.sh 900 bash scripts/probes/models-c/rows.sh <outDir> <job> [<job> ...]
# Jobs (<feel> is a JSON object of feel-panel values, URL-encoded by this script; {} = as shipped):
#   garden:<TAG>:<feel>   the `sanctuary` row as finish-p6 measures it (garden.html, the fullest garden: seed=1&met=all), _perf-sweep.mts
#                         SEED 7, RASTER 4, THROTTLE 4, 6 game s, upright and sideways, CHECK=1
#   zone:<TAG>:<feel>     the `coast_zone` row (zone.html, MODES=coast_zone, 12 game s), the same way
#   br:<TAG>:<feel>       the `adventure_br` row (hoops-gap perf.html?mode=adventure_br, the registry page the row's sweep used, 12 game s)
# The story's row (`adventure-story`) is scripts/probes/adv-phone/phone-rig.mts JOB=perf with SIDES (its own site and server).
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift; mkdir -p "$OUT"
PORT=${PORT:-3957}
SITE=${SITE:?build the pages first: SITE=<dir>}
[ -f "$SITE/garden.js" ] && [ -f "$SITE/zone.js" ] && [ -f "$SITE/perf.js" ] || { echo "no pages in $SITE"; exit 4; }
if curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then echo "port $PORT already serving: stop it first"; exit 3; fi
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/garden.html" && break; sleep 1; done
export CHROMIUM_EXE=${CHROMIUM_EXE:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
for job in "$@"; do
  kind=${job%%:*}; rest=${job#*:}; tag=${rest%%:*}; feelv=${rest#*:}
  f=$(enc "$feelv")
  echo "== $kind $tag $feelv $(date +%T)"
  case $kind in
    garden) PAGE="http://127.0.0.1:$PORT/garden.html" OUT="$OUT/sweep" TAG=$tag SEED=7 RASTER=4 SECONDS=${GAME_S:-6} THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape} \
              QUERY="?perf=off&seed=1&met=all&feel=$f" MODES=sanctuary CHECK=1 timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/_perf-sweep.mts ;;
    zone) PAGE="http://127.0.0.1:$PORT/zone.html" OUT="$OUT/sweep" TAG=$tag SEED=7 RASTER=4 SECONDS=${GAME_S:-12} THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape} \
              QUERY="?perf=off&feel=$f" MODES=coast_zone CHECK=1 timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/_perf-sweep.mts ;;
    br) PAGE="http://127.0.0.1:$PORT/perf.html" OUT="$OUT/sweep" TAG=$tag SEED=7 RASTER=4 SECONDS=${GAME_S:-12} THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape} \
              QUERY="perf=off&feel=$f" MODES=adventure_br CHECK=1 timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/_perf-sweep.mts ;;
  esac
  echo "== done $kind $tag $(date +%T)"
done
echo "end $(date +%T)"
