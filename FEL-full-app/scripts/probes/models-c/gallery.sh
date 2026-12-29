#!/bin/bash
# MODELS-C (lane/models-c, 2026-12-21): the before/after sheets and phone costs of the creatures this lane changed, through the audit's own
# gallery rig (scripts/probes/models-audit/gallery-rig.mts, its SET and FEEL inputs), on this lane's port, one gate hold per call:
#   /home/user/wt/gate-run.sh 900 bash scripts/probes/models-c/gallery.sh <outDir> sheet|phone      (SIDES=after: that side alone)
# "before" = every knob as shipped ({}), "after" = the four creature knobs on. The road subjects are the partner as the road draws it
# (knob 0: the capsule; knob 1: the garden body baked), the mon subjects the story foes at their defs' sizes, the garden subjects the
# Sanctuary's bodies. Each side writes <outDir>/<side>/ (shots, sheets, results JSON).
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; JOB=${2:-sheet}
ON='{"art.creatureBodyV1":1,"art.creatureGait":1,"art.foeBodiesV1":1,"art.growthReads":1}'
SHEET='road-pup-s0=road:cinderpup:0;road-pup-s2=road:cinderpup:2;road-raptor-s1=road:strideraptor:1;road-sprout-s2=road:gardenite:2;road-pup-s1-scarf=road:cinderpup:1:scarf;foe-skitter=mon:skitter:0.45:1.2;foe-caster=mon:caster:0.5:1.8;foe-flyer=mon:flyer:0.6:1.0;foe-swarm=mon:swarm:0.35:0.9;foe-brute=mon:brute:0.9:2.6;foe-glint=mon:flyer:0.5:0.8:light;foe-stonebanner=mon:brute:1.1:3.1;foe-stillwarden=mon:boss:1.6:4.2;garden-quad-s0=garden:quad:0;garden-quad-s2-war=garden:quad:2:war;garden-strider-s2-swift=garden:strider:2:swift;garden-round-s2-sage=garden:round:2:sage;garden-round-s1=garden:round:1'
PHONE='road-pup-s2=road:cinderpup:2;road-sprout-s0=road:gardenite:0;foe-brute=mon:brute:0.9:2.6;foe-stonebanner=mon:brute:1.1:3.1;foe-stillwarden=mon:boss:1.6:4.2;garden-quad-s2-war=garden:quad:2:war;garden-round-s0=garden:round:0'
SET=$SHEET; [ "$JOB" = phone ] && SET=$PHONE
END=$(( $(date +%s) + ${HOLD_S:-840} ))
for side in ${SIDES:-before after}; do
  feelv='{}'; [ $side = after ] && feelv=$ON
  # each side gets half of what is left of the hold (the rig starts no new subject past its DEADLINE)
  now=$(date +%s)
  [ $side = before ] && half=$(( (END - now) / 2 ))
  [ "${SIDES:-x}" = after ] && half=$(( END - now ))
  [ $side = after ] && half=$(( END - now ))
  echo "== $JOB $side $(date +%T) (${half}s)"
  PORT=${PORT:-3957} JOB=$JOB OUT="$OUT/$side" SET="$SET" FEEL="$feelv" TAG=$side DEADLINE=$(( ( $(date +%s) + half - 40 ) * 1000 )) \
    timeout $(( half > 60 ? half : 60 )) npx tsx scripts/probes/models-audit/gallery-rig.mts
done
echo "end $(date +%T)"
