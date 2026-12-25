#!/bin/bash
# One gate hold of ./basket.mts (a made basket in 1v1, 3v3, 3-Point and Dunk, then 5 s of frames): PASS or FAIL a mode, exit 1 on any FAIL.
#   gate-run.sh 890 bash basket-hold.sh <FEL-full-app dir of the checkout> <outDir>       from any folder; see basket.mts for MODES, PORT, OLD
set -u
HERE=$(cd "$(dirname "$0")" && pwd); export APP=$(cd "${1:-$HERE/../../..}" && pwd) OUT=${2:-/tmp/release-basket}
cd "$APP" || exit 2; mkdir -p "$OUT"
curl -s -o /dev/null "http://127.0.0.1:${PORT:-3983}/" && { echo "FAIL port ${PORT:-3983} is in use"; exit 3; }
timeout "${HOLD_SEC:-860}" npx tsx "$HERE/basket.mts" 2>&1 | tee "$OUT/result.txt"; exit "${PIPESTATUS[0]}"
