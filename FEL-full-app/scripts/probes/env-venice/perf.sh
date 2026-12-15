#!/bin/bash
# lane/env-venice (2026-12-05): the venice_hub phone row, measured as the row is measured (scripts/probes/_perf-sweep.mts on the esbuild
# static page: 390 x 844 upright AND 844 x 390 sideways, DPR 3, the mobile tier, 4x CPU, SwiftShader, ?perf=off, SEED 7, RASTER 4,
# 6 game seconds; the worst frame per metric), as shipped (the art on) and with every Art · Venice knob at 0 (the hub before).
# The order of the two sides alternates by round so the box's drift does not always land on the same side.
# Run under the shared gate (it serves <site> on $PORT itself and stops the server by its PID):
#   PORT=3949 /home/user/wt/gate-run.sh 900 scripts/probes/env-venice/perf.sh <site> <outDir> <round> [sides: on,off]
SITE=$1; OUT=$2; R=$3; SIDES=${4:-on,off}
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); cd "$APP"
PORT=${PORT:-3949}
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > /dev/null 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 1
export PAGE="http://127.0.0.1:${PORT}/ev.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 OUT PROFILES=${PROFILES:-portrait,landscape}
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
OFF='{"art.veniceSea":0,"art.veniceSun":0,"art.veniceGround":0,"art.venicePalmSway":0,"art.veniceProps":0,"art.veniceLocals":0}'
mkdir -p "$OUT"
off() { TAG=$R-off QUERY="?perf=off&feel=$(enc "$OFF")" MODES=venice_hub timeout 700 npx tsx scripts/probes/_perf-sweep.mts; }
on()  { TAG=$R-on  QUERY="?perf=off" MODES=venice_hub timeout 700 npx tsx scripts/probes/_perf-sweep.mts; }
order=$SIDES; if [ $((R % 2)) = 0 ] && [ "$SIDES" = on,off ]; then order=off,on; fi
for s in ${order//,/ }; do echo "== $s $(date +%T)"; $s; done
