#!/bin/bash
# clothes-check: THE DEFAULT PLAYER IN EVERY PLACE (from 2026-12-29 a step of every joined version). A T-shirt that was a third too small went into a release because
# the pictures only looked at hoops and karate. Here him and her, who picked nothing, stand in every mode and open-world place of lib/babylon/modes/registry.ts, at phone and
# at computer quality: one close picture from the front, one from the back, one of the person nearest to them, and a number that can fail (measure.js: skin through cloth).
#
#   OUT=<dir> /home/user/wt/cpu-run.sh 895 bash scripts/probes/clothes-check/run.sh        (from FEL-full-app; again until it says "all done": what is done is skipped)
#   python3 scripts/probes/clothes-check/sheet.py <dir>        the contact sheet <dir>/sheet.jpg, the table, and exit 1 when a rule fails
#   MODES=city,tennis PROFILES=portrait,desktop WHO=guest,woman0 (../hero-closet/players.mts: a visitor is always the man, in the mode's own kit;
#   woman0 = a new account that chose her, in the Closet's first clothes; guest0 = her body in the mode's own kit, a state no player starts in)   FEEL='{"art.clothTailored":0}'   PAR=2 at once   PUB=<dir> a full public/ folder
#
# A mode added to the registry is in the round by itself. A look at the pictures is still part of the step: a rule finds skin through cloth, not a sleeve that hangs wrong.
set -u
P=$(cd "$(dirname "$0")/.." && pwd); cd "$P/../.."; PORT=${PORT:-4391}; T0=${T0:-$(date +%s)}; mkdir -p "$OUT/site"; echo "hold $(date +%T)"; PIDS=()
MODES=${MODES:-$(sed -n '/^export const MODES/,/^};/p' lib/babylon/modes/registry.ts | grep -oE '^  [a-z_0-9]+:' | tr -d ' :' | paste -sd,)}
[ -n "${PUB:-}" ] && for f in "$PUB"/*; do ln -sfn "$f" "$OUT/site/$(basename "$f")"; done
[ -s "$OUT/site/si.html" ] && [ -z "$(find lib scripts/probes/hero-closet scripts/probes/swap-in/entry.mts -newer "$OUT/site/si.html" -type f -print -quit)" ] || ENTRY=../swap-in/entry.mts node scripts/probes/hoops-gap/build.mjs "$OUT/site" si || exit 4
node scripts/probes/hoops-gap/serve.mjs "$OUT/site" "$PORT" > "$OUT/serve.log" 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null; for p in "${PIDS[@]:-}"; do [ -n "$p" ] && { pkill -P $p; kill $p; } 2>/dev/null; done; echo "released $(date +%T)"' EXIT; trap 'exit 143' TERM INT; sleep 1
F=$(node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "${FEEL:-{\}}"); left=0; todo=0
for m in ${MODES//,/ }; do for w in $(echo "${WHO:-guest,woman0}" | tr , ' '); do for v in $(echo "${PROFILES:-portrait,desktop}" | tr , ' '); do
  k="$w-$m-$v"; [ -e "$OUT/$k.done" ] && continue; todo=$((todo + 1))
  while [ "$(jobs -rp | grep -vx $SRV | wc -l)" -ge "${PAR:-2}" ]; do sleep 0.5; done
  left=$(( 870 - $(date +%s) + T0 )); [ $left -lt $([ $v = desktop ] && echo ${NEED_PC:-330} || echo ${NEED:-110}) ] && continue
  ( PAGE="http://127.0.0.1:$PORT/si.html" QUERY="&who=$w" FEEL="${FEEL:-{\}}" MODES=$m PROFILES=$v DPR=1 DESK=420x640 AT=${AT:-1.5} CUT=4 CLOSE="${CLOSE:-full!@0,full!@180,waist@20}" SHARES=game MASK=1 SAY="$(cat "$P/clothes-check/measure.js")" OUT="$OUT" TAG="$w" BUDGET_S=$left \
      timeout $left npx tsx "$P/one-look/shots.mts" > "$OUT/$k.log" 2>&1; grep -q ' said ' "$OUT/$k.log" && touch "$OUT/$k.done" || echo "$k: $(grep -E 'FAILED|SKIP' "$OUT/$k.log" | tail -1 | cut -c1-220)" ) &
  PIDS+=($!)
done; done; done
for p in "${PIDS[@]:-}"; do [ -n "$p" ] && wait $p; done
[ $todo = 0 ] && echo "all done" || echo "$(ls "$OUT"/*.done 2>/dev/null | wc -l) pictures' runs done, $todo were left at the start of this hold"
