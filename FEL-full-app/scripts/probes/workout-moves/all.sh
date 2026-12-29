#!/bin/bash
# The whole library read, both kit bodies, four parts (about 90 s a part on a free core), then the ranked faults.
#   scripts/probes/workout-moves/all.sh <out folder> <tag>        run from FEL-full-app
set -e; O=$1; T=$2; H=scripts/probes/workout-moves; mkdir -p "$O"
[ -f "$O/usage.json" ] || npx tsx scripts/probes/library-audit/usage.ts "$O/usage.json"
for i in 1 2 3 4; do npx tsx scripts/probes/library-audit/form-read.ts "$O/$T-$i.json" $i/4 2>&1 | grep -v BJS; done
python3 $H/merge.py "$O/$T"; python3 $H/rank.py "$T" 22 "$O"
