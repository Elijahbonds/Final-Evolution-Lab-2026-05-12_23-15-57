#!/bin/bash
# OWNER-CALLS-3 (owner 2026-12-02, round 3 of the open-calls card): the record measurement of the hub planters the owner turned on
# (venue.hubMidgroundV1 0 -> 1; for the record, the owner decided). One round of the phone-tier cost on the esbuild static page
# (scripts/probes/_perf-sweep.mts, as the mobileBudget.json rows are measured: 390 x 844 upright AND 844 x 390 sideways, DPR 3, the
# mobile tier, 4x CPU, SwiftShader, ?perf=off, seed 7, 6 game seconds): tennis (the control), then the Venice hub with the planters
# set to 0 through the feel override (the look before) and as shipped (1). The order of the two hub sides alternates by round
# (odd rounds off first, even rounds on first) so the box's drift does not always land on the same side.
# Run inside scripts/probes/depth-world/hold.sh (it bundles the page with both cpu slots held, serves it on $PORT, stops the server
# by PID):
#   SC=<scratch>; cd FEL-full-app; TAG=oc3 PORT=3993 /home/user/wt/gate-run.sh 1790 scripts/probes/depth-world/hold.sh $SC/site \
#     "scripts/probes/owner-calls-3/record.sh $SC/rec 1"
# BUILD=0 on later rounds (the page in <site> is current). SHOTS=1 adds the before / after pictures (depth-world/shots.mjs, the same
# seed and game-clock moment, upright; WALK=1 in the environment walks forward first, toward the planters).
OUT=$1; R=$2
export PAGE="http://127.0.0.1:${PORT:-3993}/${TAG:-oc3}.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 OUT PROFILES=portrait,landscape
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
OFF='{"venue.hubMidgroundV1":0}'
mkdir -p "$OUT"
off() { TAG=$R-hub-off QUERY="?perf=off&feel=$(enc "$OFF")" MODES=venice_hub timeout 700 npx tsx scripts/probes/_perf-sweep.mts; }
on()  { TAG=$R-hub-on  QUERY="?perf=off" MODES=venice_hub timeout 700 npx tsx scripts/probes/_perf-sweep.mts; }
TAG=$R-control QUERY="?perf=off" MODES=tennis timeout 700 npx tsx scripts/probes/_perf-sweep.mts
if [ $((R % 2)) = 1 ]; then off; on; else on; off; fi
if [ "${SHOTS:-0}" = 1 ]; then
  MODES=venice_hub SIZES=${SIZES:-390x844} SIDES="{\"before\":$OFF,\"after\":{}}" timeout 600 node scripts/probes/depth-world/shots.mjs "$OUT/shots" "r$R"
fi
