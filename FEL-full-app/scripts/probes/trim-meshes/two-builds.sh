#!/bin/bash
# TRIM-MESHES (lane/trim-meshes, 2026-12-02): run.sh on two prebuilt sites in ONE gate hold, one after the other (each serves on :3992 and
# stops its server by PID before the next starts).
#   /home/user/wt/gate-run.sh 1790 bash scripts/probes/trim-meshes/two-builds.sh <outA> <siteA> <jobsA> <outB> <siteB> <jobsB>
# jobs: a comma-separated list of run.sh jobs (e.g. draws:on,draws:off:{"perf.thinLodProps":0}); a feel json may not hold a comma.
set -u
cd "$(dirname "$0")/../../.."
run() { local out=$1 site=$2 jobs=$3; IFS=',' read -r -a js <<< "$jobs"; SITE=$site bash scripts/probes/trim-meshes/run.sh "$out" "${js[@]}"; }
run "$1" "$2" "$3"
[ $# -ge 6 ] && run "$4" "$5" "$6"
echo "two-builds end $(date +%T)"
