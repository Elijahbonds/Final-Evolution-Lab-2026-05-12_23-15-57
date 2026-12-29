// (2026-12-29) The booked call on the live link (linkCall.ts, linkSignaller.ts, linkFlag.ts, room-link.tsx).
// Real LiveLinks on the two-ended fake peer connection; the signal route is a fake of the booked call's own route
// with its real shapes (both roles' rows come back, 50 a read, the role written by the server).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { FakePC, installFakePeer, settle } from '@/tests/helpers/fakePeer';
import { SIGNAL_MAX_BYTES } from '../constants';
import { CALL_FAIL_AFTER_MS, LinkCall } from './linkCall';
import { callOnLinkEnabled } from './linkFlag';
import { CALL_POLL_CONNECTED_MS, CALL_POLL_CONNECTING_MS, CALL_POLL_HIDDEN_MS, CALL_SIGNAL_MAX_BYTES, CallLinkSignaller } from './linkSignaller';

let undo = () => {};
beforeEach(() => { undo = installFakePeer(); vi.useFakeTimers(); });
afterEach(() => { undo(); vi.useRealTimers(); vi.unstubAllEnvs(); });

type Row = { id: number; fromRole: 'coach' | 'client'; kind: string; payload: string; epoch: number };
/** The booked call's signal route: one table, rows from both people, 50 a read; the role is the server's. */
function route(cap = 400) {
  const rows: Row[] = [];
  const calls = { get: 0, post: 0 };
  let down = false;
  const fetchAs = (role: 'coach' | 'client') => async (url: string, init?: { method?: string; body?: string }) => {
    if (down) throw new Error('offline');
    if (init?.method === 'POST') {
      calls.post++;
      const b = JSON.parse(init.body ?? '{}') as { kind: string; payload: string; epoch: number };
      if (rows.length >= cap) return { ok: false, json: async () => ({ error: 'too_many_signals' }) };
      rows.push({ id: rows.length + 1, fromRole: role, kind: b.kind, payload: b.payload, epoch: b.epoch });
      return { ok: true, json: async () => ({ ok: true }) };
    }
    calls.get++;
    const after = Number(new URL(url, 'http://x').searchParams.get('after'));
    return { ok: true, json: async () => ({ signals: rows.filter((r) => r.id > after).slice(0, 50) }) };
  };
  return { rows, calls, fetchAs, setDown: (v: boolean) => { down = v; } };
}

type Cam = { kind: 'video'; stopped: boolean; stop(): void };
function end(r: ReturnType<typeof route>, role: 'coach' | 'client', o: { noCamera?: boolean; hidden?: () => boolean } = {}) {
  const cams: Cam[] = [];
  const x = {
    cams, changes: 0, remotes: 0, cameraFails: 0, asked: 0,
    signaller: new CallLinkSignaller('bk1', role, { fetch: r.fetchAs(role), hidden: o.hidden ?? (() => false) }),
    call: null as unknown as LinkCall<Cam>,
    pc: () => [...FakePC.made].reverse().find((p) => !p.closed && (role === 'coach' ? p.transceivers.length && p.localDescription?.type === 'offer' : p.localDescription?.type === 'answer'))!,
  };
  x.call = new LinkCall<Cam>({
    role, iceServers: [], signaller: x.signaller, mic: { kind: 'audio', id: `mic-${role}` } as unknown as MediaStreamTrack,
    makeCamera: async () => { x.asked++; if (o.noCamera) return null; const c: Cam = { kind: 'video', stopped: false, stop() { this.stopped = true; } }; cams.push(c); return c; },
    onChange: () => { x.changes++; }, onRemote: () => { x.remotes++; }, onCameraFail: () => { x.cameraFails++; },
  });
  return x;
}
const run = async (ms: number) => { for (let t = 0; t < ms; t += 250) { await vi.advanceTimersByTimeAsync(250); await settle(); } };
async function joined(o: { noCamera?: boolean } = {}) {
  const r = route();
  const coach = end(r, 'coach'), client = end(r, 'client', o);
  await coach.call.start(); await settle();
  await run(2_000);
  await client.call.start(); await settle();
  await run(4_000);
  return { r, coach, client };
}
const video = (pc: FakePC) => pc.transceivers.find((t) => t.receiver.track.kind === 'video')!;

