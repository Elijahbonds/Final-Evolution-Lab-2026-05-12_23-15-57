// quality pass 30, plan item #55 (late dressing): the queue, its driver, the switch and the timing record. Pure: no scene.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LATE_DRESSING, LATE_DRESSING_BUDGET_MS, LATE_DRESSING_MAX_SPREAD_MS, LATE_DRESSING_PILOTS, LateDressingQueue, _resetDressingRecords, dressingRecords, dressingSummary,
  driveLateDressing, lateDressingOn, noteLateDressing, timeDressing, type LateFrameHost,
} from './lateDressing';
import { SETTLE_MS } from '../scene/ShadowCache';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

/** A clock the test moves. */
const clock = () => { let t = 0; return { now: () => t, add: (ms: number) => { t += ms; } }; };
/** A stand-in scene: two observables. */
const host = () => {
  const frame = new Set<() => void>(), gone = new Set<() => void>();
  const h: LateFrameHost = {
    onBeforeRenderObservable: { add: (fn) => { frame.add(fn); return fn; }, remove: (o: never) => frame.delete(o as () => void) },
    onDisposeObservable: { add: (fn) => { gone.add(fn); return fn; }, remove: (o: never) => gone.delete(o as () => void) },
  };
  return { h, render: () => { for (const f of [...frame]) f(); }, dispose: () => { for (const f of [...gone]) f(); }, frames: frame, gones: gone };
};

afterEach(() => { resetFeelForTests(); _resetDressingRecords(); vi.restoreAllMocks(); });

