#!/bin/bash
# lane/city-c5 (2026-12-16; city-c4a's perf.sh with the sports places and their rooms): the city's phone row, measured as every row is
# (scripts/probes/_perf-sweep.mts on the esbuild static page built from ../city-c4a/entry.mjs: 390 x 844 and 844 x 390, DPR 3, the
# mobile tier, 4x CPU, SwiftShader, ?perf=off, SEED 7, RASTER 4, 6 game seconds; the worst frame per metric). $XQ is appended to every
# query: XQ='&feel={"city.sports":0}' is today's city (the before), XQ='&feel={"city.sports":1,"city.sportsRooms":1}' the after.
# A `spot=` arrival stands you beside the place's door whatever the switch (cityArrival), so before and after stand on the same spot.
#   cv  at=venice              the city where Venice puts you (the control)
#   vk  spot=ven.skate         the seam street's west end, by Venice's park (the Bowl, Beach Bowl, the Nets, Venice's frame drawn)
#   vr  spot=ven.ring          the seam street's middle (the Ring, the Weight Pen, C4a's stage and arcade beside them)
#   vb  spot=ven.bikepath      the seam street's east end (the Sandlot, the Start Line)
#   cd  at=cedar               Cedar Steps' stop
#   cy  spot=cs.yard           beside the Tournament Yard (the Ring Hall and the Neon Cage beside it)
#   fh  at=floodlight          Floodlight Hill's stop
#   fs  spot=fh.stadium        beside Floodlight Stadium (Triumph Arena and the Ballpark beside it)
#   fc  spot=fh.clay           beside the Clay Courts (the Hall of Banners beside it)
#   cg  spot=com.green         beside the Pitch-and-Putt
#   r<x> spot=<id>&room=<id>   inside a room (ra fh.arena, rb fh.banners, rd cs.dojo, rr cs.ringhall, rc cs.cage)
# Run under the shared gate (it serves <site> on $PORT itself and stops the server by its PID):
#   PORT=3907 /home/user/wt/gate-run.sh 900 scripts/probes/city-c5/perf.sh <site> <outDir> <round> [places]
SITE=$1; OUT=$2; R=$3; PLACES=${4:-cv,vr}
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); cd "$APP"
PORT=${PORT:-3907}
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > /dev/null 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 1
export PAGE="http://127.0.0.1:${PORT}/${TAG:-c5}.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 OUT PROFILES=${PROFILES:-portrait,landscape}
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
mkdir -p "$OUT"
run() { TAG=$R-$1 QUERY="?perf=off$3${XQ:-}" MODES=$2 timeout 800 npx tsx scripts/probes/_perf-sweep.mts; }
room() { run "$1" city "&spot=$2&room=$2"; }
for p in ${PLACES//,/ }; do
  echo "== $p $(date +%T)"
  case $p in
    cv) run cv city '&at=venice' ;;
    vk) run vk city '&spot=ven.skate' ;;
    vr) run vr city '&spot=ven.ring' ;;
    vb) run vb city '&spot=ven.bikepath' ;;
    cd) run cd city '&at=cedar' ;;
    cy) run cy city '&spot=cs.yard' ;;
    fh) run fh city '&at=floodlight' ;;
    fs) run fs city '&spot=fh.stadium' ;;
    fc) run fc city '&spot=fh.clay' ;;
    cg) run cg city '&spot=com.green' ;;
    ra) room ra fh.arena ;;
    rb) room rb fh.banners ;;
    rd) room rd cs.dojo ;;
    rr) room rr cs.ringhall ;;
    rc) room rc cs.cage ;;
  esac
done