describe('the switch ships off, and off is the room as it was', () => {
  it('unset is off; only 1 / true / on / yes turn it on', () => {
    expect(callOnLinkEnabled()).toBe(false);
    for (const v of ['', '0', 'false', 'off', 'no', 'maybe']) { vi.stubEnv('NEXT_PUBLIC_COACH_CALL_LINK_ENABLED', v); expect(callOnLinkEnabled(), v).toBe(false); }
    for (const v of ['1', 'true', 'on', 'YES']) { vi.stubEnv('NEXT_PUBLIC_COACH_CALL_LINK_ENABLED', v); expect(callOnLinkEnabled(), v).toBe(true); }
  });

  it('no environment file in the repo sets it: the example documents it empty, the deploy files do not name it', () => {
    expect(readFileSync('.env.example', 'utf8')).toContain('NEXT_PUBLIC_COACH_CALL_LINK_ENABLED=""\n');
    for (const f of ['.env', '.env.production', 'apphosting.yaml', 'firebase.json', 'next.config.js', 'next.config.mjs']) {
      let src = '';
      try { src = readFileSync(f, 'utf8'); } catch { continue; }
      expect(src, f).not.toContain('NEXT_PUBLIC_COACH_CALL_LINK_ENABLED');
    }
  });

  it('the session page: with the switch off the booked call is CallRoom, mounted as before; the link room only behind the switch', () => {
    const src = readFileSync('app/session/[bookingId]/page.tsx', 'utf8');
    expect(src).toContain("if (dest.kind === 'call') return callOnLinkEnabled() ? <CallRoomLink bookingId={params.bookingId} /> : <CallRoom bookingId={params.bookingId} />;");
    expect([...src.matchAll(/<CallRoomLink /g)]).toHaveLength(1);
    expect(src.indexOf('if (!isCoachStoreEnabled()) notFound();')).toBeLessThan(src.indexOf('callOnLinkEnabled()'));
    // nothing else mounts it
    expect(readFileSync('components/coach-store/call/room.tsx', 'utf8')).not.toMatch(/room-link|linkCall|linkFlag|LiveLink/);
  });

  it('the link room: Join opens the microphone only; the one camera request is the one the call is handed; no screen share; no new words', () => {
    const src = readFileSync('components/coach-store/call/room-link.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(src).toContain('getUserMedia({ audio: true, video: false })');
    expect([...src.matchAll(/getUserMedia\(/g)]).toHaveLength(2);
    expect([...src.matchAll(/getUserMedia\(\{ video: true/g)]).toHaveLength(1);
    expect(src.indexOf('getUserMedia({ video: true')).toBeGreaterThan(src.indexOf('const makeCamera = async ()'));
    expect([...src.matchAll(/makeCamera/g)]).toHaveLength(2);
    expect(src).not.toMatch(/getDisplayMedia|RTCPeerConnection|addTrack|addTransceiver/);
    // every quoted line a person reads is one the room it replaces already shows
    const old = readFileSync('components/coach-store/call/room.tsx', 'utf8');
    for (const words of ['Not recorded.', 'Could not join', 'Your camera could not start.', 'Switched to video review. You will not be charged again.', 'Reschedule is free and does not use your one change.', '>Join<', '>Reschedule<', '>Switch to video review<', "'Mute' : 'Unmute'", '>Not recorded<']) {
      expect(old, words).toContain(words);
      expect(src, words).toContain(words);
    }
    const shown = [...src.matchAll(/>([A-Z][A-Za-z .,']{3,})</g)].map((m) => m[1]);
    for (const w of shown) expect(old, w).toContain(w);
  });
});

describe('the signals ride the booked call\'s own route, as it stands', () => {
  it('posts the body the call room posts, reads from the last id, and never hands the link its own rows', async () => {
    const r = route();
    const coach = new CallLinkSignaller('bk1', 'coach', { fetch: r.fetchAs('coach'), hidden: () => false });
    const client = new CallLinkSignaller('bk1', 'client', { fetch: r.fetchAs('client'), hidden: () => false });
    const got: Record<string, unknown>[] = [];
    await coach.start((d) => got.push(d));
    expect(await coach.send({ kind: 'offer', gen: 1, sdp: 'x' })).toBe(true);
    expect(await client.send({ kind: 'answer', gen: 1, sdp: 'y' })).toBe(true);
    expect(r.rows.map((row) => [row.fromRole, row.kind, row.epoch, JSON.parse(row.payload).kind])).toEqual([['coach', 'offer', 0, 'offer'], ['client', 'answer', 0, 'answer']]);
    await vi.advanceTimersByTimeAsync(CALL_POLL_CONNECTING_MS);
    expect(got).toEqual([{ kind: 'answer', gen: 1, sdp: 'y' }]);      // its own offer was not handed back
    await vi.advanceTimersByTimeAsync(CALL_POLL_CONNECTING_MS * 3);
    expect(got).toHaveLength(1);                                       // and nothing twice
    coach.stop(); client.stop();
  });

  it('a starting page drops everything waiting, however much (the route gives 50 a read)', async () => {
    const r = route();
    const old = new CallLinkSignaller('bk1', 'coach', { fetch: r.fetchAs('coach'), hidden: () => false });
    for (let i = 0; i < 130; i++) await old.send({ kind: 'ice', gen: 1, candidate: { i } });
    const got: Record<string, unknown>[] = [];
    const client = new CallLinkSignaller('bk1', 'client', { fetch: r.fetchAs('client'), hidden: () => false });
    await client.start((d) => got.push(d));
    expect(r.calls.get).toBe(3);                                       // 50 + 50 + 30
    await old.send({ kind: 'bye', hello: true });
    await vi.advanceTimersByTimeAsync(CALL_POLL_CONNECTING_MS);
    expect(got).toEqual([{ kind: 'bye', hello: true }]);
    client.stop();
  });

  it('asks the server no more often than the call room does: 1 s connecting, 5 s connected, 10 s hidden', async () => {
    expect([CALL_POLL_CONNECTING_MS, CALL_POLL_CONNECTED_MS, CALL_POLL_HIDDEN_MS]).toEqual([1000, 5000, 10_000]);
    const room = readFileSync('components/coach-store/call/room.tsx', 'utf8');
    expect(room).toContain('const wait = document.hidden ? 10000 : connected ? 5000 : 1000;');
    const r = route();
    let hidden = false;
    const s = new CallLinkSignaller('bk1', 'coach', { fetch: r.fetchAs('coach'), hidden: () => hidden });
    s.setPollMs(250);  expect(s.wait()).toBe(1000);                    // the link's "fast" is held to this route's pace
    s.setPollMs(2000); expect(s.wait()).toBe(5000);                    // and its "slow"
    hidden = true;     expect(s.wait()).toBe(10_000);
    hidden = false; s.setPollMs(250);
    await s.start(() => {});
    const before = r.calls.get;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(r.calls.get - before).toBe(10);
    s.stop();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(r.calls.get - before).toBe(10);                             // stopped is stopped
  });

  it('the route\'s limits stand: an oversize message is not posted, a full table says no, a dead network is not an error', async () => {
    expect(CALL_SIGNAL_MAX_BYTES).toBe(SIGNAL_MAX_BYTES);
    const r = route(2);
    const s = new CallLinkSignaller('bk1', 'coach', { fetch: r.fetchAs('coach'), hidden: () => false });
    expect(await s.send({ kind: 'offer', sdp: 'x'.repeat(CALL_SIGNAL_MAX_BYTES) })).toBe(false);
    expect(await s.send({ nokind: 1 })).toBe(false);
    expect(r.calls.post).toBe(0);
    expect(await s.send({ kind: 'a' })).toBe(true);
    expect(await s.send({ kind: 'b' })).toBe(true);
    expect(await s.send({ kind: 'c' })).toBe(false);                   // the table is full: 429
    r.setDown(true);
    expect(await s.send({ kind: 'd' })).toBe(false);
    await s.start(() => { throw new Error('nothing should arrive'); });
    await vi.advanceTimersByTimeAsync(3_000);
    s.stop();
  });

  it('a row that is not this flow\'s (not JSON, not an object) is skipped, not thrown on', async () => {
    const r = route();
    const s = new CallLinkSignaller('bk1', 'client', { fetch: r.fetchAs('client'), hidden: () => false });
    const got: Record<string, unknown>[] = [];
    await s.start((d) => got.push(d));
    r.rows.push({ id: 1, fromRole: 'coach', kind: 'x', payload: 'not json', epoch: 0 }, { id: 2, fromRole: 'coach', kind: 'x', payload: '[1]', epoch: 0 }, { id: 3, fromRole: 'coach', kind: 'bye', payload: '{"kind":"bye"}', epoch: 0 });
    await vi.advanceTimersByTimeAsync(CALL_POLL_CONNECTING_MS);
    expect(got).toEqual([{ kind: 'bye' }]);
    s.stop();
  });
});

describe('a booked call on the link', () => {
  it('the two join in either order and are live, voice both ways, with NO camera track anywhere', async () => {
    const { coach, client } = await joined();
    expect([coach.call.phase, client.call.phase]).toEqual(['live', 'live']);
    expect([coach.call.connected, client.call.connected]).toEqual([true, true]);
    const cp = coach.pc(), kp = client.pc();
    expect(cp.transceivers.map((t) => [t.receiver.track.kind, t.direction])).toEqual([['audio', 'sendrecv'], ['video', 'recvonly']]);
    expect((cp.transceivers[0].sender.track as { id: string }).id).toBe('mic-coach');
    expect((kp.transceivers.find((t) => t.receiver.track.kind === 'audio')!.sender.track as { id: string }).id).toBe('mic-client');
    expect(video(kp).sender.track).toBeNull();
    expect(video(kp).direction).toBe('inactive');
    expect(client.asked).toBe(0);
    expect(client.call.consent).toEqual({ eligible: true, client: false, coach: false });
  });

  it('VIDEO IF BOTH AGREE: one yes makes no camera; the second does; either one stops it at once', async () => {
    const { coach, client } = await joined();
    client.call.chooseVideo(true);
    await run(1_000);
    expect(client.asked).toBe(0);
    expect(coach.call.consent).toMatchObject({ client: true, coach: false });
    coach.call.chooseVideo(true);
    await run(6_000);
    expect(client.asked).toBe(1);
    expect([coach.call.agreed, client.call.agreed]).toEqual([true, true]);
    expect(video(client.pc()).sender.track).toBe(client.cams[0]);
    expect(video(client.pc()).direction).toBe('sendonly');
    expect(client.call.camera).toBe(client.cams[0]);
    expect(coach.call.camera).toBeNull();                              // the coach's page never has a camera track
    coach.call.chooseVideo(false);                                     // the coach stops it
    await run(1_000);
    expect(client.cams[0].stopped).toBe(true);
    expect(video(client.pc()).sender.track).toBeNull();
    expect(client.call.camera).toBeNull();
    coach.call.chooseVideo(true);
    await run(6_000);
    expect(client.cams).toHaveLength(2);                               // agreed again: a new track
    client.call.chooseVideo(false);                                    // the client stops it: inside this call
    expect(client.cams[1].stopped).toBe(true);
    expect(video(client.pc()).sender.track).toBeNull();
    await run(1_000);
    expect(coach.call.agreed).toBe(false);
  });

  it('THE COACH\'S CAMERA IS NOT SENT on this flow (the difference from the room; the owner\'s call)', async () => {
    const { coach, client } = await joined();
    coach.call.chooseVideo(true); client.call.chooseVideo(true);
    await run(6_000);
    expect(coach.asked).toBe(0);
    expect(video(coach.pc()).sender.track).toBeNull();
    expect(video(coach.pc()).direction).toBe('recvonly');
  });

  it('a choice is taken only from the person it belongs to', async () => {
    const { coach, client } = await joined();
    coach.call.chooseVideo(true);
    await run(1_000);
    // the coach's page claims the client said yes
    coach.pc().channels.get(0)!.send(JSON.stringify({ t: 'video', role: 'client', agree: true }));
    await run(1_000);
    expect(client.call.consent).toMatchObject({ client: false, coach: true });
    expect(client.asked).toBe(0);
  });

  it('the other person leaves: their yes is gone and the camera stops; when they come back they are asked afresh', async () => {
    const { r, coach, client } = await joined();
    coach.call.chooseVideo(true); client.call.chooseVideo(true);
    await run(6_000);
    expect(client.call.camera).not.toBeNull();
    coach.call.close();
    expect(coach.call.phase).toBe('closed');
    await run(6_000);
    expect(client.cams[0].stopped).toBe(true);
    expect(client.call.consent).toMatchObject({ coach: false, client: true });
    const back = end(r, 'coach');
    await back.call.start(); await settle();
    await run(8_000);
    expect(back.call.phase).toBe('live');
    expect(back.call.consent).toMatchObject({ coach: false, client: true });   // the client's standing yes is told to the new page
    expect(client.cams).toHaveLength(1);                               // no new track until the coach agrees on this page
    back.call.chooseVideo(true);
    await run(6_000);
    expect(client.cams).toHaveLength(2);
  });

  it('the camera gives no track: the page is told, nothing is on the link', async () => {
    const { coach, client } = await joined({ noCamera: true });
    coach.call.chooseVideo(true); client.call.chooseVideo(true);
    await run(6_000);
    expect(client.cameraFails).toBe(1);
    expect(client.call.camera).toBeNull();
    expect(video(client.pc()).sender.track).toBeNull();
  });

  it('NO DIRECT PATH: after 20 s (the room\'s number) the call is "failed" and the page shows the booking\'s two choices; no consent travels on the relay', async () => {
    expect(CALL_FAIL_AFTER_MS).toBe(20_000);
    expect(readFileSync('components/coach-store/call/room.tsx', 'utf8')).toContain('Date.now() - started > 20000');
    FakePC.blocked = true;
    const r = route();
    const coach = end(r, 'coach'), client = end(r, 'client');
    await coach.call.start(); await client.call.start(); await settle();
    await run(15_000);
    expect([coach.call.phase, client.call.phase]).toEqual(['connecting', 'connecting']);   // relaying by now, which is not a call
    coach.call.chooseVideo(true); client.call.chooseVideo(true);
    await run(6_000);
    expect([coach.call.phase, client.call.phase]).toEqual(['failed', 'failed']);
    expect(r.rows.filter((row) => row.kind === 'ctl')).toEqual([]);
    expect(client.asked).toBe(0);
    expect(client.call.agreed).toBe(false);
    coach.call.close(); client.call.close();
  });

  it('close stops the camera first, then the link, and nothing starts again', async () => {
    const { r, coach, client } = await joined();
    coach.call.chooseVideo(true); client.call.chooseVideo(true);
    await run(6_000);
    client.call.close();
    expect(client.cams[0].stopped).toBe(true);
    expect(client.call.phase).toBe('closed');
    const posts = r.calls.post;
    client.call.chooseVideo(true);
    await run(6_000);
    expect(client.cams).toHaveLength(1);
    expect(client.call.agreed).toBe(false);
    coach.call.close();
    await run(12_000);
    expect(r.calls.post).toBeLessThanOrEqual(posts + 2);               // (the two byes)
  });

  it('a reading: how many signal rows a call with one video on and off costs, against the route\'s 400', async () => {
    const { r, coach, client } = await joined();
    coach.call.chooseVideo(true); client.call.chooseVideo(true);
    await run(6_000);
    client.call.chooseVideo(false);
    await run(6_000);
    console.log(`[call on link] signal rows: ${r.rows.length} (${[...new Set(r.rows.map((x) => x.kind))].map((k) => `${k} ${r.rows.filter((x) => x.kind === k).length}`).join(', ')}); ice rows are not made by the fake`);
    expect(r.rows.length).toBeLessThan(40);
  });
});
