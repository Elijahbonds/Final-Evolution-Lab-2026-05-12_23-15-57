// lib/group-sessions/transport.ts — GROUP-SESSIONS (2026-12-26): the seam between a session and whatever carries it.
//
// A session needs two things from a link: a reliable ordered control channel (text) and an unreliable pose channel
// (bytes). The 1-to-1 sessions' link (lib/coach/live/link.ts LiveLink) has exactly those two on fixed data-channel ids,
// with the relay behind them. A group is one such link per athlete, all ending at the coach (docs/COACH-LIVE.md
// "Follow-ups": "a star from the coach's page: one LiveLink per client"). This file is the shape that adapter fills.
//
// LoopbackHub is the same shape with no network: a star in memory with a clock you move by hand, travel time, pose
// loss, and drops and rejoins. It is how the whole session runs in a test (one coach and eight phones) and in the dev
// harness, and it REFUSES what the real star cannot do: an athlete's phone has no way to send to another athlete.
//
// Pure: no DOM, no timers; the hub's time is advanced by its caller.

export const COACH = 'coach';

export interface Port {
  readonly id: string;
  /** Reliable, ordered. An athlete's port sends to the coach whatever `to` says; the coach's sends to one athlete. */
  sendCtl(to: string, text: string): void;
  /** Unreliable: may be lost, never repeated. Athlete → coach only. */
  sendPose(to: string, bytes: ArrayBuffer): void;
  onCtl: ((from: string, text: string) => void) | null;
  onPose: ((from: string, bytes: ArrayBuffer) => void) | null;
  /** The other end came or went. The coach hears each athlete; an athlete hears the coach. */
  onPeer: ((id: string, up: boolean) => void) | null;
}

export interface HubOptions {
  /** One-way travel time for a message from `from` to `to`, ms (called per message: return a jittered value to model a real link). */
  latency?: (from: string, to: string) => number;
  /** Is this pose frame lost? (called per frame) */
  poseLost?: (from: string) => boolean;
}

interface Queued { at: number; seq: number; to: string; from: string; kind: 'ctl' | 'pose'; data: string | ArrayBuffer }

export interface LinkStats { ctlMsgs: number; ctlChars: number; poseFrames: number; poseBytes: number; poseLost: number }

class HubPort implements Port {
  onCtl: ((from: string, text: string) => void) | null = null;
  onPose: ((from: string, bytes: ArrayBuffer) => void) | null = null;
  onPeer: ((id: string, up: boolean) => void) | null = null;
  constructor(readonly id: string, private readonly hub: LoopbackHub) {}
  sendCtl(to: string, text: string): void { this.hub.push(this, to, 'ctl', text); }
  sendPose(to: string, bytes: ArrayBuffer): void { this.hub.push(this, to, 'pose', bytes); }
}

export class LoopbackHub {
  private now = 0;
  private seq = 0;
  private queue: Queued[] = [];
  private ports = new Map<string, HubPort>();
  /** Bytes and messages sent, by sender. */
  readonly stats = new Map<string, LinkStats>();
  /** Sends the star refuses (an athlete addressing another athlete). A real star has no such path; a test asserts this stays 0. */
  refused = 0;

  constructor(private readonly o: HubOptions = {}) {}

  get time(): number { return this.now; }
  has(id: string): boolean { return this.ports.has(id); }

  /** A page joins the star. Connecting an id again replaces the old page (a reload). */
  connect(id: string): Port {
    if (this.ports.has(id)) this.disconnect(id);
    const port = new HubPort(id, this);
    this.ports.set(id, port);
    if (!this.stats.has(id)) this.stats.set(id, { ctlMsgs: 0, ctlChars: 0, poseFrames: 0, poseBytes: 0, poseLost: 0 });
    // tell the two ends about each other (as a data channel opening does), on the next advance
    if (id === COACH) for (const other of this.ports.keys()) { if (other !== COACH) { this.peer(COACH, other, true); this.peer(other, COACH, true); } }
    else if (this.ports.has(COACH)) { this.peer(COACH, id, true); this.peer(id, COACH, true); }
    return port;
  }

  /** A page goes: its messages in flight are lost with it, and the other end is told. */
  disconnect(id: string): void {
    if (!this.ports.delete(id)) return;
    this.queue = this.queue.filter((q) => q.to !== id && q.from !== id);
    if (id === COACH) for (const other of this.ports.keys()) this.peer(other, COACH, false);
    else if (this.ports.has(COACH)) this.peer(COACH, id, false);
  }

  private peer(to: string, about: string, up: boolean): void {
    this.queue.push({ at: this.now, seq: this.seq++, to, from: about, kind: 'ctl', data: up ? '\u0001up' : '\u0001down' });
  }

  /** @internal a port's send */
  push(from: HubPort, to: string, kind: 'ctl' | 'pose', data: string | ArrayBuffer): void {
    if (this.ports.get(from.id) !== from) return;   // a page that has gone cannot send
    const dest = from.id === COACH ? to : COACH;
    if (from.id !== COACH && to !== COACH) { this.refused++; return; }
    if (kind === 'pose' && from.id === COACH) { this.refused++; return; }
    const st = this.stats.get(from.id)!;
    if (kind === 'ctl') { st.ctlMsgs++; st.ctlChars += (data as string).length; }
    else {
      st.poseFrames++; st.poseBytes += (data as ArrayBuffer).byteLength;
      if (this.o.poseLost?.(from.id)) { st.poseLost++; return; }
    }
    if (!this.ports.has(dest)) return;
    const lat = Math.max(0, this.o.latency?.(from.id, dest) ?? 0);
    let at = this.now + lat;
    if (kind === 'ctl') {
      // reliable AND ordered: never before an earlier control message on the same link
      for (const q of this.queue) if (q.kind === 'ctl' && q.from === from.id && q.to === dest && q.at > at) at = q.at;
    }
    this.queue.push({ at, seq: this.seq++, to: dest, from: from.id, kind, data });
  }

  /** Move the hub's clock to `to`, delivering everything due on the way, in time order. Calls `each` (if given) at every delivery time. */
  advance(to: number): void {
    for (;;) {
      let next: Queued | null = null;
      for (const q of this.queue) if (q.at <= to && (!next || q.at < next.at || (q.at === next.at && q.seq < next.seq))) next = q;
      if (!next) break;
      this.queue.splice(this.queue.indexOf(next), 1);
      this.now = Math.max(this.now, next.at);
      const port = this.ports.get(next.to);
      if (!port) continue;
      if (next.kind === 'pose') port.onPose?.(next.from, next.data as ArrayBuffer);
      else if (next.data === '\u0001up') port.onPeer?.(next.from, true);
      else if (next.data === '\u0001down') port.onPeer?.(next.from, false);
      else port.onCtl?.(next.from, next.data as string);
    }
    this.now = Math.max(this.now, to);
  }
}
