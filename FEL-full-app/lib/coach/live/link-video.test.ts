// The link itself: a session is answered with no video, and the camera goes on the video slot only through setVideo
// (owner, 2026-12-26). A small fake of the browser's peer connection stands in; what is asserted is what this code asks
// of it: which track is on the video sender, and the slot's direction.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class FakeSender {
  track: unknown = null;
  history: unknown[] = [];
  async replaceTrack(t: unknown) { this.track = t; this.history.push(t); }
}
class FakeTransceiver {
  sender = new FakeSender();
  receiver: { track: { kind: string } };
  constructor(kind: string, public direction: string) { this.receiver = { track: { kind } }; }
}
class FakePC {
  static made: FakePC[] = [];
  transceivers: FakeTransceiver[] = [];
  signalingState = 'stable';
  connectionState = 'new';
  localDescription: { type: string; sdp: string } | null = null;
  remoteDescription: { type: string; sdp: string } | null = null;
  ontrack: unknown; onicecandidate: unknown; onconnectionstatechange: unknown;
  constructor() { FakePC.made.push(this); }
  addTransceiver(kindOrTrack: unknown, init: { direction: string }) {
    const kind = typeof kindOrTrack === 'string' ? kindOrTrack : (kindOrTrack as { kind: string }).kind;
    const t = new FakeTransceiver(kind, init.direction);
    if (typeof kindOrTrack !== 'string') t.sender.track = kindOrTrack;
    this.transceivers.push(t);
    return t;
  }
  createDataChannel() { return { readyState: 'connecting', bufferedAmount: 0, close() {}, send() {} }; }
  getTransceivers() { return this.transceivers; }
  async setRemoteDescription(d: { type: string; sdp: string }) {
    this.remoteDescription = d;
    if (d.type === 'offer') {
      // The browser makes the answerer's slots from the offer: one audio, one video, sending nothing yet.
      if (!this.transceivers.length) this.transceivers.push(new FakeTransceiver('audio', 'recvonly'), new FakeTransceiver('video', 'recvonly'));
      this.signalingState = 'have-remote-offer';
    } else this.signalingState = 'stable';
  }
  async createOffer() { return { type: 'offer', sdp: 'offer' }; }
  async createAnswer() { return { type: 'answer', sdp: this.transceivers.map((t) => `${t.receiver.track.kind}:${t.direction}`).join(',') }; }
  async setLocalDescription(d: { type: string; sdp: string }) { this.localDescription = d; this.signalingState = d.type === 'offer' ? 'have-local-offer' : 'stable'; }
  async addIceCandidate() {}
  restartIce() {}
  close() {}
}
class FakeStream { private t: unknown[] = []; getTracks() { return this.t; } addTrack(x: unknown) { this.t.push(x); } }

const g = globalThis as Record<string, unknown>;
const savedPC = g.RTCPeerConnection, savedMS = g.MediaStream;
beforeEach(() => { FakePC.made = []; g.RTCPeerConnection = FakePC; g.MediaStream = FakeStream; vi.useFakeTimers(); });
afterEach(() => { g.RTCPeerConnection = savedPC; g.MediaStream = savedMS; vi.useRealTimers(); });

const { LiveLink } = await import('./link');

function signaller() {
  const sent: Record<string, unknown>[] = [];
  let deliver: (d: Record<string, unknown>) => void = () => {};
  return {
    sent,
    deliver: (d: Record<string, unknown>) => deliver(d),
    api: {
      send: async (d: Record<string, unknown>) => { sent.push(d); return true; },
      start: async (on: (d: Record<string, unknown>) => void) => { deliver = on; },
      setPollMs: () => {}, stop: () => {},
    },
  };
}
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const mic = { kind: 'audio', id: 'mic' } as unknown as MediaStreamTrack;
const cam = { kind: 'video', id: 'cam' } as unknown as MediaStreamTrack;

async function client() {
  const s = signaller();
  const link = new LiveLink({ role: 'client', iceServers: [], signaller: s.api, local: { audio: mic }, onCtl() {}, onPose() {}, onRemote() {}, onMode() {} });
  await link.start();
  const offer = async (gen: number) => { s.deliver({ kind: 'offer', gen, sdp: 'offer' }); await settle(); };
  const pc = () => FakePC.made[FakePC.made.length - 1];
  const slot = () => pc().transceivers.find((t) => t.receiver.track.kind === 'video')!;
  return { s, link, offer, pc, slot };
}

