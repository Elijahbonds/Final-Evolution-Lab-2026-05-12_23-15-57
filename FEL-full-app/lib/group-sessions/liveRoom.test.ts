// GROUP-SESSIONS (2026-12-29): the two page runtimes (coachRoom.ts, athletePhone.ts) over REAL LiveLinks on the
// two-ended fake peer connection (tests/helpers/fakePeer.ts). What a page has to get right that the parts alone do not:
// the ask that starts ticked, the question put at the start, the picture's size following the coach's open tile, and
// the paths where someone joins late, reloads, drops or leaves. Only the browser's peer connection, the signal route
// and the camera are stand-ins.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakePC, installFakePeer, settle, signalPair, type FakeSignalEnd } from '@/tests/helpers/fakePeer';
import type { PoseFrame } from '@/lib/pose/landmarks';
import { AthletePhone, type PhoneCamera } from './athletePhone';
import type { CoachSnapshot } from './coach';
import { anyoneMayBeAsked, CoachRoom, GROUP_ASK_VIDEO_AT_START } from './coachRoom';
import { GROUP_VIDEO, liveOpenLink } from './liveStar';
import { simPose } from './sim';
import { AthleteStar, CoachStar } from './star';
import { SHORT_SESSION as T } from './templates/short';
import { COACH } from './transport';
import { encodeCtl } from './wire';

let undo = () => {};
beforeEach(() => { undo = installFakePeer(); vi.useFakeTimers(); });
afterEach(() => { undo(); vi.useRealTimers(); });

const NAMES = { a1: 'Ari', a2: 'Bo', a3: 'Cam' };
const IDS = Object.keys(NAMES);
type Cam = { kind: 'video'; id: string; stopped: boolean; stop(): void; getSettings(): { width: number; height: number } };

interface Phone { phone: AthletePhone<Cam>; made: Cam[]; asked: number; feed: (f: PoseFrame) => void; cameraStops: number; pc: () => FakePC }
interface RigOptions { adults?: string[]; askVideo?: boolean; join?: string[]; relayAfterMs?: number; cameraOk?: boolean; noTrack?: boolean }

async function rig(o: RigOptions = {}) {
  const adults = new Set(o.adults ?? []);
  const door = Object.fromEntries(IDS.map((id) => [id, adults.has(id)]));
  let rooms = new Map<string, [FakeSignalEnd, FakeSignalEnd]>(IDS.map((id) => [id, signalPair()]));
  let t = 0;
  const now = () => t;
  const base = { iceServers: [], on: () => true, timers: { relayAfterMs: o.relayAfterMs ?? 10_000 } };
  const last = (end: FakeSignalEnd, kind: string) => FakePC.made[Number(String([...end.sent].reverse().find((d) => d.kind === kind)?.sdp).split('|')[1])];
  const phones = new Map<string, Phone>();
  let changes = 0;
  const makeCoach = (extra: { restore?: CoachSnapshot | null; rejoining?: boolean; askVideo?: boolean } = {}) => new CoachRoom({
    template: T, mode: 'graded', bests: {}, invited: NAMES, adults: door, now,
    port: new CoachStar(liveOpenLink({ ...base, role: 'coach', signallerFor: (id) => rooms.get(id)![0].api, videoFor: (id) => adults.has(id) })!),
    onChange: () => { changes++; },
    ...(o.askVideo !== undefined ? { askVideo: o.askVideo } : {}), ...extra,
  });
  const x = {
    coach: makeCoach(), phones, now, adults,
    get changes() { return changes; },
    coachPc: (id: string) => last(rooms.get(id)![0], 'offer'),
    /** An athlete's page opens (or opens again: a reload makes a new page on the same room). */
    async join(id: string): Promise<Phone> {
      const made: Cam[] = [];
      let hand: ((f: PoseFrame) => void) | null = null;
      const p: Phone = { phone: null as unknown as AthletePhone<Cam>, made, asked: 0, feed: (f) => hand?.(f), cameraStops: 0, pc: () => last(rooms.get(id)![1], 'answer') };
      const camera: PhoneCamera<Cam> = {
        start: async () => o.cameraOk !== false,
        stop: () => { p.cameraStops++; },
        onFrame: (cb) => { hand = cb; return () => { hand = null; }; },
        aspect: () => 3 / 4,
        videoTrack: async () => {
          p.asked++;
          if (o.noTrack) return null;
          const c: Cam = { kind: 'video', id: `cam-${id}-${made.length}`, stopped: false, stop() { this.stopped = true; }, getSettings: () => ({ width: 720, height: 1280 }) };
          made.push(c);
          return c;
        },
      };
      const port = new AthleteStar(id, liveOpenLink({ ...base, role: 'athlete', signallerFor: () => rooms.get(id)![1].api, videoFor: () => adults.has(id) })!, now);
      p.phone = new AthletePhone<Cam>({ template: T, port: port as never, camera, now, adult: adults.has(id) });
      phones.set(id, p);
      await settle();
      return p;
    },
    async to(ms: number) {
      while (t < ms) {
        t = Math.min(ms, t + 50);
        await vi.advanceTimersByTimeAsync(50);
        x.coach.tick(); for (const p of phones.values()) p.phone.tick();
        await settle();
      }
    },
    /** The coach's page goes and a new one opens on the same rooms. */
    async reloadCoach(how: 'restore' | 'ask', extra: { askVideo?: boolean } = {}) {
      const snap = x.coach.snapshot();
      x.coach.stop();
      await settle();
      x.coach = makeCoach(how === 'restore' ? { restore: snap, ...extra } : { rejoining: true, ...extra });
      await settle();
    },
    tile: (id: string) => x.coach.view().tiles.find((tl) => tl.athleteId === id)!,
    freshRooms() { rooms = new Map(IDS.map((id) => [id, signalPair()])); },
  };
  await settle();
  for (const id of o.join ?? IDS) await x.join(id);
  return x;
}
const videoSlot = (pc: FakePC) => pc.transceivers.find((tr) => tr.receiver.track.kind === 'video');
const enc = (pc: FakePC) => videoSlot(pc)!.sender.params.encodings[0];

