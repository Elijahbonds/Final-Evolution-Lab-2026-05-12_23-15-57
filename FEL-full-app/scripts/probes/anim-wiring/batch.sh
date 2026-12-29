#!/usr/bin/env bash
# batch.sh <outdir> <seconds> <seed> <mode...> : the runner over many modes, one after another (one heavy job)
O=$1; S=$2; SEED=$3; shift 3; mkdir -p "$O"
for m in "$@"; do
  timeout 280 npx tsx scripts/probes/anim-wiring/run.ts "$m" "$S" "$SEED" "$O/$m.$SEED.json" > "$O/$m.$SEED.log" 2>&1 || echo "$m rc=$?"
done
