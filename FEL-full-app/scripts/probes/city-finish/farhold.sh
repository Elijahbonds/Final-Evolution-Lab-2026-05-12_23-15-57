#!/bin/bash
# lane/city-finish: farshots.mjs at several places in one gate hold (about 2.5 min a place: keep a hold to five).
#   PORT=3909 /home/user/wt/gate-run.sh 900 scripts/probes/city-finish/farhold.sh <site> <outDir> "<name>=<query>;..." [landscape] [yaws]
SITE=$1; OUT=$2; LIST=$3; PROF=${4:-landscape}; YAWS=${5:--90,0,90,180}
HERE=$(cd "$(dirname "$0")" && pwd); cd "$HERE/../../.."
F=${FEEL:-'{"city.nexus":1}'}
IFS=';' read -ra items <<< "$LIST"
for it in "${items[@]}"; do
  n=${it%%=*}; q=${it#*=}
  echo "== $n $q $PROF $(date +%T)"
  node scripts/probes/city-finish/farshots.mjs "$SITE" fin "$q&feel=$F" "$PROF" "$OUT" "$n" "$YAWS"
done
