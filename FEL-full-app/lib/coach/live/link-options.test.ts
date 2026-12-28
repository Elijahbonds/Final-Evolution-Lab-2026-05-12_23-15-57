// LiveLink's two options for a group session (2026-12-28): its own control-message parser, and `video: false`.
// link-video.test.ts and the rest of this folder's tests are unchanged and pin that a 1-to-1 link, which passes
// neither, behaves as before. This file pins the options, on a two-ended fake peer connection (tests/helpers/fakePeer).
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { FakePC, installFakePeer, settle, signalPair } from '@/tests/helpers/fakePeer';
import { parseCtl as parseGroup, type Ctl as GroupCtl } from '@/lib/group-sessions/wire';
import type { Ctl } from './wire';

let undo = () => {};
beforeEach(() => { undo = installFakePeer(); vi.useFakeTimers(); });
afterEach(() => { undo(); vi.useRealTimers(); });

const { LiveLink } = await import('./link');
type Opts<M> = ConstructorParameters<typeof LiveLink<M>>[0];

const mic = { kind: 'audio', id: 'mic' } as unknown as MediaStreamTrack;
const cam = { kind: 'video', id: 'cam' } as unknown as MediaStreamTrack;

/** A coach's and a client's link on one room. `extra` is spread into both sets of options. */
async function pair<M = Ctl>(extra: Partial<Opts<M>> = {}, o: { relayAfterMs?: number } = {}) {
  const [sa, sb] = signalPair();
  const got = { coach: [] as [M, string][], client: [] as [M, string][], coachTracks: 0 };
  const base = { iceServers: [], local: { audio: mic }, onPose() {}, onMode() {}, timers: { relayAfterMs: o.relayAfterMs ?? 10_000 } };
  const coach = new LiveLink<M>({ ...base, role: 'coach', signaller: sa.api, onRemote() { got.coachTracks++; }, onCtl: (m, via) => { got.coach.push([m, via]); }, ...extra } as Opts<M>);
  const client = new LiveLink<M>({ ...base, role: 'client', signaller: sb.api, onRemote() {}, onCtl: (m, via) => { got.client.push([m, via]); }, ...extra } as Opts<M>);
  await coach.start();
  await client.start();
  await settle();
  const pcs = () => ({ coach: coach.peer as unknown as FakePC, client: client.peer as unknown as FakePC });
  return { coach, client, sa, sb, got, pcs };
}
const kinds = (pc: FakePC) => pc.transceivers.map((t) => `${t.receiver.track.kind}:${t.direction}`);

describe('the fake joins two links (the control for the tests below)', () => {
  it('a default pair connects directly, with an audio and a video slot, and carries a 1-to-1 message', async () => {
    const p = await pair();
    expect([p.coach.currentMode, p.client.currentMode]).toEqual(['direct', 'direct']);
    expect(kinds(p.pcs().coach)).toEqual(['audio:sendrecv', 'video:recvonly']);
    expect(kinds(p.pcs().client)).toEqual(['audio:sendrecv', 'video:inactive']);
    expect(p.coach.sendCtl({ t: 'ping', a: 5 })).toBe(true);
    await settle();
    expect(p.got.client).toEqual([[{ t: 'ping', a: 5 }, 'direct']]);
  });
});

describe('parse: the control-message reader is the caller\'s', () => {
  const board: GroupCtl = { t: 'bd', b: 2, m: 1, rows: [[0, 4, 3, -1]] };

  it('WITHOUT it, a group message is dropped on arrival, on the direct channel and on the relay (why the option exists)', async () => {
    const p = await pair();
    p.pcs().coach.channels.get(0)!.send(JSON.stringify(board));
    p.sb.deliver({ kind: 'ctl', m: board });
    await settle();
    expect(p.got.client).toEqual([]);
  });

  it('WITH it, the same message arrives on the direct channel, read by the caller\'s parser', async () => {
    const p = await pair<GroupCtl>({ parse: parseGroup });
    expect(p.coach.sendCtl(board)).toBe(true);
    await settle();
    expect(p.got.client).toEqual([[board, 'direct']]);
  });

  it('WITH it, the relay reads through the same parser, and what the parser refuses is still dropped', async () => {
    FakePC.blocked = true;
    const p = await pair<GroupCtl>({ parse: parseGroup }, { relayAfterMs: 1000 });
    expect(p.coach.currentMode).toBe('connecting');
    await vi.advanceTimersByTimeAsync(1001);
    expect([p.coach.currentMode, p.client.currentMode]).toEqual(['relay', 'relay']);
    expect(p.coach.sendCtl(board)).toBe(true);
    await settle();
    expect(p.got.client).toEqual([[board, 'relay']]);
    p.sb.deliver({ kind: 'ctl', m: { t: 'ping', a: 5 } });         // a 1-to-1 message: the group parser does not know it
    p.sb.deliver({ kind: 'ctl', m: { t: 'bd', b: -1, m: 9, rows: 'x' } });
    await settle();
    expect(p.got.client).toHaveLength(1);
  });

  it('a parser can return anything: the link hands on exactly what it returned, and null drops the message', async () => {
    const parse = (raw: unknown) => (typeof raw === 'string' && raw.includes('keep') ? { kept: raw.length } : null);
    const p = await pair<{ kept: number } | { say: string }>({ parse });
    p.coach.sendCtl({ say: 'keep this' });
    p.coach.sendCtl({ say: 'not this' });
    await settle();
    expect(p.got.client).toEqual([[{ kept: JSON.stringify({ say: 'keep this' }).length }, 'direct']]);
  });

  it('the types: a link with no type argument takes and gives the 1-to-1 Ctl, as before', () => {
    type Plain = InstanceType<typeof LiveLink>;
    expectTypeOf<Parameters<Plain['sendCtl']>[0]>().toEqualTypeOf<Ctl>();
    expectTypeOf<Parameters<Opts<Ctl>['onCtl']>[0]>().toEqualTypeOf<Ctl>();
    expectTypeOf<Parameters<InstanceType<typeof LiveLink<GroupCtl>>['sendCtl']>[0]>().toEqualTypeOf<GroupCtl>();
  });
});

