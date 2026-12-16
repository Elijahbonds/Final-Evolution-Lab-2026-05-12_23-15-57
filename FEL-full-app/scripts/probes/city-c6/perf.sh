#!/bin/bash
# lane/city-c6 (2026-12-16; city-c4a's perf.sh with the edges and their rooms): the city's phone row, measured as every row is
# (scripts/probes/_perf-sweep.mts on the esbuild static page built from ../city-c4a/entry.mjs: 390 x 844 and 844 x 390, DPR 3, the
# mobile tier, 4x CPU, SwiftShader, ?perf=off, SEED 7, RASTER 4, 6 game seconds; the worst frame per metric). $XQ is appended to every
# query: XQ='&feel={"city.edges":0}' is today's city (the before), XQ='&feel={"city.edges":1,"city.edgesRooms":1}' the after.
# A way back to an edges spot works whatever the switch (CityMode.cityArrival), so before and after stand on the same spot.
#   venice   MODES=venice_hub                      the shipped hub (its row: venice_hub), the control
#   cv       MODES=city  at=venice                 the city where Venice puts you
#   hc       MODES=city  spot=hb.circuit           Harborline: the circuit, the garage and the freight gate together
#   gw       MODES=city  spot=grid.warehouse       Harborline's quay grid
#   sa       MODES=city  spot=sf.airfield          the Airfield
#   go       MODES=city  spot=grid.orbit           Skyfield's apron grid
#   hl       MODES=city  spot=hp.lift              the Cable Car (Highpine: inside Venice's show range)
#   gh       MODES=city  spot=grid.highpine        Highpine's grid
#   gs       MODES=city  spot=grid.stadium         Floodlight's grid
#   gr       MODES=city  spot=grid.rooftop         Soundcheck Row's grid
#   gp       MODES=city  spot=grid.plaza           the square's grid
#   r<x>     MODES=city  spot=<id>&room=<id>       inside a room (rg hb.garage, rl hp.lift)
# Run under the shared gate (it serves <site> on $PORT itself and stops the server by its PID):
#   PORT=3913 /home/user/wt/gate-run.sh 900 scripts/probes/city-c6/perf.sh <site> <outDir> <round> [places]
SITE=$1; OUT=$2; R=$3; PLACES=${4:-venice,cv,hc}
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); cd "$APP"
PORT=${PORT:-3913}
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > /dev/null 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 1
export PAGE="http://127.0.0.1:${PORT}/${TAG:-ce}.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 OUT PROFILES=${PROFILES:-portrait,landscape}
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
mkdir -p "$OUT"
run() { TAG=$R-$1 QUERY="?perf=off$3${XQ:-}" MODES=$2 timeout 800 npx tsx scripts/probes/_perf-sweep.mts; }
spot() { run "$1" city "&spot=$2"; }
room() { run "$1" city "&spot=$2&room=$2"; }
for p in ${PLACES//,/ }; do
  echo "== $p $(date +%T)"
  case $p in
    venice) run venice venice_hub '' ;;
    cv) run cv city '&at=venice' ;;
    hc) spot hc hb.circuit ;;
    gw) spot gw grid.warehouse ;;
    sa) spot sa sf.airfield ;;
    go) spot go grid.orbit ;;
    hl) spot hl hp.lift ;;
    gh) spot gh grid.highpine ;;
    gs) spot gs grid.stadium ;;
    gr) spot gr grid.rooftop ;;
    gp) spot gp grid.plaza ;;
    rg) room rg hb.garage ;;
    rl) room rl hp.lift ;;
  esac
done
