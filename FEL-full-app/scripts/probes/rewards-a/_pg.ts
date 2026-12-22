// lane/rewards-a — the shared half of the real-Postgres probes: the throwaway guard and the check log.
// Safety: refuses any URL that is not 127.0.0.1 and a database named fel_rewards_a_*; DATABASE_URL must equal it, so a module
// that builds the app's own client (lib/db.ts) reaches the same throwaway and nothing else. Build the database with
// scripts/probes/rewards-a/pg.sh (initdb in the scratchpad, never db push or migrate).
import { writeFileSync } from 'node:fs';
import { PrismaClient } from '@/lib/generated/prisma';

export function throwawayDb(log = false): { db: PrismaClient; queries: string[] } {
  const url = process.env.RA_PG_URL ?? '';
  if (!/^postgresql:\/\/[^@]+@127\.0\.0\.1:\d+\/fel_rewards_a_\w+$/.test(url) || process.env.DATABASE_URL !== url) {
    console.error('refusing: RA_PG_URL must be a local fel_rewards_a_* database and DATABASE_URL must equal it');
    process.exit(2);
  }
  const db = new PrismaClient({ datasources: { db: { url } }, ...(log ? { log: [{ emit: 'event' as const, level: 'query' as const }] } : {}) });
  const queries: string[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if (log) (db as any).$on('query', (e: { query: string }) => queries.push(e.query));
  return { db, queries };
}

export interface Row { check: string; want: unknown; got: unknown; pass: boolean }
export function checker() {
  const rows: Row[] = [];
  const check = (name: string, want: unknown, got: unknown) => {
    const pass = JSON.stringify(want, (_k, v) => (typeof v === 'bigint' ? Number(v) : v)) === JSON.stringify(got, (_k, v) => (typeof v === 'bigint' ? Number(v) : v));
    rows.push({ check: name, want, got, pass });
    console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${pass ? '' : `\n      want ${JSON.stringify(want, (_k, v) => (typeof v === 'bigint' ? Number(v) : v))}\n      got  ${JSON.stringify(got, (_k, v) => (typeof v === 'bigint' ? Number(v) : v))}`}`);
  };
  const done = (out?: string) => {
    const failed = rows.filter((r) => !r.pass).length;
    console.log(`\n${rows.length - failed}/${rows.length} checks pass`);
    if (out) writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), rows }, (_k, v) => (typeof v === 'bigint' ? Number(v) : v), 2));
    return failed;
  };
  return { check, done, rows };
}

export const NO_LOGIN = 'fixture-no-login';
