#!/bin/bash
# film.sh <out> <mode> <wanted clips, a|b|c> : new, then today at the same frames, then the sheet. Pages new.html and old.html are built by
# ../hoops-gap/build.mjs <site> new|old --dev (old from a worktree at the base commit) and served by ../hoops-gap/serve.mjs on PORT.
O=$1; M=$2; W=$3; D=$(dirname "$0"); mkdir -p "$O"; export ANY_MODE=1 EXT=$D/film-ext.mjs VIEW=${VIEW:-360x420} PORT=${PORT:-3695}
PAGE=new TAG=new AW_WANT="$W" timeout ${CAP:-240} node $D/../hoops-gap/drive.mjs $M ext $O > $O/$M.new.log 2>&1 || echo "$M new rc=$?"
[ "$NEW_ONLY" ] || PAGE=old TAG=old AW_AT=$O/film-$M-new.json timeout ${CAP:-240} node $D/../hoops-gap/drive.mjs $M ext $O > $O/$M.old.log 2>&1 || echo "$M old rc=$?"
python3 $D/film-sheet.py $O $M; grep -A1 "films" $O/$M.new.log | cut -c1-1400
