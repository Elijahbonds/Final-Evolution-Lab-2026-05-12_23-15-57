#!/usr/bin/env -S npx tsx
// SANCTUARY HEADLESS VISIT SIM (lane/sanctuary, 2026-11-25; docs/SANCTUARY-PLAN.md §4, slices 1–2's bar). No browser, deterministic: it
// runs the garden's own pure parts — the roster, the life sim, the care rules and the save — the way the mode runs them, over a week of
// daily visits on a fake device store, and holds:
//   * THE LOOP. A daily visit (pick fruit, feed, pet, play) raises hearts day by day, at most the daily cap a day, and the creature
//     greets you once it likes you (a resident that did not, on day 1, does by the end of the week).
//   * CARE MAKES PARTNERS STRONGER (slice 3, ON since the owner's pick of 2026-12-01): a week of visits trains the partner (its stage
//     moves) and raises its bond, never past the day's caps; the player, the story's own fields and every flag outside `sanctuary.*`
//     are byte-identical. With both switches off (the slice-2 control) the partner is byte-identical too.
//   * COZY. A month away: hearts kept, the mood back to rest, never below.
//   * ITS OWN CONTROL: the same week with the daily cap removed must break the cap's check — a guard that cannot see what it guards fails.
//
//   npx tsx scripts/sanctuary-tests.ts
import { emptyAdventureSave, type AdventureSave } from '../lib/babylon/adventure/contracts';
import { createCreaturePartner } from '../lib/babylon/adventure/partner/defs';
import { ADVENTURE_SAVE_KEY, loadAdventureSave, type SaveStorage } from '../lib/babylon/adventure/save/deviceStore';
import { adventureSavePolicy } from '../lib/babylon/adventure/save/policy';
import { storeAdventureSave } from '../lib/babylon/adventure/save/deviceStore';
import { AFF_DAY_CAP, MOOD_REST, applyCare, greets, hearts, settle, type CareAction, type CareState } from '../lib/sanctuary/care';
import { GardenLife, SANCTUARY_NOTICE_M } from '../lib/sanctuary/life';
import { ARRIVAL, FRUIT_TREES } from '../lib/sanctuary/layout';
import { gardenRoster } from '../lib/sanctuary/roster';
import { GardenKeeper, basketTotal, readBasket, readCare, withBasket, withCare } from '../lib/sanctuary/save';
import { CARE_BOND_DAY, SANCTUARY_CARE_BOND_ON, SANCTUARY_CARE_TRAIN_ON, SANCTUARY_CARE_TRAIN_SCALE, SANCTUARY_TRAIN_DAY_XP, growFromCare, readTrainDay } from '../lib/sanctuary/growth';

let passed = 0, failed = 0;
function ok(cond: boolean, what: string): void { if (cond) { passed++; console.log(`  ✓ ${what}`); } else { failed++; console.log(`  ✗ ${what}`); } }

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 25, 17, 0, 0);
function memory(): SaveStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); } };
}

/** One visit, the way SanctuaryMode runs it: load, walk to a tree and pick, then care for everyone near; the keeper stores. */
function visit(storage: SaveStorage, now: number, o: { cap: boolean; grow: boolean }): { hearts: Record<string, number>; greeted: string[]; trainXp: number } {
  const keeper = new GardenKeeper({ now: () => now, policy: adventureSavePolicy({ signedIn: false }), storage });
  const partner = keeper.doc.partner!;
  const roster = gardenRoster(partner, keeper.doc, { residents: true });
  const care = new Map<string, CareState>();
  for (const d of roster) care.set(d.id, settle(readCare(keeper.doc, d.id, now, d.kind === 'partner'), now));
  const greeted = roster.filter((d) => greets(care.get(d.id)!, d.kind === 'partner')).map((d) => d.id);
  const life = new GardenLife(roster, (id) => greets(care.get(id)!, id === 'partner'));
  const basket = readBasket(keeper.doc);
  // pick: stand under the first three trees
  for (const tr of FRUIT_TREES.slice(0, 3)) {
    for (let k = 0; k < 3 && basketTotal(basket) < 6; k++) basket[tr.fruit]++;
  }
  keeper.update((sv) => withBasket(sv, basket));
  let t = 0;
  const step = (sec: number) => { for (let s = 0; s < sec; s += 1 / 30) { life.step(1 / 30, { x: ARRIVAL.pos.x, z: ARRIVAL.pos.z, yaw: 0 }, { noticeM: SANCTUARY_NOTICE_M }); t += 1 / 30; } };
  step(2);
  for (const d of roster) {
    // a tap-happy visit: a fruit, then 24 more pets and plays (the daily cap is what keeps this from being worth more than a calm one)
    const actions: CareAction[] = ['feed', ...Array.from({ length: 24 }, (_, i): CareAction => (i % 3 === 2 ? 'play' : 'pet'))];
    for (const action of actions) {
      const kind = (['red', 'blue', 'gold'] as const).find((k) => basket[k] > 0);
      if (action === 'feed' && !kind) continue;
      const r = applyCare(care.get(d.id)!, action, { nowMs: now + t * 1000, tSec: t, lastSec: null, fruit: kind });
      let st = r.state;
      if (!o.cap) st = { ...st, affDay: 0 };   // THE CONTROL: no daily cap
      care.set(d.id, st);
      if (r.outcome === 'ok') {
        if (action === 'feed' && kind) basket[kind]--;
        keeper.update((sv) => withCare(withBasket(sv, basket), d.id, st));
        // the partner grows from care the mode's way (growth.ts growFromCare), with the switches as shipped
        if (o.grow && d.kind === 'partner') keeper.update((sv) => growFromCare(sv, action, kind, now + t * 1000, { train: SANCTUARY_CARE_TRAIN_ON >= 0.5, bond: SANCTUARY_CARE_BOND_ON >= 0.5, scale: SANCTUARY_CARE_TRAIN_SCALE })?.save ?? null);
      }
      step(5.2);
    }
  }
  return { hearts: Object.fromEntries(roster.map((d) => [d.id, hearts(care.get(d.id)!.aff)])), greeted, trainXp: readTrainDay(keeper.doc).xp };
}

