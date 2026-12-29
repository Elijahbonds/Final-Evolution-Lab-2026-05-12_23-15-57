'use client';

// /dev/group-session: the two group-session screens driven by the real engine over the in-memory transport, with
// eight simulated athletes (lib/group-sessions/sim.ts) and a scripted coach for the coach-scored stations.
//   ?view=coach | athlete      which screen (default coach)
//   ?who=a3                    whose phone (athlete view)
//   ?t=short                   the eleven-minute test session instead of the owner's 52-minute one
//   ?at=95                     fast-forward to this many seconds on the session clock
//   ?freeze=1                  stop there (a still for pictures); ?end=1 runs to the recap
//   ?focus=a2                  open that tile on the board
//   ?drop=a3                   that athlete's phone is away
//   ?n=5                       how many athletes (3 to 8)
//   ?cam=a2                    (2026-12-29) that athlete is NOT a dice roll: their phone runs the real camera loop
//                              (lib/group-sessions/cameraLoop.ts) on a made-up camera (fakeCamera.ts: the Mirror's own
//                              synthetic takes), so the count on the board is what the Mirror's reader counted
//   ?demo=1                    the athlete's station card shows the exercise demo between sets (the library's stage)
//   ?video=1                   the door says a1 to a6 are verified adults; a7 (age unknown) and a8 (under 18) are not.
//                              The coach's ask starts on. a1, a3, a4 and a6 say yes, a2 says "Not now", a5 has not
//                              answered. A picture is drawn only if the page that mounts this hands in `fakeStream`
//                              (the picture probe draws a labelled test card; the app's own page hands in nothing)
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AthleteScreen } from '@/components/group-sessions/athlete-view';
import { CoachBoard } from '@/components/group-sessions/coach-board';
import { StationDemo } from '@/components/group-sessions/station-demo';
import { AthleteSession } from '@/lib/group-sessions/athlete';
import { CameraLoop } from '@/lib/group-sessions/cameraLoop';
import { GROUP_ASK_VIDEO_AT_START } from '@/lib/group-sessions/coachRoom';
import { FAKE_CAMERA_ASPECT, FAKE_CAMERA_FPS, FakeCamera } from '@/lib/group-sessions/fakeCamera';
import { rng, simSession, type SimSession } from '@/lib/group-sessions/sim';
import { SHORT_SESSION } from '@/lib/group-sessions/templates/short';
import { STATION_CIRCUIT } from '@/lib/group-sessions/templates/stationCircuit';
import { buildTimeline } from '@/lib/group-sessions/timeline';

const NAMES: Record<string, string> = { a1: 'Ari', a2: 'Bo', a3: 'Cam', a4: 'Dee', a5: 'Eli', a6: 'Fay', a7: 'Gus', a8: 'Hana' };

export interface HarnessQuery { view?: string; who?: string; t?: string; at?: string; freeze?: string; end?: string; focus?: string; drop?: string; n?: string; cam?: string; demo?: string; video?: string }

/** Dev only: who the pretend door says is a verified adult, and what each answers when asked. */
const ADULTS = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];
const ANSWER: Record<string, 'yes' | 'notNow' | undefined> = { a1: 'yes', a2: 'notNow', a3: 'yes', a4: 'yes', a6: 'yes' };

interface CamPhone { id: string; session: AthleteSession; loop: CameraLoop; fake: FakeCamera }
interface Rig { sim: SimSession; cam: CamPhone | null; run(to: number, stepMs?: number): void }

