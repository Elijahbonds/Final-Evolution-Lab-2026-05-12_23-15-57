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
# lane/city-c2 (2026-12-15): back beside each C2 door (the arrival a game's end screen gives), and $XQ appended to every query
# (e.g. XQ='&feel={"render.phoneSharpen":0}' for the control without the sharpen pass):
#   dc       MODES=city  spot=com.courts       the Commons Courts (its lights, its bleacher, the far city behind)
#   db       MODES=city  spot=com.blossom      Blossom Park's court under the cherries
#   dg       MODES=city  spot=fh.lanterngym    the Lantern Gym and the arena hall beside it on the hill
#   dk       MODES=city  spot=sts.gardengate   the Garden Gate in Stormside
# lane/city-c3 (2026-12-15): the real services (city.services; XQ='&feel={"city.services":0}' for C2's city, the before):
#   cd       MODES=city  at=dawnline           Dawnline Campus's stop (the gym, the field, the library round it)
#   sm       MODES=city  spot=mk.bazaar        back beside the Bazaar: Hearth Market's eight doors and their rings
#   sg       MODES=city  spot=dl.gym           back beside Dawnline Fitness
#   sb       MODES=city  spot=xr.board         back beside the Callboard on the square
#   st       MODES=city  spot=com.trail        back beside the Fitness Trail in the Commons
# lane/city-c4b (2026-12-16): the cards, the Nexus and the house screens (city.cards, city.nexus, city.promos; the before is
# XQ='&feel={"city.cards":0,"city.nexus":0,"city.promos":0}', the after XQ='&feel={"city.cards":1,"city.nexus":1,"city.promos":1}';
# cards and promos ship 1, the Nexus 0):
#   eh       MODES=city  spot=ev.hall          back beside Evolution Hall (its wings, the Broadcast House and the Show Board round it)
#   nx       MODES=city  spot=nx.campus        back beside the Nexus campus in Soundcheck Row (its rooms and the billboard there)
#   bh       MODES=city  spot=bc.house         back beside the Broadcast House and the Show Board
#   bt       MODES=city  spot=xr.tallscreen    at the Tall Screen's foot, looking over the square (its billboard, the stop panel)
#   sp       MODES=city  spot=xr.stoppanels.market  at Hearth Market's stop panel and billboard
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
run() { TAG=$R-$1 QUERY="?perf=off$3${XQ:-}" MODES=$2 timeout 800 npx tsx scripts/probes/_perf-sweep.mts; }
for p in ${PLACES//,/ }; do
  echo "== $p $(date +%T)"
  case $p in
    venice) run venice venice_hub '' ;;
    cv) run cv city '&at=venice' ;;
    cx) run cx city '&at=crossroads' ;;
    cs) run cs city '&at=soundcheck' ;;
    cm) run cm city '&at=market' ;;
    cf) run cf city '&at=floodlight' ;;
    dc) run dc city '&spot=com.courts' ;;
    db) run db city '&spot=com.blossom' ;;
    dg) run dg city '&spot=fh.lanterngym' ;;
    dk) run dk city '&spot=sts.gardengate' ;;
    cd) run cd city '&at=dawnline' ;;
    sm) run sm city '&spot=mk.bazaar' ;;
    sg) run sg city '&spot=dl.gym' ;;
    sb) run sb city '&spot=xr.board' ;;
    st) run st city '&spot=com.trail' ;;
    eh) run eh city '&spot=ev.hall' ;;
    nx) run nx city '&spot=nx.campus' ;;
    bh) run bh city '&spot=bc.house' ;;
    bt) run bt city '&spot=xr.tallscreen' ;;
    sp) run sp city '&spot=xr.stoppanels.market' ;;
  esac
done
