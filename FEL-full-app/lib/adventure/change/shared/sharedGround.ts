/**
 * ONE GROUND FOR THE PARTY (lane/world-change, knob world.changeShared; docs/WORLD-CHANGE-PLAN.md §8): what one of you freezes, raises or blooms
 * is there on every member's page. Only the changes themselves are sent (server/netd/src/groundRules.ts): the ground is worked out from them by
 * the same code on every page, so the same changes give the same ground.
 *
 * Whose they are: your own party's, over the party's own connection; never a stranger's. A page never trusts the wire: every change is
 * checked again here, against this place's own rules (its keep-outs, its soft kinds, how long and how big each kind may be).
 * The most of each kind alive at once is the same as alone (state.ts CAPS): with friends you share them, so no phone draws more.
 * What stays each player's own: what is broken, and the colour brought back (each has their own story).
 *
 * No party, an older server, or a dropped connection: you play alone, quietly. Nothing is kept anywhere. No Babylon.
 */
import { GROUND_FEATURE, GROUND_MAX, GROUND_GONE_MAX, cleanGround, type GroundGone, type GroundPlace, type GroundStamp } from '@/server/netd/src/groundRules';
import type { TogetherHost } from '@/lib/party/social/together';
import { LIFE, familyOf, type ChangeField, type Stamp } from '../state';
import type { Source, StampKind } from '../table';

/** A page sends at most this often (ms). Netd allows seven a second. */
export const GROUND_SEND_MS = 200;
/** A change whose end has moved by less than this is not sent again (s). Ice past its time under someone's feet has one second left at any
 *  moment (state.ts step), so this is under a second, or it would go from under a friend's picture of them. */
export const RESEND_SEC = 0.5;
/** The most each kind may be, as cast.ts makes them (pinned by a test). */
const BIG: Partial<Record<StampKind, { r: number; len: number; h: number }>> = {
  crater: { r: 3.1, len: 0, h: 0.66 }, wall: { r: 0.35, len: 5, h: 2.5 }, ramp: { r: 1.6, len: 5, h: 1.7 }, pillar: { r: 1.3, len: 0, h: 1.6 }, floe: { r: 2.2, len: 11, h: 0 },
};
const FLAT = { r: 2.6, len: 0, h: 0 };

export class SharedGround {
  private sent = new Map<string, number>();
  private gone: GroundGone[] = [];
  private lastAt = -Infinity;
  private live = false;
  private hello = false;
  private refused = false;
  private readonly offs: (() => void)[] = [];
  /** Changes taken in from friends, for a probe. */
  taken = 0;

  constructor(private readonly host: TogetherHost, private readonly field: ChangeField, readonly place: GroundPlace, private readonly soft: boolean,
    private readonly nowMs: () => number = () => performance.now(), wall: () => number = () => Date.now()) {
    field.order = wall;
    field.onMelt = (s) => { const g = this.nameOf(s); if (g) this.gone.push(g); };
    this.offs.push(host.tap((f) => this.onFrame(f)));
  }

  private get you(): string { return this.host.getState().you ?? ''; }
  private mine(s: Stamp): boolean { return s.id.startsWith('me:'); }
  /** Its name on the wire. */
  private nameOf(s: Stamp): GroundGone | null { const at = s.id.lastIndexOf(':'), who = s.id.slice(0, at); return { p: who === 'me' ? this.you : who, n: Number(s.id.slice(at + 1)) }; }

  /** Once a step of the host: sends what is new, a few times a second at most. */
  step(): void {
    const up = this.host.getState().status === 'live' && this.host.supports(GROUND_FEATURE) && !this.refused;
    if (!up) { this.live = false; if (this.host.getState().status !== 'live') this.refused = false; this.gone.length = 0; return; }
    if (!this.live) { this.live = true; this.hello = true; this.sent.clear(); }   // a new connection: say hello, and tell everything again
    const now = this.nowMs();
    if (now - this.lastAt < GROUND_SEND_MS) return;
    const t = this.field.t, s: GroundStamp[] = [];
    for (const q of this.field.list) {
      if (s.length >= GROUND_MAX) break;
      if (!this.mine(q) || Math.abs((this.sent.get(q.id) ?? -1e9) - q.until) < RESEND_SEC) continue;
      this.sent.set(q.id, q.until);
      s.push({ n: Number(q.id.slice(3)), k: q.k, x: q.x, y: Math.max(-60, q.y), z: q.z, r: q.r, len: q.len, yaw: q.yaw, h: q.h, src: q.src, age: t - q.t0, left: q.until - t, ord: q.ord ?? 1 });
    }
    if (!s.length && !this.gone.length && !this.hello) return;
    this.lastAt = now;
    if (this.host.send({ t: 'p_ground', at: this.place, ...(s.length ? { s } : {}), ...(this.gone.length ? { gone: this.gone.splice(0, GROUND_GONE_MAX) } : {}), ...(this.hello ? { hi: true } : {}) })) this.hello = false;
    if (this.sent.size > 200) for (const id of this.sent.keys()) if (!this.field.list.some((q) => q.id === id)) this.sent.delete(id);
  }

  onFrame(f: Record<string, unknown>): void {
    if (f.t === 'p_error' && f.got === 'p_ground') { this.refused = true; return; }
    if (f.t !== 'p_ground' || typeof f.from !== 'string' || !/^[A-Za-z0-9_-]{1,24}$/.test(f.from) || f.from === this.you || f.from === 'me') return;
    const m = this.host.getState().members.find((q) => q.peer === f.from);
    if (!m || (m.pub && this.host.blockedPubs().has(m.pub))) return;
    const g = cleanGround(f);
    if (!g || g.at !== this.place) return;
    if (g.hi) this.sent.clear();   // a friend came in: they are told what is there
    for (const q of g.gone) { const id = q.p === this.you ? `me:${q.n}` : `${q.p}:${q.n}`; this.field.remove((s) => s.id === id && (s.k === 'floe' || familyOf(s.k) === 'mark')); }
    for (const q of g.s) this.take(f.from, q);
  }

  private take(from: string, q: GroundStamp): void {
    const k = q.k as StampKind, life = LIFE[k][this.soft ? 1 : 0], big = BIG[k] ?? FLAT, t = this.field.t;
    if (life <= 0 || q.left <= 0) return;
    const s: Stamp = {
      id: `${from}:${q.n}`, k, x: q.x, y: q.y, z: q.z, r: Math.min(q.r, big.r), len: Math.min(q.len, big.len), yaw: q.yaw, h: Math.min(q.h, big.h), src: q.src as Source,
      t0: t - Math.min(q.age, life), until: t + Math.min(q.left, life), ord: q.ord,
    };
    const had = this.field.list.find((o) => o.id === s.id);
    if (had && had.k === k && had.x === s.x && had.z === s.z && had.r === s.r && had.h === s.h) { had.until = s.until; return; }   // only its end has moved: nothing to draw again
    if (this.field.keptBy(s)) return;
    this.field.put(s); this.taken++;
  }

  dispose(): void {
    if (this.live) this.host.send({ t: 'p_ground', at: this.place, on: false });
    for (const f of this.offs) f(); this.offs.length = 0; this.field.order = null; this.field.onMelt = null;
  }
}
