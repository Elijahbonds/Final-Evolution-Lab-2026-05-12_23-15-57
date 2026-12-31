#!/bin/bash
# flip.sh: WHAT DOES ONE THING COST A FRAME, on a computer other jobs share (lane/art-on, 2026-12-29).
#
# Two runs of the same game differ by 5 percent on this machine, and by up to 10 (five runs of one build, two against two), so "run today, run new, compare" cannot
# settle a 5 percent line. Here one thing is taken away in every other block of frames of ONE run, and each block is held against the two beside it.
# Neighbours share the machine's load, so a busy machine cancels out.
#
#   OUT=<dir> WHAT=<what> MODE=threevthree /home/user/wt/cpu-run.sh 895 bash scripts/probes/swap-in/flip.sh        (from FEL-full-app)
#
#   WHAT=layer:<file>#<mount function>   a layer that works in the scene's observers, e.g. layer:lib/babylon/core/cleanRigging.ts#mountCleanRigging: also clocked itself
#   WHAT=knob:<id>:<on>:<off>            a knob the game reads in every frame (one read only at the spawn does nothing here: look for a difference of 0)
#   WHAT=knobs:<id>,<id>,...            several 0/1 switches turned together
#   WHAT=light                           the soft shading's shader on every body (put {"ui.phoneLight":1} in FEEL for a phone; the materials keep its roughness)
#   WHAT=plugin:<name>                   any shader plugin by its name (the trailing hems: FELClothSway); with WHOLE=1, for `work` cannot see a shader
#   WHAT=mesh:<regex>                    meshes left undrawn in the off frames, by name (the gi: _gi_): all that they cost, so MORE than a garment costs that takes another's place
#   WHAT='layer:<f>#<m>,<f>#<m>+knobs:<id>,<id>'  several layers and switches turned as one (their sum, not a sum of ranges). LAYERS=<f>#<m>,... builds the page with these layers whatever is
#                                        turned, so that one of them alone, or a switch, is measured in the same page (join-17)
#   WHAT=none                            nothing is taken away: the tool's own noise. Always run it once beside a claim.
#   FEEL='{"knob":1}' the switches for the whole run · PROFILE=portrait (phone) or desktop · WHO=fresh (../hero-closet/players.mts) · RUNS=4, half of them start "off"
#   BLOCK=4 frames a block, SKIP=1 dropped after each turn (the light's own turn, a shader chosen again, is over in that one frame; never 1 and 0: part of a layer's cost falls in
#   the next frame, which would then be an "off" one, and the layer reads as free) · WHOLE=1 see below · SECS=6 of play
#   Runs already done (.done) are skipped, so the same call goes on over several holds. 2 to 4 minutes a run.
#
# It prints, for the whole frame's script and its three parts: the time without the thing, what the thing adds in ms and percent, and the range that is sure to 95 percent.
# The line of the slowest 5 percent is not printed: they are mostly the machine's own stalls, and it strays by 5.6 percent over eight runs with nothing taken away. The heaviest
# fifth of the play is printed instead (the moments that are slow in every run), and the thing's own clock.
# A range with 0 in it says "not seen", not "free". `work` is the script's time alone: a SHADER'S cost is paid on the graphics chip and does not show in it.
# WHOLE=1 waits in each frame until the picture is done and prints `whole`: here the processor draws in software, so its share is a hint for a phone, never its number.
# Its own noise, blocks of 4 laid over five runs with nothing taken away: 0.0 percent, at worst 0.9 (four runs together); a planted 5 percent read as 4.9.
# What it cannot see: memory, the time to load, garbage collected later, and anything whose effect lasts longer than a block.
set -u
P=$(cd "$(dirname "$0")/.." && pwd); cd "$P/../.."; T0=$(date +%s); WHAT=${WHAT:?what}; MODE=${MODE:-threevthree}; PROFILE=${PROFILE:-portrait}; PORT=${PORT:-3992}; mkdir -p "$OUT"
kind=${WHAT%%:*}; case $kind in plugin) B=8 K=3;; *) B=4 K=1;; esac; B=${BLOCK:-$B}; K=${SKIP:-$K}; layer=${LAYERS:-$(echo "$WHAT" | tr + '\n' | sed -n 's/^layer://p')}
SITE=${SITE:-$OUT/site}; if { [ -n "$layer" ] && [ "$(cat "$SITE/for" 2>/dev/null)" != "$layer" ]; } || [ -n "$(find lib scripts/probes/swap-in scripts/probes/hero-closet -newer "$SITE/si.html" -type f -print -quit 2>&1)" ]; then
  node "$P/swap-in/flipBuild.mjs" "$SITE" $layer || exit 4; echo "$layer" > "$SITE/for"; fi
node scripts/probes/hoops-gap/serve.mjs "$SITE" "$PORT" > "$OUT/serve.log" 2>&1 & SRV=$!; trap 'kill $SRV 2>/dev/null; echo "released $(date +%T)"' EXIT; trap 'exit 143' TERM INT; sleep 1; echo "hold $(date +%T)"
enc() { node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$1"; }; name=${NAME:-$(echo "$WHAT${WHOLE:+-whole}" | sed 's/.*#//; s/[^A-Za-z0-9.-]/_/g')}
for i in $(seq "${RUNS:-4}"); do tag="flip-$name-b$B-skip$K-run$i"; [ -e "$OUT/$tag-$MODE-$PROFILE.done" ] && continue
  left=$(( 860 - $(date +%s) + T0 )); [ $left -lt "${NEED:-140}" ] && { echo "SKIP run $i (the hold is over)"; continue; }
  PAGE="http://127.0.0.1:$PORT/si.html" QUERY="?perf=off&who=${WHO:-fresh}&feel=$(enc "${FEEL:-{\}}")&flip=$(enc "$WHAT")&first=$(( i % 2 ))&block=$B&whole=${WHOLE:-0}" MODES=$MODE PROFILES=$PROFILE OUT="$OUT" TAG="$tag" \
    FRAMES=1 SEED=7 RASTER=4 THROTTLE=4 SECONDS=${SECS:-6} IDLE_REAL_MS=0 PLAY_CAP_S=240 timeout $left npx tsx "$P/_perf-sweep.mts" > "$OUT/$tag.log" 2>&1 && touch "$OUT/$tag-$MODE-$PROFILE.done" || echo "run $i failed: $OUT/$tag.log"
done
node "$P/swap-in/flipRead.mjs" "$OUT"