describe('the switch', () => {
  it('ships 0, and at 0 no mode builds late', () => {
    expect(LATE_DRESSING).toBe(0);
    for (const id of ['freerun', 'threepoint', 'onevone', 'sprint', '']) expect(lateDressingOn(id)).toBe(false);
  });
  it('on, it reaches the pilot modes and no other', () => {
    setFeelUser(true); setFeelSession(null); expect(setFeelOverride('perf.lateDressing', 1)).toBe(1);
    expect([...LATE_DRESSING_PILOTS]).toEqual(['freerun']);
    expect(lateDressingOn('freerun')).toBe(true);
    for (const id of ['threepoint', 'onevone', 'sprint', 'dunk', 'freerun-rival', '']) expect(lateDressingOn(id)).toBe(false);
  });
  it('the budget is a few milliseconds of a 60 fps frame (a guess, held here so a change is seen)', () => {
    expect(LATE_DRESSING_BUDGET_MS).toBe(3);
    expect(new LateDressingQueue().budgetMs).toBe(LATE_DRESSING_BUDGET_MS);
  });
  it('the pilot calls the one-call build when the switch is off, with the arguments it always passed', () => {
    const src = readFileSync(join(process.cwd(), 'lib/babylon/modes/FreeRunMode.ts'), 'utf8');
    expect(src).toContain(": timeDressing('freerun', () => mountFreeRunDressing(ctx.scene, S.track.id, S.pieces, dressTier, S.track.world.colors));");
    expect(src).toContain("const dressTier = (ctx.scene.metadata as { felTier?: string } | null)?.felTier;");
    expect(src).toContain("S.vis.dress = lateDressingOn('freerun')");
    expect(src.match(/mountFreeRunDressingLate\(/g)).toHaveLength(1);
  });
});

describe('the queue', () => {
  it('runs in the order added, as many a frame as the budget holds, and always at least one', () => {
    const c = clock();
    const q = new LateDressingQueue({ budgetMs: 3, now: c.now });
    const ran: number[] = [];
    for (let i = 0; i < 7; i++) q.add(() => { ran.push(i); c.add(1); });
    expect(q.state).toBe('waiting'); expect(q.pending).toBe(7);
    expect(q.tick()).toBe(3); expect(ran).toEqual([0, 1, 2]); expect(q.state).toBe('running');
    expect(q.tick()).toBe(3); expect(q.tick()).toBe(1);
    expect(ran).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(q.state).toBe('done'); expect(q.pending).toBe(0);
    expect(q.stats).toMatchObject({ tasks: 7, ran: 7, frames: 3, workMs: 7, longestTaskMs: 1, longestFrameMs: 3, errors: 0, startAt: 0, endAt: 7 });
  });
  it('a step longer than the budget still runs whole, alone in its frame', () => {
    const c = clock();
    const q = new LateDressingQueue({ budgetMs: 3, now: c.now });
    const ran: string[] = [];
    q.add(() => { ran.push('long'); c.add(40); }); q.add(() => { ran.push('a'); c.add(1); }); q.add(() => { ran.push('b'); c.add(1); });
    expect(q.tick()).toBe(1); expect(ran).toEqual(['long']);
    expect(q.tick()).toBe(2);
    expect(q.stats.longestTaskMs).toBe(40); expect(q.stats.longestFrameMs).toBe(40);
  });
  it('half made for too long, the next frame finishes it: before a phone shadow cache would take the loose pieces in', () => {
    expect(LATE_DRESSING_MAX_SPREAD_MS).toBe(1000);
    expect(LATE_DRESSING_MAX_SPREAD_MS).toBeLessThan(SETTLE_MS);
    expect(new LateDressingQueue().maxSpreadMs).toBe(LATE_DRESSING_MAX_SPREAD_MS);
    const c = clock();
    const q = new LateDressingQueue({ budgetMs: 1, maxSpreadMs: 1000, now: c.now });
    let n = 0; for (let i = 0; i < 50; i++) q.add(() => { n++; c.add(1); });
    q.tick(); expect(n).toBe(1);
    c.add(499); q.tick(); expect(n).toBe(2);          // a paused game: a frame every half second
    c.add(499); q.tick(); expect(n).toBe(50);         // 1 s after the first slice: all of it, now
    expect(q.state).toBe('done');
    // and a build that keeps its pace is never hurried
    const c2 = clock();
    const q2 = new LateDressingQueue({ budgetMs: 1, maxSpreadMs: 1000, now: c2.now });
    for (let i = 0; i < 30; i++) q2.add(() => { c2.add(1); });
    const perFrame: number[] = [];
    while (!q2.finished) { perFrame.push(q2.tick()); c2.add(15); }
    expect(perFrame).toEqual(new Array(30).fill(1));
  });
  it('a zero budget is one step a frame', () => {
    const q = new LateDressingQueue({ budgetMs: 0, now: () => 0 });
    let n = 0; for (let i = 0; i < 3; i++) q.add(() => { n++; });
    expect(q.tick()).toBe(1); expect(q.tick()).toBe(1); expect(q.tick()).toBe(1);
    expect(n).toBe(3); expect(q.state).toBe('done');
  });
  it('done resolves once the last step ran; add and tick do nothing after', async () => {
    const q = new LateDressingQueue({ now: () => 0 });
    q.add(() => {});
    let how = '';
    void q.done.then((h) => { how = h; });
    await Promise.resolve(); expect(how).toBe('');
    q.tick();
    expect(await q.done).toBe('done'); expect(how).toBe('done');
    let late = false;
    expect(q.add(() => { late = true; })).toBe(false);
    expect(q.tick()).toBe(0); expect(late).toBe(false); expect(q.stats.tasks).toBe(1);
  });
  it('an empty queue ends on its first tick', async () => {
    const q = new LateDressingQueue({ now: () => 5 });
    expect(q.tick()).toBe(0);
    expect(await q.done).toBe('done'); expect(q.stats.frames).toBe(0);
  });
  it('cancel drops what is left, resolves done with "cancelled", and is safe twice', async () => {
    const c = clock();
    const q = new LateDressingQueue({ budgetMs: 1, now: c.now });
    const ran: number[] = [];
    for (let i = 0; i < 5; i++) q.add(() => { ran.push(i); c.add(1); });
    q.tick();
    q.cancel(); q.cancel();
    expect(await q.done).toBe('cancelled');
    expect(q.tick()).toBe(0); expect(ran).toEqual([0]); expect(q.pending).toBe(0); expect(q.state).toBe('cancelled');
    expect(q.add(() => {})).toBe(false);
  });
  it('a step that cancels the queue stops the rest of that frame too', () => {
    const q = new LateDressingQueue({ budgetMs: 100, now: () => 0 });
    const ran: number[] = [];
    q.add(() => { ran.push(0); }); q.add(() => { ran.push(1); q.cancel(); }); q.add(() => { ran.push(2); });
    q.tick();
    expect(ran).toEqual([0, 1]); expect(q.state).toBe('cancelled');
  });
  it('a step that throws is counted and skipped; the rest still runs', () => {
    const errors: unknown[] = [];
    const q = new LateDressingQueue({ budgetMs: 100, now: () => 0, onError: (e) => errors.push(e) });
    const ran: number[] = [];
    q.add(() => { ran.push(0); }); q.add(() => { throw new Error('a prop failed'); }); q.add(() => { ran.push(2); });
    expect(() => q.tick()).not.toThrow();
    expect(ran).toEqual([0, 2]); expect(q.stats.errors).toBe(1); expect(errors).toHaveLength(1); expect(q.state).toBe('done');
  });
  it('flush runs everything now, whatever the budget', () => {
    const c = clock();
    const q = new LateDressingQueue({ budgetMs: 1, now: c.now });
    let n = 0; for (let i = 0; i < 9; i++) q.add(() => { n++; c.add(5); });
    q.flush();
    expect(n).toBe(9); expect(q.state).toBe('done'); expect(q.stats.frames).toBe(1);
  });
  it('the same steps and the same clock give the same frames every time', () => {
    const run = (): number[] => {
      const c = clock();
      const q = new LateDressingQueue({ budgetMs: 3, now: c.now });
      for (let i = 0; i < 20; i++) q.add(() => { c.add(0.5 + (i % 4)); });
      const perFrame: number[] = [];
      while (!q.finished) perFrame.push(q.tick());
      return perFrame;
    };
    expect(run()).toEqual(run());
  });
});

describe('the driver', () => {
  it('ticks once a frame, waits while the gate is shut, and lets go of the scene when the queue ends', () => {
    const c = clock(), s = host();
    const q = new LateDressingQueue({ budgetMs: 1, now: c.now });
    const ran: number[] = [];
    for (let i = 0; i < 3; i++) q.add(() => { ran.push(i); c.add(1); });
    let open = false;
    driveLateDressing(s.h, q, () => open);
    s.render(); s.render();
    expect(ran).toEqual([]); expect(q.state).toBe('waiting');
    open = true;
    s.render(); expect(ran).toEqual([0]);
    s.render(); s.render(); expect(ran).toEqual([0, 1, 2]); expect(q.state).toBe('done');
    expect(s.frames.size).toBe(0); expect(s.gones.size).toBe(0);
    s.render(); expect(ran).toEqual([0, 1, 2]);
  });
  it('the scene going away cancels what is left and nothing runs again', async () => {
    const c = clock(), s = host();
    const q = new LateDressingQueue({ budgetMs: 1, now: c.now });
    const ran: number[] = [];
    for (let i = 0; i < 4; i++) q.add(() => { ran.push(i); c.add(1); });
    driveLateDressing(s.h, q);
    s.render();
    s.dispose();
    expect(await q.done).toBe('cancelled');
    s.render();
    expect(ran).toEqual([0]); expect(s.frames.size).toBe(0); expect(s.gones.size).toBe(0);
  });
  it('a queue cancelled by its owner lets go of the scene', async () => {
    const s = host();
    const q = new LateDressingQueue({ now: () => 0 });
    q.add(() => {});
    driveLateDressing(s.h, q, () => false);
    q.cancel();
    await q.done; await Promise.resolve();
    expect(s.frames.size).toBe(0); expect(s.gones.size).toBe(0);
  });
  it('a gate that throws is a shut gate', () => {
    const s = host();
    const q = new LateDressingQueue({ now: () => 0 });
    let n = 0; q.add(() => { n++; });
    driveLateDressing(s.h, q, () => { throw new Error('no phase'); });
    expect(() => s.render()).not.toThrow(); expect(n).toBe(0);
  });
});

describe('the timing record', () => {
  it('the switch-off path: the build runs once, its value comes back, and its time is kept', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    const c = clock();
    let calls = 0;
    const out = timeDressing('freerun', () => { calls++; c.add(12); return { tag: 'handle' }; }, c.now);
    expect(calls).toBe(1); expect(out).toEqual({ tag: 'handle' });
    expect(dressingRecords()).toEqual([{ modeId: 'freerun', how: 'load', askedAt: 0, endAt: 12, workMs: 12, frames: 1, tasks: 1, longestTaskMs: 12, longestFrameMs: 12 }]);
  });
  it('a build that throws still throws (the mode fails exactly as before)', () => {
    expect(() => timeDressing('freerun', () => { throw new Error('boom'); })).toThrow('boom');
    expect(dressingRecords()).toHaveLength(0);
  });
  it('the late path: the record is the queue own numbers, once it ends', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const c = clock();
    const q = new LateDressingQueue({ budgetMs: 3, now: c.now });
    for (let i = 0; i < 4; i++) q.add(() => { c.add(2); });
    noteLateDressing('freerun', q, 0);
    c.add(100);
    while (!q.finished) q.tick();
    await q.done; await Promise.resolve();
    expect(dressingRecords()).toEqual([{ modeId: 'freerun', how: 'late', askedAt: 0, endAt: 108, workMs: 8, frames: 2, tasks: 4, longestTaskMs: 2, longestFrameMs: 4 }]);
    expect(String(info.mock.calls.at(-1)?.[0])).toMatch(/^\[FEL-LOAD\] freerun dressing 8\.0 ms after READY, over 2 frames/);
  });
  it('a cancelled build is kept as cancelled, and only the last 24 records stay', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    const q = new LateDressingQueue({ now: () => 0 });
    q.add(() => {}); noteLateDressing('freerun', q, 0); q.cancel();
    await q.done; await Promise.resolve();
    expect(dressingRecords().at(-1)?.how).toBe('cancelled');
    for (let i = 0; i < 40; i++) timeDressing('freerun', () => i, () => i);
    expect(dressingRecords()).toHaveLength(24);
  });
  it('the summary: READY, the dressing READY waited for, the dressing that moved behind it', () => {
    const marks = [{ stage: 'load.begin', at: 1000 }, { stage: 'load.end', at: 3000 }, { stage: 'ready', at: 3200 }];
    const rec = (how: 'load' | 'late' | 'cancelled', askedAt: number, endAt: number, workMs: number) => ({ modeId: 'freerun', how, askedAt, endAt, workMs, frames: 1, tasks: 1, longestTaskMs: workMs, longestFrameMs: workMs });
    // off: the dressing is inside the load; a track picked later is a rebuild and is not the load's
    expect(dressingSummary(marks, [rec('load', 2900, 2960, 60), rec('load', 9000, 9050, 50)], 'freerun'))
      .toEqual({ readyAtMs: 3200, dressingBeforeReadyMs: 60, dressingAfterReadyMs: 0, wholeAtMs: null });
    // on: nothing before READY, the slices after it, and when the last piece was in
    expect(dressingSummary(marks, [rec('late', 2900, 3420, 64), rec('cancelled', 5000, 5010, 4)], 'freerun'))
      .toEqual({ readyAtMs: 3200, dressingBeforeReadyMs: 0, dressingAfterReadyMs: 64, wholeAtMs: 3420 });
    expect(dressingSummary([], [rec('load', 1, 2, 1)], 'sprint')).toEqual({ readyAtMs: null, dressingBeforeReadyMs: 0, dressingAfterReadyMs: 0, wholeAtMs: null });
  });
});
