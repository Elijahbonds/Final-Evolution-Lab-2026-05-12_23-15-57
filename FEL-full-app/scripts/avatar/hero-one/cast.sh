#!/bin/bash
# cast.sh: one finished character from one spec, everything the game needs, one command (docs/CAST-ONE.md):
#   BLENDER_PY=<python with bpy, numpy, scipy, numba, pillow> scripts/avatar/hero-one/cast.sh <spec id> <file name> <CC0 packs folder> <work folder> [dump.json ...]
#   e.g. cast.sh hero_one hero-one ~/cc0 /tmp/cast        → public/models/players/hero-one/hero-one.glb, .mobile.glb, .lod1-3.glb and its row in bodyLods.json
# The same spec, packs and scripts give the same bytes. With the dumps of a run in the game (scripts/probes/hero-one/shots.mts, DUMP=1) it
# ends with check.py, which fails on open cloth, skin through cloth, torn edges, a part without a normal map or eyes without white.
set -euo pipefail
cd "$(dirname "$0")/../../.."; ID=$1 NAME=$2 DATA=$3 WORK=$4; shift 4; PY=${BLENDER_PY:?a python with Blender as a module}; OUT=public/models/players/$NAME; mkdir -p "$OUT" "$WORK"
"$PY" -P scripts/avatar/hero-one/build.py --who "specs/$ID.json" --data "$DATA" --work "$WORK" --out "$WORK/$ID.glb" --phone "$WORK/$ID.phone.glb"
cp "$WORK/$ID.glb" "$OUT/$NAME.glb"; cp "$WORK/$ID".clean*.webp "$OUT/"
for f in "$OUT/$NAME.glb" "$WORK/$ID.phone.glb"; do "$PY" -P scripts/avatar/hero-one/check.py "$f" --shapes; done
npx tsx scripts/avatar/hero-one/phone.mts "$WORK/$ID.phone.glb" "$OUT/$NAME.mobile.glb"
npx tsx scripts/art/lod-build.mts --finished
# the finer skeleton beside it, off until anim.rigExtras: made from the finished files, whose fingerprint it carries
for f in "$NAME" "$NAME.mobile"; do "$PY" -P scripts/avatar/rig/onto.py "$OUT/$f.glb" "$OUT/$f.rig.glb" --who "scripts/avatar/hero-one/specs/$ID.json" --data "$DATA"; done
for d in "$@"; do "$PY" -P scripts/avatar/hero-one/check.py "$d"; done
sha256sum "$OUT"/*.glb
