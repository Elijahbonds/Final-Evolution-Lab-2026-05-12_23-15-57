#!/bin/bash
# ART-PIPELINE: the remaining phone-row sweeps, one gate hold per sweep so other lanes' rigs run between them. For each tag, only the
# modes that tag has no good upright AND sideways row for yet are run (a sweep cut short by its hold is finished, not repeated).
#   setsid nohup bash scripts/probes/art-pipeline/holds.sh <rigOut> <tag>=<feel json> [...] &
set -u
cd "$(dirname "$0")/../../.."
OUT=$1; shift
for spec in "$@"; do
  tag=${spec%%=*}; feel=${spec#*=}
  missing=$(node -e '
    const fs = require("fs"); const f = process.argv[1]; const ok = {};
    if (fs.existsSync(f)) for (const l of fs.readFileSync(f, "utf8").split("\n").filter(Boolean)) { const r = JSON.parse(l); if (r.ok) (ok[r.mode] ??= new Set()).add(r.profile); }
    console.log(["onevone","threevthree","threepoint","dunk"].filter((m) => !(ok[m] && ok[m].size === 2)).join(","));' "$OUT/sweep/sweep-$tag.jsonl")
  [ -z "$missing" ] && { echo "$tag: complete"; continue; }
  echo "== hold $tag ($missing) $(date +%T)"
  SITE=$OUT/site MODES=$missing SWEEP_TIMEOUT=3300 /home/user/wt/gate-run.sh 3500 bash scripts/probes/art-pipeline/run.sh "$OUT" "sweep:$tag:$feel"
done
echo "holds end $(date +%T)"
