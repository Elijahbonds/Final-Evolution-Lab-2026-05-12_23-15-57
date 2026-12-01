#!/bin/bash
# DEPTH-LIGHT (lane L, 2026-11-25): one production gate hold — the build, the walks, the build deleted (as ../depth-audit/run-hold.sh,
# on this lane's port, folder and throwaway database). Each walk is ./light-walk.mts with its own arguments (a tag, a tier, the routes
# and the `--q=` of `?look.<knob>=` values). Run it THROUGH the gate, ≤ 30 minutes:
#   /home/user/wt/gate-run.sh 1790 scripts/probes/depth-light/hold.sh <outDir> "<walk args>" ["<walk args>" ...]
#   e.g. hold.sh /tmp/x "--tier=portrait --only=onevone --tag=p1-before-1" "--tier=portrait --only=onevone --tag=p1-after-1 --q=look.phoneFeetPool=0.6"
# Needs free -g >= 10 GB available before it builds (checked once both cpu-run slots are held). The server each walk starts stops when that walk ends.
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift
mkdir -p "$OUT"
export ES_PG_DIR=${ES_PG_DIR:-/var/lib/postgresql/depth-light-pg} ES_PG_PORT=${ES_PG_PORT:-55567} ES_PORT=${ES_PORT:-3967} ES_DIST=${ES_DIST:-.next-depth-light}
export ES_OUT=${ES_OUT:-$OUT/es-state} FEEL_PANEL_ENABLED=1
cleanup() { rm -rf "$ES_DIST"; git checkout -- tsconfig.json 2>/dev/null; npx tsx scripts/every-screen/rig.mts db-down >/dev/null 2>&1; echo "== build deleted $(date +%T)"; }
trap cleanup EXIT
# THE BUILD HOLDS BOTH cpu-run SLOTS (coordinator, 2026-12-01, the rule for every lane's production build). Three of this lane's builds
# were OOM-killed (2026-11-25 twice, 2026-12-01): each passed the memory check above, then tsc/vitest jobs started through cpu-run beside
# it (4.3 GB each) and the kernel killed `next build`. So: queue on cpu-run's turnstile like any job, take slot 1 and slot 2, build, and
# give both back before the walks. The build itself never inherits the lock descriptors.
D=/home/user/wt
echo "== waiting for both cpu-run slots $(date +%T)"
exec 7>"$D/cpu-turnstile.lock"; flock 7
exec 8>"$D/cpu-slot-1.lock"; flock 8
exec 9>"$D/cpu-slot-2.lock"; flock 9
exec 7>&-
# with both slots held no cpu-run job can start; wait (≤ 5 min) for the ones that held them to hand back their memory
for i in $(seq 1 30); do avail=$(free -g | awk '/^Mem:/{print $7}'); [ "${avail:-0}" -ge 10 ] && break; sleep 10; done
if [ "${avail:-0}" -lt 10 ]; then exec 8>&- 9>&-; echo "only ${avail} GB available with both slots held: not building"; exit 3; fi
echo "== build $(date +%T) (both slots held; ${avail} GB available)"
env -u DATABASE_URL -u DIRECT_URL npx tsx scripts/every-screen/rig.mts build > "$OUT/build-$(date +%H%M).log" 2>&1 8>&- 9>&- || { exec 8>&- 9>&-; echo "build failed"; tail -30 "$OUT"/build-*.log; exit 1; }
exec 8>&- 9>&-
git checkout -- tsconfig.json 2>/dev/null
echo "== built $(date +%T) (slots released)"
for a in "$@"; do
  echo "== walk $a $(date +%T)"
  # shellcheck disable=SC2086   (word-split on spaces only: a --q= value's '&' stays literal)
  env -u DATABASE_URL -u DIRECT_URL npx tsx scripts/probes/depth-light/light-walk.mts "$OUT/shots" $a
done
