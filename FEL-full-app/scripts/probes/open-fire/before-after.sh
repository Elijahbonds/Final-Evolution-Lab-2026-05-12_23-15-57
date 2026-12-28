#!/usr/bin/env bash
# The open-fire table on the code BEFORE the repairs and on this branch (counts and rows), into a folder outside the repository.
#   bash scripts/probes/open-fire/before-after.sh <out dir> [before|after]     (run it from FEL-full-app, with node_modules installed)
# "Before" = finish-release 40b994c0b in its own worktree under <out dir>, with the scripted player fitted to that code (before.patch).
# One small job per side, place and hand, as many at once as there are cores (4 cores: about 4 minutes). Then summary.py adds them up.
set -eu
OUT=$(mkdir -p "$1" && cd "$1" && pwd); APP=$(pwd); SIDES=${2:-before after}
if [[ $SIDES == *before* && ! -d "$OUT/base" ]]; then
  git worktree add --detach "$OUT/base" 40b994c0b
  git -C "$OUT/base" apply "$APP/scripts/probes/open-fire/before.patch"
  ln -s "$APP/node_modules" "$OUT/base/FEL-full-app/node_modules"
fi
export OUT APP
job() { # side place hand
  cd "$([ "$1" = before ] && echo "$OUT/base/FEL-full-app" || echo "$APP")"
  local how=(--devices=pad); [ "$3" = hands ] && how=(--devices=keyboard,touch --sim)
  npx tsx scripts/probes/open-fire/table.ts "${how[@]}" --places="$2" --rows > "$OUT/$1-$2-$3.txt" 2>&1
}
export -f job
for s in $SIDES; do for h in pad hands; do for p in yard hub.new world1 world1.bolt world2 hub.after royale venice city coast; do echo "$s $p $h"; done; done; done |
  xargs -P "$(nproc)" -L 1 bash -c 'job "$@"' _
python3 "$APP/scripts/probes/open-fire/summary.py" "$OUT"
