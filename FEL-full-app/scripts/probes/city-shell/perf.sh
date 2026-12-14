#!/bin/bash
# lane/city-shell (2026-12-08): the city's phone row, measured as every row is (scripts/probes/_perf-sweep.mts on the esbuild static page:
# 390 x 844 upright and 844 x 390 sideways, DPR 3, the mobile tier, 4x CPU, SwiftShader, ?perf=off, SEED 7, RASTER 4, 6 game seconds;
# the worst frame per metric), at each place, beside Venice today on the same page (the control):
#   venice   MODES=venice_hub                  the shipped hub (its row: venice_hub)
#   cv       MODES=city  at=venice             the city, standing where Venice puts you (the court gate): must not exceed venice_hub
#   cx       MODES=city  at=crossroads         the square and the gate ring (the city's busiest piece)
#   cs       MODES=city  at=soundcheck         a warehouse street
#   cm       MODES=city  at=market             the market streets and the clock tower
#   cf       MODES=city  at=floodlight         the hill and its masts
# Run under the shared gate (it serves <site> on $PORT itself and stops the server by its PID):
#   PORT=3925 /home/user/wt/gate-run.sh 900 scripts/probes/city-shell/perf.sh <site> <outDir> <round> [places: venice,cv,cx]
SITE=$1; OUT=$2; R=$3; PLACES=${4:-venice,cv,cx}
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); cd "$APP"
PORT=${PORT:-3925}
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > /dev/null 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 1
export PAGE="http://127.0.0.1:${PORT}/${TAG:-cs}.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 OUT PROFILES=${PROFILES:-portrait,landscape}
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
mkdir -p "$OUT"
run() { TAG=$R-$1 QUERY="?perf=off$3" MODES=$2 timeout 800 npx tsx scripts/probes/_perf-sweep.mts; }
for p in ${PLACES//,/ }; do
  echo "== $p $(date +%T)"
  case $p in
    venice) run venice venice_hub '' ;;
    cv) run cv city '&at=venice' ;;
    cx) run cx city '&at=crossroads' ;;
    cs) run cs city '&at=soundcheck' ;;
    cm) run cm city '&at=market' ;;
    cf) run cf city '&at=floodlight' ;;
  esac
done
