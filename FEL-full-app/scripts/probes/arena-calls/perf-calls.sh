#!/bin/bash
# lane/arena-calls (owner picks 2026-12-01): one round of the phone-tier cost of the six switch flips (arena.teamRings,
# physicsHands, fouls, knockdowns, setV1, soccerApron), through scripts/probes/_perf-sweep.mts against the esbuild page on $PORT.
# Tennis is the control. The arena's four games with the six at 0 (the look and play before 2026-12-01) and at the shipped defaults.
# Run inside scripts/probes/physics-arena/rig.sh (it serves the page; PORT 3929, the lane's row in docs/LANES.md):
#   /home/user/wt/gate-run.sh 1700 scripts/probes/physics-arena/rig.sh <siteDir> "scripts/probes/arena-calls/perf-calls.sh <outDir> <round>"
# MODES overrides the arena modes; OFF_FEEL / ON_FEEL (whole JSON objects of knob values) override the two sides (phase 3's arms
# A/B: OFF_FEEL='{"arena.physicsArms":0}' ON_FEEL='{"arena.physicsArms":1}'). ARMS_FEEL (a JSON object) adds a third side on
# ARMS_MODES (default the hoops 1v1 and 3v3).
OUT=$1; R=$2
export PAGE="http://127.0.0.1:${PORT:-3929}/arena.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 OUT
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
OFF_FEEL=${OFF_FEEL:-'{"arena.teamRings":0,"arena.physicsHands":0,"arena.fouls":0,"arena.knockdowns":0,"arena.setV1":0,"arena.soccerApron":0}'}
ON_FEEL=${ON_FEEL:-'{}'}
M=${MODES:-physics_arena,physics_arena_3v3,physics_arena_3pt,physics_arena_soccer}
PROFILES=portrait TAG=$R-control QUERY="?perf=off" MODES=tennis timeout 400 npx tsx scripts/probes/_perf-sweep.mts
PROFILES=portrait TAG=$R-off QUERY="?perf=off&feel=$(enc "$OFF_FEEL")" MODES=$M timeout 900 npx tsx scripts/probes/_perf-sweep.mts
PROFILES=portrait TAG=$R-on QUERY="?perf=off&feel=$(enc "$ON_FEEL")" MODES=$M timeout 900 npx tsx scripts/probes/_perf-sweep.mts
# phase 3: the arms (setting 1, the ball and the bodies; the heavier of the two: the same 24 capsules, more contacts) on the hoops games
if [ -n "$ARMS_FEEL" ]; then PROFILES=portrait TAG=$R-arms QUERY="?perf=off&feel=$(enc "$ARMS_FEEL")" MODES=${ARMS_MODES:-physics_arena,physics_arena_3v3} timeout 600 npx tsx scripts/probes/_perf-sweep.mts; fi