describe("the client's link: no video until setVideo", () => {
  it('the first answer carries the mic and an inactive video slot with no track', async () => {
    const c = await client();
    await c.offer(1);
    expect(c.slot().sender.track).toBeNull();
    expect(c.slot().sender.history.filter(Boolean)).toHaveLength(0);
    expect(c.slot().direction).toBe('inactive');
    expect(c.pc().transceivers[0].sender.track).toBe(mic);
    expect(c.s.sent.find((d) => d.kind === 'answer')?.sdp).toBe('audio:sendrecv,video:inactive');
    expect(c.link.sendingVideo).toBe(false);
  });

  it('the options have no place to hand a camera in at the start', async () => {
    const c = await client();
    // A caller that still passes `video` (as the page did before 2026-12-26) is ignored.
    const s = signaller();
    const link = new LiveLink({ role: 'client', iceServers: [], signaller: s.api, local: { audio: mic, video: cam } as never, onCtl() {}, onPose() {}, onRemote() {}, onMode() {} });
    await link.start();
    s.deliver({ kind: 'offer', gen: 1, sdp: 'offer' });
    await settle();
    const slot = FakePC.made[FakePC.made.length - 1].transceivers.find((t) => t.receiver.track.kind === 'video')!;
    expect(slot.sender.track).toBeNull();
    expect(slot.direction).toBe('inactive');
    expect(c.link.sendingVideo).toBe(false);
  });

  it('setVideo(track) puts the camera on the slot and asks the coach for a fresh offer', async () => {
    const c = await client();
    await c.offer(1);
    c.link.setVideo(cam);
    expect(c.slot().sender.track).toBe(cam);
    expect(c.s.sent[c.s.sent.length - 1]).toEqual({ kind: 'renegotiate' });
    await c.offer(2);
    expect(c.slot().direction).toBe('sendonly');
    expect(c.link.sendingVideo).toBe(true);
  });

  it('setVideo(null) takes the camera off inside the call, before anything is awaited', async () => {
    const c = await client();
    await c.offer(1);
    c.link.setVideo(cam);
    await c.offer(2);
    c.link.setVideo(null);
    // no await
    expect(c.slot().sender.track).toBeNull();
    expect(c.slot().direction).toBe('inactive');
    expect(c.link.sendingVideo).toBe(false);
    expect(c.s.sent[c.s.sent.length - 1]).toEqual({ kind: 'renegotiate' });
    await c.offer(3);
    expect(c.slot().sender.track).toBeNull();
    expect(c.slot().direction).toBe('inactive');
  });

  it('setVideo before any offer: the first answer carries it (both had already agreed)', async () => {
    const c = await client();
    c.link.setVideo(cam);
    await c.offer(1);
    expect(c.slot().sender.track).toBe(cam);
    expect(c.slot().direction).toBe('sendonly');
  });

  it('when the coach joins again, the new link starts without video', async () => {
    const c = await client();
    await c.offer(1);
    c.link.setVideo(cam);
    await c.offer(2);
    c.s.deliver({ kind: 'bye', hello: true });
    await settle();
    expect(c.link.sendingVideo).toBe(false);
    await c.offer(1);
    expect(FakePC.made.length).toBeGreaterThan(1);
    expect(c.slot().sender.track).toBeNull();
    expect(c.slot().direction).toBe('inactive');
  });

  it('after close, setVideo does nothing', async () => {
    const c = await client();
    await c.offer(1);
    c.link.close();
    c.link.setVideo(cam);
    expect(c.link.sendingVideo).toBe(false);
  });
});

describe("the coach's link", () => {
  async function coach() {
    const s = signaller();
    const link = new LiveLink({ role: 'coach', iceServers: [], signaller: s.api, local: { audio: mic }, onCtl() {}, onPose() {}, onRemote() {}, onMode() {} });
    await link.start();
    await settle();
    return { s, link, pc: () => FakePC.made[FakePC.made.length - 1], offers: () => s.sent.filter((d) => d.kind === 'offer') };
  }

  it('offers a receive-only video slot and never sends a picture of its own', async () => {
    const c = await coach();
    const video = c.pc().transceivers.find((t) => t.receiver.track.kind === 'video')!;
    expect(video.direction).toBe('recvonly');
    expect(video.sender.track).toBeNull();
    c.link.setVideo(cam);
    expect(video.sender.track).toBeNull();
    expect(c.link.sendingVideo).toBe(false);
  });

  it('a renegotiate from the client is answered with a fresh offer', async () => {
    const c = await coach();
    expect(c.offers()).toHaveLength(1);
    c.s.deliver({ kind: 'answer', gen: 1, sdp: 'a' });
    await settle();
    c.s.deliver({ kind: 'renegotiate' });
    await settle();
    expect(c.offers()).toHaveLength(2);
    expect(c.offers()[1].gen).toBe(2);
  });

  it('a renegotiate that arrives while an offer is still open waits for its answer, then offers again', async () => {
    const c = await coach();
    c.s.deliver({ kind: 'renegotiate' });
    await settle();
    expect(c.offers()).toHaveLength(1);
    c.s.deliver({ kind: 'answer', gen: 1, sdp: 'a' });
    await settle();
    expect(c.offers()).toHaveLength(2);
  });
});
