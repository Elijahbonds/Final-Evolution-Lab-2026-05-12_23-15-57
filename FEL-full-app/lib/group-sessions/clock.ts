// lib/group-sessions/clock.ts — GROUP-SESSIONS (2026-12-26): one clock for the whole group.
//
// THE COACH'S CLOCK IS THE SESSION'S. A clock is four numbers: an epoch that goes up every time the coach starts, pauses,
// resumes or skips; whether it is running; the elapsed time at a stamp; and the stamp, on the coach's own clock. Every
// phone turns that into "elapsed now" with its own estimate of how far its clock is from the coach's (the 1-to-1
// sessions' ping/pong arithmetic, lib/coach/live/timing.ts ClockSync, reused as it is).
//
// IT SURVIVES A DROP, ON EITHER SIDE.
//   · An athlete who drops and comes back is sent the clock again and is on the right second at once.
//   · While the COACH is gone the phones keep running on the last clock they heard: the timeline is fixed
//     (lib/group-sessions/timeline.ts), so stations still change on time with nobody leading.
//   · A coach who comes back with nothing (a reloaded page, another device) asks the phones what time it is. Each
//     answers with its epoch and its elapsed time NOW; the coach takes the newest epoch's middle answer and carries on
//     from there with a new epoch (readopt). Elapsed-now needs no shared clock, so a different device is fine; it is off
//     by at most one message's travel time plus that phone's own sync error.
//
// A phone takes a clock only if its epoch is not older than the one it holds, so two clocks that arrive out of order
// cannot put it back.
//
// Pure: every time is passed in. Times are ms.
import { ClockSync } from '@/lib/coach/live/timing';

export interface ClockState {
  epoch: number;
  running: boolean;
  /** Elapsed session time at `atMs`. */
  elapsedMs: number;
  /** When that was, on the coach's clock. */
  atMs: number;
}

export const IDLE_CLOCK: ClockState = { epoch: 0, running: false, elapsedMs: 0, atMs: 0 };

/** Elapsed session time at `coachNow` (the coach's clock). Never negative, never runs backwards while running. */
export function elapsedAt(c: ClockState, coachNow: number): number {
  return Math.max(0, c.running ? c.elapsedMs + Math.max(0, coachNow - c.atMs) : c.elapsedMs);
}

// ── the coach's moves: each is a new epoch ──────────────────────────────────────────────────────────────────

export function startClock(c: ClockState, now: number): ClockState {
  return c.running ? c : { epoch: c.epoch + 1, running: true, elapsedMs: elapsedAt(c, now), atMs: now };
}
export function pauseClock(c: ClockState, now: number): ClockState {
  return c.running ? { epoch: c.epoch + 1, running: false, elapsedMs: elapsedAt(c, now), atMs: now } : c;
}
/** Jump to a point in the session (skip a rest, repeat a block), keeping running or paused as it was. */
export function seekClock(c: ClockState, toElapsedMs: number, now: number): ClockState {
  return { epoch: c.epoch + 1, running: c.running, elapsedMs: Math.max(0, toElapsedMs), atMs: now };
}

// ── a phone following it ─────────────────────────────────────────────────────────────────────────

/** An athlete's phone answering "what time is it" (and the coach's clock message has the same four numbers). */
export interface ClockEcho {
  epoch: number;
  running: boolean;
  elapsedNowMs: number;
  /** When the coach heard it, on the coach's clock: a running answer is carried forward from then to the moment of deciding. */
  heardAtMs?: number;
}

export class FollowerClock {
  private state: ClockState = IDLE_CLOCK;
  private readonly sync = new ClockSync();

  /** A pong from the coach: a = our send time, b = the coach's time, now = ours on arrival. */
  pong(a: number, b: number, now: number): void { this.sync.pong(a, b, now); }

  /** The coach's clock. Taken unless it is older than the one held. Returns whether it was taken. */
  apply(c: ClockState): boolean {
    if (c.epoch < this.state.epoch) return false;
    this.state = { ...c };
    return true;
  }

  get synced(): boolean { return this.sync.ready && this.state.epoch > 0; }
  get epoch(): number { return this.state.epoch; }
  get running(): boolean { return this.state.running; }
  /** The coach's clock minus ours (ms). */
  get offset(): number { return this.sync.offset; }

  /** Elapsed session time at `localNow` (this phone's clock). */
  elapsed(localNow: number): number { return elapsedAt(this.state, localNow + this.sync.offset); }

  echo(localNow: number): ClockEcho { return { epoch: this.state.epoch, running: this.state.running, elapsedNowMs: this.elapsed(localNow) }; }
}

/**
 * A coach who came back with no clock: the phones' answers → the clock to carry on from. The newest epoch wins; among
 * its answers the middle one (the median: one phone with a bad offset cannot drag it). The result is a NEW epoch, so
 * every phone takes it. With no answers there is nothing to carry on from: null (the coach starts again or waits).
 */
export function readopt(echoes: readonly ClockEcho[], coachNow: number): ClockState | null {
  if (!echoes.length) return null;
  const top = Math.max(...echoes.map((e) => e.epoch));
  if (top <= 0) return null;
  const newest = echoes.filter((e) => e.epoch === top);
  const sorted = newest.map((e) => e.elapsedNowMs + (e.running && e.heardAtMs !== undefined ? Math.max(0, coachNow - e.heardAtMs) : 0)).sort((a, b) => a - b);
  const mid = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  const running = newest.filter((e) => e.running).length * 2 >= newest.length;
  return { epoch: top + 1, running, elapsedMs: Math.max(0, mid), atMs: coachNow };
}
