/**
 * HOMES: your party at your door (lane/homes-cities; `homes.visits`, ships 0; docs/HOMES-CITIES-PLAN.md section 8). By invitation and live:
 *   you open your door        your party, and nobody else, sees that it is open (server/netd/src/together.ts `p_home`);
 *   one of them taps Visit    only then does your home go to them, once, as a short line (homeCode.ts), over the party's own connection;
 *   on their screen           your house stands on the plot in place of theirs. They may walk in, look and use things; they change nothing,
 *                             and their own home and its save are not touched;
 *   it ends                   when either says so, when the door closes, or when the party does.
 * No stranger, no list, nothing typed, nothing kept by the server and nothing written to either device. What you won (the trophy wall) is
 * not sent. A party server that does not know `p_home` yet answers so, and this says nothing and does nothing (as Together does).
 */
import type { TogetherHost } from '@/lib/party/social/together';
import type { BuildDoc } from './doc';
import { homeCode, homeFromCode } from './homeCode';

/** The open door is said again this often (a friend who joins later hears it), and forgotten after this long unheard; an ask waits this long (ms). [TUNE] */
export const VISIT = { again: 10_000, stale: 25_000, wait: 5000 } as const;
export interface VisitState { /** a party is live and its server knows homes */ can: boolean; /** your own door */ open: boolean; doors: ReadonlyArray<{ peer: string; name: string }>; asking: string | null; at: { peer: string; name: string } | null; said: string | null }

export class HomeVisits {
  private open = false; private refused = false; private last = -Infinity; private asking: { peer: string; till: number } | null = null; private said: string | null = null;
  private doors = new Map<string, number>(); private guest: { peer: string; doc: BuildDoc } | null = null;
  private stops: Array<() => void> = []; private readonly listeners = new Set<() => void>(); private snap: VisitState = { can: false, open: false, doors: [], asking: null, at: null, said: null };
  /** `mine`: your own home, asked for only when somebody visits. `onHome`: whose home stands on the plot now (null: your own). */
  constructor(private readonly host: TogetherHost, private readonly mine: () => BuildDoc, private readonly onHome: (d: BuildDoc | null) => void, private readonly now: () => number = () => performance.now()) {
    this.stops.push(host.tap((f) => this.frame(f)), host.subscribe(() => this.tick())); this.tick();
  }
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getSnapshot = (): VisitState => this.snap;

  private can(): boolean { return this.host.getState().status === 'live' && this.host.supports('city1') && !this.refused; }
  private member(peer: string): { name: string } | null { const s = this.host.getState(), m = s.members.find((q) => q.peer === peer); return m && m.connected && peer !== s.you && !(m.pub && this.host.blockedPubs().has(m.pub)) ? { name: m.name } : null; }

  setOpen(on: boolean): void { if (on === this.open || (on && !this.can())) return; this.open = on; this.said = null; if (this.can()) this.host.send({ t: 'p_home', on }); this.last = this.now(); this.tick(); }
  see(peer: string): void { if (!this.can() || this.asking || !this.doors.has(peer) || !this.member(peer)) return; this.said = null; this.asking = { peer, till: this.now() + VISIT.wait }; if (!this.host.send({ t: 'p_home', see: peer })) this.asking = null; this.tick(); }
  leave(why: string | null = null): void { this.asking = null; if (this.guest) { this.guest = null; this.onHome(null); } this.said = why; this.tick(); }

  /** Once a second or so (the page), and at every change of the party. */
  tick(): void {
    const t = this.now(), can = this.can();
    if (!can) { this.doors.clear(); this.open = false; this.asking = null; if (this.host.getState().status !== 'live' && this.host.getState().status !== 'reconnecting') this.refused = false; }
    if (can && this.open && t - this.last >= VISIT.again) { this.last = t; this.host.send({ t: 'p_home', on: true }); }
    for (const [p, at] of this.doors) if (t - at > VISIT.stale || !this.member(p)) this.doors.delete(p);
    if (this.asking && t > this.asking.till) { this.asking = null; this.said = 'Nobody came to the door.'; }
    if (this.guest && !this.doors.has(this.guest.peer)) { this.guest = null; this.said = 'The door closed. You are home again.'; this.onHome(null); }
    const name = (p: string): string => this.member(p)?.name ?? '';
    const next: VisitState = { can, open: this.open, doors: [...this.doors.keys()].sort().map((peer) => ({ peer, name: name(peer) })), asking: this.asking?.peer ?? null, at: this.guest ? { peer: this.guest.peer, name: name(this.guest.peer) } : null, said: this.said };
    if (JSON.stringify(next) !== JSON.stringify(this.snap)) { this.snap = next; this.listeners.forEach((fn) => fn()); }
  }
  private frame(f: Record<string, unknown>): void {
    if (f.t === 'p_error') { if (f.got === 'p_home') { this.refused = true; this.leave(); } return; }
    if (f.t !== 'p_home' || typeof f.from !== 'string') return;
    const from = f.from.slice(0, 24);
    if (!this.member(from)) return;
    if (f.on === true) this.doors.set(from, this.now()); else if (f.on === false) { this.doors.delete(from); if (this.asking?.peer === from) { this.asking = null; this.said = 'The door is closed.'; } }
    else if (f.see === true) { if (this.open) this.host.send({ t: 'p_home', to: from, code: homeCode(this.mine()) }); }
    else if (typeof f.code === 'string' && this.asking?.peer === from) {   // only the home you asked for, and only once
      this.asking = null; const doc = homeFromCode(f.code);
      if (doc) { this.guest = { peer: from, doc }; this.doors.set(from, this.now()); this.onHome(doc); } else this.said = 'That home did not arrive whole.';
    }
    this.tick();
  }
  dispose(): void { if (this.open && this.can()) this.host.send({ t: 'p_home', on: false }); this.stops.forEach((s) => s()); this.stops = []; if (this.guest) { this.guest = null; this.onHome(null); } this.listeners.clear(); }
}
