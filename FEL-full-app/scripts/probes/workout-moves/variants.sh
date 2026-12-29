#!/bin/bash
# Each part of the contact pass left out in turn, for the loops in <list>, four at a time.   variants.sh <list> <out folder>
mkdir -p "$2"; export L=$1 O=$2
printf '%s\n' body hands feet hands,body feet,hands feet,body feet,hands,body old | xargs -P 4 -I{} sh -c 'npx tsx scripts/probes/library-audit/form-read.ts "$O/{}.json" --keep={} --list="$L" 2>&1 | grep -vE "BJS|loops in"'
