// lateDressing — plan item #55, "arena streaming" (quality pass 30, 2026-12-28).
//
// The owner's reading (docs/OWNER-DECISIONS.md, 2026-12-28): LATE DRESSING. "The playable arena first, scenery and props
// just after. Measure first, switch off." This is option A of the design note in docs/QA-GATE-RUNBOOK.md (#55).
//
// Three small things live here, none of them tied to a mode:
//   1. the switch (`perf.lateDressing`, ships 0) and the list of pilot modes it reaches;
//   2. a queue of thunks that runs a few milliseconds of them a frame (an injected clock, cancel, a done promise), and
//      the little driver that ticks it from a scene's frame and cancels it when the scene goes;
//   3. a timing record of every dressing build (at load, or late), so the saving can be read before anyone trusts it.
//
// A mode adopts it with one wrap: build what play reads, then hand its existing dressing calls to a queue.
// Nothing here knows Babylon: the driver takes any object with the two observables a Scene has.
//
// NOT MEASURED. Nothing here was run on a phone or seen on a screen. The budget below is a guess.

import { feel } from '@/lib/feel-panel/feel';

/** perf.lateDressing: 0 = every mode builds its dressing inside load(), as before. 1 = the pilot modes build it after READY. */
export const LATE_DRESSING = 0;

/** assumption: the milliseconds of dressing work a frame may start. A 60 fps frame is 16.7 ms; 3 ms leaves the game its
 *  frame on the phones measured so far. A guess: nobody has felt it. A task is never cut short, so a frame can run over
 *  by the length of its last task. */
export const LATE_DRESSING_BUDGET_MS = 3;

/** assumption: the longest a late build may stay half made, from its first slice. Past it the next frame runs everything
 *  left in one go (a hitch, once) instead of trickling on. Why a limit at all: on a phone the static scenery's shadow is
 *  drawn once and cached (scene/ShadowCache.ts), and a caster added late joins that cache after it has held still for
 *  SETTLE_MS (2 s), each join a re-bake, more than 8 re-bakes in 4 s and the cache stands down for the session. A build that
 *  crawled (a slow phone, a paused game drawing 2 frames a second) could leave its loose pieces alive long enough to join
 *  one by one. Held under SETTLE_MS by lateDressing.test.ts. A guess otherwise: not measured. */
export const LATE_DRESSING_MAX_SPREAD_MS = 1000;

/** The modes whose dressing was split out and tested. A mode not listed here ignores the switch. */
export const LATE_DRESSING_PILOTS: ReadonlySet<string> = new Set(['freerun']);

/** Does this mode build its dressing late? False for every mode while the switch ships 0. */
export function lateDressingOn(modeId: string): boolean {
  return LATE_DRESSING_PILOTS.has(modeId) && feel('perf.lateDressing', LATE_DRESSING) >= 0.5;
}

const perfNow = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export type LateState = 'waiting' | 'running' | 'done' | 'cancelled';

export interface LateStats {
  /** Tasks ever added, and tasks run. */
  tasks: number; ran: number;
  /** Frames that ran at least one task. */
  frames: number;
  /** The work itself: the sum, the longest single task and the longest single frame of it (ms). */
  workMs: number; longestTaskMs: number; longestFrameMs: number;
  /** Tasks that threw (each is skipped: dressing never breaks a game). */
  errors: number;
  /** The clock at the first frame of work and at the end (done or cancelled); null until then. */
  startAt: number | null; endAt: number | null;
}

export interface LateQueueOptions {
  budgetMs?: number;
  /** See LATE_DRESSING_MAX_SPREAD_MS. Infinity = never hurry. */
  maxSpreadMs?: number;
  now?: () => number;
  /** Told about a task that threw. Default: a console warning. */
  onError?: (e: unknown) => void;
}

/**
 * A queue of thunks, run in the order they were added, a few milliseconds a frame.
 *
 * tick() runs tasks until the budget is spent, and always at least one (so a queue always ends); once the queue has been
 * running for maxSpreadMs, the next tick runs all that is left. The queue is `done` when a
 * tick leaves nothing pending; cancel() drops what is left. After either, add() refuses and tick() does nothing. `done`
 * resolves once, with how it ended, and never rejects.
 */
