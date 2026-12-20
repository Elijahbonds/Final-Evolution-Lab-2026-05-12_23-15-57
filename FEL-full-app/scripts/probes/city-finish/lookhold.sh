#!/bin/bash
# lane/city-finish: daylook.mjs at each place, in each weather, in one gate hold (one page load per place and weather).
#   PORT=3909 /home/user/wt/gate-run.sh 900 scripts/probes/city-finish/lookhold.sh <site> <outDir> "<name>=<query>;..." "clear,rain" [hours] [portrait]
SITE=$1; OUT=$2; LIST=$3; WEATHERS=${4:-clear,rain}; HOURS=${5:-6,13,20,23}; PROF=${6:-portrait}
HERE=$(cd "$(dirname "$0")" && pwd); cd "$HERE/../../.."
F=${FEEL:-'{"city.lifeTime":1,"city.nexus":1}'}
IFS=';' read -ra items <<< "$LIST"
for it in "${items[@]}"; do
  n=${it%%=*}; q=${it#*=}
  for w in ${WEATHERS//,/ }; do
    echo "== $n $q $w $PROF $(date +%T)"
    node scripts/probes/city-finish/daylook.mjs "$SITE" fin "$q&feel=$F${XQ:-}" "$PROF" "$OUT" "$n" "$w" "$HOURS" ${YAW:-}
  done
done
