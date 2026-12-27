#!/bin/bash
# One gate hold of ./basket.mts: a made basket, then 5 s of frames, in two modes at a time. All four modes are two holds:
#   gate-run.sh 890 bash basket-hold.sh <FEL-full-app dir of the checkout> <outDir> onevone,threevthree
#   gate-run.sh 890 bash basket-hold.sh <FEL-full-app dir of the checkout> <outDir> threepoint,dunk
# From any folder. PASS / FAIL / TIME a mode; exit 0, 1 on any FAIL, 2 when only the time ran out. See basket.mts for PORT and OLD (the control).
set -u
HERE=$(cd "$(dirname "$0")" && pwd); export APP=$(cd "${1:-$HERE/../../..}" && pwd) OUT=${2:-/tmp/release-basket} MODES=${3:-${MODES:-onevone,threevthree}}
cd "$APP" || exit 2; mkdir -p "$OUT"
curl -s -o /dev/null "http://127.0.0.1:${PORT:-3983}/" && { echo "FAIL port ${PORT:-3983} is in use"; exit 3; }
timeout "${HOLD_SEC:-860}" npx tsx "$HERE/basket.mts" 2>&1 | tee "$OUT/result-${MODES//,/-}.txt"; exit "${PIPESTATUS[0]}"
