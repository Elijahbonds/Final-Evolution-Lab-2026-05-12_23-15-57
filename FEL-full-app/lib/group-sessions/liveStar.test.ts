// GROUP-SESSIONS (2026-12-28): the star over REAL LiveLinks (lib/coach/live/link.ts), each on a two-ended fake peer
// connection (tests/helpers/fakePeer.ts). The sessions, the star and the links are the app's own; only the browser's
// RTCPeerConnection and the signal route are stand-ins.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakePC, installFakePeer, settle, signalPair, type FakeSignalEnd } from '@/tests/helpers/fakePeer';
import { LiveVideoSender } from '@/lib/coach/live/videoSender';
import { AthleteSession } from './athlete';
import { CoachSession } from './coach';
import { GROUP_VIDEO, liveOpenLink, videoEncoding } from './liveStar';
import { AthleteStar, CoachStar } from './star';
import { GROUP_SESSIONS_ON } from './switches';
import { SHORT_SESSION as T } from './templates/short';
import { COACH } from './transport';
import { encodeCtl, encodePose, FOCUS_POSE_HZ } from './wire';
import { simPose } from './sim';

let undo = () => {};
beforeEach(() => { undo = installFakePeer(); vi.useFakeTimers(); });
afterEach(() => { undo(); vi.useRealTimers(); });

const NAMES = { a1: 'Ari', a2: 'Bo', a3: 'Cam' };
const IDS = Object.keys(NAMES);
type Cam = { kind: 'video'; id: string; stopped: boolean; stop(): void; getSettings(): { width: number; height: number } };
const camera = (id: string): Cam => ({ kind: 'video', id, stopped: false, stop() { this.stopped = true; }, getSettings: () => ({ width: 720, height: 1280 }) });

interface RigOptions { adults?: string[]; askVideo?: boolean; relayAfterMs?: number; on?: () => boolean }

/** A coach's page and three phones, every link a real LiveLink. `adults`: who the door said may be asked for video. */
async function rig(o: RigOptions = {}) {
  const adults = new Set(o.adults ?? []);
  const rooms = new Map<string, [FakeSignalEnd, FakeSignalEnd]>(IDS.map((id) => [id, signalPair()]));
  let t = 0;
  const now = () => t;
  const base = { iceServers: [], on: o.on ?? (() => true), timers: { relayAfterMs: o.relayAfterMs ?? 10_000 } };
  const coachOpen = liveOpenLink({ ...base, role: 'coach', signallerFor: (id) => rooms.get(id)![0].api, videoFor: (id) => adults.has(id) })!;
  const star = new CoachStar(coachOpen);
  const coach = new CoachSession({
    template: T, mode: 'graded', bests: {}, invited: NAMES, port: star, now,
    videoEligible: Object.fromEntries(IDS.map((id) => [id, adults.has(id)])), askVideo: o.askVideo === true,
  });
  const peerLog: [string, boolean][] = [];
  const inner = star.onPeer;
  star.onPeer = (id, up) => { peerLog.push([id, up]); inner?.(id, up); };
  for (const id of IDS) star.add(id);
  await settle();
  // Which connection is whose NOW (a link makes a fresh one whenever the other page says hello): the number in the
  // last offer the coach's end sent, and in the last answer the phone's end sent.
  const last = (end: FakeSignalEnd, kind: string) => FakePC.made[Number(String([...end.sent].reverse().find((d) => d.kind === kind)?.sdp).split('|')[1])];
  const coachPcs = { get: (id: string) => last(rooms.get(id)![0], 'offer'), values: () => IDS.map((id) => last(rooms.get(id)![0], 'offer')) };
  const phones = new Map<string, { port: AthleteStar; s: AthleteSession; sender: LiveVideoSender<Cam>; made: Cam[]; pc: () => FakePC }>();
  for (const id of IDS) {
    const open = liveOpenLink({ ...base, role: 'athlete', signallerFor: () => rooms.get(id)![1].api, videoFor: () => adults.has(id) })!;
    const port = new AthleteStar(id, open, now);
    const made: Cam[] = [];
    const sender = new LiveVideoSender<Cam>({
      eligible: adults.has(id),
      makeTrack: async () => { const c = camera(`cam-${id}-${made.length}`); made.push(c); return c; },
      setLinkVideo: (track) => port.setVideo(track as unknown as MediaStreamTrack | null),
    });
    phones.set(id, { port, s: new AthleteSession({ template: T, port, now, video: sender }), sender, made, pc: () => last(rooms.get(id)![1], 'answer') });
    await settle();
  }
  const to = async (ms: number) => {
    while (t < ms) {
      t = Math.min(ms, t + 50);
      await vi.advanceTimersByTimeAsync(50);
      coach.tick(); for (const p of phones.values()) p.s.tick();
      await settle();
    }
  };
  return { rooms, star, coach, phones, coachPcs, to, now, adults, peerLog };
}
const tileOf = (x: Awaited<ReturnType<typeof rig>>, id: string) => x.coach.view().tiles.find((tl) => tl.athleteId === id)!;
const videoSlot = (pc: FakePC) => pc.transceivers.find((tr) => tr.receiver.track.kind === 'video');

