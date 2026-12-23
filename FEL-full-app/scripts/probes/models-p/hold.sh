#!/bin/bash
# MODELS-P: one gate hold, several rig jobs in sequence, none started past the hold's deadline (HOLD_SEC, default 820 s from now).
#   /home/user/wt/gate-run.sh 880 scripts/probes/models-p/hold.sh <outDir> "JOB=f11 TAG=before" "JOB=phone ONLY=a,b FEEL={...}" ...
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift
export DEADLINE=$(( ($(date +%s) + ${HOLD_SEC:-820}) * 1000 ))
for a in "$@"; do
  echo "== $a $(date +%T)"
  [ "$(date +%s)000" -ge "$DEADLINE" ] && { echo "SKIPPED (deadline): $a"; continue; }
  # shellcheck disable=SC2086
  env OUT="$OUT" $a timeout 800 npx tsx scripts/probes/models-p/rig.mts
done
echo "== hold done $(date +%T)"
