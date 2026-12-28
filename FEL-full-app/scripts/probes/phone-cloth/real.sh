#!/bin/bash
# phone-cloth: ./cloth.mts on the game's own signed-in /play pages (REAL=1). One gate hold: the local throwaway database (every-screen/rig.mts),
# `next dev` on this lane's port (its build folder is deleted at the end), the rig's adult "solo".
#   OUT=<dir> LOCATIONS=venice,blossom PROFILES=landscape /home/user/wt/gate-run.sh 890 bash scripts/probes/phone-cloth/real.sh
set -u; cd "$(dirname "$0")/../../.."; mkdir -p "$OUT"
export ES_PORT=${ES_PORT:-3996} ES_PG_PORT=${ES_PG_PORT:-55996} ES_PG_DIR=${ES_PG_DIR:-/var/lib/postgresql/phone-cloth-pg} ES_DIST=.next-phone-cloth ES_OUT=$OUT
U=postgresql://es@127.0.0.1:$ES_PG_PORT/fel; SRV=
clean() { [ -n "$SRV" ] && kill $SRV 2>/dev/null; sleep 1; npx tsx scripts/every-screen/rig.mts db-down; rm -rf "$PWD/$ES_DIST"; cp "$OUT/tsconfig.keep" tsconfig.json; cp "$OUT/next-env.keep" next-env.d.ts 2>/dev/null; echo "released $(date +%T)"; }
cp tsconfig.json "$OUT/tsconfig.keep"; cp next-env.d.ts "$OUT/next-env.keep" 2>/dev/null
trap clean EXIT; trap 'exit 143' TERM INT
npx tsx scripts/every-screen/rig.mts db-up || exit 4
env -u CLOUD_SQL_INSTANCE -u DB_USER -u DB_PASS -u DB_NAME -u PROD_DIRECT_URL DATABASE_URL=$U DIRECT_URL=$U NEXTAUTH_SECRET=every-screen-rig-not-a-secret NEXTAUTH_URL=http://127.0.0.1:$ES_PORT \
  NEXT_DIST_DIR=$ES_DIST NEXT_TELEMETRY_DISABLED=1 node node_modules/next/dist/bin/next dev -p $ES_PORT -H 127.0.0.1 > "$OUT/server.log" 2>&1 & SRV=$!
for i in $(seq 1 120); do curl -sf -m 60 -o /dev/null "http://127.0.0.1:$ES_PORT/api/health" && break; sleep 1; done; echo "server $(date +%T)"
REAL=1 PAGE=http://127.0.0.1:$ES_PORT npx tsx scripts/probes/phone-cloth/cloth.mts 2>&1 | cut -c1-1500