describe('the switch', () => {
  it('ships off, and while it is off no link can be made: no peer connection, no signal', () => {
    expect(GROUP_SESSIONS_ON).toBe(0);
    const [end] = signalPair();
    expect(liveOpenLink({ role: 'coach', iceServers: [], signallerFor: () => end.api })).toBeNull();
    expect(liveOpenLink({ role: 'athlete', iceServers: [], signallerFor: () => end.api, on: () => false })).toBeNull();
    expect(FakePC.made).toHaveLength(0);
    expect(end.sent).toHaveLength(0);
  });
});

describe('a session over real links', () => {
  it('starts, seats every phone on the coach\'s clock, and a phone\'s counts reach the coach and come back on the board', async () => {
    const x = await rig();
    await x.to(200);
    expect(x.coach.view().tiles.map((tl) => [tl.athleteId, tl.here])).toEqual([['a1', true], ['a2', true], ['a3', true]]);
    x.coach.start();
    await x.to(12_000);
    for (const p of x.phones.values()) { expect(p.s.view().phase).toBe('live'); expect(Math.abs(p.s.elapsed() - x.coach.view().elapsedMs)).toBeLessThan(120); }
    const a1 = x.phones.get('a1')!.s;
    for (let i = 0; i < 3; i++) a1.rep({ read: true, faults: [] });
    a1.rep({ read: true, faults: ['kneeValgus'] });
    await x.to(13_500);
    expect(tileOf(x, 'a1').tally).toEqual({ reps: 4, clean: 3, unread: 0 });
    expect(x.phones.get('a2')!.s.view().board.find((r) => r.name === 'Ari')).toMatchObject({ reps: 4, clean: 3 });
  });

  it('IT IS A STAR: one peer connection per athlete at the coach, one at each phone, and a pose goes to the coach only', async () => {
    const x = await rig();
    await x.to(200);
    expect(FakePC.made.filter((pc) => !pc.closed)).toHaveLength(6);
    const a1 = x.phones.get('a1')!;
    a1.port.sendPose('a2', encodePose(simPose('squat', 0.3, 1), 1, x.now()));
    a1.port.sendCtl('a2', encodeCtl({ t: 'rx', k: 'fire' }));
    await settle();
    // what a1 sent left on a1's own connection, whose other end is the coach's connection for a1
    expect(a1.pc().channels.get(1)!.sent).toHaveLength(1);
    expect(a1.pc().channels.get(1)!.peer).toBe(x.coachPcs.get('a1')!.channels.get(1));
    for (const id of ['a2', 'a3']) expect(x.phones.get(id)!.pc().channels.get(1)!.sent).toHaveLength(0);
    // and the coach's connections send no pose to anyone
    for (const pc of x.coachPcs.values()) expect(pc.channels.get(1)!.sent).toHaveLength(0);
    expect(x.coach.poseOf('a1')?.present).toBe(true);
  });

  it('NO DIRECT PATH: the session still starts and counts through the relay, once the links give up on a direct one', async () => {
    FakePC.blocked = true;
    const x = await rig({ relayAfterMs: 1000 });
    await x.to(500);
    expect(x.coach.view().tiles).toHaveLength(0);              // nobody can be reached yet: nothing was sent into the dark
    await x.to(1_500);
    expect(x.coach.view().tiles.map((tl) => tl.here)).toEqual([true, true, true]);
    x.coach.start();
    await x.to(12_000);
    const a2 = x.phones.get('a2')!.s;
    expect(a2.view().phase).toBe('live');
    a2.rep({ read: true, faults: [] });
    await x.to(13_500);
    expect(tileOf(x, 'a2').tally.reps).toBe(1);
    for (const pc of FakePC.made) for (const c of pc.channels.values()) expect(c.sent).toHaveLength(0);   // nothing went direct
  });

  it('a phone whose page starts again is taken as gone, then seated again in its place', async () => {
    const x = await rig();
    await x.to(200);
    x.coach.start();
    await x.to(1_000);
    const before = x.peerLog.filter(([id]) => id === 'a2');
    expect(before).toEqual([['a2', true]]);
    x.rooms.get('a2')![0].deliver({ kind: 'bye', hello: true });   // a2's page said hello again
    await x.to(1_500);
    expect(x.peerLog.filter(([id]) => id === 'a2')).toEqual([['a2', true], ['a2', false], ['a2', true]]);
    expect(tileOf(x, 'a2').here).toBe(true);
    expect(x.coach.view().tiles.map((tl) => tl.athleteId)).toEqual(['a1', 'a2', 'a3']);
  });

  it('an athlete who leaves is gone from the board, seat kept', async () => {
    const x = await rig();
    await x.to(200);
    x.phones.get('a3')!.port.close();
    await x.to(600);
    expect(x.coach.view().tiles.map((tl) => tl.here)).toEqual([true, true, false]);
  });
});

