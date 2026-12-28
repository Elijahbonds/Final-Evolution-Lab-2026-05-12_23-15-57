// tests/helpers/fakePeer.ts — a two-ended fake of the browser's peer connection, for tests of lib/coach/live/link.ts
// LiveLink and of what is built on it (lib/group-sessions/liveStar.ts).
//
// lib/coach/live/link-video.test.ts has its own one-ended fake, private to that file and left as it is. This one does
// the same things (slots, directions, which track is on a sender) and ALSO joins two connections: when the offerer is
// given the answer, the two ends' data channels open and carry messages to each other, unless `FakePC.blocked` says
// this network has no direct path (then nothing opens and LiveLink falls back to its relay).
//
// Test-only. Nothing in the app imports it.

export class FakeSender {
  track: unknown = null;
  history: unknown[] = [];
  params: { encodings: Record<string, unknown>[] } = { encodings: [] };
  async replaceTrack(t: unknown) { this.track = t; this.history.push(t); }
  getParameters() { return { encodings: this.params.encodings.map((e) => ({ ...e })) }; }
  async setParameters(p: { encodings: Record<string, unknown>[] }) { this.params = p; }
}

export class FakeTransceiver {
  sender = new FakeSender();
  receiver: { track: { kind: string } };
  constructor(kind: string, public direction: string) { this.receiver = { track: { kind } }; }
}

export class FakeChannel {
  readyState = 'connecting';
  bufferedAmount = 0;
  binaryType = '';
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onopen: (() => void) | null = null;
  peer: FakeChannel | null = null;
  sent: unknown[] = [];
  constructor(readonly label: string, readonly id: number) {}
  send(data: unknown) {
    this.sent.push(data);
    const p = this.peer;
    // delivered after the send returns, as a real channel does
    if (p) void Promise.resolve().then(() => { if (p.readyState === 'open') p.onmessage?.({ data }); });
  }
  close() {
    this.readyState = 'closed';
    if (this.peer) { this.peer.readyState = 'closed'; this.peer.peer = null; this.peer = null; }
  }
}

export class FakePC {
  static made: FakePC[] = [];
  /** true: no direct path on this network. Offers and answers still pass; no channel ever opens. */
  static blocked = false;
  static reset() { FakePC.made = []; FakePC.blocked = false; }

  readonly n = FakePC.made.length;
  transceivers: FakeTransceiver[] = [];
  channels = new Map<number, FakeChannel>();
  signalingState = 'stable';
  connectionState = 'new';
  localDescription: { type: string; sdp: string } | null = null;
  remoteDescription: { type: string; sdp: string } | null = null;
  ontrack: ((ev: { track: { kind: string } }) => void) | null = null;
  onicecandidate: unknown = null;
  onconnectionstatechange: (() => void) | null = null;
  closed = false;

  constructor() { FakePC.made.push(this); }

  addTransceiver(kindOrTrack: unknown, init: { direction: string }) {
    const kind = typeof kindOrTrack === 'string' ? kindOrTrack : (kindOrTrack as { kind: string }).kind;
    const t = new FakeTransceiver(kind, init.direction);
    if (typeof kindOrTrack !== 'string') t.sender.track = kindOrTrack;
    this.transceivers.push(t);
    return t;
  }
  createDataChannel(label: string, init: { id: number }) {
    const c = new FakeChannel(label, init.id);
    this.channels.set(init.id, c);
    return c;
  }
  getTransceivers() { return this.transceivers; }
  getSenders() { return this.transceivers.map((t) => t.sender); }
  private kinds() { return this.transceivers.map((t) => `${t.receiver.track.kind}:${t.direction}`).join(','); }

