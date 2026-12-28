// ladderGate — plan #53's bar on the EXISTING quality ladder (quality pass 8). "Hold 60 fps where the phone allows, with 30
// fps as the floor, using the existing quality ladder." The ladder is lib/babylon/core/PerfGovernor.ts (its own tests pin each
// machine); this file holds the three things the QA gate needs of it, as whole-run simulations with no GPU:
//   1. EVERY non-dunk mode is on it (there is one mount point, and no mode can go round it);
//   2. it steps DOWN under slow frames and under heat, and never back up while the cause lasts;
//   3. it does not OSCILLATE: a load that sits on the edge moves it less and less, and a steady load moves it not at all.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { DEFAULT_GOVERNOR, GovernorCore, LADDER_HOLD_BACKOFF, LEVELS, MAX_LEVEL, type FpsCap, type GovernorState } from '@/lib/babylon/core/PerfGovernor';
import { guardPolicy } from '@/lib/babylon/core/perfGuard';
import { nonDunkModes, parseRegistry } from './qaModes';
import { FPS_FLOOR, FPS_TARGET } from './frameGate';

interface Change { t: number; level: number; cap: FpsCap; reason: string }
/** Feed `ms` of frames at one interval and one JS cost; the pacer's target follows the governor's cap, as perfGuard's does. */
function feed(g: GovernorCore, ms: number, intervalAt: (cap: FpsCap) => number, workMs: number, t: number): { t: number; changes: Change[] } {
  const changes: Change[] = [];
  const end = t + ms;
  while (t < end) {
    const cap = g.state.cap;
    const dt = intervalAt(cap);
    const s: GovernorState | null = g.frame(dt, workMs, t, 1000 / cap);
    t += dt;
    if (s) changes.push({ t, level: s.level, cap: s.cap, reason: s.reason });
  }
  return { t, changes };
}
const onTime = (cap: FpsCap) => 1000 / cap;
const late = (cap: FpsCap) => (1000 / cap) * 1.8;
/** Cheaper = a higher number: 30 fps is cheaper than 60, then each level down the ladder. */
const cost = (s: { level: number; cap: FpsCap }) => (s.cap === 30 ? 100 : 0) + s.level;

