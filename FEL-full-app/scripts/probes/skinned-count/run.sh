#!/bin/bash
# lane/skinned-count (owner 2026-12-03, "Fix the counter to count people"): one hold of the shared gate lock = the esbuild static
# page (re)built with both cpu slots held, served on this lane's port (:3996), the phone sweep run, the server stopped by its PID.
# The sweep is scripts/probes/_perf-sweep.mts as the mobileBudget.json rows are measured (390 x 844 upright and 844 x 390 sideways,
# DPR 3, the mobile tier, 4x CPU, SwiftShader, ?perf=off, SEED 7, RASTER 4, 6 game seconds); each row's `bodies` is the people count
# (lib/babylon/core/skinnedBodies.ts) and `skeletonBodies` the old counter's reading on the same frame.
#   SC=<scratch>; cd FEL-full-app; /home/user/wt/gate-run.sh 1790 bash scripts/probes/skinned-count/run.sh $SC/site $SC/out <TAG> <mode,mode,...>
# BUILD=0 skips the bundle (the page in <site> is current). PROFILES (default portrait,landscape). JOB=census runs census.mts.
set -u
SITE=$1; OUT=$2; TAG=$3; MODES=$4
cd "$(dirname "$0")/../../.."
PORT=${PORT:-3996}
if curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then echo "port $PORT already serving: stop it first"; exit 3; fi
mkdir -p "$SITE" "$OUT"
T0=$(date +%s); echo "hold at $(date +%T)"
SRV=
cleanup() { [ -n "$SRV" ] && kill "$SRV" 2>/dev/null; echo "released at $(date +%T) after $(( $(date +%s) - T0 )) s"; }
trap cleanup EXIT; trap 'exit 143' TERM INT
if [ "${BUILD:-1}" != 0 ] || [ ! -f "$SITE/sc.js" ]; then
  ( exec 7>/home/user/wt/cpu-turnstile.lock; flock 7
    exec 8>/home/user/wt/cpu-slot-1.lock; flock 8; exec 9>/home/user/wt/cpu-slot-2.lock; flock 9; exec 7>&-
    ENTRY=../physics-arena/entry.mjs node scripts/probes/hoops-gap/build.mjs "$SITE" sc 7>&- 8>&- 9>&- ) || exit 4
fi
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 & SRV=$!
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/sc.html" && break; sleep 1; done
export CHROMIUM_EXE=${CHROMIUM_EXE:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}
# JOB=census: who the bodies are (census.mts), instead of the sweep
if [ "${JOB:-sweep}" = census ]; then
  PAGE="http://127.0.0.1:$PORT/sc.html" OUT="$OUT" MODES="$MODES" timeout 1200 npx tsx scripts/probes/skinned-count/census.mts
  echo "census exit $?"
else
  PAGE="http://127.0.0.1:$PORT/sc.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape} OUT="$OUT" \
    TAG="$TAG" QUERY="?perf=off" MODES="$MODES" npx tsx scripts/probes/_perf-sweep.mts
  echo "sweep exit $?"
fi
