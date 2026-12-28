#!/usr/bin/env bash
# The open-fire table on the code BEFORE the repairs and on this branch (counts and rows), into a folder outside the repository.
#   bash scripts/probes/open-fire/before-after.sh <out dir>          (run it from FEL-full-app, with node_modules installed)
# "Before" = finish-release 40b994c0b in its own worktree under <out dir>, with the scripted player fitted to that code (before.patch).
set -eu
OUT=$(mkdir -p "$1" && cd "$1" && pwd); APP=$(pwd); T=scripts/probes/open-fire/table.ts
if [ ! -d "$OUT/base" ]; then
  git worktree add --detach "$OUT/base" 40b994c0b
  git -C "$OUT/base" apply "$APP/scripts/probes/open-fire/before.patch"
  ln -s "$APP/node_modules" "$OUT/base/FEL-full-app/node_modules"
fi
one() { (cd "$1"
  npx tsx $T --devices=pad --places=yard,hub.new,world1,world1.bolt,world2 --rows > "$OUT/$2-pad1.txt" 2>&1 &
  npx tsx $T --devices=pad --places=hub.after,royale,venice,city,coast --rows > "$OUT/$2-pad2.txt" 2>&1 &
  npx tsx $T --devices=keyboard,touch --sim --rows > "$OUT/$2-hands.txt" 2>&1 &
  wait); }
one "$OUT/base/FEL-full-app" before
one "$APP" after
head -11 "$OUT"/before-*.txt "$OUT"/after-*.txt
