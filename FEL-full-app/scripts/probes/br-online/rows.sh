#!/bin/bash
# lane/br-online: the phone row of the battle royale, offline and in an online match (perf-link.ts), supers fired. Port 3983, inside a gate hold.
#   build (outside the hold):  /home/user/wt/cpu-run.sh 300 env ENTRY=../br-online/perf-entry.mjs node scripts/probes/hoops-gap/build.mjs <site> perf
#   /home/user/wt/gate-run.sh 890 bash scripts/probes/br-online/rows.sh <site> <out> "<tag> <seed> <query|->" ...      two at a time
cd "$(dirname "$0")/../../.."
SITE=$1 OUT=$2; shift 2; mkdir -p "$OUT"; export CHROMIUM_EXE=${CHROMIUM_EXE:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
node scripts/probes/hoops-gap/serve.mjs "$SITE" 3983 > /dev/null 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT; sleep 1
one() {
  local tag=$1 seed=$2 q=$3; [ "$q" = - ] && q=
  PAGE=http://127.0.0.1:3983/perf.html QUERY="?perf=off&seed=$seed$q" MODES=adventure_br PROFILES=${PROFILES:-portrait,landscape} SECONDS=${SECS:-20} OUT=$OUT TAG=$tag SEED=$seed RASTER=4 \
    IDLE_REAL_MS=1000 PAD=supers STAGE_SUPERS=1 SHOT=1 CHECK=1 WHY=1 PLAY_CAP_S=${PLAY_CAP_S:-240} timeout ${SWEEP_TIMEOUT:-800} npx tsx scripts/probes/_perf-sweep.mts > "$OUT/$tag.log" 2>&1
  echo "== $tag rc $? $(date +%T)"; grep -vE "^\s*\[" "$OUT/$tag.log" | tail -${LINES_N:-14}
}
# shellcheck disable=SC2086  (each argument is three words)
while [ $# -gt 0 ]; do one $1 & a=$!; b=; if [ $# -gt 1 ]; then one $2 & b=$!; shift; fi; shift; wait $a $b; done
