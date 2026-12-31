#!/bin/bash
# A sheet of exercises by id with what they are joined to: sheet.sh <out.jpg> <columns> <yaw> <spec>…   (specs: form-sheet.ts). Run from FEL-full-app.
o=$1; c=$2; y=$3; shift 3
npx tsx scripts/probes/library-audit/form-sheet.ts "$o.bin" "$@" 2>&1 | grep -v BJS
python3 scripts/probes/library-audit/form-raster.py "$o.bin" "$o" cols=$c cell=${CELL:-230} yaw=$y height=2.5; : > "$o.bin"
