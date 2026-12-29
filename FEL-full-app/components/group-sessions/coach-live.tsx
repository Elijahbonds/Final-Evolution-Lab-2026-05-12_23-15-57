'use client';

// GROUP-SESSIONS (2026-12-29): THE COACH'S LIVE PAGE PIECE. The coach's board (./coach-board.tsx) joined to a real
// session: a link to every athlete on the list (lib/group-sessions/star.ts CoachStar) and the session that owns the
// clock (lib/group-sessions/coachRoom.ts, tested without React).
//
// SWITCHED OFF. It draws nothing and opens nothing while train.groupSessions is 0, and it needs a way to open links
// (`open`, liveOpenLink, itself null while the switch is off). No page mounts it yet: who is on the list and who is a
// verified adult must come from the server (docs/GROUP-SESSIONS-PLAN.md section 11).
//
// VIDEO (owner, 2026-12-28: "Athlete is asked at the start of each session"; "Start ticked"). The coach's ask is on
// when the board opens, for the athletes the door said may be asked (`adults`); each of them is asked on their own
// phone and chooses. A tile is that athlete's picture only while both agree, at the sizes in
// lib/group-sessions/liveStar.ts GROUP_VIDEO (small in the grid, larger for the one open tile). Under 18 or age
// unknown: never asked, never drawn. Nothing is saved by this file: `restore` and `onSnapshot` are the page's.
import { useEffect, useReducer, useRef } from 'react';
import type { CoachSnapshot } from '@/lib/group-sessions/coach';
import { CoachRoom } from '@/lib/group-sessions/coachRoom';
import type { Bests, ScoringMode } from '@/lib/group-sessions/scoring';
import { CoachStar, type OpenLink } from '@/lib/group-sessions/star';
import { groupSessionsOn } from '@/lib/group-sessions/switches';
import type { SessionTemplate } from '@/lib/group-sessions/template';
import { CoachBoard } from './coach-board';

export interface CoachLiveProps {
  template: SessionTemplate;
  /** Who may come: athlete id → name (the server's list). */
  invited: Readonly<Record<string, string>>;
  /** The door's answer: athlete id → true for a verified adult. Left out: nobody may be asked for video. */
  adults?: Readonly<Record<string, boolean>>;
  /** How to open the link to one athlete (liveOpenLink). null: nothing is drawn. */
  open: OpenLink | null;
  mode?: ScoringMode;
  bests?: Bests;
  /** What this page saved before a reload (numbers only), and where to hand the next one. */
  restore?: CoachSnapshot | null;
  onSnapshot?: (s: CoachSnapshot) => void;
  tickMs?: number;
}

export function CoachLive(p: CoachLiveProps) {
  if (!groupSessionsOn() || !p.open) return null;
  return <CoachLiveOn {...p} open={p.open} />;
}

function CoachLiveOn({ template, invited, adults, open, mode = 'graded', bests, restore, onSnapshot, tickMs = 200 }: CoachLiveProps & { open: OpenLink }) {
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const room = useRef<CoachRoom | null>(null);
  const save = useRef(onSnapshot);
  save.current = onSnapshot;
  const first = useRef(restore ?? null);

  useEffect(() => {
    const r = new CoachRoom({
      template, mode, bests: bests ?? {}, invited, adults, port: new CoachStar(open), now: () => performance.now(),
      restore: first.current, onChange: redraw,
    });
    room.current = r;
    redraw();
    const id = window.setInterval(() => { r.tick(); save.current?.(r.snapshot()); redraw(); }, tickMs);
    return () => { window.clearInterval(id); r.stop(); if (room.current === r) room.current = null; };
  }, [template, invited, adults, open, mode, bests, tickMs]);

  const r = room.current;
  if (!r) return null;
  const s = r.session;
  return (
    <CoachBoard template={template} view={r.view()} streamOf={r.streamOf} askingVideo={r.askingVideo} canAskVideo={r.canAskVideo}
      session={{
        poseOf: (id) => s.poseOf(id), start: () => { s.start(); redraw(); }, pause: () => { s.pause(); redraw(); }, skip: () => { s.skip(); redraw(); },
        end: () => { const out = s.end(); redraw(); return out; }, focus: (id) => { s.focus(id); redraw(); },
        shoutOut: (k, to) => { s.shoutOut(k, to); redraw(); }, enterScore: (id, v, b) => { const ok = s.enterScore(id, v, b); redraw(); return ok; },
        askVideo: (agree) => { r.setAskVideo(agree); redraw(); },
      }} />
  );
}
