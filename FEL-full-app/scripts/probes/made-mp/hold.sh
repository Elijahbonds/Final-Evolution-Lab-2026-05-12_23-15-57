#!/bin/bash
# lane/made-mp: one gate hold — (1) the rig page on :3939 and this worktree's netd on :3940 (under the probe-only `ws` stand-in): the
# two-tab loopback and the made page on a phone, then both stopped BY PID; (2) the city row re-measured with the knobs at 1
# (city-c10's sweep and its exact switches, so its before / after compare; look.mjs serves on :3939), the city page built into <outDir>/../site-c10 first.
#   /home/user/wt/gate-run.sh 900 bash scripts/probes/made-mp/hold.sh <siteDir> <outDir>
set -u
APP=$(cd "$(dirname "$0")/../../.." && pwd)
SITE=$1; OUT=$2
mkdir -p "$OUT"
( cd "$APP" && ENTRY=../made-mp/entry.tsx node scripts/probes/hoops-gap/build.mjs "$SITE" made | tail -1 )
SHIM="$APP/scripts/probes/hoops-online/ws-shim-register.mjs"
node "$APP/scripts/probes/hoops-gap/serve.mjs" "$SITE" 3939 > "$OUT/serve.log" 2>&1 & SERVE=$!
( cd "$APP/server/netd" && PORT=3940 PARTY_TICKET_SECRET=rig-secret exec node --import "$SHIM" --import tsx src/index.ts ) > "$OUT/netd.log" 2>&1 & NETD=$!
trap 'kill $SERVE $NETD 2>/dev/null; wait $SERVE $NETD 2>/dev/null' EXIT
for i in $(seq 1 40); do curl -sf http://127.0.0.1:3940/healthz >/dev/null && curl -sf http://127.0.0.1:3939/made.html >/dev/null && break; sleep 0.5; done
curl -s http://127.0.0.1:3940/healthz > "$OUT/healthz.json"
cd "$APP"
echo "== loopback $(date +%T)"; SITE=http://127.0.0.1:3939 NETD=ws://127.0.0.1:3940 OUT="$OUT" timeout 300 npx tsx scripts/probes/made-mp/loopback.mts > "$OUT/loopback.log" 2>&1; echo "   exit $?"
echo "== phone $(date +%T)"; SITE=http://127.0.0.1:3939 OUT="$OUT" timeout 150 npx tsx scripts/probes/made-mp/phone.mts > "$OUT/phone.log" 2>&1; echo "   exit $?"
kill $SERVE $NETD 2>/dev/null; wait $SERVE $NETD 2>/dev/null; trap - EXIT
[ -n "${NO_CITY:-}" ] && exit 0
echo "== city build $(date +%T)"; C10="$(dirname "$OUT")/site-c10"
ENTRY=../city-c10/entry.mjs node scripts/probes/hoops-gap/build.mjs "$C10" c10 | tail -1
echo "== city sweep $(date +%T)"
PORT=3939 RECORD="$OUT/city-record.jsonl" OUTDIR="$OUT" SHOTDIR="$OUT" TAGP=phone-city-after \
  FEEL='{"city.nexus":1,"city.stormside":1,"city.lifeTime":1,"city.weather":3,"city.vehicles":1,"city.lifeSpots":1,"city.presence":1,"made.partyRow":1,"made.testPad":1}' \
  XQ='&daypart=evening&ride=board&fake=3' \
  bash scripts/probes/city-c10/sweep.sh "$C10" "at=commons" portrait,landscape
echo "== done $(date +%T)"
