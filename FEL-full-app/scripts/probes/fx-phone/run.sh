#!/bin/bash
# FX-PHONE (lane/fx-phone, 2026-12-05): one gate hold on a page built BEFORE the hold (`node scripts/probes/trim-3v3/build-site.mjs <site>`),
# served on :3971 (this lane's port; stopped by its own PID), then fx.mts once per "MODES|PROFILES|SEED|DRIVER|TAG|feel-json" job.
#   SITE=<site> /home/user/wt/gate-run.sh 900 bash scripts/probes/fx-phone/run.sh <outDir> 'threepoint|landscape|7|green|before|' …
# Env passed through: SECONDS (game s, default 24), SHOTS, SHOT_AT, FREEZE_AFTER, RASTER, THROTTLE.
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift; mkdir -p "$OUT"
PORT=${PORT:-3971}
SITE=${SITE:?build the page first: SITE=<dir>}
[ -f "$SITE/zone.js" ] || { echo "no $SITE/zone.js"; exit 4; }
if curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then echo "port $PORT already serving: stop it first"; exit 3; fi
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 &
SRV=$!
JOBPID=
trap 'kill $SRV 2>/dev/null; [ -n "$JOBPID" ] && kill $JOBPID 2>/dev/null' EXIT
trap 'exit 143' TERM INT
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$PORT/zone.html" && break; sleep 1; done
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }
export CHROMIUM_EXE=${CHROMIUM_EXE:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | head -1)}
for job in "$@"; do
  IFS='|' read -r modes profiles seed driver tag feel <<< "$job"
  q="?perf=off"; [ -n "${feel:-}" ] && q="?perf=off&feel=$(enc "$feel")"
  echo "== $job $(date +%T)"
  PAGE="http://127.0.0.1:$PORT/zone.html" OUT="$OUT" TAG=$tag MODES=$modes PROFILES=$profiles SEED=$seed DRIVER=$driver QUERY="$q" \
    timeout ${JOB_TIMEOUT:-850} npx tsx scripts/probes/fx-phone/fx.mts &
  JOBPID=$!; wait $JOBPID; JOBPID=
done
echo "end $(date +%T)"
