#!/bin/bash
# lane/env-bake (2026-12-08): the phone rows before → after the bake, each measured the way its own lane measured it, with every
# Art · bake knob at 0 (before) and as shipped (after):
#   venice     the venice_hub row: scripts/probes/_perf-sweep.mts on the static page (390×844 / 844×390, DPR 3, mobile tier, 4× CPU,
#              SwiftShader, ?perf=off, SEED 7, RASTER 4, 6 game s; the worst frame) — scripts/probes/env-venice/perf.sh's run
#   stonerise  the adventure-story row: scripts/probes/env-world1/w1-rig.mts JOB=perf (8 s of play + the whole-world warp sweep)
#   sanctuary  the garden: scripts/probes/env-sanctuary/garden-art.mts JOB=budget (20 s walk; the Adventure bar 450 / 300)
# Run each under the shared gate, one world a hold:
#   PORT=3953 /home/user/wt/gate-run.sh 900 scripts/probes/env-bake/perf.sh <world> <site> <outDir> <round>
W=$1; SITE=$2; OUT=$3; R=${4:-1}
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); cd "$APP"
PORT=${PORT:-3953}
OFF='{"art.bakeAo":0,"art.bakeReflect":0}'
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
mkdir -p "$OUT"
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
case "$W" in
  venice)
    node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > /dev/null 2>&1 & SRV=$!
    trap 'kill $SRV 2>/dev/null' EXIT
    sleep 1
    export PAGE="http://127.0.0.1:${PORT}/ev.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 CHECK=1 OUT PROFILES=${PROFILES:-portrait,landscape}
    off() { TAG=$R-off QUERY="?perf=off&feel=$(enc "$OFF")" MODES=venice_hub timeout 420 npx tsx scripts/probes/_perf-sweep.mts; }
    on()  { TAG=$R-on  QUERY="?perf=off" MODES=venice_hub timeout 420 npx tsx scripts/probes/_perf-sweep.mts; }
    order="on off"; [ $((R % 2)) = 0 ] && order="off on"
    for s in $order; do echo "== $s $(date +%T)"; $s; done ;;
  stonerise)
    OUT=$OUT SITE=$SITE PORT=$PORT JOB=perf RUNS=${RUNS:-1} TAG=w1-$R SIDES="off=$OFF;on={}" timeout 880 npx tsx scripts/probes/env-world1/w1-rig.mts ;;
  sanctuary)
    # since 2026-12-14 the Sanctuary ships its gate off (art.bakeSanctuary 0 = today), so the garden rig's two sides are SWAPPED here:
    # its "before" run carries the bake ON (art.bakeSanctuary 2) and its "after" run is as shipped (the bake off = today)
    OUT=$OUT PORT=$PORT JOB=budget RUNS=${RUNS:-1} OFF_FEEL='{"art.bakeSanctuary":2}' timeout 880 npx tsx scripts/probes/env-sanctuary/garden-art.mts ;;
esac
