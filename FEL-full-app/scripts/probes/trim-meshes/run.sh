#!/bin/bash
# TRIM-MESHES (lane/trim-meshes, 2026-12-02; trim-3v3's run.sh on this lane's port and meshes.mts): one gate hold: build the static
# zone page, serve it on :3992 (stopped by its own PID), then run each job given.
#   /home/user/wt/gate-run.sh 1790 bash scripts/probes/trim-meshes/run.sh <outDir> <job> [<job> ...]
# Jobs:
#   draws:<TAG>[:<feel json>]   meshes.mts (where every draw and every active mesh goes) (where every draw goes), upright and sideways, RUNS (default 1)
#   shots:<TAG>[:<feel json>]   draws.mts JOB=shots (frozen pictures at the same game moments), RUNS (default 1)
#   trace:<TAG>[:<feel json>]   the same sweep with TRACE_WORST=1 (the shadow cache's bakes and why, the body merge's counters)
#   ab:<TAG>[:<feel json>]      meshes.mts JOB=ab: at each SHOT_AT moment the same frame rendered with the mesh trims on and off,
#                               in one task with the render loop stopped, pixels compared in the page (plus an on/on control)
#   sweep:<TAG>[:<feel json>]   _perf-sweep.mts as the phone row is measured: SEED 7, RASTER 4, 6 game s, ?perf=off, upright and
#                               sideways, MODES (default threevthree)
# A feel json is passed as ?feel= (e.g. {"hoops.threeVThreeCam":0}).
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift; mkdir -p "$OUT"
PORT=${PORT:-3992}
if curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then echo "port $PORT already serving: stop it first"; exit 3; fi
# SITE=<dir>: serve a page built earlier (e.g. the before-build of an A/B) instead of building the tree as it is now
SITE=${SITE:-$OUT/site}
[ -f "$SITE/zone.js" ] || node scripts/probes/trim-3v3/build-site.mjs "$SITE" || exit 4
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/zone.html" && break; sleep 1; done
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
export CHROMIUM_EXE=${CHROMIUM_EXE:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
export PAGE="http://127.0.0.1:$PORT/zone.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 PROFILES=${PROFILES:-portrait,landscape}
for job in "$@"; do
  IFS=: read -r kind tag feel <<< "$job"
  q="?perf=off"; [ -n "${feel:-}" ] && q="?perf=off&feel=$(enc "$feel")"
  echo "== $kind $tag $(date +%T)"
  case $kind in
    draws) OUT="$OUT" TAG=$tag QUERY="$q" JOB=draws timeout 1500 npx tsx scripts/probes/trim-meshes/meshes.mts ;;
    shots) OUT="$OUT" TAG=$tag QUERY="$q" JOB=shots timeout 1500 npx tsx scripts/probes/trim-meshes/meshes.mts ;;
    ab) OUT="$OUT" TAG=$tag QUERY="$q" JOB=ab timeout 1500 npx tsx scripts/probes/trim-meshes/meshes.mts ;;
    sweep) OUT="$OUT/sweep" TAG=$tag QUERY="$q" MODES=${MODES:-threevthree} timeout 1500 npx tsx scripts/probes/_perf-sweep.mts ;;
    trace) OUT="$OUT/sweep" TAG=$tag QUERY="$q" MODES=${MODES:-threevthree} TRACE_WORST=1 timeout 1500 npx tsx scripts/probes/_perf-sweep.mts ;;
  esac
done
echo "end $(date +%T)"
