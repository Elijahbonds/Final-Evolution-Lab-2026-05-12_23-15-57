#!/bin/bash
# MODELS-AUDIT: one gate hold, several rig jobs in sequence, none started past the hold's deadline (850 s from now).
#   /home/user/wt/gate-run.sh 880 scripts/probes/models-audit/hold.sh <outDir> "JOB=sheet PART=2" "JOB=phone ONLY=a,b" ...
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift
export DEADLINE=$(( ($(date +%s) + ${HOLD_SEC:-820}) * 1000 ))
for a in "$@"; do
  echo "== $a $(date +%T)"
  # shellcheck disable=SC2086
  env OUT="$OUT" $a npx tsx scripts/probes/models-audit/gallery-rig.mts
done
echo "== hold done $(date +%T)"