describe('video on the star (owner, 2026-12-28): to the coach only, only by that athlete\'s own yes', () => {
  it('a link has a video slot only for an athlete the door said may be asked; nobody else\'s link has one at all', async () => {
    const x = await rig({ adults: ['a1'], askVideo: true });
    await x.to(200);
    expect(videoSlot(x.coachPcs.get('a1')!)?.direction).toBe('recvonly');
    expect(videoSlot(x.phones.get('a1')!.pc())?.direction).toBe('inactive');
    for (const id of ['a2', 'a3']) { expect(videoSlot(x.coachPcs.get(id)!)).toBeUndefined(); expect(videoSlot(x.phones.get(id)!.pc())).toBeUndefined(); }
  });

  it('THE COACH ASKING IS NOT A YES: until the athlete taps, no camera track is made and none is on any link', async () => {
    const x = await rig({ adults: ['a1', 'a2'], askVideo: true });
    await x.to(200);
    x.coach.start();
    await x.to(5_000);
    const a1 = x.phones.get('a1')!;
    expect(a1.s.view().video).toEqual({ offered: true, coachAsks: true, mine: false, on: false, ask: true });
    expect(a1.made).toHaveLength(0);
    for (const pc of FakePC.made) for (const tr of pc.transceivers) if (tr.receiver.track.kind === 'video') { expect(tr.sender.track).toBeNull(); expect(tr.sender.history.filter(Boolean)).toHaveLength(0); }
    expect(tileOf(x, 'a1').video).toBe(false);
  });

  it('the athlete says yes: their camera goes on their own link, the coach\'s tile for them says video, and nobody else changes', async () => {
    const x = await rig({ adults: ['a1', 'a2'], askVideo: true });
    await x.to(200);
    const a1 = x.phones.get('a1')!;
    a1.s.chooseVideo(true);
    await x.to(600);
    expect(a1.made).toHaveLength(1);
    expect(videoSlot(a1.pc())!.sender.track).toBe(a1.made[0]);
    expect(videoSlot(a1.pc())!.direction).toBe('sendonly');
    expect(a1.s.view().video).toMatchObject({ on: true, mine: true, ask: false });
    expect(tileOf(x, 'a1').video).toBe(true);
    // a2 was asked too and has not answered: nothing of theirs is sent, and their tile is the stick figure
    expect(x.phones.get('a2')!.made).toHaveLength(0);
    expect(tileOf(x, 'a2').video).toBe(false);
    // no athlete's connection ever RECEIVES a picture slot that sends, and the coach's connections send no picture
    for (const pc of x.coachPcs.values()) for (const tr of pc.transceivers) if (tr.receiver.track.kind === 'video') { expect(tr.direction).toBe('recvonly'); expect(tr.sender.track).toBeNull(); }
    for (const id of ['a2', 'a3']) for (const tr of x.phones.get(id)!.pc().transceivers) expect(tr.sender.track === null || (tr.sender.track as { kind?: string }).kind !== 'video').toBe(true);
    // what a2 is told about video is one bit about a2: nothing in any message to a2 names a1's video
    const toA2 = x.coachPcs.get('a2')!.channels.get(0)!.sent.map(String);
    expect(toA2.filter((s) => s.includes('"vd"'))).toEqual(['{"t":"vd","a":1}']);
  });

  it('"Not now" answers the question without agreeing: no track, the question is not put again, the control stays', async () => {
    const x = await rig({ adults: ['a1'], askVideo: true });
    await x.to(200);
    const a1 = x.phones.get('a1')!;
    a1.s.declineVideo();
    await x.to(600);
    expect(a1.s.view().video).toEqual({ offered: true, coachAsks: true, mine: false, on: false, ask: false });
    expect(a1.made).toHaveLength(0);
    a1.s.chooseVideo(true);                                    // later, from the standing control
    await x.to(1_000);
    expect(a1.s.view().video.on).toBe(true);
  });

  it('the athlete stops: the track is off the link and ended inside that call, and the tile goes back to the stick figure', async () => {
    const x = await rig({ adults: ['a1'], askVideo: true });
    await x.to(200);
    const a1 = x.phones.get('a1')!;
    a1.s.chooseVideo(true);
    await x.to(600);
    a1.s.chooseVideo(false);
    // no await
    expect(videoSlot(a1.pc())!.sender.track).toBeNull();
    expect(videoSlot(a1.pc())!.direction).toBe('inactive');
    expect(a1.made[0].stopped).toBe(true);
    await x.to(1_000);
    expect(tileOf(x, 'a1').video).toBe(false);
    expect(a1.s.view().video).toMatchObject({ on: false, mine: false, ask: false });
  });

  it('the coach stops asking one athlete: that athlete\'s camera is off at once on their phone', async () => {
    const x = await rig({ adults: ['a1', 'a2'], askVideo: true });
    await x.to(200);
    for (const id of ['a1', 'a2']) x.phones.get(id)!.s.chooseVideo(true);
    await x.to(600);
    x.coach.askVideo(false, 'a1');
    await x.to(1_000);
    expect(videoSlot(x.phones.get('a1')!.pc())!.sender.track).toBeNull();
    expect(x.phones.get('a1')!.made[0].stopped).toBe(true);
    expect([tileOf(x, 'a1').video, tileOf(x, 'a2').video]).toEqual([false, true]);
  });

  it('UNDER 18 OR AGE UNKNOWN: never. Their phone is not asked, a yes from it is ignored, and a forged yes reaches no tile', async () => {
    const x = await rig({ adults: ['a1'], askVideo: true });
    await x.to(200);
    const a3 = x.phones.get('a3')!;
    expect(a3.s.view().video).toEqual({ offered: false, coachAsks: false, mine: false, on: false, ask: false });
    a3.s.chooseVideo(true);
    a3.port.sendCtl(COACH, encodeCtl({ t: 'vd', a: 1 }));      // a page that lies
    a3.port.setVideo(camera('forged') as unknown as MediaStreamTrack);
    x.coach.askVideo(true, 'a3');
    await x.to(600);
    expect(a3.made).toHaveLength(0);
    expect(tileOf(x, 'a3')).toMatchObject({ video: false, videoOffered: false });
    expect(x.coach.videoOf('a3')).toEqual({ eligible: false, client: false, coach: false });
    for (const tr of a3.pc().transceivers) expect((tr.sender.track as { id?: string } | null)?.id).not.toBe('forged');
    expect(x.coachPcs.get('a3')!.channels.get(0)!.sent.map(String).some((s) => s.includes('"vd"'))).toBe(false);
  });

  it('the coach did not ask: nobody is asked, and an athlete\'s own yes alone sends nothing', async () => {
    const x = await rig({ adults: ['a1'], askVideo: false });
    await x.to(200);
    const a1 = x.phones.get('a1')!;
    expect(a1.s.view().video).toMatchObject({ offered: true, coachAsks: false, ask: false });
    a1.s.chooseVideo(true);
    await x.to(600);
    expect(a1.made).toHaveLength(0);
    expect(tileOf(x, 'a1').video).toBe(false);
    x.coach.askVideo(true);                                    // the coach asks during the session: now both stand
    await x.to(1_000);
    expect(a1.made).toHaveLength(1);
    expect(tileOf(x, 'a1').video).toBe(true);
  });

  it('when the session ends every camera track is stopped', async () => {
    const x = await rig({ adults: ['a1'], askVideo: true });
    await x.to(200);
    x.coach.start();
    const a1 = x.phones.get('a1')!;
    a1.s.chooseVideo(true);
    await x.to(600);
    x.coach.end();
    await x.to(1_000);
    expect(a1.made[0].stopped).toBe(true);
    expect(videoSlot(a1.pc())!.sender.track).toBeNull();
    expect(a1.s.view().video.on).toBe(false);
  });

  it('the picture is small in the grid and larger for the one open tile (first values)', async () => {
    expect(videoEncoding('grid', { width: 720, height: 1280 })).toEqual({ maxBitrate: 150_000, maxFramerate: 15, scaleResolutionDownBy: 4 });
    expect(videoEncoding('focus', { width: 720, height: 1280 })).toEqual({ maxBitrate: 500_000, maxFramerate: 24, scaleResolutionDownBy: 2 });
    expect(videoEncoding('grid', { width: 240, height: 320 }).scaleResolutionDownBy).toBe(1);   // never scaled up
    expect(videoEncoding('grid', {}).scaleResolutionDownBy).toBe(1);
    expect(GROUP_VIDEO.grid.maxKbps * 8).toBe(1200);
    const x = await rig({ adults: ['a1'], askVideo: true });
    await x.to(200);
    const a1 = x.phones.get('a1')!;
    a1.s.chooseVideo(true);
    await x.to(600);
    expect(videoSlot(a1.pc())!.sender.params.encodings[0]).toMatchObject({ maxBitrate: 150_000, maxFramerate: 15 });
    x.coach.focus('a1');
    await x.to(1_000);
    expect(a1.s.poseHz).toBe(FOCUS_POSE_HZ);
    a1.port.setVideoQuality('focus');                          // the page does this when the coach opens the tile
    expect(videoSlot(a1.pc())!.sender.params.encodings[0]).toMatchObject({ maxBitrate: 500_000, maxFramerate: 24 });
  });
});
