#!/bin/bash
# lane/city-cull (2026-12-16): the frames facing Venice, at each place asked, both ways up — look.mjs turning the camera a full circle
# on the phone rig (city-c4a's esbuild page: node scripts/probes/hoops-gap/build.mjs <site> ca with ENTRY=../city-c4a/entry.mjs),
# CHECK=1 against the `city` row, every run's worst frame appended to $RECORD (default: this folder's record.jsonl, the record
# scripts/city-budget-tests.ts reads). FEEL is the run's feel JSON, e.g.
#   FEEL='{"city.veniceCull":1,"city.arts":1,"city.artsRooms":1,"city.nexus":1}'   every switch on (the record's "all on" rows)
#   FEEL='{"city.veniceCull":0}'                                                 the CONTROL: the whole of Venice (must read over)
# Places are look.mjs queries without the feel, comma-separated: at=soundcheck,spot=sr.studio,spot=nx.campus
# Run under the shared gate (look.mjs serves <site> on $PORT itself and stops the server by its PID); keep a hold under 900 s
# (about 75 s a run on the cloud box: six runs a hold):
#   PORT=3909 /home/user/wt/gate-run.sh 900 scripts/probes/city-cull/sweep.sh <site> "<places>" [portrait,landscape]
SITE=$1; PLACES=$2; PROFS=${3:-portrait,landscape}
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); cd "$APP"
export PORT=${PORT:-3909} RECORD=${RECORD:-$HERE/record.jsonl} CHECK=${CHECK:-1}
FEEL=${FEEL:-'{"city.veniceCull":1}'}
rc=0
for p in ${PLACES//,/ }; do
  for prof in ${PROFS//,/ }; do
    echo "== $p $prof $FEEL $(date +%T)"
    node scripts/probes/city-cull/look.mjs "$SITE" ca "$p&feel=$FEEL" "$prof" "" "${SECS:-12}"; r=$?
    # the page now and then stays paused at load (exit 3, nothing recorded): once more
    if [ $r -eq 3 ]; then echo "   (did not start: again)"; node scripts/probes/city-cull/look.mjs "$SITE" ca "$p&feel=$FEEL" "$prof" "" "${SECS:-12}"; r=$?; fi
    [ $r -ne 0 ] && rc=1
  done
done
exit $rc
