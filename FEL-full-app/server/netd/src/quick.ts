// fel-netd — PICKUP GAMES: the quick-match queue (lane/hoops-online, 2026-12-08). Pure: no sockets (quickServer.ts moves the bytes).
//
// Owner (8 Dec, "beat the 3v3 streetball benchmark"): the benchmark's strength is smooth matchmaking. A player asks for a pickup game
// of 1v1 or 3v3; the queue puts the waiting players of that mode into one match room, and the seats nobody fills are the AI (the
// modes already play an empty seat with the AI: lib/net/seats.ts). A full room goes at once; otherwise, once the longest waiter has
// waited FILL_MS, the game goes with whoever is there; alone, the player is sent to a game against the bots on their own page.
//
// WHO MAY QUEUE. The city decision is friends only for made games, and teens are friends-only in every party (owner 2026-10-09). So a
// pickup game is for VERIFIED ADULTS ONLY: the signed ticket (ticket.ts) must say `adult` — a teen, a guest or an unknown age is
// refused (`adults_only`) and pointed at a party with friends. assumption: public matchmaking is acceptable for hoops between verified
// adults (the lane brief's assumption, flagged); the client's switch (`net.quickMatch`) ships OFF until the owner says yes.
//
// The room ids (`qm-…`) are netd match rooms like a party's (`pt-…`): index.ts relays them unchanged, so the match itself needs no
// netd change. The seats are the party's (partyRules ONLINE_MODES seatIds): the first is `h…` (it runs the game), then foe / net1…
import { ONLINE_MODES, onlineMode, onlineModeGated, FIVE_MODE_ID, FIVE_HUMANS } from './partyRules.js';

export const QUICK_FEATURES: readonly string[] = ['quick1'];
/** The modes with a pickup game, and how long the first player waits before the bots fill the rest (ms). New numbers, flagged. */
export const QUICK_MODES: Readonly<Record<string, { humans: number; fillMs: number }>> = {
  onevone: { humans: 2, fillMs: 20_000 },
  threevthree: { humans: 6, fillMs: 30_000 },
  adventure_br: { humans: 6, fillMs: 30_000 },   // lane/br-online: 3v3's wait
};
/** five-on-five slice 1 (2026-12-25): 5-on-5's pickup game, known only to a queue made with `fiveOn` (quickServer: NETD_FIVE_ON=1).
 *  NEW numbers: ten humans; the first player waits 45 s before the bots fill (assumption: longer than 3v3's 30 s because ten take longer
 *  to gather; the owner's to set). Verified adults only, like every pickup game (quickServer refuses everyone else before the queue). */
export const QUICK_FIVE: { humans: number; fillMs: number } = { humans: FIVE_HUMANS, fillMs: 45_000 };
/** A bound on memory: the queue never holds more than this many waiters in all. */
export const QUICK_MAX_WAITING = 2_000;

export interface Waiter { id: string; pub: string; mode: string; at: number }
export interface QuickSeat { id: string; seat: string | null }
export interface QuickMatch {
  mode: string;
  /** The match room ('' when one player plays the bots on their own page). */
  room: string;
  path: string;
  seats: QuickSeat[];
  /** Seats the AI plays. */
  bots: number;
}

export class QuickQueue {
  private queues = new Map<string, Waiter[]>();
  /** `fiveOn`: read at every call, so a test (and the shell) can switch it. Absent: 5-on-5 is `bad_mode`, as before. */
  constructor(private fiveOn: () => boolean = () => false) {}
  /** The mode's rule, or undefined (no pickup game). */
  rule(mode: string): { humans: number; fillMs: number } | undefined {
    if (Object.prototype.hasOwnProperty.call(QUICK_MODES, mode)) return QUICK_MODES[mode];
    return this.fiveOn() && mode === FIVE_MODE_ID ? QUICK_FIVE : undefined;
  }
  /** The modes this queue serves now. */
  modes(): string[] { return this.fiveOn() ? [...Object.keys(QUICK_MODES), FIVE_MODE_ID] : Object.keys(QUICK_MODES); }

  /** Join a mode's queue. The same account (pub) queued again replaces its older entry (a second tab, a reconnect). Returns the
   *  replaced waiter's id (its socket should be told and closed), 'full' when the queue is at its bound, 'bad_mode', or null. */
  join(w: Waiter): string | 'full' | 'bad_mode' | null {
    if (!this.rule(w.mode) || !onlineModeGated(w.mode, this.fiveOn())) return 'bad_mode';
    let replaced: string | null = null;
    for (const [mode, q] of this.queues) {
      const i = q.findIndex((x) => x.pub === w.pub);
      if (i >= 0) { replaced = q[i].id; q.splice(i, 1); if (!q.length) this.queues.delete(mode); }
    }
    if (this.size() >= QUICK_MAX_WAITING) return 'full';
    const q = this.queues.get(w.mode) ?? [];
    q.push(w);
    this.queues.set(w.mode, q);
    return replaced;
  }

  leave(id: string): boolean {
    for (const [mode, q] of this.queues) {
      const i = q.findIndex((x) => x.id === id);
      if (i >= 0) { q.splice(i, 1); if (!q.length) this.queues.delete(mode); return true; }
    }
    return false;
  }

  size(mode?: string): number {
    if (mode) return this.queues.get(mode)?.length ?? 0;
    let n = 0; for (const q of this.queues.values()) n += q.length; return n;
  }

  /** How long until the bots fill for the longest waiter of this mode (ms, ≥ 0), or null with nobody waiting. */
  fillInMs(mode: string, now: number): number | null {
    const q = this.queues.get(mode);
    const rule = this.rule(mode);
    if (!q?.length || !rule) return null;
    return Math.max(0, q[0].at + rule.fillMs - now);
  }

  /** The matches ready now: every full room at once; then, once the longest waiter has waited the fill time, everyone waiting. */
  tick(now: number, rand: () => string): QuickMatch[] {
    const out: QuickMatch[] = [];
    for (const [mode, q] of [...this.queues]) {
      const rule = this.rule(mode);
      if (!rule) continue;   // (a 5-on-5 waiter on a queue whose switch went off: left waiting, never matched)
      while (q.length >= rule.humans) out.push(this.seat(mode, q.splice(0, rule.humans), rand));
      if (q.length && now - q[0].at >= rule.fillMs) out.push(this.seat(mode, q.splice(0, q.length), rand));
      if (!q.length) this.queues.delete(mode);
    }
    return out;
  }

  private seat(mode: string, who: Waiter[], rand: () => string): QuickMatch {
    const m = onlineModeGated(mode, this.fiveOn())!;
    const rule = this.rule(mode)!;
    if (who.length === 1) return { mode, room: '', path: m.path, seats: [{ id: who[0].id, seat: null }], bots: rule.humans - 1 };
    const seats = who.map((w, i) => ({ id: w.id, seat: i === 0 ? `h${rand()}` : (m.seatIds?.[i - 1] ?? (i === 1 ? m.guestPeer : `g${i}${rand()}`)) }));
    return { mode, room: `qm-${rand()}`, path: m.path, seats, bots: rule.humans - who.length };
  }
}

/** The modes a client may ask for (for the client's own list). */
export const quickModes = (): string[] => ONLINE_MODES.filter((m) => !!QUICK_MODES[m.id]).map((m) => m.id);