function week(o: { cap: boolean; grow: boolean }) {
  const storage = memory();
  const start: AdventureSave = { ...emptyAdventureSave(T0), partner: createCreaturePartner({ id: 'partner', speciesId: 'gardenite' }) };
  start.story.flags['coast.log.reefstone'] = 2;
  start.story.flags['story.flag.example'] = 'kept';
  storeAdventureSave(start, { now: T0, policy: adventureSavePolicy({ signedIn: false }), storage });
  const before = loadAdventureSave({ now: T0, storage }).save;
  const days: ReturnType<typeof visit>[] = [];
  for (let d = 0; d < 7; d++) days.push(visit(storage, T0 + d * DAY, o));
  const after = loadAdventureSave({ now: T0 + 7 * DAY, storage }).save;
  return { storage, before, after, days };
}

console.log('sanctuary: a week of daily visits');
const w = week({ cap: true, grow: true });
const first = w.days[0], last = w.days[6];
ok(first.hearts.partner === 1 && last.hearts.partner >= 4, `your partner's hearts grow day by day (day 1: ${first.hearts.partner}, day 7: ${last.hearts.partner})`);
ok(w.days.every((d, i) => i === 0 || d.hearts['res.cinderpup'] >= w.days[i - 1].hearts['res.cinderpup']), 'hearts never go down');
const capOk = w.days.every((d, i) => i === 0 || d.hearts['res.cinderpup'] - w.days[i - 1].hearts['res.cinderpup'] <= Math.ceil(AFF_DAY_CAP / 20));
ok(capOk, `at most the daily cap's worth of affinity a day (${AFF_DAY_CAP}, under a heart)`);
ok(!first.greeted.includes('res.cinderpup') && last.greeted.includes('res.cinderpup'), 'a resident that was shy on day 1 runs to greet you by day 7');
ok(first.greeted.includes('vis.reefstone') === false && last.greeted.includes('vis.reefstone'), 'so does a Coast creature you befriended');

console.log('sanctuary: care makes partners stronger (owner 2026-12-01: ON), within the day\'s caps');
ok(SANCTUARY_CARE_TRAIN_ON === 1 && SANCTUARY_CARE_BOND_ON === 1, 'care training and care bond ship ON');
const st0 = w.before.partner!.creature!.stage, st7 = w.after.partner!.creature!.stage;
ok(st7 > st0 && st7 - st0 <= 7, `a week of care moves the partner's stage (${st0} -> ${st7}), never more than a stage a day`);
const bondGain = w.after.partner!.bond - w.before.partner!.bond;
ok(bondGain > 0 && bondGain <= 7 * CARE_BOND_DAY + 1e-9, `the bond rises (${bondGain.toFixed(1)} in 7 days), at most ${CARE_BOND_DAY} a day`);
ok(w.days.every((d) => d.trainXp <= SANCTUARY_TRAIN_DAY_XP + 1e-9), `training XP never passes ${SANCTUARY_TRAIN_DAY_XP} a day (most: ${Math.max(...w.days.map((d) => d.trainXp)).toFixed(2)})`);
ok(JSON.stringify(w.after.player) === JSON.stringify(w.before.player) && JSON.stringify(w.after.br) === JSON.stringify(w.before.br), 'the player (level, XP, training) and the BR record are untouched');
const strip = (s: AdventureSave) => Object.fromEntries(Object.entries(s.story.flags).filter(([k]) => !k.startsWith('sanctuary.')));
ok(JSON.stringify(strip(w.after)) === JSON.stringify(strip(w.before)), 'every flag outside sanctuary.* is untouched');
ok(JSON.stringify({ ...w.after.story, flags: null }) === JSON.stringify({ ...w.before.story, flags: null }), 'the story itself (chapter, beat, checkpoint) is untouched');
const off = week({ cap: true, grow: false });
ok(JSON.stringify(off.after.partner) === JSON.stringify(off.before.partner), 'CONTROL: with both switches off, the partner is byte-identical after a week of care (slice 2)');
ok((w.storage.map.get(ADVENTURE_SAVE_KEY) ?? '').length < 6000, `the save stays small (${(w.storage.map.get(ADVENTURE_SAVE_KEY) ?? '').length} bytes)`);

console.log('sanctuary: a month away');
const away = settle(readCare(w.after, 'partner', T0 + 7 * DAY, true), T0 + 37 * DAY);
const was = readCare(w.after, 'partner', T0 + 7 * DAY, true);
ok(away.aff === was.aff, `hearts kept (${hearts(away.aff)})`);
ok(away.mood === MOOD_REST, `the mood rests at ${MOOD_REST}, never below`);

console.log('sanctuary: the control');
const c = week({ cap: false, grow: true });
const jump = Math.max(...c.days.map((d, i) => (i ? d.hearts['res.cinderpup'] - c.days[i - 1].hearts['res.cinderpup'] : d.hearts['res.cinderpup'])));
ok(jump > Math.ceil(AFF_DAY_CAP / 20), `CONTROL: without the daily cap a single visit is worth ${jump} hearts — the cap's check sees it`);

console.log(`\nsanctuary: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
