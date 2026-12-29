#!/bin/bash
# MODELS-K (lane/models-k, 2026-12-22; models pass phases 8-9): the Kaelor line's before/after sheets and phone costs, through the audit's
# gallery rig (scripts/probes/models-audit/gallery-rig.mts, its SET and FEEL inputs), on this lane's port (3969), one gate hold per call:
#   /home/user/wt/gate-run.sh 900 bash scripts/probes/models-k/gallery.sh <outDir> sheet|phone garden|road|dragon [side ...]
# Sides (each its own folder <outDir>/<side>/: shots, sheets, results JSON):
#   before   the knobs as shipped ({}; the road set: art.creatureBodyV1 1, the road body as phase 2 draws it)
#   after    + art.kaelorLine 1
#   all      lane C's four creature knobs and art.kaelorLine on (the body baked, with its face)
# Sets: garden = kgarden:<shape>:<finish> (3 species x 4 finishes), road = kroad:<shape>:<finish>, dragon = the loader's subjects (phase 9).
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; JOB=${2:-sheet}; SETN=${3:-garden}; shift 3 || true
SIDES=${*:-before after}
C='"art.creatureBodyV1":1,"art.creatureGait":1,"art.foeBodiesV1":1,"art.growthReads":1'
set_for() { local kind=$1 s='' ; for sh in quad strider round; do for f in ember sand tide court; do s="$s;$kind-$sh-$f=$kind:$sh:$f"; done; done; echo "${s#;}"; }
case $SETN in
  garden) SET=$(set_for kgarden); BASE='' ;;
  road) SET=$(set_for kroad); BASE='"art.creatureBodyV1":1' ;;
  dragon) SET=${DSET:?DSET=id=subject;...}; BASE='' ;;
esac
[ "$JOB" = phone ] && [ -n "${PSET:-}" ] && SET=$PSET
END=$(( $(date +%s) + ${HOLD_S:-840} ))
n=0; for _ in $SIDES; do n=$((n+1)); done
i=0
for side in $SIDES; do
  case $side in
    before) feelv="{${BASE}}" ;;
    after) feelv="{${BASE}${BASE:+,}\"art.kaelorLine\":1}" ;;
    all) feelv="{$C,\"art.kaelorLine\":1}" ;;
    *) feelv=${side#*=}; side=${side%%=*} ;;
  esac
  now=$(date +%s); left=$(( n - i )); share=$(( (END - now) / left )); i=$((i+1))
  echo "== $JOB $SETN $side $feelv $(date +%T) (${share}s)"
  PORT=${PORT:-3969} JOB=$JOB OUT="$OUT/$side" SET="$SET" FEEL="$feelv" TAG=$side DEADLINE=$(( ( $(date +%s) + share - 40 ) * 1000 )) \
    timeout $(( share > 60 ? share : 60 )) npx tsx scripts/probes/models-audit/gallery-rig.mts
done
echo "end $(date +%T)"
