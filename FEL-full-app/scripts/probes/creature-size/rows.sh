#!/bin/bash
# CREATURE-SIZE (lane/creature-size, 2026-12-23): the four phone rows the two switches touch, the way each row is measured, one job per hold:
#   SITE=<site from build.sh> /home/user/wt/gate-run.sh 900 bash scripts/probes/creature-size/rows.sh <outDir> <yard|zone|br|story> <tag> '<feel JSON>'
# yard   `adventure` (perf.html?mode=adventure)       zone  `coast_zone` (zone.html)       br  `adventure_br` (perf.html?mode=adventure_br)
#        _perf-sweep.mts, SEED 7, RASTER 4, THROTTLE 4, 12 game s, CHECK=1 (against lib/babylon/config/mobileBudget.json)
# story  `adventure-story`, adv-phone's whole-world sweep (seven spots, RUNS runs)
# PROFILES=portrait,landscape narrows it. The server is this script's own, stopped by its PID.
set -u
cd "$(dirname "$0")/../../.."
OUT=$1 KIND=$2 TAG=$3 FEEL=$4; mkdir -p "$OUT"
PORT=${PORT:-3987} SITE=${SITE:?SITE=<dir from build.sh>} PROFILES=${PROFILES:-portrait,landscape}
export CHROMIUM_EXE=${CHROMIUM_EXE:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
if [ "$KIND" = story ]; then
  exec env SITE="$SITE" OUT="$OUT" PORT=$PORT JOB=perf TAG="$TAG" RUNS=${RUNS:-3} ORIENT="$PROFILES" SIDES="$TAG=$FEEL" npx tsx scripts/probes/adv-phone/phone-rig.mts
fi
if curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then echo "port $PORT already serving: stop it first"; exit 3; fi
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve-$KIND-$TAG.log" 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/perf.html" && break; sleep 1; done
F=$(node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$FEEL")
case $KIND in
  yard) P=perf.html M=adventure Q="perf=off&feel=$F" ;;
  br)   P=perf.html M=adventure_br Q="perf=off&feel=$F" ;;
  zone) P=zone.html M=coast_zone Q="?perf=off&feel=$F" ;;
  *) echo "unknown row $KIND"; exit 2 ;;
esac
PAGE="http://127.0.0.1:$PORT/$P" OUT="$OUT" TAG=$KIND-$TAG SEED=${SEED:-7} RASTER=4 SECONDS=${GAME_S:-12} THROTTLE=4 PROFILES=$PROFILES QUERY="$Q" MODES=$M CHECK=1 \
  timeout ${JOB_TIMEOUT:-860} npx tsx scripts/probes/_perf-sweep.mts
echo "end $KIND $TAG $(date +%T)"
