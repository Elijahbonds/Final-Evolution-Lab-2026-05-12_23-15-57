// lane/rewards-b (owner 2026-12-17 rw3): the Lab Credits shelf and the earned-only looks. The brief's proof: the closet never lists an
// earned-only item for coins or money; plus the buy's rules (one charge, Lab Credits only, nothing earned-only sold).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_EARNED_LOOKS, CHAPTER_LOOKS, FRIENDS_LADDER, LC_CLOSET_LOOKS, TRAINING_KIT } from './earnedLooks';
import { LC_CLOSET_PRICES, buyLcLook, lcClosetKey, lcPriceOf, lcShelf, type LcClosetDeps } from './lcCloset';
import { REWARDS_LC_CLOSET } from './switches';
import { SLOTS, WEARABLES, allWearablesForSlot, getWearable, isPurchasableWearable, wearablesForSlot } from '@/lib/closet/wearable-catalog';
import { ALL_SEASON_WEARABLES } from '@/lib/season/golden-hour';
import { CATALOG, COIN_PACKS, COIN_STORE_PACKS, getSku } from '@/lib/wallet/catalog';
import { SHARD_PACKS } from '@/lib/shard-packs';
import { SHOP_CARDS } from '@/lib/game-data';

const EARNED_ONLY = [
  ...Object.values(CHAPTER_LOOKS).map((l) => l.itemId), ...FRIENDS_LADDER.map((r) => r.look.itemId),
  ...TRAINING_KIT.map((r) => r.look.itemId), ...ALL_SEASON_WEARABLES.map((w) => w.itemId),
];
const SHELF = LC_CLOSET_LOOKS.map((l) => l.itemId);

describe('the closet never lists an earned-only item for coins or money (the brief proof)', () => {
  it('ships 1', () => { expect(REWARDS_LC_CLOSET).toBe(1); });
  it('no earned-only look and no shelf look is in the coin list, the coin store, or a coin SKU', () => {
    const store = SLOTS.flatMap((s) => wearablesForSlot(s).map((w) => w.itemId));
    for (const id of [...EARNED_ONLY, ...SHELF]) {
      expect(WEARABLES.some((w) => w.itemId === id), id).toBe(false);
      expect(store, id).not.toContain(id);
      expect(isPurchasableWearable(id), id).toBe(false);
      expect(getSku(id), id).toBeNull();
      expect(CATALOG[id], id).toBeUndefined();
    }
  });
  it('nothing sold for money names one: coin packs, the coin store packs, shard packs, shop cards', () => {
    const money = JSON.stringify({ COIN_PACKS, COIN_STORE_PACKS, SHARD_PACKS, SHOP_CARDS });
    for (const id of [...EARNED_ONLY, ...SHELF]) expect(money.includes(id), id).toBe(false);
  });
  it('the Lab Credits shelf holds only its own looks: never a chapter, friends, Training Kit or season look', () => {
    const shelf = lcShelf(() => true).map((i) => i.itemId);
    expect(shelf).toEqual(SHELF);
    for (const id of EARNED_ONLY) { expect(shelf).not.toContain(id); expect(lcPriceOf(id)).toBeNull(); }
    for (const i of lcShelf(() => true)) {
      expect(Number.isInteger(i.lc) && i.lc > 0).toBe(true);
      expect(Object.keys(i).sort()).toEqual(['accent', 'itemId', 'lc', 'name', 'slot']);   // a Lab Credits price only: no coins, no money
    }
    expect(lcShelf(() => false)).toEqual([]);
    expect(Object.keys(LC_CLOSET_PRICES).sort()).toEqual([...SHELF].sort());
  });
  it('every look still resolves in the closet so it can be worn', () => {
    const all = SLOTS.flatMap((s) => allWearablesForSlot(s).map((w) => w.itemId));
    for (const l of ALL_EARNED_LOOKS) { expect(getWearable(l.itemId)?.slot).toBe(l.slot); expect(all).toContain(l.itemId); }
  });
  it('the coin buy route refuses anything not in the coin list (403 not_for_sale) and the shelf route talks to no payment provider', () => {
    expect(readFileSync('app/api/v1/closet/buy/route.ts', 'utf8')).toMatch(/if \(!isPurchasableWearable\(itemId\)\)/);
    for (const f of ['app/api/v1/closet/lc/route.ts', 'lib/rewards/lcCloset.ts', 'lib/rewards/rewardsBDeps.ts', 'components/rewards/lc-closet-shelf.tsx']) {
      const s = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');   // the code, not the comments that say what it never does
      expect(s, f).not.toMatch(/stripe|checkout|paymentIntent|coinPrice|COIN_PACKS|SHARD_PACKS|\$\d/i);
    }
  });
});

describe('the buy', () => {
  function fake(lc: number) {
    const st = { lc, owned: new Set<string>(), keys: new Set<string>(), charges: 0 };
    const db = {
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({
        ownedWearable: {
          findUnique: async ({ where }: { where: { userId_itemId: { userId: string; itemId: string } } }) => (st.owned.has(where.userId_itemId.itemId) ? { id: 'o' } : null),
          createMany: async ({ data }: { data: { itemId: string }[] }) => { for (const d of data) st.owned.add(d.itemId); return { count: data.length }; },
        },
      }),
    };
    const deps: LcClosetDeps = {
      lock: async () => {},
      spendLc: async (_tx, a) => {
        expect(a.delta).toBeLessThan(0); expect(a.source).toBe('spend');
        if (st.keys.has(a.idempotencyKey)) return { balanceAfter: st.lc, replayed: true };
        if (st.lc < -a.delta) throw Object.assign(new Error('Not enough Lab Credits.'), { code: 'INSUFFICIENT_FUNDS' });
        st.lc += a.delta; st.keys.add(a.idempotencyKey); st.charges++;
        return { balanceAfter: st.lc, replayed: false };
      },
    };
    return { st, db, deps };
  }
  it('buys once with Lab Credits; a second tap charges nothing', async () => {
    const f = fake(400);
    expect(await buyLcLook(f.db, 'u1', 'lc_band_lab', f.deps)).toEqual({ ok: true, itemId: 'lc_band_lab', lc: 150, balanceAfter: 250 });
    expect(await buyLcLook(f.db, 'u1', 'lc_band_lab', f.deps)).toEqual({ ok: false, itemId: 'lc_band_lab', reason: 'owned' });
    expect([f.st.lc, f.st.charges, [...f.st.keys]]).toEqual([250, 1, [lcClosetKey('lc_band_lab', 'u1')]]);
  });
  it('too few Lab Credits: nothing charged, nothing granted', async () => {
    const f = fake(100);
    expect(await buyLcLook(f.db, 'u1', 'lc_top_lab', f.deps)).toEqual({ ok: false, itemId: 'lc_top_lab', reason: 'insufficient_funds' });
    expect([f.st.lc, f.st.owned.size]).toEqual([100, 0]);
  });
  it('an earned-only look, a coin look or junk is not for sale; off: refused before anything is read', async () => {
    const f = fake(10_000);
    for (const id of [TRAINING_KIT[0].look.itemId, CHAPTER_LOOKS.ch01.itemId, FRIENDS_LADDER[0].look.itemId, 'cap_nexus', '', 'x']) {
      expect((await buyLcLook(f.db, 'u1', id, f.deps)).ok).toBe(false);
    }
    expect(await buyLcLook(f.db, 'u1', 'lc_band_lab', { ...f.deps, on: () => false })).toEqual({ ok: false, itemId: 'lc_band_lab', reason: 'off' });
    expect([f.st.charges, f.st.owned.size]).toEqual([0, 0]);
  });
});