describe('video: false — a link with no video slot at all', () => {
  it('the coach\'s offer carries the audio slot only, and the client answers with the audio slot only', async () => {
    const p = await pair({ video: false });
    expect(kinds(p.pcs().coach)).toEqual(['audio:sendrecv']);
    expect(kinds(p.pcs().client)).toEqual(['audio:sendrecv']);
    expect(String(p.sa.sent.find((d) => d.kind === 'offer')?.sdp)).not.toContain('video');
    expect(String(p.sb.sent.find((d) => d.kind === 'answer')?.sdp)).not.toContain('video');
    expect([p.coach.currentMode, p.client.currentMode]).toEqual(['direct', 'direct']);
  });

  it('setVideo does nothing: no track is held, nothing is put on a sender, and no fresh offer is asked for', async () => {
    const p = await pair({ video: false });
    const before = p.sb.sent.length;
    p.client.setVideo(cam);
    await settle();
    expect(p.client.sendingVideo).toBe(false);
    expect(p.sb.sent.slice(before)).toEqual([]);
    for (const t of p.pcs().client.transceivers) { expect(t.sender.track).not.toBe(cam); expect(t.sender.history).not.toContain(cam); }
  });

  it('a client with video: false answers an offer that DOES carry a video slot with that slot inactive and empty, even after setVideo', async () => {
    const [, sb] = signalPair();
    const link = new LiveLink({ role: 'client', video: false, iceServers: [], signaller: sb.api, local: { audio: mic }, onCtl() {}, onPose() {}, onRemote() {}, onMode() {} });
    await link.start();
    link.setVideo(cam);                                            // before the offer: the 1-to-1 link would send it
    sb.deliver({ kind: 'offer', gen: 1, sdp: 'offer|99|audio:sendrecv,video:recvonly' });
    await settle();
    const slot = (link.peer as unknown as FakePC).transceivers.find((t) => t.receiver.track.kind === 'video')!;
    expect(slot.sender.track).toBeNull();
    expect(slot.sender.history.filter(Boolean)).toHaveLength(0);
    expect(slot.direction).toBe('inactive');
    expect(String(sb.sent.find((d) => d.kind === 'answer')?.sdp)).toContain('video:inactive');
    link.setVideo(cam);                                            // and after it
    await settle();
    expect(slot.sender.track).toBeNull();
    expect(link.sendingVideo).toBe(false);
  });

  it('a video track that arrives anyway is not kept or handed on; an audio track is', async () => {
    const p = await pair({ video: false });
    p.pcs().coach.ontrack!({ track: { kind: 'video' } });
    expect(p.got.coachTracks).toBe(0);
    p.pcs().coach.ontrack!({ track: { kind: 'audio' } });
    expect(p.got.coachTracks).toBe(1);
  });

  it('the control: WITHOUT the option the same calls do put the camera on the link (so the tests above can fail)', async () => {
    const p = await pair();
    p.client.setVideo(cam);
    await settle();
    expect(p.client.sendingVideo).toBe(true);
    expect(p.pcs().client.transceivers.find((t) => t.receiver.track.kind === 'video')!.sender.track).toBe(cam);
    expect(p.sb.sent.some((d) => d.kind === 'renegotiate')).toBe(true);
    p.pcs().coach.ontrack!({ track: { kind: 'video' } });
    expect(p.got.coachTracks).toBe(1);
  });
});