describe('the coach\'s ask starts ticked (owner, 2026-12-28: "Start ticked"), for the athletes who may be asked', () => {
  it('the first value is on', () => { expect(GROUP_ASK_VIDEO_AT_START).toBe(true); });

  it('with the coach doing nothing, each adult athlete is asked as they arrive; the under-18 or unknown-age athlete is not', async () => {
    const x = await rig({ adults: ['a1', 'a2'] });
    await x.to(300);
    expect(x.coach.view().phase).toBe('waiting');             // asked at the start: before the coach has pressed Start
    expect([x.coach.canAskVideo, x.coach.askingVideo]).toEqual([true, true]);
    for (const id of ['a1', 'a2']) expect(x.phones.get(id)!.phone.view().video).toEqual({ offered: true, coachAsks: true, mine: false, on: false, ask: true });
    expect(x.phones.get('a3')!.phone.view().video).toEqual({ offered: false, coachAsks: false, mine: false, on: false, ask: false });
    // being asked is not a yes: no camera track was asked of any camera
    for (const p of x.phones.values()) expect(p.asked).toBe(0);
  });

  it('nobody on the list is a verified adult (today\'s door): there is no choice, nothing is asked, whatever is passed', async () => {
    const x = await rig({ adults: [], askVideo: true });
    await x.to(300);
    expect([x.coach.canAskVideo, x.coach.askingVideo]).toEqual([false, false]);
    x.coach.setAskVideo(true);
    await x.to(600);
    expect(x.coach.askingVideo).toBe(false);
    for (const p of x.phones.values()) expect(p.phone.view().video.offered).toBe(false);
    expect(anyoneMayBeAsked(NAMES, {})).toBe(false);
    expect(anyoneMayBeAsked(NAMES, undefined)).toBe(false);
    expect(anyoneMayBeAsked(NAMES, { a9: true })).toBe(false); // an adult who is not on this session's list
    expect(anyoneMayBeAsked(NAMES, { a2: 'yes' as unknown as boolean })).toBe(false);   // only exactly true counts
  });

  it('the coach unticks it before starting: nobody is asked; ticking it again asks them', async () => {
    const x = await rig({ adults: ['a1'] });
    await x.to(300);
    x.coach.setAskVideo(false);
    await x.to(600);
    expect(x.phones.get('a1')!.phone.view().video).toMatchObject({ coachAsks: false, ask: false });
    x.coach.setAskVideo(true);
    await x.to(900);
    expect(x.phones.get('a1')!.phone.view().video.ask).toBe(true);
  });

  it('a session opened with the ask off stays off until the coach turns it on', async () => {
    const x = await rig({ adults: ['a1'], askVideo: false });
    await x.to(300);
    expect(x.coach.askingVideo).toBe(false);
    expect(x.phones.get('a1')!.phone.view().video.ask).toBe(false);
  });
});

