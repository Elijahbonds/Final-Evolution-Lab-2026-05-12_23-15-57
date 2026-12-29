// The phone budget table's rules, on fixtures (perf-guard, 2026-10-06). scripts/mobile-budget-tests.ts gates the shipped
// table; this holds the gate itself to its rules, so a loosened check fails here first.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkTable, budgetFor, type BudgetTable } from '../../../scripts/mobile-budget-tests';

const CEIL = { drawCalls: 600, activeMeshes: 400, skinnedBodies: 16, textureMb: 256, particles: 1500 };
const row = (m: Partial<typeof CEIL>, b?: Partial<typeof CEIL>) => {
  const measured = { drawCalls: 100, activeMeshes: 50, skinnedBodies: 4, textureMb: 100, particles: 10, ...m };
  const budget = b ? { ...measured, ...b } : Object.fromEntries(Object.entries(measured).map(([k, v]) => [k, budgetFor(v, 1.2, CEIL[k as keyof typeof CEIL])]));
  return { measured, budget: budget as typeof CEIL };
};
const table = (modes: BudgetTable['modes'], knownOver: BudgetTable['knownOver'] = {}): BudgetTable => ({
  measuredAt: '2026-10-06', probe: 'p', profile: 'x', headroom: 1.2, ceiling: CEIL, modes, knownOver,
});

describe('mobile budget rules', () => {
  it('the shipped table passes', () => {
    const t = JSON.parse(readFileSync(join(__dirname, 'mobileBudget.json'), 'utf8')) as BudgetTable;
    expect(checkTable(t).fail).toEqual([]);
  });
  it('a mode that grew past its budget fails', () => {
    const r = row({});
    r.measured.drawCalls = r.budget.drawCalls + 1;
    expect(checkTable(table({ a: r })).fail.join()).toMatch(/a\.drawCalls: measured .* over its budget/);
  });
  it('a budget raised past measured × headroom fails', () => {
    expect(checkTable(table({ a: row({}, { drawCalls: 400 }) })).fail.join()).toMatch(/a budget is a measurement/);
  });
  it('headroom stops at the ceiling', () => {
    expect(budgetFor(250, 1.2, 256)).toBe(256);
    expect(checkTable(table({ a: row({ textureMb: 250 }, { textureMb: 300 }) })).fail.join()).toMatch(/past the phone ceiling/);
  });
  it('a mode over the ceiling must be listed, and its budget is frozen at what it measured', () => {
    expect(budgetFor(284, 1.2, 256)).toBe(284);
    expect(checkTable(table({ a: row({ textureMb: 284 }) })).fail.join()).toMatch(/not listed in knownOver/);
    expect(checkTable(table({ a: row({ textureMb: 284 }) }, { a: ['textureMb'] })).fail).toEqual([]);
    expect(checkTable(table({ a: row({ textureMb: 284 }, { textureMb: 300 }) }, { a: ['textureMb'] })).fail.join()).toMatch(/frozen/);
  });
  it('a stale knownOver entry fails', () => {
    expect(checkTable(table({ a: row({}) }, { a: ['textureMb'] })).fail.join()).toMatch(/stale/);
  });
  it('an unmeasured table fails', () => {
    expect(checkTable({ ...table({ a: row({}) }), measuredAt: null }).fail.join()).toMatch(/measuredAt/);
  });
  // lane/skinned-count (owner 2026-12-03) made bodies count people; lane/phase1-finish (owner card v14, 2026-12-03: "Re-derive from
  // people counts (+20%)") re-derived the body budgets from those counts and removed the frozen skeleton-era list: a body budget takes
  // the two ordinary rules again — the measurement plus headroom, and the ceiling
  it('a body budget is the people count plus headroom: a skeleton-era budget over a people count fails', () => {
    // onevone: 4 people; its skeleton-era 15 is a raise now, the re-derived 5 (4 × 1.2, rounded up) passes
    expect(budgetFor(4, 1.2, CEIL.skinnedBodies)).toBe(5);
    expect(checkTable(table({ onevone: row({ skinnedBodies: 4 }, { skinnedBodies: 5 }) })).fail).toEqual([]);
    expect(checkTable(table({ onevone: row({ skinnedBodies: 4 }, { skinnedBodies: 15 }) })).fail.join()).toMatch(/onevone\.skinnedBodies: budget 15 .* not a raise/);
    // karate: 14 people; its skeleton-era 22 stood over the 16 ceiling, the re-derived budget stops at the ceiling
    expect(budgetFor(14, 1.2, CEIL.skinnedBodies)).toBe(16);
    expect(checkTable(table({ karate: row({ skinnedBodies: 14 }, { skinnedBodies: 16 }) })).fail).toEqual([]);
    expect(checkTable(table({ karate: row({ skinnedBodies: 14 }, { skinnedBodies: 22 }) })).fail.join()).toMatch(/karate\.skinnedBodies: budget 22 carries the mode past the phone ceiling/);
    // the measurement still has to fit under it
    expect(checkTable(table({ onevone: row({ skinnedBodies: 6 }, { skinnedBodies: 5 }) })).fail.join()).toMatch(/onevone\.skinnedBodies: measured 6 is over its budget 5/);
  });
  it('the shipped body budgets are re-derived: none stands over its people count plus headroom', () => {
    const t = JSON.parse(readFileSync(join(__dirname, 'mobileBudget.json'), 'utf8')) as BudgetTable;
    for (const [k, r] of Object.entries(t.modes)) {
      expect(r.budget.skinnedBodies, k).toBeLessThanOrEqual(budgetFor(r.measured.skinnedBodies, t.headroom, t.ceiling.skinnedBodies));
    }
  });
  // lane/phone-ktx2 (owner card v32, p-ktx2count: "count KTX2 at its real size"): textureMb is the GPU's real memory
  it('the shipped table counts textures in the GPU\'s unit (a KTX2 map at its block rate), and a table in another unit fails', () => {
    const t = JSON.parse(readFileSync(join(__dirname, 'mobileBudget.json'), 'utf8')) as BudgetTable;
    expect(t.textureUnit).toBe('gpu');
    expect(readFileSync(join(__dirname, '../../..', t.probe), 'utf8')).toMatch(/textureMb: Math\.round\(Number\(r\.texGpuMb/);
    expect(checkTable({ ...table({ a: row({}) }), textureUnit: 'rgba' }).fail.join()).toMatch(/textureUnit is "gpu"/);
    expect(checkTable({ ...table({ a: row({}) }), textureUnit: 'gpu' }).fail).toEqual([]);
  });
  // play-fixes-b (2026-12-24): /play/tiebreak plays TennisTiebreakMode, tennis's own court and bodies, so it is held to tennis's own row. The old
  // row (88 / 38 / 3 / 63 / 12) was measured on TiebreakMode, which no page mounts. Tennis re-measured moves both, or this fails.
  it('the tiebreak has no row of its own: it is the tennis court, on the tennis row', () => {
    const t = JSON.parse(readFileSync(join(__dirname, 'mobileBudget.json'), 'utf8')) as BudgetTable;
    expect(t.modes.tiebreak).toEqual(t.modes.tennis);
    const src = (f: string) => readFileSync(join(__dirname, '../../..', f), 'utf8');
    expect(src('app/play/tennis/_components/loader.tsx')).toContain("modeKey: 'tiebreak', def: t.TennisTiebreakMode");
    expect(src('app/play/tiebreak/page.tsx')).toContain('redirect(TIEBREAK_VARIANT_PATH)');
  });
});
