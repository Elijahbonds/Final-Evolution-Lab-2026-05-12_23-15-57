#!/bin/bash
# OWNER-CALLS-2 (owner 2026-12-01, round 2 of the open-calls card): the lane's gate holds on two production builds. Always THROUGH the gate:
#   /home/user/wt/gate-run.sh 1790 scripts/probes/owner-calls-2/hold.sh build 1:0,2:2     # side 0 = menu 1 / card 0, side 1 = menu 2 / card 2
#   /home/user/wt/gate-run.sh 1790 scripts/probes/owner-calls-2/hold.sh walk <out> "--job=card --runs=3" ["--job=pics" ...]
#   scripts/probes/owner-calls-2/hold.sh clean                                             # delete both builds and stop the database
# A build pair "M:C" sets lib/ui/depthScreens.ts MENU_DEPTH_V1 = M and CARD_DEPTH_V1 = C (restored on exit) and builds into
# .next-oc2-<i>. Everything else is this branch as committed (the other round-2 switches are on in both builds), so side 0 against
# side 1 differs only by the two screen knobs, and the menu knob does not reach a game page. The knobs are shipped values (the feel
# panel never reaches a card's first paint), so each step needs its own build. Needs 10 GB of memory free to build.
set -u
cd "$(dirname "$0")/../../.."
SC=/tmp/claude-0/-home-user-Final-Evolution-Lab-2026-05-12-23-15-57/e156aa0c-5ac6-5a64-b2e0-57cb533692fe/scratchpad/owner-calls-2
export ES_PG_DIR=${ES_PG_DIR:-/var/lib/postgresql/owner-calls-2-pg} ES_PG_PORT=${ES_PG_PORT:-55595} ES_PORT=${ES_PORT:-3985} ES_DIST_BASE=${ES_DIST_BASE:-.next-oc2}
export ES_OUT=${ES_OUT:-$SC/es-state}
mkdir -p "$ES_OUT"
F=lib/ui/depthScreens.ts
cmd=$1; shift
case "$cmd" in
  build)
    avail=$(free -g | awk '/^Mem:/{print $7}')
    if [ "${avail:-0}" -lt 10 ]; then echo "only ${avail} GB available: not building"; exit 3; fi
    cp "$F" "$SC/depthScreens.ts.keep"
    restore() { cp "$SC/depthScreens.ts.keep" "$F"; git checkout -- tsconfig.json next-env.d.ts 2>/dev/null; }
    trap restore EXIT
    # coordinator rule 2026-12-01: a build holds BOTH cpu-run slots (taken through the turnstile, as cpu-run does) for the build's
    # duration only, so no tsc or vitest starts beside it. Released before any measuring.
    exec 7>/home/user/wt/cpu-turnstile.lock; flock 7
    exec 8>/home/user/wt/cpu-slot-1.lock; flock 8
    exec 9>/home/user/wt/cpu-slot-2.lock; flock 9
    exec 7>&-
    echo "== both cpu slots held $(date +%T)"
    i=0
    for item in $(echo "$1" | tr ',' ' '); do
      pair=${item%%@*}; [ "$item" != "$pair" ] && i=${item##*@}
      m=${pair%%:*}; c=${pair##*:}
      sed -i -E "s/^export const MENU_DEPTH_V1 = [0-9];/export const MENU_DEPTH_V1 = $m;/; s/^export const CARD_DEPTH_V1 = [0-9];/export const CARD_DEPTH_V1 = $c;/" "$F"
      grep -E "^export const (MENU|CARD)_DEPTH_V1" "$F" | tr '\n' ' '
      d="$ES_DIST_BASE-$i"; rm -rf "$d"
      echo "== build $d (menu $m, card $c) $(date +%T)"
      ES_DIST=$d env -u DATABASE_URL -u DIRECT_URL npx tsx scripts/every-screen/rig.mts build > "$SC/build-$i-$(date +%H%M).log" 2>&1 8>&- 9>&- || { echo "build $d failed"; tail -30 "$SC"/build-$i-*.log; exit 1; }
      rm -rf "$d/cache"
      echo "== built $d $(date +%T) $(du -sh "$d" | cut -f1)"
      i=$((i+1))
    done
    exec 8>&- 9>&-; echo "== cpu slots released $(date +%T)" ;;
  walk)
    OUT=$1; shift
    mkdir -p "$OUT"
    trap 'npx tsx scripts/every-screen/rig.mts db-down >/dev/null 2>&1' EXIT
    for a in "$@"; do
      echo "== walk $a $(date +%T)"
      # shellcheck disable=SC2086
      ES_DIST=$ES_DIST_BASE env -u DATABASE_URL -u DIRECT_URL npx tsx scripts/probes/owner-calls-2/walk.mts "$OUT" $a
    done ;;
  clean) rm -rf "$ES_DIST_BASE"-*; ES_DIST=x npx tsx scripts/every-screen/rig.mts db-down >/dev/null 2>&1; echo "== builds deleted $(date +%T)" ;;
  *) echo "usage: hold.sh build M:C[,M:C...] | walk <out> <args>... | clean"; exit 2 ;;
esac
