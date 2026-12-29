#!/bin/bash
# lane/travel: one row of a film. strip.sh <pictures dir> <width> <out.jpg> "<picture numbers>"
T=$(mktemp -d); n=0; for p in $4; do cp "$1/$(printf %03d "$p").jpg" "$T/$(printf %03d $n).jpg"; n=$((n+1)); done
ffmpeg -v error -y -i "$T/%03d.jpg" -vf "scale=$2:-1,tile=${n}x1:padding=6:color=white" -frames:v 1 -q:v 4 "$3"; rm -r "$T"