describe('#53: every non-dunk mode is on the ladder', () => {
  it('the harness mounts the guard once, for whatever mode it runs', () => {
    const h = readFileSync('lib/babylon/core/ModeHarness.ts', 'utf8');
    expect(h.match(/mountPerfGuard\(\{/g)?.length).toBe(1);
    expect(h).toMatch(/export async function runMode\(/);
  });

  it('no mode builds its own engine or render loop (so none can be off the ladder)', () => {
    const keys = parseRegistry(readFileSync('lib/babylon/modes/registry.ts', 'utf8'));
    expect(nonDunkModes(keys, 'registered').length).toBeGreaterThan(30);
    const offenders: string[] = [];
    for (const f of readdirSync('lib/babylon/modes')) {
      if (!f.endsWith('.ts') || /\.test\.ts$/.test(f)) continue;
      const src = readFileSync(`lib/babylon/modes/${f}`, 'utf8');
      if (/new (Engine|WebGPUEngine|NullEngine)\(|\.runRenderLoop\(/.test(src)) offenders.push(f);
    }
    expect(offenders).toEqual([]);
  });

  it('the guard governs a phone whatever the mode is: the policy reads the tier and the pointer, never a mode id', () => {
    expect(guardPolicy('mobile', true, null)).toEqual({ pacing: true, governor: true, hud: false });
    expect(guardPolicy('desktop', false, null)).toEqual({ pacing: false, governor: false, hud: false });
    expect(guardPolicy.length).toBe(3);
  });

  it('the ladder\'s two caps are the plan\'s target and floor', () => {
    const g = new GovernorCore();
    expect(g.state.cap).toBe(FPS_TARGET);
    const { changes } = feed(g, 600_000, late, 30, 0);
    expect(changes.at(-1)!.cap).toBe(FPS_FLOOR);
    expect(new Set(changes.map((c) => c.cap))).toEqual(new Set([60, 30]));
  });
});

describe('#53: the ladder steps down under slow frames and under heat', () => {
  it('slow frames: only ever cheaper, down to the bottom, and it stays there while they last', () => {
    const g = new GovernorCore();
    const { changes } = feed(g, 900_000, late, 30, 0);
    expect(changes.length).toBeGreaterThan(0);
    let prev = cost({ level: 0, cap: 60 });
    for (const c of changes) { expect(cost(c), c.reason).toBeGreaterThanOrEqual(prev); prev = cost(c); }
    // every distinct state on the way is the next rung: 60/0, 60/1, 60/2, then 30 fps, then the rest of the ladder
    expect([...new Set(changes.map((c) => `${c.cap}/${c.level}`))]).toEqual(['60/1', '60/2', '30/2', '30/3', '30/4']);
    expect(g.state).toMatchObject({ level: MAX_LEVEL, cap: 30 });
    expect(LEVELS[MAX_LEVEL].renderScale).toBeLessThan(LEVELS[0].renderScale);
  });

  it('heat: a thermal trip steps down, and a long cool spell of fast frames never climbs back above it or retries 60', () => {
    const g = new GovernorCore();
    let { t } = feed(g, 30_000, onTime, 3, 0);
    expect(g.state).toMatchObject({ level: 0, cap: 60 });
    const tripped = g.thermal(t);
    expect(tripped).toMatchObject({ thermal: true, cap: 30 });
    const floor = tripped.floor;
    const r = feed(g, 1_800_000, onTime, 2, t); t = r.t;
    expect(r.changes.every((c) => c.cap === 30 && c.level >= floor)).toBe(true);
    expect(g.state.cap).toBe(30);
    expect(g.state.level).toBeGreaterThanOrEqual(floor);
  });

  it('heat while already slow: the trip takes one more step, and that step becomes the floor', () => {
    const g = new GovernorCore({}, 30);
    let { t } = feed(g, 60_000, late, 30, 0);
    const before = g.state.level;
    expect(before).toBeGreaterThan(0);
    const s = g.thermal(t);
    expect(s.level).toBe(Math.min(MAX_LEVEL, before + 1));
    const r = feed(g, 1_200_000, onTime, 2, t);
    expect(Math.min(s.level, ...r.changes.map((c) => c.level))).toBe(s.floor);
  });
});

describe('#53: the ladder never oscillates', () => {
  it('a steady phone that holds 60 is never touched', () => {
    const g = new GovernorCore();
    expect(feed(g, 1_800_000, onTime, 4, 0).changes).toEqual([]);
  });

  it('a steady load in the band between "slow" and "headroom" is never touched either', () => {
    const g = new GovernorCore({}, 30);
    // every frame on time, JS at 70 % of the frame: not slow (under 90 %), not headroom (over 55 %)
    expect(feed(g, 1_800_000, onTime, (1000 / 30) * 0.7, 0).changes).toEqual([]);
  });

  /** Heavy for 12 s, then light until the ladder climbs one step; eight rounds. Returns each climb's wait and every change. */
  function edgeLoad(holdBackoff: boolean): { waits: number[]; all: Change[] } {
    const g = new GovernorCore({ holdBackoff }, 30);
    let t = 0;
    const waits: number[] = [];
    const all: Change[] = [];
    for (let k = 0; k < 8; k++) {
      const down = feed(g, 12_000, late, 30, t); t = down.t; all.push(...down.changes);
      const start = t;
      let climbed = false;
      while (t - start < 3_600_000 && !climbed) {
        const r = feed(g, 2_000, onTime, 3, t); t = r.t; all.push(...r.changes);
        climbed = r.changes.some((c) => c.reason.startsWith('headroom'));
      }
      if (climbed) waits.push(Math.round((t - start) / 1000));
    }
    return { waits, all };
  }

  it('a load on the edge, as shipped: a climb never comes inside the 20 s cooldown, and the wait backs off to its cap', () => {
    const { waits, all } = edgeLoad(false);
    console.log('[ladderGate] edge-load waits, as shipped (s):', waits.join(', '));
    expect(waits.length).toBe(8);
    for (const w of waits) expect(w).toBeGreaterThanOrEqual(20);
    expect(Math.max(...waits)).toBeGreaterThanOrEqual(waits[0] * 4);
    for (let i = 1; i < all.length; i++) {
      if (all[i].reason.startsWith('headroom') && !all[i - 1].reason.startsWith('headroom')) expect(all[i].t - all[i - 1].t).toBeGreaterThanOrEqual(20_000);
    }
    // THE FINDING (flagged in the pass report, fixed behind perf.ladderHoldBackoff): at its cap the back-off is forgiven by its
    // own length, so the waits fall back to the start instead of holding. Pinned so the day the default changes, this line says so.
    expect(waits.some((w, i) => i > 0 && w < waits[i - 1] / 2)).toBe(true);
  });

  it('the same load with perf.ladderHoldBackoff on: the back-off holds at its cap while the flapping lasts', () => {
    const { waits } = edgeLoad(true);
    console.log('[ladderGate] edge-load waits, holdBackoff on (s):', waits.join(', '));
    expect(waits.length).toBe(8);
    // once the back-off is at its 120 s cap it stays there (the wait is counted from the end of a 12 s heavy burst, and the
    // block from the last step down inside it: 120 s less up to those 12)
    for (let i = 1; i < waits.length; i++) expect(waits[i], `wait ${i}`).toBeGreaterThanOrEqual(120 - 12);
  });

  it('perf.ladderHoldBackoff on still forgives: two calm minutes at the top and the cooldown is back to 20 s', () => {
    const g = new GovernorCore({ holdBackoff: true }, 30);
    let t = 0;
    // flap until the back-off is at its cap
    for (let k = 0; k < 5; k++) { t = feed(g, 12_000, late, 30, t).t; t = feed(g, 400_000, onTime, 3, t).t; }
    // a long calm spell at the top, then one more heavy burst: the next climb is quick again
    t = feed(g, 900_000, onTime, 3, t).t;
    t = feed(g, 12_000, late, 30, t).t;
    const start = t;
    let climbed = false;
    while (t - start < 600_000 && !climbed) { const r = feed(g, 2_000, onTime, 3, t); t = r.t; climbed = r.changes.some((c) => c.reason.startsWith('headroom')); }
    expect(climbed).toBe(true);
    expect(t - start).toBeLessThan(60_000);
  });

  it('the switch ships off: the default config is the ladder as it was', () => {
    expect(LADDER_HOLD_BACKOFF).toBe(0);
    expect(DEFAULT_GOVERNOR.holdBackoff).toBe(false);
    expect(new GovernorCore().cfg.holdBackoff).toBe(false);
  });

  it('60 is retried a bounded number of times in a session, so a phone that cannot hold it settles at 30', () => {
    const g = new GovernorCore({}, 30);
    let t = 0, promotions = 0;
    for (let k = 0; k < 12; k++) {
      // at 30: plenty of headroom; at 60: it cannot keep up
      const r = feed(g, 600_000, (cap) => (cap === 60 ? late(60) : onTime(30)), 3, t); t = r.t;
      promotions += r.changes.filter((c) => c.reason.includes('try 60')).length;
    }
    expect(promotions).toBeGreaterThan(0);
    expect(promotions).toBeLessThanOrEqual(g.cfg.maxPromotions);
    expect(g.state.cap).toBe(30);
  });
});
