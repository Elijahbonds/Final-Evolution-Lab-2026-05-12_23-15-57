#!/bin/bash
# MODELS-P: the phone rows of the hoops modes, a knob on and off, on the rows' own method (the art-pipeline run.sh's shape on this lane's
# port :3963): _perf-sweep.mts on the static zone page (scripts/probes/coast-islands/zone-entry.ts), SEED 7, RASTER 4, 6 game s, ?perf=off,
# upright and sideways. One gate hold; the page is built inside it (the hold owns both cpu slots), the server stopped by its own PID.
#   /home/user/wt/gate-run.sh 890 bash scripts/probes/models-p/rows.sh <outDir> <TAG>[:<feel json>] [...]
# env PAR (sweeps at once, default 1), MODES (default onevone), PROFILES (default portrait,landscape), HOLD_SEC (default 840: start no new sweep past it).
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift; mkdir -p "$OUT"
PORT=${PORT:-3963}
END=$(( $(date +%s) + ${HOLD_SEC:-840} ))
if curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then echo "port $PORT already serving: stop it first"; exit 3; fi
SITE=${SITE:-$OUT/site}
[ -f "$SITE/zone.js" ] || node scripts/probes/trim-3v3/build-site.mjs "$SITE" || exit 4
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 &
SRV=$!
JOBPID=
trap 'kill $SRV 2>/dev/null; [ -n "$JOBPID" ] && kill $JOBPID 2>/dev/null; for p in ${PIDS[@]:-}; do kill $p 2>/dev/null; done' EXIT
trap 'exit 143' TERM INT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/zone.html" && break; sleep 1; done
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
export CHROMIUM_EXE=${CHROMIUM_EXE:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
export PAGE="http://127.0.0.1:$PORT/zone.html" SEED=7 RASTER=4 SECONDS=6 THROTTLE=4
ITEMS=(); TAGS=()
for job in "$@"; do
  tag=${job%%:*}; feel=; [ "$tag" != "$job" ] && feel=${job#*:}
  q="?perf=off"; [ -n "$feel" ] && q="?perf=off&feel=$(enc "$feel")"
  if [ "${tag#shots}" != "$tag" ]; then   # shots<-name>: the frozen mid-court and close-up frames (./shots.mts), SHOT_PROFILES (default desktop)
    left=$(( END - $(date +%s) )); [ $left -lt 90 ] && { echo "SKIPPED (hold ending): $tag"; continue; }
    echo "== $tag $(date +%T) (${left}s left)"
    OUT="$OUT/shots" TAG=$tag QUERY="$q" MODES=${SHOT_MODES:-dunk} PROFILES=${SHOT_PROFILES:-desktop} JOB=shots THROTTLE=1 SHOT_AT=${SHOT_AT:-3} timeout $left npx tsx scripts/probes/models-p/shots.mts > "$OUT/log-$tag.txt" 2>&1 &
    JOBPID=$!; wait $JOBPID; JOBPID=
    tail -3 "$OUT/log-$tag.txt"; continue
  fi
  TAGS+=("$tag|$q")
done
# mode by mode, every tag of a mode and orientation next to each other (a hold that runs out leaves whole pairs, not half of every pair)
for mode in ${MODES:-onevone}; do for prof in ${PROFILES:-portrait landscape}; do for tq in "${TAGS[@]}"; do ITEMS+=("$tq|$mode|$prof"); done; done; done
# the sweeps, PAR at a time (default 1). Draw, mesh and texture counts do not depend on frame time (?perf=off, the virtual clock,
# SEED 7), so two at once inside the hold measure the same rows; frame times from a PAR 2 hold are not comparable and not reported.
PIDS=()
for it in "${ITEMS[@]}"; do
  IFS='|' read -r tag q mode prof <<< "$it"
  while [ "$(jobs -rp | grep -vx "$SRV" | wc -l)" -ge "${PAR:-1}" ]; do sleep 2; done
  left=$(( END - $(date +%s) )); [ $left -lt 60 ] && { echo "SKIPPED (hold ending): $tag $mode $prof"; continue; }
  echo "== $tag $mode $prof $(date +%T) (${left}s left)"
  ( OUT="$OUT/sweep" TAG=$tag QUERY="$q" MODES=$mode PROFILES=$prof timeout $left npx tsx ${SWEEP:-scripts/probes/_perf-sweep.mts} > "$OUT/log-$tag-$mode-$prof.txt" 2>&1
    echo "-- $tag $mode $prof: $(grep -E "draws" "$OUT/log-$tag-$mode-$prof.txt" | head -1)" ) &
  PIDS+=($!)
done
for p in "${PIDS[@]}"; do wait $p; done
echo "end $(date +%T)"
