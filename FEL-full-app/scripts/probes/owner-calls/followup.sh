#!/bin/bash
# OWNER-CALLS follow-up (coordinator 2026-12-01): two questions, each job in its own gate-run hold.
#   story  — the story World 1 frame time per frame, dressed vs undressed (story.worldDressed 1 / 0, every other switch as shipped),
#            3 runs, tennis alongside, with the backing cut 4x after load (RASTER=4, as _perf-sweep.mts) so the window holds enough frames
#   threes — the 3v3 draws, bisected on hoops.threeVThreeCam (0 / 1, everything else as shipped), and against its mobileBudget row:
#            the cost rig (real WebGL draws) once a side, then _perf-sweep.mts (the probe the row was measured with: PAGE = the zone
#            bundle, SEED 7, RASTER 4, upright and sideways) with every switch at its old value, cam 0, and cam 1
#   /home/user/wt/gate-run.sh 1790 bash scripts/probes/owner-calls/followup.sh <outDir> story|threes
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; JOB=$2; mkdir -p "$OUT"
BEFORE=${BEFORE:-'{}'}
case $JOB in
  story)
    env PORT=3983 OUT="$OUT/story" PERF_OFF=1 RASTER=4 RUNS=3 TAG=story PLACES=story@b05-rail,tennis \
      'SIDES=undressed={"story.worldDressed":0};dressed={}' npx tsx scripts/probes/owner-calls/cost-rig.mts ;;
  threes)
    env PORT=3983 OUT="$OUT/threes" PERF_OFF=1 RASTER=4 RUNS=1 TAG=threes PLACES=mode:threevthree \
      'SIDES=cam0={"hoops.threeVThreeCam":0};cam1={}' npx tsx scripts/probes/owner-calls/cost-rig.mts
    node scripts/probes/hoops-gap/serve.mjs "$OUT/threes/site" 3983 & SRV=$!
    trap 'kill $SRV 2>/dev/null' EXIT
    sleep 2
    enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
    export PAGE="http://127.0.0.1:3983/zone.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 OUT="$OUT/sweep" PROFILES=portrait,landscape
    export CHROMIUM_EXE=${CHROMIUM_EXE:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
    TAG=before QUERY="?perf=off&feel=$(enc "$BEFORE")" MODES=threevthree timeout 600 npx tsx scripts/probes/_perf-sweep.mts
    TAG=cam0 QUERY="?perf=off&feel=$(enc '{"hoops.threeVThreeCam":0}')" MODES=threevthree timeout 500 npx tsx scripts/probes/_perf-sweep.mts
    TAG=cam1 QUERY="?perf=off" MODES=threevthree,tennis timeout 600 npx tsx scripts/probes/_perf-sweep.mts ;;
esac
