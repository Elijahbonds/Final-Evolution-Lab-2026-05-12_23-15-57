#!/bin/bash
# lane/depth-world: one round of the phone-tier cost (scripts/probes/_perf-sweep.mts on the esbuild page, inside hold.sh): tennis (the
# control) then each mode with the knobs OFF and ON, upright, the audit's phone profile (390x844 DPR 3, 4x CPU, ?perf=off, seed 7).
#   MODES=physics_arena,physics_arena_soccer ON='{"arena.materialsV1":1}' scripts/probes/depth-world/perf.sh <outDir> <round>
# Reads: <outDir>/*.json per run (the sweep's own records: frame p95, draws, meshes, texture MB, load to playing).
OUT=$1; R=$2
export PAGE="http://127.0.0.1:${PORT:-3989}/${TAG:-dw}.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 OUT
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
OFFQ=$(enc "${OFF:-{\}}"); ONQ=$(enc "${ON:?ON knobs}")
PROFILES=portrait TAG=$R-off QUERY="?perf=off&feel=$OFFQ" MODES=${CONTROL:-tennis},$MODES timeout 900 npx tsx scripts/probes/_perf-sweep.mts
PROFILES=portrait TAG=$R-on QUERY="?perf=off&feel=$ONQ" MODES=$MODES timeout 900 npx tsx scripts/probes/_perf-sweep.mts
