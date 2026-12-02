#!/bin/bash
# OWNER-CALLS (2026-12-01): one production build and the smoke walk, inside ONE gate-run hold.
#   /home/user/wt/gate-run.sh 1780 bash scripts/probes/owner-calls/build-smoke.sh <outDir>
# The build takes BOTH cpu-run slots for its duration only (coordinator 2026-12-01: builds were OOM-killed when tsc / vitest started
# mid-build), then releases them before the walk. The build folder, the throwaway database and its data dir are removed at the end.
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; mkdir -p "$OUT"
export ES_PORT=3983 ES_DIST=.next-owner-calls ES_PG_PORT=55593 ES_PG_DIR=/var/lib/postgresql/owner-calls-pg ES_OUT=$OUT/es-state
D=/home/user/wt
cleanup() {
  [ -d "$ES_PG_DIR" ] && runuser -u postgres -- /usr/lib/postgresql/16/bin/pg_ctl -D "$ES_PG_DIR" -m fast -w stop >/dev/null 2>&1
  rm -rf "$ES_PG_DIR" "$ES_DIST"
}
trap cleanup EXIT
avail=$(free -g | awk '/^Mem:/{print $7}')
echo "== free available ${avail} GB; disk $(df -h . | awk 'NR==2{print $4}') free"
[ "$avail" -lt 10 ] && { echo "less than 10 GB available: not building"; exit 3; }
echo "== taking both cpu slots $(date +%T)"
exec 7>"$D/cpu-turnstile.lock"; flock 7
exec 8>"$D/cpu-slot-1.lock"; flock 8
exec 9>"$D/cpu-slot-2.lock"; flock 9
exec 7>&-
echo "== build $(date +%T)"
env -u DATABASE_URL -u DIRECT_URL npx tsx scripts/every-screen/rig.mts build 7>&- 8>&- 9>&- > "$OUT/build.log" 2>&1
rc=$?
exec 8>&- 9>&-
echo "== build exit $rc $(date +%T); slots released"
tail -25 "$OUT/build.log"
[ $rc -ne 0 ] && exit $rc
du -sh "$ES_DIST"
echo "== smoke $(date +%T)"
env -u DATABASE_URL -u DIRECT_URL npx tsx scripts/probes/owner-calls/smoke.mts "$OUT"
echo "== done $(date +%T)"
