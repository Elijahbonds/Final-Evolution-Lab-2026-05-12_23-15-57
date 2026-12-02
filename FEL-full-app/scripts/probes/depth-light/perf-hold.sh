#!/bin/bash
# DEPTH-LIGHT (lane L, 2026-11-25): the phone cost check of DEPTH-PASS-AUDIT §4 on the STATIC rig — ../hoops-gap/perf.mjs (390x844 DPR 3,
# touch, mobile tier, CPU 4x, seeded, virtual game clock from 'playing'; frame JS p50/p95, draws, time to first play frame) over the real
# modes bundled by ../hoops-gap/build.mjs (ENTRY=perf-entry.mjs), no Next build. Used after the production build was OOM-killed twice
# (2026-11-25) on the shared box. One gate hold:
#   /home/user/wt/gate-run.sh 1790 scripts/probes/depth-light/perf-hold.sh <siteDir> <bundleTag> <out.jsonl> <rounds> '<mode>|<query>' ...
#   query: '' for today, or e.g. '&look.discOverCourt=1&look.phoneFeetPool=0.6'. Each round runs every variant once, in order.
set -u
cd "$(dirname "$0")/../../.."
SITE=$1 TAG=$2 OUT=$3 ROUNDS=$4; shift 4
PORT=${ES_PORT:-3967}
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT.serve.log" 2>&1 &
SPID=$!
trap 'kill $SPID 2>/dev/null; wait $SPID 2>/dev/null; echo "== server $SPID stopped $(date +%T)"' EXIT
sleep 1
for r in $(seq 1 "$ROUNDS"); do
  for v in "$@"; do
    mode=${v%%|*}; q=${v#*|}
    echo "== round $r $mode [$q] $(date +%T)"
    PORT=$PORT PLAY_S=${PLAY_S:-12} QS="$q" node scripts/probes/hoops-gap/perf.mjs "$TAG" "$mode" "$OUT" 2>&1 | tail -1
  done
done
