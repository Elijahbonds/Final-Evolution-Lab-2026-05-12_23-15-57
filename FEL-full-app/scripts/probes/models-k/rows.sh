#!/bin/bash
# MODELS-K (lane/models-k, 2026-12-22; models pass phase 8): the phone rows the Kaelor line touches, knob off and on, on static pages built
# BEFORE the hold (lane C's way, scripts/probes/models-c/rows.sh), served on this lane's port (3969) and stopped by its PID:
#   /home/user/wt/cpu-run.sh 600 bash -c 'node scripts/probes/sanctuary-finish/build.mjs <site>'
#   SITE=<site> /home/user/wt/gate-run.sh 900 bash scripts/probes/models-k/rows.sh <outDir> '<job>' ['<job>' ...]
# A job is  kind|TAG|extra query|feel json  (| separated; the feel JSON is URL-encoded here):
#   garden   the `sanctuary` row as finish-p6 measures it (garden.html, the fullest garden: seed=1&met=all, 7 creatures), plus the extra
#            query (lane/models-k's &grown=2&species=<id>&lean=<power|speed|focus|none>&chapter=ch07: a stage-2 partner in one finish),
#            _perf-sweep.mts SEED 7, RASTER 4, THROTTLE 4, 6 game s, upright and sideways, CHECK=1
#   zone     the `coast_zone` row (zone.html, MODES=coast_zone, 12 game s), the same way (the partner is the zone page's own)
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift; mkdir -p "$OUT"
PORT=${PORT:-3969}
SITE=${SITE:?build the pages first: SITE=<dir>}
[ -f "$SITE/garden.js" ] && [ -f "$SITE/zone.js" ] || { echo "no pages in $SITE"; exit 4; }
if curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then echo "port $PORT already serving: stop it first"; exit 3; fi
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/garden.html" && break; sleep 1; done
export CHROMIUM_EXE=${CHROMIUM_EXE:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
for job in "$@"; do
  IFS='|' read -r kind tag extra feelv <<< "$job"
  f=$(enc "$feelv")
  echo "== $kind $tag $extra $feelv $(date +%T)"
  case $kind in
    garden) PAGE="http://127.0.0.1:$PORT/garden.html" OUT="$OUT/sweep" TAG=$tag SEED=7 RASTER=4 SECONDS=${GAME_S:-6} THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape} \
              QUERY="?perf=off&seed=1&met=all${extra}&feel=$f" MODES=sanctuary CHECK=1 timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/_perf-sweep.mts ;;
    zone) PAGE="http://127.0.0.1:$PORT/zone.html" OUT="$OUT/sweep" TAG=$tag SEED=7 RASTER=4 SECONDS=${GAME_S:-12} THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape} \
              QUERY="?perf=off${extra}&feel=$f" MODES=coast_zone CHECK=1 timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/_perf-sweep.mts ;;
  esac
  echo "== done $kind $tag $(date +%T)"
done
echo "end $(date +%T)"
