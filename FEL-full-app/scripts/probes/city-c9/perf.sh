#!/bin/bash
# lane/city-c9 (2026-12-17): city-c8's perf.sh on this lane's page (tag c9, ENTRY=../city-c9/entry.mjs; port 3915) with life II's
# places: the texture memory, the skinned bodies and the particles of the `city` row (the draws and meshes: sweep.sh's turning rig).
#   ph  spot=xr.photobooth     beside the Photo Booth (Crossroads)
#   mb  spot=sts.mailbox       beside the Mailbox at Your Place (Stormside)
#   lm  spot=sts.laundromat    beside the Laundromat (needs city.stormside)
#   hp  at=highpine            Highpine's stop
#   sc  at=soundcheck          Soundcheck Row's stop
# city-c8's header follows.
# lane/city-c8 (2026-12-16; city-c5's perf.sh with the life places, the people and the court fixtures): the city's phone row, measured as
# every row is (scripts/probes/_perf-sweep.mts on the esbuild static page built from ../city-c4a/entry.mjs: 390 x 844 and 844 x 390,
# DPR 3, the mobile tier, 4x CPU, SwiftShader, ?perf=off, SEED 7, RASTER 4, 6 game seconds; the worst frame per metric). $XQ is
# appended to every query: XQ='&feel={"city.lifeNpcs":0}' is today's city (the before), XQ='&feel={"city.lifeNpcs":1}&daypart=evening'
# the after at the busiest hour (the most people at the courts and the square). The static page has no API: the walls stand empty
# (their frames are drawn either way; a card only repaints one). GAME_S=20 where people stand: the crowd builds after 20 frames and
# its shared bake, which under 4x CPU can land after the rig's usual 6 game seconds (measured: the people must be IN the frames).
# A `spot=` arrival stands you beside the place's door whatever the switch (cityArrival), so before and after stand on the same spot.
#   cv  at=venice              the city where Venice puts you (the control)
#   cm  at=commons             the Commons' stop
#   cc  spot=com.courts        beside the Commons Courts (the bleacher, the sideline, the poster and the trophy case)
#   cb  spot=com.blossom       beside Blossom Park Court (the bench, the sideline, its poster)
#   sq  at=crossroads          the square (the fountain's two groups)
#   cp  spot=com.portals       beside the Made-Game Portals
#   vl  spot=ven.legends       the Legends Wall on the seam street (C4a's arcade and C5's places beside it)
#   vw  spot=ven.walkoffame    the Walk of Fame on the seam street's east end (pre-existing over the row there)
#   ev  spot=ev.voices         beside the Voice Booth Wall
#   sr  spot=sr.radio          beside the Radio Tower
# Run under the shared gate (it serves <site> on $PORT itself and stops the server by its PID):
#   PORT=3917 /home/user/wt/gate-run.sh 900 scripts/probes/city-c8/perf.sh <site> <outDir> <round> [places]
SITE=$1; OUT=$2; R=$3; PLACES=${4:-cv,cc}
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); cd "$APP"
PORT=${PORT:-3915}
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > /dev/null 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 1
export PAGE="http://127.0.0.1:${PORT}/${TAG:-c9}.html" SEED=7 RASTER=4 SECONDS=${GAME_S:-6} THROTTLE=4 OUT PROFILES=${PROFILES:-portrait,landscape}
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
mkdir -p "$OUT"
run() { TAG=$R-$1 QUERY="?perf=off$3${XQ:-}" MODES=$2 timeout 800 npx tsx scripts/probes/_perf-sweep.mts; }
for p in ${PLACES//,/ }; do
  echo "== $p $(date +%T)"
  case $p in
    cv) run cv city '&at=venice' ;;
    cm) run cm city '&at=commons' ;;
    cc) run cc city '&spot=com.courts' ;;
    cb) run cb city '&spot=com.blossom' ;;
    sq) run sq city '&at=crossroads' ;;
    cp) run cp city '&spot=com.portals' ;;
    vl) run vl city '&spot=ven.legends' ;;
    vw) run vw city '&spot=ven.walkoffame' ;;
    ev) run ev city '&spot=ev.voices' ;;
    sr) run sr city '&spot=sr.radio' ;;
    ph) run ph city '&spot=xr.photobooth' ;;
    mb) run mb city '&spot=sts.mailbox' ;;
    lm) run lm city '&spot=sts.laundromat' ;;
    hp) run hp city '&at=highpine' ;;
    sc) run sc city '&at=soundcheck' ;;
  esac
done