describe('the athlete\'s page: the camera track, by their own tap, at the size the board needs', () => {
  it('the yes makes the track, puts it on this phone\'s one link, small for the grid; the tile has the picture', async () => {
    const x = await rig({ adults: ['a1', 'a2'] });
    await x.to(300);
    const a1 = x.phones.get('a1')!;
    a1.phone.chooseVideo(true);
    await x.to(700);
    expect(a1.asked).toBe(1);
    expect(a1.phone.sendingVideo).toBe(true);
    expect(videoSlot(a1.pc())!.sender.track).toBe(a1.made[0]);
    expect(enc(a1.pc())).toMatchObject({ maxBitrate: GROUP_VIDEO.grid.maxKbps * 1000, maxFramerate: GROUP_VIDEO.grid.fps, scaleResolutionDownBy: 1280 / GROUP_VIDEO.grid.longSide });
    expect(a1.phone.view().video).toMatchObject({ on: true, mine: true, ask: false });
    expect(x.tile('a1').video).toBe(true);
    expect(x.phones.get('a2')!.asked).toBe(0);                 // asked too, has not answered
    expect(x.tile('a2').video).toBe(false);
  });

  it('THE OPEN TILE: the coach opens an athlete\'s tile and that phone sends the larger picture with no page code; closing it goes back', async () => {
    const x = await rig({ adults: ['a1', 'a2'] });
    await x.to(300);
    for (const id of ['a1', 'a2']) x.phones.get(id)!.phone.chooseVideo(true);
    await x.to(700);
    x.coach.session.focus('a1');
    await x.to(1_100);
    expect(enc(x.phones.get('a1')!.pc())).toMatchObject({ maxBitrate: GROUP_VIDEO.focus.maxKbps * 1000, maxFramerate: GROUP_VIDEO.focus.fps, scaleResolutionDownBy: 1280 / GROUP_VIDEO.focus.longSide });
    expect(enc(x.phones.get('a2')!.pc())).toMatchObject({ maxBitrate: GROUP_VIDEO.grid.maxKbps * 1000 });   // only the open one
    x.coach.session.focus('a2');                               // the coach opens another: a1 goes back to small
    await x.to(1_500);
    expect(enc(x.phones.get('a1')!.pc())).toMatchObject({ maxBitrate: GROUP_VIDEO.grid.maxKbps * 1000, maxFramerate: GROUP_VIDEO.grid.fps });
    expect(enc(x.phones.get('a2')!.pc())).toMatchObject({ maxBitrate: GROUP_VIDEO.focus.maxKbps * 1000 });
    x.coach.session.focus(null);
    await x.to(1_900);
    expect(enc(x.phones.get('a2')!.pc())).toMatchObject({ maxBitrate: GROUP_VIDEO.grid.maxKbps * 1000 });
  });

  it('a tile opened BEFORE the athlete said yes: the track starts at the larger size', async () => {
    const x = await rig({ adults: ['a1'] });
    await x.to(300);
    x.coach.session.focus('a1');
    await x.to(700);
    x.phones.get('a1')!.phone.chooseVideo(true);
    await x.to(1_100);
    expect(enc(x.phones.get('a1')!.pc())).toMatchObject({ maxBitrate: GROUP_VIDEO.focus.maxKbps * 1000 });
  });

  it('UNDER 18 OR AGE UNKNOWN: the camera is never asked for a video track, whatever the page or the coach says', async () => {
    const x = await rig({ adults: ['a1'] });
    await x.to(300);
    const a3 = x.phones.get('a3')!;
    a3.phone.chooseVideo(true);
    (a3.phone.session as unknown as { o: { port: AthleteStar } }).o.port.sendCtl(COACH, encodeCtl({ t: 'vd', a: 1 }));   // a page that lies
    x.coach.session.askVideo(true, 'a3');
    x.coach.session.focus('a3');
    await x.to(900);
    expect(a3.asked).toBe(0);
    expect(a3.phone.sendingVideo).toBe(false);
    expect(videoSlot(a3.pc())).toBeUndefined();                // their link has no video slot at all
    expect(x.tile('a3')).toMatchObject({ video: false, videoOffered: false });
    expect(x.coach.streamOf('a3')).toBeNull();
    expect(a3.phone.view().video).toEqual({ offered: false, coachAsks: false, mine: false, on: false, ask: false });
  });

  it('a camera that gives no track: the screen does not say "Camera on", and the tile stays the stick figure', async () => {
    const x = await rig({ adults: ['a1'], noTrack: true });
    await x.to(300);
    const a1 = x.phones.get('a1')!;
    a1.phone.chooseVideo(true);
    await x.to(700);
    expect(a1.asked).toBe(1);
    expect(a1.phone.sendingVideo).toBe(false);
    expect(a1.phone.view().video).toMatchObject({ mine: true, on: false });
    expect(x.coach.streamOf('a1')).toBeNull();                 // agreed, but nothing arrived to draw
  });

  it('the coach\'s page hands a tile its picture only while the agreement stands', async () => {
    const x = await rig({ adults: ['a1'] });
    await x.to(300);
    const a1 = x.phones.get('a1')!;
    expect(x.coach.streamOf('a1')).toBeNull();
    a1.phone.chooseVideo(true);
    await x.to(700);
    x.coachPc('a1').ontrack?.({ track: { kind: 'video' } });   // the browser hands the coach's page the picture
    expect(x.coach.streamOf('a1')).not.toBeNull();
    expect(x.changes).toBeGreaterThanOrEqual(1);               // and the board is told to redraw
    a1.phone.chooseVideo(false);
    await x.to(1_100);
    expect(a1.made[0].stopped).toBe(true);
    expect(x.coach.streamOf('a1')).toBeNull();                 // the stream object is still attached; it is not handed out
    x.coach.setAskVideo(false);
    await x.to(1_300);                                         // the phone has heard that the coach stopped asking
    a1.phone.chooseVideo(true);
    await x.to(1_500);
    expect(x.coach.streamOf('a1')).toBeNull();                 // the athlete's yes alone
    expect(a1.asked).toBe(1);
  });

  it('with no camera the session still runs: the clock, the station, and the coach can score by hand', async () => {
    const x = await rig({ adults: [], cameraOk: false });
    const a1 = x.phones.get('a1')!;
    expect(await a1.phone.startCamera()).toBe(false);
    expect(a1.phone.camera).toBe('failed');
    x.coach.session.start();
    await x.to(12_000);
    expect(a1.phone.view().phase).toBe('live');
    expect(a1.phone.readPose()).toBeNull();
    expect(a1.phone.stats).toBeNull();
  });

  it('with the camera on, each frame is read on the phone and the stick figure\'s numbers go to the coach', async () => {
    const x = await rig({ adults: [] });
    const a1 = x.phones.get('a1')!;
    expect(await a1.phone.startCamera()).toBe(true);
    expect(await a1.phone.startCamera()).toBe(true);           // twice is once
    x.coach.session.start();
    await x.to(12_000);
    for (let i = 0; i < 30; i++) { a1.feed(simPose('squat', i / 30, x.now() + i)); }
    await settle();
    expect(a1.phone.stats!.frames).toBe(30);
    expect(a1.phone.stats!.posesSent).toBeGreaterThanOrEqual(1);
    expect(a1.phone.readPose()?.length).toBe(33);
    expect(x.coach.session.poseOf('a1')?.present).toBe(true);
    a1.phone.stop();
    expect(a1.cameraStops).toBe(1);
    a1.feed(simPose('squat', 0.5, x.now() + 99));
    expect(a1.phone.readPose()).toBeNull();
  });
});

