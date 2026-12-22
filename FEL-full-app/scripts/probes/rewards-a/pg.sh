#!/usr/bin/env bash
# lane/rewards-a: a throwaway Postgres 16 cluster for the real-Postgres probes. Run INSIDE a gate-run.sh hold:
#   scripts/probes/rewards-a/pg.sh <scratch dir> <port> <probe.ts> [out.json]
# initdb in <scratch dir>, the schema from prisma/schema.prisma as SQL (prisma migrate diff --from-empty: no db push, no migrate),
# one database fel_rewards_a_probe, the probe, then the cluster stopped by its PID and the directory removed.
set -eu
DIR=${1:?scratch dir}; PORT=${2:?port}; PROBE=${3:?probe}; OUT=${4:-}
BIN=/usr/lib/postgresql/16/bin
# initdb refuses root: as root the cluster runs as the postgres user, so <scratch dir> must be one it can reach (e.g. /tmp/ra-pg-*,
# the coordinator's /tmp/smoke-pg precedent; the session scratchpad is root-only)
AS=(); [ "$(id -u)" = 0 ] && AS=(runuser -u postgres --)
rm -rf "$DIR"; mkdir -p "$DIR"; [ ${#AS[@]} -gt 0 ] && chown postgres "$DIR"
"${AS[@]}" "$BIN/initdb" -D "$DIR/data" -U fel --auth=trust >/dev/null
"${AS[@]}" "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=127.0.0.1" -l "$DIR/pg.log" -w start >/dev/null
trap '"${AS[@]}" "$BIN/pg_ctl" -D "$DIR/data" -m fast -w stop >/dev/null; rm -rf "$DIR"' EXIT
"$BIN/createdb" -h 127.0.0.1 -p "$PORT" -U fel fel_rewards_a_probe
npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > "$DIR/schema.sql"
"$BIN/psql" -q -h 127.0.0.1 -p "$PORT" -U fel -d fel_rewards_a_probe -v ON_ERROR_STOP=1 -f "$DIR/schema.sql" >/dev/null
URL="postgresql://fel@127.0.0.1:$PORT/fel_rewards_a_probe"
# `import 'server-only'` throws outside a React Server Component (vitest stubs it the same way): an empty module on NODE_PATH
mkdir -p "$DIR/stubs/server-only"; echo 'module.exports = {};' > "$DIR/stubs/server-only/index.js"
NODE_PATH="$DIR/stubs" RA_PG_URL=$URL DATABASE_URL=$URL DIRECT_URL=$URL npx tsx "$PROBE" $OUT
