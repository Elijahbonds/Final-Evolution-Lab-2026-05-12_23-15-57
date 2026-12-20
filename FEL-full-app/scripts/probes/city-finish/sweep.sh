#!/bin/bash
# lane/city-finish (2026-12-17): city-c10's sweep on this lane's page (tag fin, ENTRY=../city-finish/entry.mjs: city-c10's entry, ?fake= friends and ?ride=) — city-cull's turning rig (look.mjs: the camera a full circle, every
# heading's worst frame, CHECK=1 against the `city` row) on this lane's esbuild page (ENTRY=../city-c9/entry.mjs, tag c9: city-c4a's
# entry plus ?ride=). Each line of $RECORD is one run's worst frame (NOT city-cull's record.jsonl: that one is the budget test's).
# FEEL is the run's feel JSON; XQ is appended to every query (&daypart=night&weather=storm&ride=board). Places: look.mjs queries.
#   PORT=3915 RECORD=<file> FEEL='{"city.lifeTime":1}' XQ='&daypart=night' /home/user/wt/gate-run.sh 900 \
#     scripts/probes/city-c9/sweep.sh <site> "at=commons,spot=com.courts" [portrait,landscape]
# OUTDIR=<dir> keeps each run's JSON (the worst frames' active meshes). SHOTDIR=<dir> (TAGP=<prefix>) keeps a JPG of each run's worst-draws frame (look.mjs SHOT).
# About 75 s a run: keep a hold to six runs. Read-only: nothing here ships.
SITE=$1; PLACES=$2; PROFS=${3:-portrait,landscape}
HERE=$(cd "$(dirname "$0")" && pwd); APP=$(cd "$HERE/../../.." && pwd); cd "$APP"
export PORT=${PORT:-3909} RECORD=${RECORD:?RECORD file} CHECK=${CHECK:-1}
FEEL=${FEEL:-'{}'}
rc=0
for p in ${PLACES//,/ }; do
  for prof in ${PROFS//,/ }; do
    echo "== $p $prof $FEEL ${XQ:-} $(date +%T)"
    shot=""; [ -n "${SHOTDIR:-}" ] && shot="$SHOTDIR/${TAGP:-run}-$(echo "$p" | tr '=.&' '---')-$prof.jpg"
    out=""; [ -n "${OUTDIR:-}" ] && out="$OUTDIR/${TAGP:-run}-$(echo "$p" | tr '=.&' '---')-$prof.json"
    SHOT="$shot" node scripts/probes/city-cull/look.mjs "$SITE" fin "$p&feel=$FEEL${XQ:-}" "$prof" "$out" "${SECS:-12}"; r=$?
    if [ $r -eq 3 ]; then echo "   (did not start: again)"; node scripts/probes/city-cull/look.mjs "$SITE" fin "$p&feel=$FEEL${XQ:-}" "$prof" "" "${SECS:-12}"; r=$?; fi
    echo "   exit $r"
    [ $r -ne 0 ] && rc=1
  done
done
exit $rc
