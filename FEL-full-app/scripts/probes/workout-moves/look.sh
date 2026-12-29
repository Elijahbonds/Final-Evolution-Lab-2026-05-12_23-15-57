#!/bin/bash
# A sheet of the from..to most seen loops, <frames> pictures each, with their props, fists and (with @bar etc.) gear. No browser.
#   scripts/probes/workout-moves/look.sh <out.jpg> <from> <to> <frames> [yaw]        run from FEL-full-app
S=$(tail -n +3 scripts/probes/workout-moves/measured.tsv | cut -f1 | sed -n "$2,$3p" | sed "s/$/:$4/" | tr '\n' ' ')
npx tsx scripts/probes/library-audit/form-sheet.ts "$1.bin" $S 2>&1 | grep -v BJS
python3 scripts/probes/library-audit/form-raster.py "$1.bin" "$1" cols=9 cell=200 yaw=${5:-60}; rm -f "$1.bin" "$1.bin.json"
