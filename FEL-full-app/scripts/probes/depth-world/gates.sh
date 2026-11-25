#!/bin/bash
# lane/depth-world: the three gates in one hold of the shared lock (the depth brief: tsc, the CI suite, vitest, one hold at a time).
#   /home/user/wt/gate-run.sh 1790 scripts/probes/depth-world/gates.sh <logDir>
cd "$(dirname "$0")/../../.."
L=$1; mkdir -p "$L"
avail=$(free -g | awk '/^Mem:/{print $7}'); echo "available ${avail} GB at $(date +%T)"
echo "== tsc $(date +%T)"; npx tsc --noEmit > "$L/tsc.log" 2>&1; echo "tsc exit $? ($(wc -l < "$L/tsc.log") lines)"
echo "== ci-suite $(date +%T)"; npx tsx scripts/ci-suite.ts > "$L/ci.log" 2>&1; echo "ci exit $?"; tail -5 "$L/ci.log"
echo "== vitest $(date +%T)"; env -u DATABASE_URL -u DIRECT_URL npx vitest run --minWorkers=1 --maxWorkers=2 > "$L/vitest.log" 2>&1; echo "vitest exit $?"; grep -E "Test Files|Tests " "$L/vitest.log" | tail -2
echo "== done $(date +%T)"
