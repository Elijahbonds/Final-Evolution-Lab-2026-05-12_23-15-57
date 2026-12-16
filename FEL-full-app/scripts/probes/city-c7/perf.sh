#!/bin/bash
# lane/city-c7 (2026-12-16; city-c4a's perf.sh with Stormside's places, the restore states and the Corner Store's room): the city's
# phone row, measured as every row is (scripts/probes/_perf-sweep.mts on the esbuild static page built from ./entry.mjs: 390 x 844 and
# 844 x 390, DPR 3, the mobile tier, 4x CPU, SwiftShader, ?perf=off, SEED 7, RASTER 4, 6 game seconds; the worst frame per metric).
# $XQ is appended to every query: XQ='' is the city before (both switches 0), XQ='&feel={"city.stormside":1,"city.restore":1}&city.life=0'
# Stormside drained (the preview), ...&city.life=1 restored (and the fountain running as light).
#   ss       MODES=city  at=stormside              Stormside's stop
#   sf       MODES=city  spot=sts.firstcourt       back beside the First Court
#   sy       MODES=city  spot=sts.schoolyard       back beside the School Yard
#   sb       MODES=city  spot=sts.blockcourt       back beside the Block Court
#   sc       MODES=city  spot=sts.cornerstore      back beside the Corner Store
#   sq       MODES=city  at=crossroads             the square (the fountain)
#   rc       MODES=city  spot=sts.cornerstore&room=sts.cornerstore   inside the Corner Store
# Run under the shared gate (it serves <site> on $PORT itself and stops the server by its PID):
#   PORT=3915 /home/user/wt/gate-run.sh 900 scripts/probes/city-c7/perf.sh <site> <outDir> <round> [places]
SITE=$1; OUT=$2; R=$3; PLACES=${4:-ss,sf,sq}
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); cd "$APP"
PORT=${PORT:-3915}
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > /dev/null 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 1
export PAGE="http://127.0.0.1:${PORT}/${TAG:-c7}.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 OUT PROFILES=${PROFILES:-portrait,landscape}
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
mkdir -p "$OUT"
run() { TAG=$R-$1 QUERY="?perf=off$3${XQ:-}" MODES=$2 timeout 800 npx tsx scripts/probes/_perf-sweep.mts; }
for p in ${PLACES//,/ }; do
  echo "== $p $(date +%T)"
  case $p in
    ss) run ss city '&at=stormside' ;;
    sf) run sf city '&spot=sts.firstcourt' ;;
    sy) run sy city '&spot=sts.schoolyard' ;;
    sb) run sb city '&spot=sts.blockcourt' ;;
    sc) run sc city '&spot=sts.cornerstore' ;;
    sq) run sq city '&at=crossroads' ;;
    rc) run rc city '&spot=sts.cornerstore&room=sts.cornerstore' ;;
  esac
done