  // An SDP here is "<type>|<the connection's number>|<kind:direction,...>".
  async createOffer() { return { type: 'offer', sdp: `offer|${this.n}|${this.kinds()}` }; }
  async createAnswer() { return { type: 'answer', sdp: `answer|${this.n}|${this.kinds()}` }; }
  async setLocalDescription(d: { type: string; sdp: string }) { this.localDescription = d; this.signalingState = d.type === 'offer' ? 'have-local-offer' : 'stable'; }
  async setRemoteDescription(d: { type: string; sdp: string }) {
    this.remoteDescription = d;
    const [, n, kinds] = d.sdp.split('|');
    if (d.type === 'offer') {
      // The browser makes the answerer's slots from the offer, sending nothing yet.
      if (!this.transceivers.length) for (const k of (kinds ?? '').split(',').filter(Boolean)) this.transceivers.push(new FakeTransceiver(k.split(':')[0], 'recvonly'));
      this.signalingState = 'have-remote-offer';
      return;
    }
    this.signalingState = 'stable';
    const other = FakePC.made[Number(n)];
    if (other && !FakePC.blocked) this.join(other);
  }
  /** The direct path came up: every channel with the same id on both ends opens, then both ends say connected. */
  private join(other: FakePC) {
    if (this.closed || other.closed || this.connectionState === 'connected') return;
    for (const pc of [this, other] as const) { pc.connectionState = 'connected'; }
    for (const [id, c] of this.channels) {
      const d = other.channels.get(id);
      if (!d) continue;
      c.peer = d; d.peer = c;
      c.readyState = 'open'; d.readyState = 'open';
    }
    for (const pc of [this, other] as const) { for (const c of pc.channels.values()) if (c.readyState === 'open') c.onopen?.(); pc.onconnectionstatechange?.(); }
  }
  async addIceCandidate() {}
  restartIce() {}
  close() { this.closed = true; this.connectionState = 'closed'; for (const c of this.channels.values()) c.close(); }
}

export class FakeStream { private t: unknown[] = []; getTracks() { return this.t; } addTrack(x: unknown) { this.t.push(x); } }

export interface FakeSignalEnd {
  sent: Record<string, unknown>[];
  /** Hand this end a message as if the other side had sent it. */
  deliver(d: Record<string, unknown>): void;
  api: {
    send(d: Record<string, unknown>): Promise<boolean>;
    start(on: (d: Record<string, unknown>) => void): Promise<void>;
    setPollMs(ms: number): void;
    stop(): void;
  };
}

/**
 * One room's signal route with two ends. What one end sends reaches the other after the send returns, if that end has
 * started and not stopped; anything sent before it started is the backlog a starting page drops.
 */
export function signalPair(): [FakeSignalEnd, FakeSignalEnd] {
  const on: ((d: Record<string, unknown>) => void)[] = [() => {}, () => {}];
  const live = [false, false];
  const end = (i: 0 | 1): FakeSignalEnd => {
    const sent: Record<string, unknown>[] = [];
    return {
      sent,
      deliver: (d) => on[i](d),
      api: {
        send: async (d) => {
          sent.push(d);
          const copy = JSON.parse(JSON.stringify(d)) as Record<string, unknown>;
          if (live[1 - i]) void Promise.resolve().then(() => { if (live[1 - i]) on[1 - i](copy); });
          return true;
        },
        start: async (f) => { on[i] = f; live[i] = true; },
        setPollMs: () => {},
        stop: () => { live[i] = false; },
      },
    };
  };
  return [end(0), end(1)];
}

/** Put the fakes where LiveLink looks for the browser's classes; returns the undo. */
export function installFakePeer(): () => void {
  const g = globalThis as Record<string, unknown>;
  const saved = { pc: g.RTCPeerConnection, ms: g.MediaStream };
  FakePC.reset();
  g.RTCPeerConnection = FakePC;
  g.MediaStream = FakeStream;
  return () => { g.RTCPeerConnection = saved.pc; g.MediaStream = saved.ms; };
}

/** Let every waiting promise run (offers, answers and channel messages are all a few promise turns). */
export async function settle(turns = 40): Promise<void> { for (let i = 0; i < turns; i++) await Promise.resolve(); }