describe('late, reloading, dropping and leaving', () => {
  it('A LATE JOINER is seated in the next place, on the coach\'s clock, at the station the rotation has reached, and is asked then', async () => {
    const x = await rig({ adults: ['a1', 'a3'], join: ['a1', 'a2'] });
    await x.to(300);
    x.coach.session.start();
    await x.to(40_000);
    expect(x.coach.view().tiles.map((tl) => tl.athleteId)).toEqual(['a1', 'a2']);
    const a3 = await x.join('a3');
    await x.to(41_000);
    expect(x.coach.view().tiles.map((tl) => [tl.athleteId, tl.here])).toEqual([['a1', true], ['a2', true], ['a3', true]]);
    const v = a3.phone.view();
    expect(v.phase).toBe('live');
    expect(Math.abs(a3.phone.session.elapsed() - x.coach.view().elapsedMs)).toBeLessThan(150);
    expect(v.stationIdx).toBe(x.tile('a3').stationIdx);
    expect(v.video.ask).toBe(true);                            // their start is now: the question is put to them now
    // nobody already there was moved
    expect(x.tile('a1').seat).toBe(0);
    expect(x.tile('a2').seat).toBe(1);
  });

  it('AN ATHLETE\'S PAGE RELOADS: the old page\'s camera stops, their yes is gone, and the new page is asked again; counts come back', async () => {
    const x = await rig({ adults: ['a1'] });
    await x.to(300);
    x.coach.session.start();
    await x.to(12_000);
    const old = x.phones.get('a1')!;
    old.phone.chooseVideo(true);
    for (let i = 0; i < 4; i++) old.phone.session.rep({ read: true, faults: [] });
    await x.to(13_500);
    expect(x.tile('a1')).toMatchObject({ video: true, tally: { reps: 4, clean: 4, unread: 0 } });
    old.phone.stop();                                          // the page goes
    expect(old.made[0].stopped).toBe(true);                    // its camera track first, inside that call
    await x.to(14_000);
    expect(x.tile('a1')).toMatchObject({ here: false, video: false });
    expect(x.coach.streamOf('a1')).toBeNull();
    const fresh = await x.join('a1');
    await x.to(15_000);
    expect(x.tile('a1')).toMatchObject({ here: true, seat: 0, video: false });
    expect(fresh.phone.view().tally.reps).toBe(4);             // handed its count back
    expect(fresh.phone.view().video).toMatchObject({ coachAsks: true, mine: false, on: false, ask: true });
    expect(fresh.asked).toBe(0);                               // no track until this page's own tap
  });

  it('AN ATHLETE LEAVES: Away, seat and count kept, their picture is not handed out, and the others carry on', async () => {
    const x = await rig({ adults: ['a1', 'a2'] });
    await x.to(300);
    x.coach.session.start();
    for (const id of ['a1', 'a2']) x.phones.get(id)!.phone.chooseVideo(true);
    await x.to(12_000);
    x.phones.get('a2')!.phone.session.rep({ read: true, faults: [] });
    await x.to(13_500);
    x.phones.get('a2')!.phone.stop();
    await x.to(14_000);
    expect(x.coach.view().tiles.map((tl) => [tl.athleteId, tl.here, tl.status])).toEqual([['a1', true, 'notInFrame'], ['a2', false, 'away'], ['a3', true, 'notInFrame']]);
    expect(x.tile('a2').tally.reps).toBe(1);
    expect(x.coach.streamOf('a2')).toBeNull();
    expect(x.tile('a1').video).toBe(true);
    expect(x.phones.get('a1')!.made[0].stopped).toBe(false);
  });

  it('THE COACH\'S PAGE RELOADS (same device): every phone\'s camera stops at once and keeps counting; the session carries on from the same second', async () => {
    const x = await rig({ adults: ['a1'] });
    await x.to(300);
    x.coach.session.start();
    const a1 = x.phones.get('a1')!;
    a1.phone.chooseVideo(true);
    await x.to(12_000);
    a1.phone.session.rep({ read: true, faults: [] });
    await x.to(13_500);
    const before = x.coach.view().elapsedMs;
    const stopSeen: boolean[] = [];
    x.coach.stop();
    await settle();
    stopSeen.push(a1.made[0].stopped);
    expect(stopSeen).toEqual([true]);                          // the coach left: their yes is gone, the camera is off
    expect(a1.phone.view()).toMatchObject({ coachHere: false, phase: 'live' });
    a1.phone.session.rep({ read: true, faults: [] });          // still counting with no coach
    await x.reloadCoach('restore');
    await x.to(15_000);
    expect(x.coach.view().phase).toBe('live');
    expect(x.coach.view().elapsedMs - before).toBeGreaterThan(1_000);
    expect(x.coach.view().elapsedMs - before).toBeLessThan(2_000);
    expect(x.tile('a1')).toMatchObject({ here: true, seat: 0, tally: { reps: 2, clean: 2, unread: 0 } });
    expect(a1.phone.view().coachHere).toBe(true);
  });

  it('...and the video agreement after the coach\'s reload: the new page starts ticked, the athlete\'s standing yes still stands, so a NEW track starts; an athlete who had said "Not now" is not asked again', async () => {
    const x = await rig({ adults: ['a1', 'a2'] });
    await x.to(300);
    x.coach.session.start();
    const a1 = x.phones.get('a1')!, a2 = x.phones.get('a2')!;
    a1.phone.chooseVideo(true);
    a2.phone.declineVideo();
    await x.to(5_000);
    await x.reloadCoach('restore');
    await x.to(7_000);
    expect(x.coach.askingVideo).toBe(true);
    expect(a1.made.map((c) => c.stopped)).toEqual([true, false]);   // the first track ended; a second one was made
    expect(x.tile('a1').video).toBe(true);
    expect(a1.phone.view().video).toMatchObject({ on: true, mine: true });
    expect(a2.phone.view().video).toMatchObject({ coachAsks: true, mine: false, ask: false });   // one question a session
    expect(a2.asked).toBe(0);
  });

  it('...a coach who comes back with the ask OFF: no camera starts again, whatever the athlete had said', async () => {
    const x = await rig({ adults: ['a1'] });
    await x.to(300);
    const a1 = x.phones.get('a1')!;
    a1.phone.chooseVideo(true);
    await x.to(2_000);
    await x.reloadCoach('restore', { askVideo: false });
    await x.to(4_000);
    expect(a1.made.map((c) => c.stopped)).toEqual([true]);
    expect(x.tile('a1').video).toBe(false);
    expect(a1.phone.view().video.on).toBe(false);
  });

  it('THE COACH COMES BACK ON ANOTHER DEVICE (nothing saved): asks the phones, takes their clock and their seats', async () => {
    const x = await rig({ adults: [] });
    await x.to(300);
    x.coach.session.start();
    await x.to(20_000);
    const before = x.coach.view().elapsedMs;
    await x.reloadCoach('ask');
    expect(x.coach.view().phase).toBe('collecting');
    await x.to(23_000);
    expect(x.coach.view().phase).toBe('live');
    expect(Math.abs(x.coach.view().elapsedMs - before - 3_000)).toBeLessThan(400);
    expect(x.coach.view().tiles.map((tl) => [tl.athleteId, tl.seat, tl.here])).toEqual([['a1', 0, true], ['a2', 1, true], ['a3', 2, true]]);
  });

  it('NO DIRECT PATH for one athlete: they are on the board through the relay with their count; the others are direct', async () => {
    const x = await rig({ adults: [], join: ['a1', 'a2'], relayAfterMs: 1_000 });
    await x.to(300);
    FakePC.blocked = true;
    await x.join('a3');
    await x.to(600);
    expect(x.coach.view().tiles.map((tl) => tl.athleteId)).toEqual(['a1', 'a2']);   // not reachable yet
    await x.to(2_000);
    expect(x.coach.view().tiles.map((tl) => [tl.athleteId, tl.here])).toEqual([['a1', true], ['a2', true], ['a3', true]]);
    x.coach.session.start();
    await x.to(13_000);
    x.phones.get('a3')!.phone.session.rep({ read: true, faults: [] });
    await x.to(14_500);
    expect(x.tile('a3').tally.reps).toBe(1);
    expect(x.phones.get('a3')!.pc().channels.get(0)!.sent).toHaveLength(0);   // nothing of a3's went direct
    expect(x.phones.get('a1')!.pc().channels.get(0)!.sent.length).toBeGreaterThan(0);
  });

  it('a ninth phone, or anyone not on the list, has no link: the coach\'s page opened one per invited athlete and no more', async () => {
    const x = await rig({ adults: [] });
    await x.to(300);
    expect(FakePC.made.filter((pc) => !pc.closed)).toHaveLength(6);   // three at the coach, one at each phone
    x.coach.stop();
    await settle();
    expect(FakePC.made.filter((pc) => !pc.closed)).toHaveLength(3);   // the coach's three are closed
  });
});
