#!/bin/bash
# All of sheet.mts at once, one process a set: sheets.sh <site> <out> [tier] [night 0|1]. Builds the page first. About 20 seconds.
cd "$(dirname "$0")/../../.." || exit 1; mkdir -p "$2"; node scripts/probes/magic-fx/build.mjs "$1" sheet || exit 1; i=0
for s in bolts surge wave mind,hits,swings fight,foes; do i=$((i+1)); SITE=$1 OUT=$2 PORT=$((4010+i)) SETS=$s TIER=${3:-desktop} NIGHT=${4:-0} timeout 200 npx tsx scripts/probes/magic-fx/sheet.mts > "$2/$i.log" 2>&1 & done; wait
grep -hE "PAGEERROR|Error|rror:|dropped\":[1-9]" "$2"/*.log | cut -c1-400; ls "$2"/*.jpg | wc -l
