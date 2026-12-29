#!/bin/bash
# lane/travel: today over new, the same moments of the same presses. sheet.sh <filmDir> <phone|side|desk> <out.jpg> "<picture numbers>"
D=$1; Z=$2; OUT=$3; PICKS=$4; T=$(mktemp -d); n=0
for s in today new; do for p in $PICKS; do cp "$D/$s-$Z/$(printf %03d "$p").jpg" "$T/$(printf %03d $n).jpg"; n=$((n+1)); done; done
W=$([ "$Z" = desk ] && echo 460 || echo 240); C=$(wc -w <<< "$PICKS")
ffmpeg -v error -y -i "$T/%03d.jpg" -vf "scale=$W:-1,tile=${C}x2:padding=6:color=white" -frames:v 1 -q:v 5 "$OUT"; rm -r "$T"
