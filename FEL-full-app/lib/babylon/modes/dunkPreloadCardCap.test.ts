// lane/dunk-card (2026-12-16): the "Getting the contest ready" card leaves with the preload's cap and does not come back.
//
// trydunk-bytes' finding (docs/FEEL-PANEL.md, "A finding, not changed"): on a device slower than PRELOAD_CAP_MS, the cap lifts
// the hold and clears the card (preloadReady: null), then the preload's later steps, still loading, wrote their progress again
// (0.5 → 1) and nothing cleared it a second time: the card sat at 100 % for the rest of the night, on /play/dunk and /try.
//
// This runs DunkMode's own preloadContestSet (its source, transpiled, every step it awaits stubbed) on a fake clock, so a change
// to the function is what is tested, not a copy of it. A slow device: the onlookers settle at 24 s, past the 20 s cap.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRELOAD_BURSTS, PRELOAD_CAP_MS } from './dunkContestDefer';

const dunk = readFileSync(path.join(__dirname, 'DunkMode.ts'), 'utf8');
const between = (s: string, a: string, b: string) => { const i = s.indexOf(a); expect(i, a).toBeGreaterThan(-1); const j = s.indexOf(b, i); expect(j, b).toBeGreaterThan(i); return s.slice(i, j); };
const src = between(dunk, 'async function preloadContestSet(ctx: ModeContext)', '\n  /** RUNUP-STALL-3: resolves on the scene');
const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;

const DEPS = ['heldForDunk1', 'dunk1OnTry', 'setMaskOnePerFrame', 'dunkVenue', 'nextFrameOf', 'bringRival', 'Onlookers', 'prespawnFinalists',
  'rival', 'finalistBodies', 'motionFor', 'feel', 'PRELOAD_WARM_CLEAR', 'EffectsKit', 'PRELOAD_BURSTS', 'Vector3', 'warmSceneShaders', 'PRELOAD_CAP_MS'] as const;

/** One night's preload: DunkMode's function with its steps stubbed; `onlookersAt` is when the onlookers settle (ms after the start). */
function night(onlookersAt: number) {
  const card: (number | null)[] = [];   // every preloadReady write, in order: a number shows the card at that %, null clears it
  const done: string[] = [];
  const ctx = { scene: { isDisposed: false }, setHud: (p: { preloadReady?: number | null }) => { if ('preloadReady' in p) card.push(p.preloadReady ?? null); } };
  const later = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const deps: Record<(typeof DEPS)[number], unknown> = {
    heldForDunk1: () => false, dunk1OnTry: async () => {}, setMaskOnePerFrame: () => {},
    dunkVenue: { paceDressing: () => {}, mountDressing: async () => { done.push('dressing'); } },
    nextFrameOf: () => later(16),
    bringRival: async () => { await later(1000); done.push('rival'); },
    Onlookers: { settled: async () => { await later(Math.max(0, onlookersAt - 1000)); done.push('onlookers'); } },
    prespawnFinalists: async () => { await later(500); done.push('finalists'); },
    rival: null, finalistBodies: new Map(), motionFor: () => {},
    feel: (_id: string, def: number) => def, PRELOAD_WARM_CLEAR: 1,
    EffectsKit: { clearWarmBursts: () => ({ dispose: () => {} }), burst: () => {} }, PRELOAD_BURSTS,
    Vector3: class { constructor(..._a: number[]) {} },
    warmSceneShaders: async () => { await later(300); done.push('shaders'); return 12; },
    PRELOAD_CAP_MS,
  };
  const make = new Function(...DEPS, `let preloadHold = false;\n${js}\nreturn preloadContestSet;`);
  const preload = make(...DEPS.map((k) => deps[k])) as (c: typeof ctx) => Promise<void>;
  const run = preload(ctx);
  return { card, done, run, shown: () => card.length > 0 && card[card.length - 1] !== null };
}

beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'info').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('lane/dunk-card: the preload card past the cap', () => {
  it('a device slower than the cap: the cap clears the card, and the steps still loading do not bring it back', async () => {
    expect(PRELOAD_CAP_MS).toBe(20000);   // the cap is tuned: this lane does not move it
    const n = night(24000);
    await vi.advanceTimersByTimeAsync(PRELOAD_CAP_MS - 1);
    expect(n.shown()).toBe(true);   // the first runway is held, the card up (0, 15 %, 20 %)
    await vi.advanceTimersByTimeAsync(1);
    await n.run;   // the cap: the hold lifts
    expect(n.card[n.card.length - 1]).toBeNull();
    expect(n.shown()).toBe(false);
    await vi.advanceTimersByTimeAsync(30000);   // the rest of the night
    expect(n.done).toEqual(['rival', 'dressing', 'onlookers', 'finalists', 'shaders']);   // the preload keeps loading; its result lands
    expect(n.card.slice(n.card.indexOf(null))).toEqual([null]);   // FAILS before lane/dunk-card: 0.5, 0.65, 0.7, 1 were written after the null
    expect(n.shown()).toBe(false);
  });
  it('a device inside the cap: the card shows every step to 100 % and then goes, as before', async () => {
    const n = night(3000);
    await vi.advanceTimersByTimeAsync(10000);
    await n.run;
    expect(n.card).toEqual([0, 0.15, 0.2, 0.5, 0.65, 0.7, 1, null]);
    expect(n.done).toEqual(['rival', 'dressing', 'onlookers', 'finalists', 'shaders']);
    await vi.advanceTimersByTimeAsync(PRELOAD_CAP_MS);   // the cap's timer firing later changes nothing
    expect(n.card).toEqual([0, 0.15, 0.2, 0.5, 0.65, 0.7, 1, null]);
  });
});
