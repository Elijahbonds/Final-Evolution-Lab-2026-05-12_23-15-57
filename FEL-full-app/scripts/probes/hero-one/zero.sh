#!/bin/bash
# hero-one at 0 against the commit it was cut from: one frozen 1v1 frame each, their files asked for and their pixels, and the base
# against itself (the noise). Then the phone row's sweep, knob 0 and 1.
#   POSE=<a pose-portrait.json>: every run holds that one moment (without it each freezes its own, and the noise hides a small change)
#   BASE_SITE=<site of the base commit> SITE=<this tree's site> gate-run.sh 890 bash scripts/probes/hero-one/zero.sh <outDir>
set -u
cd "$(dirname "$0")/../../.."; OUT=$1; mkdir -p "$OUT"; PIDS=(); trap 'for p in "${PIDS[@]:-}"; do kill $p 2>/dev/null; done' EXIT; trap 'exit 143' TERM INT
serve() { node scripts/probes/hoops-gap/serve.mjs "$1" 3989 > "$OUT/serve.log" 2>&1 & SRV=$!; PIDS+=($SRV); for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:3989/zone.html" && break; sleep 1; done; }
curl -s -o /dev/null http://127.0.0.1:3989/ && { echo 'port 3989 already serving'; exit 3; }
one() { serve "$2"; mkdir -p "$OUT/$1"; [ -n "${POSE:-}" ] && cp "$POSE" "$OUT/$1/pose-portrait.json"; TODAY=$3 PAGE="http://127.0.0.1:3989/zone.html" SIDES=today ONLY=play,waist REQ=1 PROFILE=portrait OUT="$OUT/$1" npx tsx scripts/probes/hero-one/shots.mts > "$OUT/log-$1.txt" 2>&1; kill $SRV; wait $SRV 2>/dev/null; }
if [ -n "${BASE_SITE:-}" ]; then
  one base "$BASE_SITE" ''; one zero "$SITE" ''; one base2 "$BASE_SITE" ''
  npx tsx scripts/probes/hero-one/same.mts "$OUT/base" "$OUT/zero" "$OUT/base2" | tee "$OUT/same.txt"
fi
if [ -z "${NO_SWEEP:-}" ]; then PORT=3989 SITE="$SITE" MODES=onevone bash scripts/probes/phase1-close/run.sh "$OUT" 'sweep:off' 'sweep:on:{"art.heroOne":1}'; fi
