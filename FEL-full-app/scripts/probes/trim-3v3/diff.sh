#!/bin/bash
# TRIM-3V3 (lane/trim-3v3, 2026-12-01): pixel diff of two pictures of the same frame (ImageMagick, already on the box).
#   scripts/probes/trim-3v3/diff.sh <a.jpg> <b.jpg> <out-prefix>
# Prints: pixels that differ at all (AE, fuzz 0), pixels that differ by more than 2 % of full scale (AE, fuzz 2 %: JPEG noise is
# below it), and the largest channel step; writes <out-prefix>-diff.jpg (differences in red over a faded A) and
# <out-prefix>-sbs.jpg (A | B | diff side by side).
set -u
a=$1; b=$2; out=$3
ae0=$(compare -metric AE "$a" "$b" null: 2>&1 >/dev/null | awk '{print $1}')
ae2=$(compare -metric AE -fuzz 2% "$a" "$b" null: 2>&1 >/dev/null | awk '{print $1}')
# the largest step on any channel: max over the absolute difference image
mx=$(convert "$a" "$b" -compose difference -composite -separate -evaluate-sequence max -format '%[fx:round(maxima*255)]' info: 2>/dev/null)
compare -fuzz 2% -highlight-color red -lowlight-color 'rgba(255,255,255,0.6)' "$a" "$b" "$out-diff.jpg" 2>/dev/null
convert "$a" "$b" "$out-diff.jpg" -resize x900 +append -quality 85 "$out-sbs.jpg"
total=$(identify -format '%[fx:w*h]' "$a")
echo "$(basename "$a") vs $(basename "$b"): differ ${ae0} px (fuzz 2%: ${ae2}) of ${total}; max step ${mx}/255"
