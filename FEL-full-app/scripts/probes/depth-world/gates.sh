#!/bin/bash
# lane/depth-world: the gates, each hold of the shared lock no longer than its timeout (the depth brief: one hold at a time).
#   /home/user/wt/gate-run.sh 1790 scripts/probes/depth-world/gates.sh <logDir> tsc,ci     (~12 min on the shared box)
#   /home/user/wt/gate-run.sh 1790 scripts/probes/depth-world/gates.sh <logDir> vitest     (~20-25 min: a hold of its own)
cd "$(dirname "$0")/../../.."
L=$1; W=${2:-tsc,ci,vitest}; mkdir -p "$L"
avail=$(free -g | awk '/^Mem:/{print $7}'); echo "available ${avail} GB at $(date +%T)"
case ",$W," in *,tsc,*) echo "== tsc $(date +%T)"; npx tsc --noEmit > "$L/tsc.log" 2>&1; echo "tsc exit $? ($(wc -l < "$L/tsc.log") lines)";; esac
case ",$W," in *,ci,*) echo "== ci-suite $(date +%T)"; npx tsx scripts/ci-suite.ts > "$L/ci.log" 2>&1; echo "ci exit $?"; grep -E "passed:|failed:|skipped:" "$L/ci.log" | tail -3;; esac
case ",$W," in *,vitest,*) echo "== vitest $(date +%T)"; env -u DATABASE_URL -u DIRECT_URL npx vitest run --minWorkers=1 --maxWorkers=2 > "$L/vitest.log" 2>&1; echo "vitest exit $?"; grep -E "Test Files|Tests " "$L/vitest.log" | tail -2;; esac
echo "== done $(date +%T)"
