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
import { useEffect, useMemo, useReducer, useRef } from 'react';
import { AthleteScreen } from '@/components/group-sessions/athlete-view';
import { CoachBoard } from '@/components/group-sessions/coach-board';
import { rng, simSession, type SimSession } from '@/lib/group-sessions/sim';
import { SHORT_SESSION } from '@/lib/group-sessions/templates/short';
import { STATION_CIRCUIT } from '@/lib/group-sessions/templates/stationCircuit';
import { buildTimeline } from '@/lib/group-sessions/timeline';

const NAMES: Record<string, string> = { a1: 'Ari', a2: 'Bo', a3: 'Cam', a4: 'Dee', a5: 'Eli', a6: 'Fay', a7: 'Gus', a8: 'Hana' };

export interface HarnessQuery { view?: string; who?: string; t?: string; at?: string; freeze?: string; end?: string; focus?: string; drop?: string; n?: string }

export function GroupSessionHarness({ q }: { q: HarnessQuery }) {
  const template = q.t === 'short' ? SHORT_SESSION : STATION_CIRCUIT;
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const frozen = q.freeze === '1';
  const sim = useMemo<SimSession>(() => {
    const n = Math.max(3, Math.min(8, Number(q.n ?? 8) || 8));
    const ids = Object.keys(NAMES).slice(0, n);
    const roll = rng(77);
    const s = simSession({ template, seed: 5, coachScores: true, coach: { mode: 'graded', bests: {}, invited: NAMES }, latency: () => 20 + roll() * 40 });
    ids.forEach((id, i) => s.add(id, 100 + i, { cleanShare: 0.62 + 0.045 * i, repSec: { squat: 2.3 + 0.12 * i, lunge: 3, hinge: 2.8, pushup: 2.2 + 0.1 * i } }));
    s.run(500);
    const at = q.end === '1' ? buildTimeline(template).totalMs / 1000 + 3 : Number(q.at ?? 0);
    if (at > 0) {
      s.coach.start();
      const dropAt = Math.max(500, 500 + at * 1000 - 9_000);
      s.run(dropAt, 100);
      if (q.drop) s.drop(q.drop);
      if (q.focus) s.coach.focus(q.focus);
      s.run(500 + at * 1000, 50);
    }
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one session per page load
  }, []);
  const last = useRef(0);
  useEffect(() => {
    document.body.dataset.a11yReady = '1';
    if (frozen) { redraw(); return; }
    last.current = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      sim.run(sim.hub.time + Math.min(250, now - last.current));
      last.current = now;
      redraw();
    }, 100);
    return () => window.clearInterval(id);
  }, [sim, frozen]);

  if (q.view === 'athlete') {
    const who = q.who && sim.athletes.has(q.who) ? q.who : 'a1';
    const a = sim.athletes.get(who)!;
    return <AthleteScreen template={template} view={a.session.view()} readPose={() => a.frame?.image ?? null} onShout={(k) => { a.session.shoutOut(k); }} showSlots />;
  }
  return <CoachBoard template={template} view={sim.coach.view()} session={sim.coach} showSlots />;
}
