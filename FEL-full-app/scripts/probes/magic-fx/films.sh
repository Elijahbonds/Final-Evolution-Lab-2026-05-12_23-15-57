#!/bin/bash
# film.mts over three processes: films.sh <site> <out> <view> <acts a> [acts b] [acts c]. Today beside new. About 80 seconds for four acts each.
cd "$(dirname "$0")/../../.." || exit 1; S=$1; O=$2; V=$3; shift 3; mkdir -p "$O"; i=0
for a in "$@"; do i=$((i+1)); SITE=$S OUT=$O PORT=$((${PORT0:-4020}+i)) WALL=250 SETTLE=2500 VIEWS=$V SIDES=${SIDES:-'today={};new={"fx.magicOne":1,"fx.hitsOne":1}'} ACTS=$a timeout 290 npx tsx scripts/probes/magic-fx/film.mts > "$O/$V-$i.log" 2>&1 & done; wait
grep -hE "PAGEERROR|ACT |film:|out of time|PRE" "$O"/$V-*.log | cut -c1-300