export class LateDressingQueue {
  readonly budgetMs: number;
  readonly maxSpreadMs: number;
  readonly done: Promise<'done' | 'cancelled'>;
  readonly stats: LateStats = { tasks: 0, ran: 0, frames: 0, workMs: 0, longestTaskMs: 0, longestFrameMs: 0, errors: 0, startAt: null, endAt: null };
  private queue: Array<() => void> = [];
  private head = 0;
  private st: LateState = 'waiting';
  private readonly now: () => number;
  private readonly onError: (e: unknown) => void;
  private settle!: (how: 'done' | 'cancelled') => void;

  constructor(o: LateQueueOptions = {}) {
    this.budgetMs = Math.max(0, o.budgetMs ?? LATE_DRESSING_BUDGET_MS);
    this.maxSpreadMs = Math.max(0, o.maxSpreadMs ?? LATE_DRESSING_MAX_SPREAD_MS);
    this.now = o.now ?? perfNow;
    this.onError = o.onError ?? ((e) => { try { console.warn('[FEL-DRESS] a late dressing step failed and was skipped', e); } catch { /* no console */ } });
    this.done = new Promise((res) => { this.settle = res; });
  }

  get state(): LateState { return this.st; }
  get pending(): number { return this.queue.length - this.head; }
  get finished(): boolean { return this.st === 'done' || this.st === 'cancelled'; }

  /** Queue one step. False (and nothing queued) once the queue has ended. */
  add(run: () => void): boolean {
    if (this.finished) return false;
    this.queue.push(run);
    this.stats.tasks++;
    return true;
  }

  /** One frame of work. Returns how many tasks ran. */
  tick(budgetMs: number = this.budgetMs): number {
    if (this.finished) return 0;
    const t0 = this.now();
    if (this.st === 'waiting') { this.st = 'running'; this.stats.startAt = t0; }
    else if (t0 - (this.stats.startAt ?? t0) >= this.maxSpreadMs) budgetMs = Infinity;   // half made for too long: finish now
    let ran = 0, last = t0;
    while (this.head < this.queue.length && !this.finished) {
      const run = this.queue[this.head];
      this.queue[this.head++] = NOOP;   // let the closure (and the meshes it holds) go
      try { run(); } catch (e) { this.stats.errors++; try { this.onError(e); } catch { /* a reporter never breaks a frame */ } }
      const t = this.now();
      const took = Math.max(0, t - last);
      last = t; ran++;
      this.stats.ran++; this.stats.workMs += took;
      if (took > this.stats.longestTaskMs) this.stats.longestTaskMs = took;
      if (t - t0 >= budgetMs) break;
    }
    if (ran) {
      this.stats.frames++;
      const frame = Math.max(0, last - t0);
      if (frame > this.stats.longestFrameMs) this.stats.longestFrameMs = frame;
    }
    if (!this.finished && this.head >= this.queue.length) this.end('done', last);
    return ran;
  }

  /** Run everything that is left now, in one go (a mode that must be whole this instant; tests). */
  flush(): void {
    while (!this.finished) this.tick(Infinity);
  }

  /** Drop what is left. Safe to call twice, and after done. A task may call it (the rest of that frame is dropped too). */
  cancel(): void {
    if (this.finished) return;
    this.end('cancelled', this.now());
  }

  private end(how: 'done' | 'cancelled', at: number): void {
    this.st = how;
    this.stats.endAt = at;
    this.queue = []; this.head = 0;
    this.settle(how);
  }
}
const NOOP = (): void => {};

/** What the driver needs of a scene: its frame, and its end. A Babylon Scene fits. */
export interface LateFrameHost {
  onBeforeRenderObservable: { add(fn: () => void): unknown; remove(o: never): unknown };
  onDisposeObservable: { add(fn: () => void): unknown; remove(o: never): unknown };
}

/**
 * Tick a queue from a scene's frames until it ends. `gate` holds the work back while it is false (the pilot passes "the
 * mode is no longer loading", so the first slice runs on a frame after READY and never inside the load or the shader
 * pre-warm). The scene going away cancels the queue. Returns a detach that stops the ticking and leaves the queue as it is.
 */
export function driveLateDressing(host: LateFrameHost, q: LateDressingQueue, gate: () => boolean = () => true): () => void {
  let frameObs: unknown = null, goneObs: unknown = null, attached = true;
  const detach = (): void => {
    if (!attached) return;
    attached = false;
    try { host.onBeforeRenderObservable.remove(frameObs as never); } catch { /* the scene is gone */ }
    try { host.onDisposeObservable.remove(goneObs as never); } catch { /* the scene is gone */ }
  };
  frameObs = host.onBeforeRenderObservable.add(() => {
    if (q.finished) { detach(); return; }
    let open = false;
    try { open = gate(); } catch { open = false; }
    if (!open) return;
    q.tick();
    if (q.finished) detach();
  });
  goneObs = host.onDisposeObservable.add(() => { q.cancel(); detach(); });
  void q.done.then(detach);
  return detach;
}

