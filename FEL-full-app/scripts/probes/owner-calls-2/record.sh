#!/bin/bash
# OWNER-CALLS-2 (owner 2026-12-01, round 2): the record measurements of the switches the owner turned on (for the record; the owner
# decided). One round of the phone-tier cost on the esbuild static page (scripts/probes/_perf-sweep.mts: 390 x 844 upright, DPR 3, the
# mobile tier, 4x CPU, SwiftShader, ?perf=off, seed 7): tennis (the control), then
#   the arena 1v1, 3v3 and soccer with the arena's three round-2 knobs at 0 (horizon none, materials off, arms none: as before) and at
#   the shipped defaults (horizon 3 the links, materials 1, arms 2 the ball only);
#   the Venice hub and the Coast with look.zoneHaze 0 (as before) and at the shipped 0.5.
# Run inside scripts/probes/depth-world/hold.sh (it bundles the page, serves it on $PORT, stops the server by PID):
#   SC=<scratch>; TAG=oc2 PORT=3987 /home/user/wt/gate-run.sh 1790 scripts/probes/depth-world/hold.sh $SC/site \
#     "scripts/probes/owner-calls-2/record.sh $SC/rec 1"
# BUILD=0 on the later rounds (the page in <site> is current). SHOTS=1 adds the before / after pictures (shots.mjs, the same seed and
# game-clock moment): the arena 3v3 and soccer upright.
OUT=$1; R=$2
export PAGE="http://127.0.0.1:${PORT:-3987}/${TAG:-oc2}.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 OUT
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
ARENA_OFF='{"arena.horizonV1":0,"arena.materialsV1":0,"arena.physicsArms":0}'
HAZE_OFF='{"look.zoneHaze":0}'
mkdir -p "$OUT"
PROFILES=portrait TAG=$R-control QUERY="?perf=off" MODES=tennis timeout 400 npx tsx scripts/probes/_perf-sweep.mts
PROFILES=portrait TAG=$R-arena-off QUERY="?perf=off&feel=$(enc "$ARENA_OFF")" MODES=physics_arena,physics_arena_3v3,physics_arena_soccer timeout 900 npx tsx scripts/probes/_perf-sweep.mts
PROFILES=portrait TAG=$R-arena-on QUERY="?perf=off" MODES=physics_arena,physics_arena_3v3,physics_arena_soccer timeout 900 npx tsx scripts/probes/_perf-sweep.mts
PROFILES=portrait TAG=$R-haze-off QUERY="?perf=off&feel=$(enc "$HAZE_OFF")" MODES=venice_hub,coast_zone timeout 600 npx tsx scripts/probes/_perf-sweep.mts
PROFILES=portrait TAG=$R-haze-on QUERY="?perf=off" MODES=venice_hub,coast_zone timeout 600 npx tsx scripts/probes/_perf-sweep.mts
if [ "${SHOTS:-0}" = 1 ]; then
  MODES=physics_arena_3v3,physics_arena_soccer SIZES=390x844 SIDES="{\"before\":$ARENA_OFF,\"after\":{}}" timeout 600 node scripts/probes/depth-world/shots.mjs "$OUT/shots" "r$R"
fi
