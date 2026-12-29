#!/bin/bash
# quick.sh <root> <out> <secs> <mode...>
cd $1; O=$2; T=$3; shift 3; mkdir -p $O
for m in "$@"; do timeout 170 npx tsx scripts/probes/anim-wiring/run.ts $m $T 1 $O/$m.1.json > $O/$m.log 2>&1 || echo "$m rc=$?" >> $O/fail.log; done; echo done >> $O/fail.log
