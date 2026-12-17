#!/bin/bash
# lane/city-c4a (2026-12-16; city-shell's perf.sh with the arts places and the rooms): the city's phone row, measured as every row is
# (scripts/probes/_perf-sweep.mts on the esbuild static page built from ./entry.mjs: 390 x 844 and 844 x 390, DPR 3, the mobile tier,
# 4x CPU, SwiftShader, ?perf=off, SEED 7, RASTER 4, 6 game seconds; the worst frame per metric). $XQ is appended to every query:
# XQ='&feel={"city.arts":0}' is C3's city (the before), XQ='&feel={"city.arts":1,"city.artsRooms":1}' the arts (the after).
#   venice   MODES=venice_hub                      the shipped hub (its row: venice_hub), the control
#   cv       MODES=city  at=venice                 the city where Venice puts you
#   cs       MODES=city  at=soundcheck             Soundcheck Row's stop
#   ac       MODES=city  at=commons                the Commons' stop
#   as       MODES=city  spot=sr.studio            back beside Groove Academy
#   ar       MODES=city  spot=sr.rooftop           back beside the Night Rooftop
#   av       MODES=city  spot=ven.stage            back beside Venice's stage on the seam street (the screen and arcade beside it)
#   ab       MODES=city  spot=com.bandshell        back beside the bandshell
#   ak       MODES=city  spot=com.clubhouse        back beside the clubhouse
#   r<x>     MODES=city  spot=<id>&room=<id>       inside a room (rs sr.studio, rc sr.cypher, rm sr.maker, ra ven.arcade, rh com.clubhouse)
# Run under the shared gate (it serves <site> on $PORT itself and stops the server by its PID):
#   PORT=3935 /home/user/wt/gate-run.sh 900 scripts/probes/city-c4a/perf.sh <site> <outDir> <round> [places]
SITE=$1; OUT=$2; R=$3; PLACES=${4:-venice,cv,cs}
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); cd "$APP"
PORT=${PORT:-3935}
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > /dev/null 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 1
export PAGE="http://127.0.0.1:${PORT}/${TAG:-ca}.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 OUT PROFILES=${PROFILES:-portrait,landscape}
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
mkdir -p "$OUT"
run() { TAG=$R-$1 QUERY="?perf=off$3${XQ:-}" MODES=$2 timeout 800 npx tsx scripts/probes/_perf-sweep.mts; }
room() { run "$1" city "&spot=$2&room=$2"; }
for p in ${PLACES//,/ }; do
  echo "== $p $(date +%T)"
  case $p in
    venice) run venice venice_hub '' ;;
    cv) run cv city '&at=venice' ;;
    cs) run cs city '&at=soundcheck' ;;
    ac) run ac city '&at=commons' ;;
    as) run as city '&spot=sr.studio' ;;
    ar) run ar city '&spot=sr.rooftop' ;;
    av) run av city '&spot=ven.stage' ;;
    ab) run ab city '&spot=com.bandshell' ;;
    ak) run ak city '&spot=com.clubhouse' ;;
    rs) room rs sr.studio ;;
    rc) room rc sr.cypher ;;
    rm) room rm sr.maker ;;
    ra) room ra ven.arcade ;;
    rh) room rh com.clubhouse ;;
  esac
done