// ── the timing record ─────────────────────────────────────────────────────────────────────────────────────────────────

/** One dressing build. `load` = built inside load(), blocking READY (the switch off). `late` = built in slices after READY. */
export interface DressingRecord {
  modeId: string;
  how: 'load' | 'late' | 'cancelled';
  /** performance.now() (ms since the page opened) when the build was asked for, and when its last step ended. */
  askedAt: number; endAt: number;
  /** The work itself, ms: for `load` the one call; for `late` the sum of the slices. */
  workMs: number;
  frames: number; tasks: number;
  longestTaskMs: number; longestFrameMs: number;
}

const KEEP = 24;
const records: DressingRecord[] = [];

/** Keep one record (the last 24 of the page) on `window.__felDressing`, and print it beside the load marks. Never throws. */
export function noteDressing(r: DressingRecord): void {
  try {
    records.push(r);
    while (records.length > KEEP) records.shift();
    try { if (typeof window !== 'undefined') (window as unknown as { __felDressing?: DressingRecord[] }).__felDressing = records; } catch { /* no window */ }
    const where = r.how === 'load' ? 'inside the load' : r.how === 'late' ? `after READY, over ${r.frames} frames (longest frame ${r.longestFrameMs.toFixed(1)} ms, longest step ${r.longestTaskMs.toFixed(1)} ms)` : `cancelled after ${r.frames} frames`;
    console.info(`[FEL-LOAD] ${r.modeId} dressing ${r.workMs.toFixed(1)} ms ${where} (@${Math.round(r.endAt)} ms)`);
  } catch { /* a record never breaks a build */ }
}

export function dressingRecords(): readonly DressingRecord[] { return records; }
/** Tests only. */
export function _resetDressingRecords(): void { records.length = 0; }

/** The switch-off path: run the mode's dressing call exactly as before, and keep how long it took. */
export function timeDressing<T>(modeId: string, build: () => T, now: () => number = perfNow): T {
  const t0 = now();
  const out = build();
  const t1 = now();
  noteDressing({ modeId, how: 'load', askedAt: t0, endAt: t1, workMs: Math.max(0, t1 - t0), frames: 1, tasks: 1, longestTaskMs: Math.max(0, t1 - t0), longestFrameMs: Math.max(0, t1 - t0) });
  return out;
}

/** The late path: keep the queue's own numbers once it ends (done or cancelled). */
export function noteLateDressing(modeId: string, q: LateDressingQueue, askedAt: number): void {
  void q.done.then((how) => {
    const s = q.stats;
    noteDressing({ modeId, how: how === 'done' ? 'late' : 'cancelled', askedAt, endAt: s.endAt ?? askedAt, workMs: s.workMs, frames: s.frames, tasks: s.ran, longestTaskMs: s.longestTaskMs, longestFrameMs: s.longestFrameMs });
  });
}

/**
 * Pure: the two numbers #55 asks for, from the harness's load marks (loadMarks.ts: `ready` is the READY card) and this
 * file's records. `readyAtMs` is the time to playable since the page opened; `dressingBeforeReadyMs` is the dressing that
 * READY waited for (what the switch can save, at most); `dressingAfterReadyMs` is what moved behind it; `wholeAtMs` is when
 * the last late piece was in.
 */
export function dressingSummary(marks: ReadonlyArray<{ stage: string; at: number }>, recs: ReadonlyArray<DressingRecord>, modeId: string): {
  readyAtMs: number | null; dressingBeforeReadyMs: number; dressingAfterReadyMs: number; wholeAtMs: number | null;
} {
  let readyAtMs: number | null = null;
  for (const m of marks) if (m.stage === 'ready') readyAtMs = m.at;
  let before = 0, after = 0, whole: number | null = null;
  for (const r of recs) {
    if (r.modeId !== modeId || r.how === 'cancelled') continue;
    if (readyAtMs !== null && r.askedAt > readyAtMs && r.how === 'load') continue;   // a rebuild during play (a track picked): not the load's
    if (r.how === 'load') before += r.workMs;
    else { after += r.workMs; if (whole === null || r.endAt > whole) whole = r.endAt; }
  }
  return { readyAtMs, dressingBeforeReadyMs: before, dressingAfterReadyMs: after, wholeAtMs: whole };
}
