'use client';
// lane/rewards-b (L6; rewards plan R18, R12; owner 2026-12-17 "lift others up"): the profile's Lifted board — the player's OWN counts
// (friends who finished their first week, squad days, clients' training weeks) and the Training Kit's next rung. Counts only, never
// a name or a number from anyone's rows; lifts are never paid. Off: rewards.lift at 0 draws nothing and asks nothing.
import { useEffect, useState } from 'react';
import { HeartHandshake } from 'lucide-react';
import { liftOn } from '@/lib/rewards/switches';
import { CoachLiftedOptIn } from './coach-lifted-optin';

export interface LiftedData {
  lifts: { friends: number; squadDays: number; clientWeeks: number; total: number };
  trainingWeeks: number;
  kit: { weeks: number; next: { weeks: number; left: number } | null };
  publicCoach: { offered: boolean; on: boolean };
}

/** The board's lines, pure (tested). Only the parts with a count are shown. */
export function liftedLines(d: LiftedData): { head: string; parts: string[]; kit: string } {
  const { friends, squadDays, clientWeeks, total } = d.lifts;
  const parts = [
    friends > 0 ? `${friends} friend${friends === 1 ? '' : 's'} through their first week` : null,
    squadDays > 0 ? `${squadDays} squad day${squadDays === 1 ? '' : 's'}` : null,
    clientWeeks > 0 ? `${clientWeeks} client training week${clientWeeks === 1 ? '' : 's'}` : null,
  ].filter((x): x is string => !!x);
  const head = total > 0 ? `Lifted: ${total}` : 'Lifted: none yet. Bring a friend, keep a squad streak or coach a client.';
  const kit = d.kit.next
    ? `Training Kit: ${d.kit.next.left} more training week${d.kit.next.left === 1 ? '' : 's'} to the next piece`
    : 'Training Kit: complete';
  return { head, parts, kit };
}

export function LiftedBoard() {
  const [data, setData] = useState<LiftedData | null>(null);
  const on = liftOn();
  useEffect(() => {
    if (!on) return;
    let live = true;
    fetch('/api/lift', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (live && j?.lifts) setData(j as LiftedData); }).catch(() => {});
    return () => { live = false; };
  }, [on]);
  if (!on || !data) return null;
  const t = liftedLines(data);
  return (
    <section className="mt-6 rounded-2xl border border-fel-wire-10 bg-white/[0.03] px-4 py-3" data-testid="lifted-board" data-lifted={data.lifts.total}>
      <p className="flex items-center gap-2 text-[14px] font-bold text-white"><HeartHandshake className="h-4 w-4 text-fel-emerald" aria-hidden />{t.head}</p>
      {t.parts.length > 0 && <p className="mt-1 text-[12px] text-fel-white-60">{t.parts.join(' · ')}</p>}
      <p className="mt-1 text-[12px] text-fel-white-60" data-testid="training-kit-line">{t.kit}</p>
      {data.publicCoach.offered && data.lifts.clientWeeks > 0 && <CoachLiftedOptIn initial={data.publicCoach.on} />}
    </section>
  );
}
