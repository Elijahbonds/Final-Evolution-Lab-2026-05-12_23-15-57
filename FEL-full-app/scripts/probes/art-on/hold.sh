#!/bin/bash
# lane/art-on: one gate hold of the pages that are not a mode: the profile and the workouts (../hero-closet/screens.mts), the whole Closet and its stage
# (../builder-bar/shots.mts, PLAN), today (NOW = the eight switches at 0, a url-coded feel json) beside the branch's own defaults. A job already done is skipped.
#   SITE=<dir> OUT=<dir> NOW=<json> PLAN=<plan.json> /home/user/wt/gate-run.sh 890 bash scripts/probes/art-on/hold.sh
set -u
cd "$(dirname "$0")/../../.."; PORT=${PORT:-3986}; T0=$(date +%s); mkdir -p "$OUT"; echo "hold $(date +%T)"
if [ ! -s "$SITE/studio.html" ] || [ ! -s "$SITE/screens.html" ] || [ -n "$(find lib components scripts/probes/art-on scripts/probes/builder-bar/page.tsx scripts/probes/hero-closet/screens.tsx -newer "$SITE/studio.html" -type f -name '*.ts*' -print -quit)" ]; then node scripts/probes/hero-closet/build-screens.mjs "$SITE" || exit 4; node scripts/probes/builder-bar/build.mjs "$SITE" || exit 4; fi
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 & SRV=$!; PIDS=()
trap 'kill $SRV 2>/dev/null; for p in "${PIDS[@]:-}"; do kill $p 2>/dev/null; done; echo "released $(date +%T)"' EXIT; trap 'exit 143' TERM INT; sleep 1
run() { # <name> <seconds it needs> <command...>
  [ -n "${ONLY:-}" ] && [[ $1 != $ONLY ]] && return; [ -e "$OUT/$1.done" ] && return; while [ "$(jobs -rp | grep -vx $SRV | wc -l)" -ge "${PAR:-3}" ]; do sleep 1; done
  local left=$(( 860 - $(date +%s) + T0 )) n=$1 need=$2; shift 2; [ $left -lt $need ] && { echo "SKIP $n"; return; }
  ( timeout $left "$@" > "$OUT/$n.log" 2>&1 && ! grep -q FAILED "$OUT/$n.log" && touch "$OUT/$n.done" ) & PIDS+=($!); }
B=http://127.0.0.1:$PORT
for prof in portrait desktop; do
  run studio-$prof 400 env PAGE=$B/studio.html PROFILE=$prof OUT=$OUT PLAN=$PLAN npx tsx scripts/probes/builder-bar/shots.mts
  for who in fresh woman0; do for side in now new; do
    run screens-$side-$prof-$who 200 env PAGE=$B/screens.html PROFILE=$prof OUT=$OUT TAG=-$side QS="$([ $side = now ] && echo "&feel=$NOW")" SIDES=profile:$who:0,workouts:$who:0,bars:$who:0 npx tsx scripts/probes/hero-closet/screens.mts
  done; done
done
for p in "${PIDS[@]:-}"; do [ -n "$p" ] && wait $p; done
