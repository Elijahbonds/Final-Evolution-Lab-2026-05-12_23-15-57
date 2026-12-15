#!/bin/bash
# lane/env-restore (2026-12-14): a world's phone row today and drained, measured as the row is measured (scripts/probes/_perf-sweep.mts on
# the esbuild static page: 390 x 844 upright AND 844 x 390 sideways, DPR 3, the mobile tier, 4x CPU, SwiftShader, ?perf=off, SEED 7, RASTER 4,
# 6 game seconds; the worst frame per metric; CHECK=1 compares against lib/babylon/config/mobileBudget.json and never writes it).
# Sides: today (no life system), drained (?world.life=0), half (?world.life=0.5). Under the shared gate (it serves <site> on $PORT itself
# and stops the server by its PID):
#   PORT=3947 /home/user/wt/gate-run.sh 900 scripts/probes/env-restore/perf.sh <site> <outDir> <round> [modes: venice_hub] [sides: today,drained]
# (World 1's row, adventure-story, is measured by scripts/probes/env-world1/w1-rig.mts JOB=perf with SIDES='today={};drained={"world.lifeOn":1}':
# Chapter 1 at b05-rail has won nothing yet, so the switch alone drains it, through the save's real progress.)
SITE=$1; OUT=$2; R=$3; MODES=${4:-venice_hub}; SIDES=${5:-today,drained}
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); cd "$APP"
PORT=${PORT:-3947}
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > /dev/null 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 1
export PAGE="http://127.0.0.1:${PORT}/ev.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 OUT MODES CHECK=1 PROFILES=${PROFILES:-portrait,landscape}
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
mkdir -p "$OUT"
today()   { TAG=$R-today   QUERY="?perf=off" timeout 700 npx tsx scripts/probes/_perf-sweep.mts; }
drained() { TAG=$R-drained QUERY="?perf=off&world.life=0" timeout 700 npx tsx scripts/probes/_perf-sweep.mts; }
half()    { TAG=$R-half    QUERY="?perf=off&world.life=0.5" timeout 700 npx tsx scripts/probes/_perf-sweep.mts; }
order=$SIDES; if [ $((R % 2)) = 0 ] && [ "$SIDES" = today,drained ]; then order=drained,today; fi
for s in ${order//,/ }; do echo "== $s $(date +%T)"; $s; done
