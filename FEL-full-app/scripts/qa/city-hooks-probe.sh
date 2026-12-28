#!/bin/bash
# city-hooks-probe — the headless frame-cost probe for Lanternside's two switched-off hooks (quality pass 8, plan #70).
#
# Plan #70: "Prove the day clock and NPC routines (city.lifeTime) and weather (city.weather) on real phones in a local or
# preview build. Proof only: the switches stay off for players until the owner's GO."
#
# THIS IS NOT THE PHONE PROOF. It is the rig half: the city's own turning rig (scripts/probes/city-c9/sweep.sh →
# city-cull/look.mjs: the phone profile, the camera a full circle, CHECK=1 against the `city` row of
# lib/babylon/config/mobileBudget.json) run with each hook turned on FOR THE RUN ONLY, through the rig page's
# ?feel= query (scripts/probes/city-c9/entry.mjs). It changes no default: CITY_LIFE_TIME and CITY_WEATHER stay 0.
# A software GPU cannot say a frame rate; it says draws and active meshes, which are what a phone pays for.
# The phone half is docs/QA-GATE-RUNBOOK.md "#70".
#
#   scripts/qa/city-hooks-probe.sh <outDir> [places] [profiles]
#     places    default "at=commons,spot=com.courts,at=crossroads" (the city rig's own busiest stops)
#     profiles  default "portrait,landscape"
#   PORT=3915  the rig's static file server (it serves the esbuild bundle, not the app: no Next, no database)
#
# Runs, each a full turn at every place and profile:
#   off          both hooks off (today's city: the control; it must be inside the row, or the rig is not measuring the row)
#   clock-<part> city.lifeTime 1 at morning, midday, evening and night (the routines' people differ by day part)
#   storm        city.weather 3
#   both-night   city.lifeTime 1 + city.weather 3 at night (the heaviest look: the darkest light with the rain on)
# Exit 0: every run inside the `city` row. Exit 1: a run over the row (a finding: the hook does not fit a phone as built).
set -u
OUT=${1:?usage: scripts/qa/city-hooks-probe.sh <outDir> [places] [profiles]}
PLACES=${2:-at=commons,spot=com.courts,at=crossroads}
PROFS=${3:-portrait,landscape}
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../.." && pwd); cd "$APP" || exit 3
mkdir -p "$OUT/site" "$OUT/runs" || exit 3
SWEEP=scripts/probes/city-c9/sweep.sh
[ -f "$SWEEP" ] || { echo "city-hooks-probe: $SWEEP is missing"; exit 3; }
echo "== build the rig page (esbuild; no server, no database)"
ENTRY=../city-c9/entry.mjs node scripts/probes/hoops-gap/build.mjs "$OUT/site" c9 || { echo "city-hooks-probe: the rig page did not build"; exit 3; }
export RECORD="$OUT/record.jsonl" OUTDIR="$OUT/runs" SHOTDIR="$OUT/runs" CHECK=1
rc=0
run() { # tag, feel json, extra query
  echo "==== $1"
  TAGP="$1" FEEL="$2" XQ="$3" bash "$SWEEP" "$OUT/site" "$PLACES" "$PROFS" || { echo "   OVER THE ROW (or did not run): $1"; rc=1; }
}
run off '{"city.lifeTime":0,"city.weather":0}' ''
for part in morning midday evening night; do run "clock-$part" '{"city.lifeTime":1,"city.weather":0}' "&daypart=$part"; done
run storm '{"city.lifeTime":0,"city.weather":3}' ''
run both-night '{"city.lifeTime":1,"city.weather":3}' '&daypart=night'
echo "city-hooks-probe: record $RECORD · frames and JSON in $OUT/runs · exit $rc"
exit $rc
