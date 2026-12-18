'use client';

// PERFORMANCE GRADE — the live chip (lane/perf-grade). A small "GRADE B+" on the mode's HUD, read from the mode's live tally
// (lib/performance-grade/live.ts) about once a second while it is on screen. It draws nothing until the run has enough to grade,
// nothing when the mode's switch is off (perf.grade and perf.grade<Mode>, lib/performance-grade/switches.ts), and nothing when the
// mode registered no tally. A DOM chip: it adds no draw call, mesh or texture to the scene.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { HudChip, type HudTone } from '../tv-hud';
import { gradeRun, PERF_COPY, type GradeLetter } from '@/lib/performance-grade';
import { perfLiveSnapshot, perfLiveVersion, subscribePerfLive } from '@/lib/performance-grade/live';
import { perfGradeOn } from '@/lib/performance-grade/switches';
import { getFeelState, getServerFeelState, subscribeFeel } from '@/lib/feel-panel/feel';
import type { StatBag } from '@/lib/performance-grade/types';

/** How often the chip reads the tally (ms). Not per frame: a grade moves slowly. */
export const CHIP_READ_MS = 1000;

/** The tone of a letter on the HUD palette (never the danger red: a grade coaches, it does not alarm). */
export function letterTone(letter: GradeLetter): HudTone {
  const h = letter[0];
  return h === 'A' ? 'good' : h === 'B' ? 'you' : h === 'C' ? 'text' : 'heat';
}

/** The run facts a live tally carries (perfScore / perfOpp / perfSec), read into the grade's shape. */
export function liveRun(s: StatBag): { score: number; opponentScore: number; won: boolean; duration: number } {
  const n = (k: string) => { const v = s[k]; return typeof v === 'number' && Number.isFinite(v) ? v : 0; };
  return { score: n('perfScore'), opponentScore: n('perfOpp'), won: n('perfScore') > n('perfOpp'), duration: n('perfSec') };
}

/** How long a run plays before the chip shows a letter (s, TUNED, new): two baskets in, a letter swings from F to B and back, and
 *  an early F over a lead reads as a verdict, not a coach. */
export const CHIP_MIN_SEC = 45;
/** And, where the mode tallies its target, until one side is this far to it (TUNED, new): the counting parts (assists, stops, passes)
 *  are read against a whole game, so a letter before half time undersells the player (a 3v3 up 2-0 read F at 46 s on the rig). */
export const CHIP_FROM_SHARE = 0.5;

/** The chip's letter now, or null (pure: the test reads it). */
export function liveLetter(mode: string): GradeLetter | null {
  const s = perfLiveSnapshot(mode);
  if (!s) return null;
  if (!(typeof s.perfSec === 'number' && s.perfSec >= CHIP_MIN_SEC)) return null;
  const target = typeof s.perfTarget === 'number' ? s.perfTarget : 0;
  if (target > 0 && Math.max(Number(s.perfScore) || 0, Number(s.perfOpp) || 0) < CHIP_FROM_SHARE * target) return null;
  return gradeRun(mode, s, liveRun(s))?.letter ?? null;
}

export function PerfGradeChip({ mode, className = '' }: { mode: string; className?: string }) {
  useSyncExternalStore(subscribeFeel, getFeelState, getServerFeelState);   // re-read the switch when the feel panel opens
  const live = useSyncExternalStore(subscribePerfLive, perfLiveVersion, () => 0);
  const on = perfGradeOn(mode);
  const [letter, setLetter] = useState<GradeLetter | null>(null);
  useEffect(() => {
    if (!on) { setLetter(null); return; }
    const read = () => setLetter(liveLetter(mode));
    read();
    const id = window.setInterval(read, CHIP_READ_MS);
    return () => window.clearInterval(id);
  }, [on, mode, live]);
  if (!on || !letter) return null;
  return (
    <HudChip data-hud="perf-grade" label={PERF_COPY.chip} tone={letterTone(letter)} size="body" className={className} title={PERF_COPY.title}>
      <span data-perf-chip={letter}>{letter}</span>
    </HudChip>
  );
}
