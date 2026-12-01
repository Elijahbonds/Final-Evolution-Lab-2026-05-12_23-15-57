#!/bin/bash
# DEPTH-SCREENS (2026-11-25): the lane's gate holds (docs/DEPTH-PASS-AUDIT.md phases 9 and 10). Always THROUGH the gate:
#   /home/user/wt/gate-run.sh 1790 scripts/probes/depth-screens/run-hold.sh build 0:0,1:1,2:2     # one build per knob pair, as side 0, 1, 2
#   /home/user/wt/gate-run.sh 1790 scripts/probes/depth-screens/run-hold.sh walk <out> "--job=pics" ["--job=perf --sides=0,1" ...]
#   scripts/probes/depth-screens/run-hold.sh clean                                                 # delete every build of this lane
# A build pair "M:C" sets ui.menuDepthV1 = M and ui.cardDepthV1 = C (lib/ui/depthScreens.ts, restored on exit) and builds into
# .next-ds-<i>, reusing the first build's compiler cache. The knobs are shipped values, so each step needs its own build; the probe
# serves them side by side (scripts/probes/depth-screens/screens.mts). Needs 10 GB of memory free to build.
set -u
cd "$(dirname "$0")/../../.."
export ES_PG_DIR=${ES_PG_DIR:-/var/lib/postgresql/depth-screens-pg} ES_PG_PORT=${ES_PG_PORT:-55581} ES_PORT=${ES_PORT:-3977} ES_DIST_BASE=${ES_DIST_BASE:-.next-ds}
export ES_OUT=${ES_OUT:-/tmp/claude-0/-home-user-Final-Evolution-Lab-2026-05-12-23-15-57/e156aa0c-5ac6-5a64-b2e0-57cb533692fe/scratchpad/depth-screens/es-state}
F=lib/ui/depthScreens.ts
cmd=$1; shift
case "$cmd" in
  build)
    avail=$(free -g | awk '/^Mem:/{print $7}')
    if [ "${avail:-0}" -lt 10 ]; then echo "only ${avail} GB available: not building"; exit 3; fi
    cp "$F" "/tmp/claude-0/-home-user-Final-Evolution-Lab-2026-05-12-23-15-57/e156aa0c-5ac6-5a64-b2e0-57cb533692fe/scratchpad/depth-screens/depthScreens.ts.keep"
    restore() { cp "/tmp/claude-0/-home-user-Final-Evolution-Lab-2026-05-12-23-15-57/e156aa0c-5ac6-5a64-b2e0-57cb533692fe/scratchpad/depth-screens/depthScreens.ts.keep" "$F"; git checkout -- tsconfig.json 2>/dev/null; npx tsx scripts/every-screen/rig.mts db-down >/dev/null 2>&1; }
    trap restore EXIT
    # coordinator rule 2026-12-01: a build holds BOTH cpu-run slots (taken through the turnstile, as cpu-run does) for the build's
    # duration only, so no tsc or vitest starts beside it (three builds were OOM-killed that way). Released before any measuring.
    exec 7>/home/user/wt/cpu-turnstile.lock; flock 7
    exec 8>/home/user/wt/cpu-slot-1.lock; flock 8
    exec 9>/home/user/wt/cpu-slot-2.lock; flock 9
    exec 7>&-
    echo "== both cpu slots held $(date +%T)"
    i=0
    for item in $(echo "$1" | tr ',' ' '); do
      # "M:C" builds into the next slot; "M:C@N" rebuilds slot N alone (the others are kept)
      pair=${item%%@*}; [ "$item" != "$pair" ] && i=${item##*@}
      m=${pair%%:*}; c=${pair##*:}
      sed -i -E "s/^export const MENU_DEPTH_V1 = [0-9];/export const MENU_DEPTH_V1 = $m;/; s/^export const CARD_DEPTH_V1 = [0-9];/export const CARD_DEPTH_V1 = $c;/" "$F"
      grep -E "^export const (MENU|CARD)_DEPTH_V1" "$F" | tr '\n' ' '
      d="$ES_DIST_BASE-$i"; rm -rf "$d"
      if [ "$i" -gt 0 ] && [ -d "$ES_DIST_BASE-0/cache" ]; then mkdir -p "$d" && cp -r "$ES_DIST_BASE-0/cache" "$d/"; fi   # (a hint only: it did not shorten a build here)
      echo "== build $d (menu $m, card $c) $(date +%T)"
      ES_DIST=$d env -u DATABASE_URL -u DIRECT_URL npx tsx scripts/every-screen/rig.mts build > "$ES_OUT/../build-$i-$(date +%H%M).log" 2>&1 8>&- 9>&- || { echo "build $d failed"; tail -30 "$ES_OUT"/../build-$i-*.log; exit 1; }
      rm -rf "$d/cache"
      echo "== built $d $(date +%T) $(du -sh "$d" | cut -f1)"
      i=$((i+1))
    done
    exec 8>&- 9>&-; echo "== cpu slots released $(date +%T)" ;;
  walk)
    OUT=$1; shift
    mkdir -p "$OUT" "$ES_OUT"
    trap 'npx tsx scripts/every-screen/rig.mts db-down >/dev/null 2>&1' EXIT
    for a in "$@"; do
      echo "== walk $a $(date +%T)"
      # shellcheck disable=SC2086
      ES_DIST=$ES_DIST_BASE env -u DATABASE_URL -u DIRECT_URL npx tsx scripts/probes/depth-screens/screens.mts "$OUT" $a
    done ;;
  clean) rm -rf "$ES_DIST_BASE"-*; echo "== builds deleted $(date +%T)" ;;
  *) echo "usage: run-hold.sh build M:C[,M:C...] | walk <out> <args>... | clean"; exit 2 ;;
esac
