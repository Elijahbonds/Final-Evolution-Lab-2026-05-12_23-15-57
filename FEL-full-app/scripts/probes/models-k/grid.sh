#!/bin/bash
# MODELS-K: the 3 species x 4 finishes sheet from gallery.sh's shots (one tile a species and finish), before beside after.
#   bash scripts/probes/models-k/grid.sh <outDir> <set: kgarden|kroad> <shot: tq|front|play|close|move> <side> [<side> ...]
# Writes <outDir>/grid-<set>-<shot>-<side>.jpg (rows: pup, strider, sprout; columns: Ember, Sand, Tide, Court) and, for two or more
# sides, <outDir>/grid-<set>-<shot>.jpg with the sides stacked (each labelled).
set -u
OUT=$1; SET=$2; SHOT=$3; shift 3
outs=()
for side in "$@"; do
  args=()
  for sh in quad strider round; do for f in ember sand tide court; do
    t="$OUT/$side/shots/$SET-$sh-$f-$SHOT.jpg"; [ -f "$t" ] || t=null:
    args+=(-label "$sh $f ($side)" "$t")
  done; done
  o="$OUT/grid-$SET-$SHOT-$side.jpg"
  montage "${args[@]}" -tile 4x3 -geometry 400x250+3+3 -pointsize 15 -background '#222' -fill '#eee' "$o"
  outs+=("$o")
done
[ ${#outs[@]} -gt 1 ] && convert "${outs[@]}" -append "$OUT/grid-$SET-$SHOT.jpg"
echo done
