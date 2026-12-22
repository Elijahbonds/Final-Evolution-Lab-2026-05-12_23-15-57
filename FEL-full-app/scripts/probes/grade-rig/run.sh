#!/bin/bash
# grade-rig: one gate hold. The static server on :3939 (gameplay-clean's serve.mjs, the site as `localhost`), then each run in turn
# (drive.mjs), until BUDGET_S is spent; the server is stopped by its own PID (never left running past the hold).
#   /home/user/wt/gate-run.sh 900 scripts/probes/grade-rig/run.sh <siteDir> <outDir> "<key> <bot> <seed> [FEEL] [extra env]" ...
#   e.g. "threepoint good 7 perf.gradeThreePoint:1"   "threepoint none 7 perf.grade:0 STOP_AT=1900"
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd)
SITE=$1; OUT=$2; shift 2
mkdir -p "$OUT"
export PORT=${PORT:-3939}   # grade-b: a lane serves on its own port (PORT=3991); drive.mjs reads the same PORT
node "$APP/scripts/probes/gameplay-clean/serve.mjs" "$PORT" localhost="$SITE" > "$OUT/serve.log" 2>&1 &
SP=$!
trap 'kill $SP 2>/dev/null' EXIT
sleep 1
t0=$(date +%s); BUDGET=${BUDGET_S:-840}
# PAR runs at once (default 1): the hold has the whole machine (4 cores); each run is its own browser on its own virtual clock, so two
# side by side play the same frames they would alone (only the wall time is shared)
PAR=${PAR:-1}; kids=()
for spec in "$@"; do
  set -- $spec
  key=$1; bot=$2; seed=$3; feel=${4:-}; [ "$feel" = "-" ] && feel=; shift 3; [ $# -gt 0 ] && shift
  while [ ${#kids[@]} -ge $PAR ]; do wait -n 2>/dev/null; alive=(); for k in "${kids[@]}"; do kill -0 $k 2>/dev/null && alive+=($k); done; kids=("${alive[@]}"); done
  left=$(( BUDGET - ($(date +%s) - t0) ))
  [ $left -lt 60 ] && { echo "budget: stop before $spec"; break; }
  echo "== $spec (wall left $left s)"
  env SEED=$seed FEEL="$feel" WALL_S=$((left - 40)) "$@" node "$HERE/drive.mjs" "$key" "$bot" "$OUT" 2>&1 &
  kids+=($!)
done
for k in "${kids[@]}"; do wait $k 2>/dev/null; done   # the runs only: a bare `wait` also waited on the server and held the gate to its timeout
echo HOLD-DONE
