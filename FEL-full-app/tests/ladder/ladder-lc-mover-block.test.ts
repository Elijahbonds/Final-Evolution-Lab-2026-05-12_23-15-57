// LADDER-FINALIZE-BLOCK-1 L1 (Cyber review 2026-11-09): the pause lives in the Lab Credit movers too, not only in the
// finalize route. While LADDER_ENTRIES_TIED_TO_RUNS is false:
//   · applyLc refuses reasonCode LADDER_PRIZE (a credit) as its very first step: WalletError LADDER_PAYOUTS_PAUSED, no
//     wallet read, no balance move, no ledger row — whoever calls it (a new route, a tsx script, a future cron);
//   · other reasons, and a LADDER_PRIZE debit (a claw-back), still reach the wallet as before;
//   · ledgerLadderPrize (legacy ledger only, deliberately unguarded so scripts/m2-tests.ts T7/T8 stay as they are) has
//     NO caller in app/, lib/, components/, hooks/ or server/ except its own module (scripts/ may): a static scan of the
//     real tree, every import form. (v3.1, Cyber nit: components/, hooks/ and server/ joined the scan; a dir that is not in
//     the tree is skipped by name, never silently — all five exist at 12b817a3.)
//     L5 must guard it before any route uses it.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { applyLc, WalletError } from '@/lib/wallet/wallet-service';
import { LADDER_ENTRIES_TIED_TO_RUNS } from '@/lib/ladder-payouts';

const REACHED = new Error('reached the wallet');
/** A db where every call is recorded and the first one stops the mover (so "reached the db" is visible). */
function spyDb() {
  const calls: string[] = [];
  const stop = (name: string) => vi.fn(async () => { calls.push(name); throw REACHED; });
  const db = {
    walletLedgerEntry: { findUnique: stop('walletLedgerEntry.findUnique'), create: stop('walletLedgerEntry.create') },
    wallet: { findUnique: stop('wallet.findUnique'), update: stop('wallet.update'), updateMany: stop('wallet.updateMany'), create: stop('wallet.create'), upsert: stop('wallet.upsert') },
    profile: { update: stop('profile.update'), updateMany: stop('profile.updateMany') },
  };
  return { db: db as never, calls };
}
const prize = { playerId: 'u-a', delta: 250, reasonCode: 'LADDER_PRIZE', source: 'gameplay' as const, idempotencyKey: 'ladder-prize:s1:u-a:0' };

describe('applyLc refuses a ladder prize while payouts are paused', () => {
  it('paused by the same constant', () => { expect(LADDER_ENTRIES_TIED_TO_RUNS).toBe(false); });

  it('LADDER_PRIZE credit: WalletError LADDER_PAYOUTS_PAUSED, and nothing is read or written', async () => {
    const { db, calls } = spyDb();
    const err = await applyLc(db, prize).catch((e) => e);
    expect(err).toBeInstanceOf(WalletError);
    expect(err.code).toBe('LADDER_PAYOUTS_PAUSED');
    expect(calls).toEqual([]);   // no idempotency read, no wallet, no balance move, no ledger row
  });

  it('other reasons and a LADDER_PRIZE debit still reach the wallet (the guard is narrow)', async () => {
    for (const a of [{ ...prize, reasonCode: 'LESSON_COMPLETE' }, { ...prize, delta: -250 }]) {
      const { db, calls } = spyDb();
      await expect(applyLc(db, a)).rejects.toBe(REACHED);
      expect(calls[0]).toBe('walletLedgerEntry.findUnique');
    }
  });
});

describe('ledgerLadderPrize (legacy ledger, unguarded) has no caller in app/, lib/, components/, hooks/ or server/', () => {
  const ROOT = process.cwd();
  const SKIP = new Set(['node_modules', 'generated', '.next']);
  const walk = (dir: string): string[] => readdirSync(join(ROOT, dir)).flatMap((n) => {
    if (SKIP.has(n) || n.startsWith('.')) return [];
    const rel = `${dir}/${n}`;
    return statSync(join(ROOT, rel)).isDirectory() ? walk(rel) : /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(n) ? [rel] : [];
  });
  /** Source without comments, so the L5 note in lib/stripe-helpers.ts style comments elsewhere is not a "use". */
  const code = (f: string) => readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  // Any use: `import { ledgerLadderPrize } from …`, `export { ledgerLadderPrize } from …`, `require(…).ledgerLadderPrize`,
  // `const { ledgerLadderPrize } = require(…)`, `(await import(…)).ledgerLadderPrize`, `ns.ledgerLadderPrize(…)`.
  const USES = /\bledgerLadderPrize\b/;
  const OWN = 'lib/stripe-helpers.ts';
  /** Every source dir the app ships from. A dir missing from the tree is skipped here (and named by the test below). */
  const DIRS = ['app', 'lib', 'components', 'hooks', 'server'] as const;
  const PRESENT = DIRS.filter((d) => existsSync(join(ROOT, d)) && statSync(join(ROOT, d)).isDirectory());

  it('no file under app/, lib/, components/, hooks/ or server/ other than lib/stripe-helpers.ts imports, requires or calls it (scripts/ may)', () => {
    const files = PRESENT.flatMap((d) => walk(d));
    expect(files.length).toBeGreaterThan(200);
    expect(files).toContain(OWN);
    expect(files.filter((f) => f !== OWN && USES.test(code(f)))).toEqual([]);
  });

  it('the scan really covers its dirs: app/ and lib/ always, and every present dir contributes source files', () => {
    expect(PRESENT).toEqual(expect.arrayContaining(['app', 'lib']));
    for (const d of PRESENT) expect(walk(d).length, `${d}/ has no source files`).toBeGreaterThan(0);
    // At 12b817a3 all five exist. A removed dir is skipped (nothing there can call it) and named in the log, not failed.
    const missing = DIRS.filter((d) => !PRESENT.includes(d));
    if (missing.length) console.info(`ledgerLadderPrize scan: not in the tree, skipped: ${missing.join(', ')}`);
  });

  it('the scan sees every import form (self-check on strings, not files)', () => {
    for (const src of [
      "import { ledgerLadderPrize } from '@/lib/stripe-helpers';",
      "import { ledgerLadderPrize as pay } from '../stripe-helpers';",
      "const { ledgerLadderPrize } = require('@/lib/stripe-helpers');",
      "await (await import('@/lib/stripe-helpers')).ledgerLadderPrize(tx, o);",
      "import * as sh from '@/lib/stripe-helpers'; sh.ledgerLadderPrize(tx, o);",
      "export { ledgerLadderPrize } from './stripe-helpers';",
    ]) expect(USES.test(src), src).toBe(true);
  });

  it('the finalize route no longer imports ledgerLadderPrize; its only payout is the guarded applyLc', () => {
    const src = readFileSync(join(ROOT, 'app/api/ladder/results/route.ts'), 'utf8');
    expect(src).not.toMatch(/ledgerLadderPrize/);
    expect(src).toMatch(/applyLc\(tx, \{[^}]*reasonCode: 'LADDER_PRIZE'/);
  });
});
