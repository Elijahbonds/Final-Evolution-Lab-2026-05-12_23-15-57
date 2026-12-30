#!/bin/bash
# swap-in: one gate hold of the static page ./entry.mts builds. Every job is "<tag>|<modes>|<profiles>|<who>|<feel json>" and, for a picture, "|<game seconds>" (5):
#   perf-*  the phone rows (../_perf-sweep.mts, as mobileBudget.json's rows are measured); any other tag: ../one-look/shots.mts, frozen at AT game seconds
#   (feet-*: the same picture later on, with the player's ankles written down for every frame)
#   ($OUT/<tag>.json, where there is one, is that tag's own list of changes)
#   (try-*: the close-up again after each change in $OUT/try.json, [["label","js on scene"],...])
#   SITE=<dir> OUT=<dir> /home/user/wt/gate-run.sh 890 bash scripts/probes/swap-in/hold.sh 'perf-him|dunk|portrait,landscape|fresh|{"art.heroOne":3}' ...
#   PAR=3 jobs at once; KEEP=1 keeps the built page; a job already done (its .done file) is skipped, so the same call finishes a round over several holds
set -u
P=$(cd "$(dirname "$0")/.." && pwd); cd "${APP:-$P/../..}"; PORT=${PORT:-3986}; T0=$(( $(date +%s) - ${T0SHIFT:-0} )); mkdir -p "$OUT"; echo "hold $(date +%T)"
# (APP=<another checkout>/FEL-full-app measures that one's game with these probes)
# (a kept page is built again when the game's code or the player list is newer than it)
{ [ -n "${KEEP:-}" ] && [ -s "$SITE/si.html" ] && [ -s "$SITE/si.js" ] && [ -z "$(find lib scripts/probes/hero-closet scripts/probes/swap-in/entry.mts public/models/players -newer "$SITE/si.html" -type f -print -quit)" ]; } || ENTRY=../swap-in/entry.mts node scripts/probes/hoops-gap/build.mjs "$SITE" si || exit 4
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 & SRV=$!; PIDS=()
trap 'kill $SRV 2>/dev/null; for p in "${PIDS[@]:-}"; do kill $p 2>/dev/null; done; echo "released $(date +%T)"' EXIT; trap 'exit 143' TERM INT; sleep 1
# ($OUT/tex.txt, the same list as TEX, is measured first, once)
[ -s "$OUT/tex.txt" ] && [ ! -e "$OUT/tex.done" ] && { JOBS="$(cat "$OUT/tex.txt")" PAGE="http://127.0.0.1:$PORT/si.html" timeout 600 npx tsx "$P/swap-in/textures.mts" > "$OUT/textures-first.txt" 2>&1; [ "$(grep -c ' total ' "$OUT/textures-first.txt")" -ge 3 ] && touch "$OUT/tex.done"; }
# ($OUT/jobs.txt, one job a line, replaces the list: a hold that waited an hour takes the list as it stands when it starts)
[ -s "$OUT/jobs.txt" ] && { mapfile -t J < "$OUT/jobs.txt"; set -- "${J[@]}"; }
for j in "$@"; do IFS='|' read -r tag modes profs who feel at <<< "$j"; key=$(echo "$tag-$modes-$profs-$who" | tr ',@' '__'); [ -e "$OUT/$key.done" ] && continue
  while [ "$(jobs -rp | grep -vx $SRV | wc -l)" -ge "${PAR:-3}" ]; do sleep 1; done
  left=$(( 860 - $(date +%s) + T0 )); need=${NEED:-230}; [[ $profs = *desktop* && $tag != perf-* ]] && need=${NEED_PC:-520}; [ $left -lt $need ] && { echo "SKIP $key"; continue; }
  f=$(node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "${feel:-{\}}")
  case $tag in
    perf-*) ( PAGE="http://127.0.0.1:$PORT/si.html" QUERY="?perf=off&who=$who&feel=$f" MODES=$modes PROFILES=$profs OUT="$OUT" TAG="$tag" FRAMES=1 SEED=7 RASTER=4 THROTTLE=4 SECONDS=${SECS:-6} IDLE_REAL_MS=${IDLE:-0} PLAY_CAP_S=${CAP:-240} timeout $left npx tsx "$P/_perf-sweep.mts" > "$OUT/$key.log" 2>&1 && touch "$OUT/$key.done" ) & ;;
    *) ( export EYES=${EYES-1}; [[ $profs = *desktop* ]] && export CLOSE=${CLOSE_PC:-$CLOSE}; [[ $tag = feet-* ]] && export FEET=1 AT=${FEET_AT:-12}; [[ $tag = feet-layers* ]] && export LAYERS=1 AT=5; [ -n "$at" ] && export AT=$at; [[ $tag = try-* ]] && export TRY="$(cat "$OUT/try.json")"; [ -s "$OUT/$tag.json" ] && export TRY="$(cat "$OUT/$tag.json")"; [[ $tag = try-tone-* ]] && export TRY="$(cat "$OUT/try-tone.json")" CLOSE=waist!,face!; PAGE="http://127.0.0.1:$PORT/si.html" QUERY="&who=$who" MODES=$modes PROFILES=$profs OUT="$OUT" TAG="$tag" FEEL="${feel:-{\}}" BUDGET_S=$left timeout $left npx tsx "$P/one-look/shots.mts" > "$OUT/$key.log" 2>&1; ls "$OUT/$tag-${modes/@/-}-$profs.jpg" > /dev/null 2>&1 && touch "$OUT/$key.done" ) & ;;
  esac; PIDS+=($!); done
for p in "${PIDS[@]:-}"; do [ -n "$p" ] && wait $p; done   # (a bare wait waits for the server)
left=$(( 870 - $(date +%s) + T0 )); [ -n "${TEX:-}" ] && [ $left -gt 150 ] && { JOBS="$TEX" PAGE="http://127.0.0.1:$PORT/si.html" timeout $left npx tsx "$P/swap-in/textures.mts" > "$OUT/textures-$(date +%H%M).txt" 2>&1; }
