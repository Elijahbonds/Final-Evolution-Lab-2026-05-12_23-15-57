#!/bin/bash
# lane/env-scale (2026-12-15): the phone rows before (every Art · scale knob 0 = today) → after (the knobs as proposed, ON below),
# each world measured the way its own lane measured it (env-bake's perf.sh, the same methods):
#   venice     the venice_hub row: scripts/probes/_perf-sweep.mts on the static page (390×844 / 844×390, DPR 3, mobile tier, 4× CPU,
#              SwiftShader, ?perf=off, SEED 7, RASTER 4, 6 game s; the worst frame)
#   stonerise  the adventure-story row: scripts/probes/env-world1/w1-rig.mts JOB=perf (8 s of play + the whole-world warp sweep)
#   sanctuary  the garden: scripts/probes/env-sanctuary/garden-art.mts JOB=budget (20 s walk; the Adventure bar 450 / 300). Its two sides
#              are SWAPPED (its "before" side carries the OFF_FEEL override): here "before" = env-scale ON, "after" = as shipped (today).
# Run each under the shared gate, one world a hold:
#   PORT=3961 ON='{"art.envHorizon":2,...}' /home/user/wt/gate-run.sh 900 scripts/probes/env-scale/perf.sh <world> <site> <outDir> <round>
W=$1; SITE=$2; OUT=$3; R=${4:-1}
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); cd "$APP"
PORT=${PORT:-3961}
ON=${ON:-'{"art.envHorizon":2,"art.envFoliage":2,"art.envDecals":2,"art.envLod":2,"art.envOcclusion":0}'}
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
mkdir -p "$OUT"
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
case "$W" in
  venice)
    node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > /dev/null 2>&1 & SRV=$!
    trap 'kill $SRV 2>/dev/null' EXIT
    sleep 1
    export PAGE="http://127.0.0.1:${PORT}/ev.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 CHECK=1 OUT PROFILES=${PROFILES:-portrait,landscape}
    off() { TAG=$R-off QUERY="?perf=off" MODES=venice_hub timeout 420 npx tsx scripts/probes/_perf-sweep.mts; }
    on()  { TAG=$R-on  QUERY="?perf=off&feel=$(enc "$ON")" MODES=venice_hub timeout 420 npx tsx scripts/probes/_perf-sweep.mts; }
    order="on off"; [ $((R % 2)) = 0 ] && order="off on"
    for s in $order; do echo "== $s $(date +%T)"; $s; done ;;
  stonerise)
    OUT=$OUT SITE=$SITE PORT=$PORT JOB=perf RUNS=${RUNS:-1} TAG=w1-$R SIDES="off={};on=$ON" timeout 880 npx tsx scripts/probes/env-world1/w1-rig.mts ;;
  sanctuary)
    OUT=$OUT PORT=$PORT JOB=budget RUNS=${RUNS:-1} OFF_FEEL="$ON" timeout 880 npx tsx scripts/probes/env-sanctuary/garden-art.mts ;;
esac