export function GroupSessionHarness({ q, fakeStream }: { q: HarnessQuery; fakeStream?: (athleteId: string, focused: boolean) => MediaStream | null }) {
  const template = q.t === 'short' ? SHORT_SESSION : STATION_CIRCUIT;
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const frozen = q.freeze === '1';
  const video = q.video === '1';
  const [asking, setAsking] = useState(video && GROUP_ASK_VIDEO_AT_START);
  const rig = useMemo<Rig>(() => {
    const n = Math.max(3, Math.min(8, Number(q.n ?? 8) || 8));
    const ids = Object.keys(NAMES).slice(0, n);
    const roll = rng(77);
    const adults = Object.fromEntries(ids.map((id) => [id, ADULTS.includes(id)]));
    const s = simSession({
      template, seed: 5, coachScores: true, latency: () => 20 + roll() * 40,
      coach: { mode: 'graded', bests: {}, invited: NAMES, ...(video ? { videoEligible: adults, askVideo: GROUP_ASK_VIDEO_AT_START } : {}) },
    });
    const camId = q.cam && ids.includes(q.cam) ? q.cam : null;
    let cam: CamPhone | null = null;
    ids.forEach((id, i) => {
      if (id === camId) {
        // the real camera loop on a made-up camera, in place of the dice
        const now = () => s.hub.time;
        const session = new AthleteSession({ template, port: s.hub.connect(id), now, ...(video && adults[id] ? { video: true } : {}) });
        const fake = new FakeCamera({ template, session, seed: 100 + i });
        const loop = new CameraLoop({ template, session, feed: fake, now, aspect: FAKE_CAMERA_ASPECT });
        loop.start();
        cam = { id, session, loop, fake };
        return;
      }
      s.add(id, 100 + i, { cleanShare: 0.62 + 0.045 * i, repSec: { squat: 2.3 + 0.12 * i, lunge: 3, hinge: 2.8, pushup: 2.2 + 0.1 * i }, ...(video ? { adult: adults[id], videoAnswer: ANSWER[id] } : {}) });
    });
    // one made-up camera frame every 1/30 s of the session's clock, whatever pace the page's own timer keeps
    const frameMs = 1000 / FAKE_CAMERA_FPS;
    let nextFrame = 0;
    const run = (to: number, stepMs = 50): void => {
      const c = cam as CamPhone | null;
      if (!c) { s.run(to, stepMs); return; }
      while (s.hub.time < to) {
        const t = Math.min(to, Math.max(nextFrame, s.hub.time));
        s.run(t, stepMs);
        if (s.hub.time >= nextFrame) {
          if (s.hub.has(c.id)) { c.fake.step(s.hub.time); c.session.tick(); }
          nextFrame = Math.max(nextFrame + frameMs, s.hub.time - frameMs);
        }
      }
    };
    run(500);
    const at = q.end === '1' ? buildTimeline(template).totalMs / 1000 + 3 : Number(q.at ?? 0);
    if (at > 0) {
      s.coach.start();
      const dropAt = Math.max(500, 500 + at * 1000 - 9_000);
      run(dropAt, 100);
      if (q.drop) s.drop(q.drop);
      if (q.focus) s.coach.focus(q.focus);
      run(500 + at * 1000, 50);
    }
    return { sim: s, cam, run };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one session per page load
  }, []);
  const { sim } = rig;
  const last = useRef(0);
  useEffect(() => {
    document.body.dataset.a11yReady = '1';
    if (frozen) { redraw(); return; }
    last.current = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      rig.run(sim.hub.time + Math.min(250, now - last.current));
      last.current = now;
      redraw();
    }, 100);
    return () => window.clearInterval(id);
  }, [rig, sim, frozen]);

  if (q.view === 'athlete') {
    const who = q.who && (sim.athletes.has(q.who) || rig.cam?.id === q.who) ? q.who : 'a1';
    const mine = rig.cam?.id === who ? rig.cam : null;
    const session = mine ? mine.session : sim.athletes.get(who)!.session;
    return (
      <AthleteScreen template={template} view={session.view()} readPose={mine ? mine.loop.readPose : () => sim.athletes.get(who)!.frame?.image ?? null}
        onShout={(k) => { session.shoutOut(k); }} showSlots
        {...(video ? { onVideo: (agree: boolean) => { session.chooseVideo(agree); redraw(); }, onVideoNotNow: () => { session.declineVideo(); redraw(); } } : {})}
        {...(q.demo === '1' ? { renderDemo: (st) => <StationDemo station={st} /> } : {})} />
    );
  }
  const view = sim.coach.view();
  return (
    <CoachBoard template={template} view={view} showSlots
      session={video ? { poseOf: (id) => sim.coach.poseOf(id), start: () => sim.coach.start(), pause: () => sim.coach.pause(), skip: () => sim.coach.skip(), end: () => sim.coach.end(), focus: (id) => sim.coach.focus(id), shoutOut: (k, to) => sim.coach.shoutOut(k, to), enterScore: (id, v, b) => sim.coach.enterScore(id, v, b), askVideo: (agree) => { sim.coach.askVideo(agree); setAsking(agree); } } : sim.coach}
      {...(video ? { askingVideo: asking, canAskVideo: true, streamOf: (id: string) => fakeStream?.(id, view.focus === id) ?? null } : {})} />
  );
}
