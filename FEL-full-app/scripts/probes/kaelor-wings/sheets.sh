#!/bin/bash
# KAELOR-WINGS (lane/kaelor-wings, 2026-12-22): the owner's sheets from gallery.sh's shots (scripts/probes/models-k/gallery.sh, its garden
# set kgarden:<shape>:<finish>; the after side shot with SIDE_SHOT=1 for a side view):
#   bash scripts/probes/kaelor-wings/sheets.sh <rawDir> <outDir> <beforeSide> <afterSide>
# Writes to <outDir>:
#   grid-kgarden-<close|tq|play>-<side>.jpg   3 x 4 (rows pup, strider, sprout; columns Ember, Sand, Tide, Court), each side
#   grid-kgarden-<close|tq|play>.jpg          the before above the after
#   finish-<finish>-<side>.jpg                one sheet a finish: rows the three species, columns every view
set -u
RAW=$1; OUT=$2; BEFORE=$3; AFTER=$4
G="$(dirname "$0")/../models-k/grid.sh"
mkdir -p "$OUT"
for shot in close tq play; do
  bash "$G" "$RAW" kgarden "$shot" "$BEFORE" "$AFTER" > /dev/null
  for s in "$BEFORE" "$AFTER"; do cp "$RAW/grid-kgarden-$shot-$s.jpg" "$OUT/"; done
  cp "$RAW/grid-kgarden-$shot.jpg" "$OUT/"
done
for side in "$BEFORE" "$AFTER"; do
  for f in ember sand tide court; do
    args=()
    for sh in quad strider round; do for v in front tq side back move close play; do
      t="$RAW/$side/shots/kgarden-$sh-$f-$v.jpg"; [ -f "$t" ] || t=null:
      args+=(-label "$sh $f $v ($side)" "$t")
    done; done
    montage "${args[@]}" -tile 7x3 -geometry 320x200+3+3 -pointsize 13 -background '#222' -fill '#eee' "$OUT/finish-$f-$side.jpg"
  done
done
echo done
