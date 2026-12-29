// lane/br-online: six pages in one process, for the tests and the rigs. A fake room with a delay, a jitter and a loss of its own, on a fake
// clock: the same rules as netd (server/netd/src/index.ts: stamped sender, relayed to everyone else, `to` honoured, peer_join / peer_leave).
import type { MoveInput } from '../../babylon/adventure/contracts';
import { EDGES } from './wire';
import { NetSession } from '../NetSession';
import type { NetMsg, Transport } from '../protocol';
import { BrOnline, type BrOnlineOptions } from './online';

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface FakeNetOptions { delayMs: number; jitterMs: number; loss: number; seed?: number; targeted?: boolean }

export class FakeNet {
  now = 1_000_000;
  private readonly rnd: () => number;
  private readonly seats = new Map<string, { page: FakePage; handler: ((m: NetMsg) => void) | null; cut: boolean }>();
  private queue: { at: number; n: number; run: () => void }[] = [];
  private n = 0;
  /** Bytes that reached each page, and that each page sent (what a phone's data plan sees, the frames' own headers aside). */
  readonly down = new Map<string, number>();
  readonly up = new Map<string, number>();

  constructor(readonly o: FakeNetOptions) { this.rnd = rng(o.seed ?? 1); }

  private later(ms: number, run: () => void): void { this.queue.push({ at: this.now + ms, n: this.n++, run }); }
  /** One way through the room: half on the way up, half on the way down, jitter on the whole. */
  private lag(): number { return this.o.delayMs + this.rnd() * this.o.jitterMs; }

  join(page: FakePage): Transport {
    const id = page.id;
    this.seats.set(id, { page, handler: null, cut: false });
    this.later(this.lag(), () => {
      if (!this.seats.has(id)) return;
      page.online.opened([...this.seats.keys()]);
      for (const [p, s] of this.seats) if (p !== id) this.later(this.lag(), () => s.page.online.peerJoined(id));
    });
    return {
      send: (m) => this.relay(id, m),
      onMessage: (h) => { const s = this.seats.get(id); if (s) s.handler = h; },
      close: () => this.leave(id),
    };
  }

  private relay(from: string, m: NetMsg): void {
    const s = this.seats.get(from);
    if (!s || s.cut) return;
    const text = JSON.stringify({ ...m, from, serverTime: this.now });
    this.up.set(from, (this.up.get(from) ?? 0) + JSON.stringify(m).length);
    if (this.rnd() < this.o.loss) return;   // lost on the way up: nobody has it
    const to = (m as { to?: string }).to;
    for (const [id] of this.seats) {
      if (id === from || (this.o.targeted !== false && to && to !== id)) continue;
      if (this.rnd() < this.o.loss) continue;
      this.later(this.lag(), () => {
        const t = this.seats.get(id);
        if (!t || t.cut) return;
        this.down.set(id, (this.down.get(id) ?? 0) + text.length);
        t.handler?.(JSON.parse(text) as NetMsg);
      });
    }
  }

  leave(id: string): void {
    if (!this.seats.delete(id)) return;
    for (const s of this.seats.values()) this.later(this.lag(), () => s.page.online.peerLeft(id));
  }
  /** The link goes dead without a goodbye, and comes back (the server says who is there). */
  cut(id: string, on: boolean): void {
    const s = this.seats.get(id);
    if (!s) return;
    s.cut = on;
    if (on) this.later(1000, () => s.page.online.closed()); else this.later(this.lag(), () => s.page.online.opened([...this.seats.keys()]));
  }

  advance(ms: number): void {
    const to = this.now + ms;
    for (;;) {
      let k = -1;
      for (let i = 0; i < this.queue.length; i++) { const q = this.queue[i]; if (q.at <= to && (k < 0 || q.at < this.queue[k].at || (q.at === this.queue[k].at && q.n < this.queue[k].n))) k = i; }
      if (k < 0) break;
      const [q] = this.queue.splice(k, 1);
      this.now = Math.max(this.now, q.at);
      q.run();
    }
    this.now = to;
    if (Math.floor(to / 2000) !== Math.floor((to - ms) / 2000)) for (const s of this.seats.values()) if (!s.cut) s.page.online.alive();   // the server's pong
  }
}

/** A person's thumbs: runs about, jumps, swings, now and then, from a seed. */
export function thumbs(seed: number): (out: MoveInput) => void {
  const r = rng(seed);
  let left = 0, x = 0, y = 1, yaw = 0, sprint = false;
  return (out) => {
    if (left-- <= 0) { left = 20 + Math.floor(r() * 90); const a = r() * Math.PI * 2, m = r() < 0.15 ? 0 : 0.5 + r() * 0.5; x = Math.sin(a) * m; y = Math.cos(a) * m; yaw = r() * Math.PI * 2; sprint = r() < 0.4; }
    out.move.x = x; out.move.y = y; out.camYaw = yaw; out.look.x = 0; out.look.y = 0; out.lean = 0;
    out.dashHeld = sprint; out.jumpHeld = false; out.guardHeld = false; out.magicHeld = false; out.focusHeld = false; out.ascendHeld = false; out.descendHeld = false; out.interactHeld = false;
    out.magicSlot = null;
    const o = out as unknown as Record<string, unknown>;
    for (const k of EDGES) o[k as string] = false;
    if (r() < 0.01) { out.jump = true; out.jumpHeld = true; }
    if (r() < 0.03) out.attackLight = true;
    if (r() < 0.01) out.attackHeavy = true;
    if (r() < 0.004) out.lock = true;
    if (r() < 0.003) out.partner = true;
    if (r() < 0.004) out.magic = true;
  };
}

export interface FakePage { id: string; online: BrOnline; fps: number; acc: number }

/** A page: `load` ms until its world is up (Infinity: it never loads). */
export function openPage(net: FakeNet, id: string, o: Partial<BrOnlineOptions> & { fps?: number; thumbs?: number | null } = {}): FakePage {
  const page = { id, fps: o.fps ?? 60, acc: 0 } as FakePage;
  const transport = net.join(page);
  const session = new NetSession({ transport, selfId: id, isAuthority: false, now: () => net.now });
  page.online = new BrOnline({ room: 'test-room', phone: false, name: id, now: () => net.now, ...o, session });
  if (o.thumbs !== null) page.online.setLocalInput(thumbs(o.thumbs ?? id.length * 7 + id.charCodeAt(id.length - 1)));
  return page;
}

/** Run every page for `sec`, or until `stop` says so. */
export function play(net: FakeNet, pages: readonly FakePage[], sec: number, stop?: () => boolean): void {
  const STEP = 1000 / 120;
  for (let t = 0; t < sec * 1000; t += STEP) {
    net.advance(STEP);
    for (const p of pages) {
      p.acc += STEP;
      const every = 1000 / p.fps;
      if (p.acc + 1e-6 >= every) { p.acc -= every; p.online.frame(every / 1000); }
    }
    if (stop?.()) return;
  }
}
