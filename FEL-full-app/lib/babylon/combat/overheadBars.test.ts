// lane/combat-hud: the bars over enemies — who shows one, and in what order the pool fills. Pure.
import { describe, expect, it } from 'vitest';
import { OVERHEAD_POOL, OVERHEAD_SHOW_SEC, planBars, wantsBar, type OverheadIn } from './overheadBars';

const e = (o: Partial<OverheadIn>): OverheadIn => ({ id: 'm', x: 0, y: 2, z: 0, hp: 50, hpMax: 100, sinceHitSec: 0, locked: false, ...o });
const on = () => ({ x: 100, y: 50 });

describe('overhead bars', () => {
  it('shown only while damaged and recently hit, or locked; never on a boss (it has the big bar) or the fallen', () => {
    expect(wantsBar(e({}))).toBe(true);
    expect(wantsBar(e({ hp: 100 }))).toBe(false);                                     // untouched: no clutter
    expect(wantsBar(e({ hp: 100, locked: true }))).toBe(true);                         // locked: always
    expect(wantsBar(e({ sinceHitSec: OVERHEAD_SHOW_SEC + 0.1 }))).toBe(false);         // the bar fades with the fight
    expect(wantsBar(e({ boss: true, locked: true }))).toBe(false);
    expect(wantsBar(e({ hp: 0, locked: true }))).toBe(false);
  });
  it('the locked bar first, then the most recently hit; never more than the pool; off-screen skipped', () => {
    const list = Array.from({ length: 20 }, (_, i) => e({ id: `m${i}`, sinceHitSec: i * 0.1 }));
    list.push(e({ id: 'lock', sinceHitSec: 3, locked: true }));
    const out = planBars(list, on);
    expect(out.length).toBe(OVERHEAD_POOL);
    expect(out[0].id).toBe('lock');
    expect(out[1].id).toBe('m0');
    expect(planBars([e({ id: 'a' })], () => null)).toEqual([]);
    expect(planBars([e({ hp: 25 })], on)[0].fill01).toBe(0.25);
  });
});
