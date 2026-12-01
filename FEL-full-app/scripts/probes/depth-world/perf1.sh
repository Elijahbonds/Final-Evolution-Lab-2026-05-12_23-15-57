#!/bin/bash
# lane/depth-world: ONE phone-cost run per line (a full round, ~4 min a run on the shared box, does not fit one 30-minute hold):
#   scripts/probes/depth-world/perf1.sh <outDir> <tag> <mode> <off|p7|p8>      (inside hold.sh: PORT is set)
# The knob set goes by NAME: JSON nested in a hold line's quotes lost its quotes once (the page never started).
OUT=$1; T=$2; M=$3
case "${4:-off}" in
  p7) F='{"arena.horizonV1":3,"arena.materialsV1":1}';;
  p8) F='{"venue.hubMidgroundV1":1,"look.zoneHaze":1}';;
  *) F='{}';;
esac
export PAGE="http://127.0.0.1:${PORT:-3989}/${TAG:-dw}.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 OUT
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
Q=$(node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$F")
PROFILES=portrait TAG=$T QUERY="?perf=off&feel=$Q" MODES=$M timeout 400 npx tsx scripts/probes/_perf-sweep.mts
