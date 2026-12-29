// proofLine — pass 5 phase 3: one line that says what happened, per mode, from the mode's own session stats. Rendered on
// the results card ("Share proof · …") and minted onto the challenge card as `display`. Dunk keeps its make/miss line.
import { gradeFor } from '@/lib/babylon/core/danceTracks';
import { boxLine } from '@/lib/babylon/modes/onevoneRules';   // IMPROVE (2026-10-06): the 1v1's box score line (pure)
import { boxLine as boxLine3 } from '@/lib/babylon/modes/threevthreeBox';   // IMPROVE (2026-10-06, 3v3 #9): the 3v3's (import-free)
import { periodLabel } from '@/lib/babylon/modes/threevthreeOvertime';   // lane/hoops-overtime (NB-3): 'OT', 'OT2' …
/** ARENA-10PHASE (2026-09-07): an outside verdict overrides the mode's own W/L — a Triumph Arena run is settled against the
 *  house rival, not the mode's in-game rival, and the card must say ONE thing. TIE = both entries refunded; PENDING = the
 *  opponent has not posted yet. */
export type ProofVerdict = 'WON' | 'LOST' | 'TIE' | 'PENDING';
export interface ProofInput { score: number; opponentScore?: number; won: boolean; outcome?: string; stats?: Record<string, number | string | boolean>; verdict?: ProofVerdict }
const n = (s: ProofInput['stats'], k: string): number | null => { const v = s?.[k]; return typeof v === 'number' && Number.isFinite(v) ? v : null; };
const wl = (r: ProofInput) => r.verdict ?? (r.won ? 'WON' : 'LOST');
const VERDICT_SENTENCE: Record<ProofVerdict, string> = { WON: 'You won', LOST: 'You lost', TIE: 'Tie — refunded', PENDING: 'Result pending' };
/** play-fixes (2026-12-23): THE YARDS A FOOTBALL SESSION SHOWS, one number on the whole end card (the headline, the stat chip, the
 *  proof line; the Performance Grade reads the same). `yards` is only the LAST play's gain: it starts again at every tackle and
 *  every drive, so the card said 43 beside the grade's 215. `yardsTotal` is every drive's yards added up; a result from before it
 *  was kept shows what it has. Words only: no score, best or challenge target reads either. */
export function footballYards(s: Record<string, unknown> | undefined): number {
  const f = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return f(s?.yardsTotal) ?? f(s?.yards) ?? 0;
}
export function proofLineFor(mode: string, r: ProofInput): string | null {
  const s = r.stats ?? {};
  switch (mode) {
    case 'dunkContest': {
      const m = n(s, 'makes') ?? 0, x = n(s, 'misses') ?? 0, tot = m + x;
      const rival = r.opponentScore != null ? ` vs ${r.opponentScore}` : '';
      const outcome = VERDICT_SENTENCE[wl(r)];
      if (m > 0) return `You slammed ${m}/${tot} · ${r.score} pts${rival} · ${outcome}`;
      if (tot > 0) return `You missed every dunk · ${r.score} pts${rival} · ${outcome}`;
      return `You missed · ${r.score} pts${rival} · ${outcome}`;
    }
    case 'dunkduel': { const p1 = n(s, 'p1'), p2 = n(s, 'p2'); return p1 !== null && p2 !== null ? `Duel ${p1} vs ${p2} · ${(r.outcome?.replace(/_/g, ' ') ?? '').toLowerCase()}`.trim() : null; }
    case 'karateVersus': case 'mixedcombat': { const rounds = n(s, 'rounds'), foe = n(s, 'foeWins'); return rounds !== null ? `${wl(r)} IN ${rounds} ROUNDS${foe !== null ? ` · RIVAL TOOK ${foe}` : ''}` : null; }
    case 'showdown': { const foe = n(s, 'foeRounds'); return `${wl(r)}${foe !== null ? ` · RIVAL TOOK ${foe} ROUND${foe === 1 ? '' : 'S'}` : ''}`; }
    case 'duel': { const foe = n(s, 'foeWins'); return `${wl(r)}${foe !== null ? ` · RIVAL TOOK ${foe}` : ''}${s.weapon ? ` · ${String(s.weapon).toUpperCase()}` : ''}`; }
    case 'karateEndless': { const wave = n(s, 'wave'), kos = n(s, 'kos'); return wave !== null ? `WAVE ${wave} · ${kos ?? 0} KOS` : null; }
    case 'hoops1v1': {
      const foe = n(s, 'foeScore'), line = `${r.score}–${foe ?? r.opponentScore ?? 0} · ${wl(r)}`;
      // IMPROVE (2026-10-06, 1v1 #4): the box score the mode now ends with (FG, threes, steals, blocks, broken ankles)
      const fga = n(s, 'fga');
      return fga === null ? line : `${line} · ${boxLine({ fgm: n(s, 'fgm') ?? 0, fga, threes: n(s, 'threes') ?? 0, steals: n(s, 'steals') ?? 0, blocks: n(s, 'blocks') ?? 0, ankles: n(s, 'ankles') ?? 0 })}`;
    }
    case 'hoops3v3': {
      const ot = periodLabel(n(s, 'overtimes') ?? 0);   // NB-3: a game decided in overtime says so
      const line = `${r.score}–${r.opponentScore ?? 0} · ${wl(r)}${ot ? ` · ${ot}` : ''}`;
      // IMPROVE (2026-10-06, 3v3 #9): the box score the mode now ends with (FG, threes, assists, steals, blocks, overdrives)
      const fga = n(s, 'fga');
      return fga === null ? line : `${line} · ${boxLine3({ fgm: n(s, 'fgm') ?? 0, fga, threes: n(s, 'threes') ?? 0, assists: n(s, 'assists') ?? 0, steals: n(s, 'steals') ?? 0, blocks: n(s, 'blocks') ?? 0, overdrives: n(s, 'overdrives') ?? 0 })}`;
    }
    case 'threePoint': {
      const pts = n(s, 'points') ?? r.score;
      const rival = n(s, 'rivalScore') ?? r.opponentScore;
      return rival != null && rival > 0 ? `${pts} PTS DOWNTOWN vs ${rival} · ${wl(r)}` : `${pts} PTS DOWNTOWN · ${wl(r)}`;
    }
    case 'skateboarding': { const combo = n(s, 'bestCombo'), coins = n(s, 'coinsCollected'); return `${r.score} PTS${combo !== null ? ` · x${Math.round(combo)} BEST CHAIN` : ''}${coins !== null ? ` · ${coins} COINS` : ''}`; }
    // GATE-CRASHER-POLISH-2 (GC-11): the time bonus left the card's title for this line — named when the run earned one
    case 'snowboarding': { const gates = n(s, 'gatesHit'), t = n(s, 'elapsed'), tb = n(s, 'timeBonus'); return `${gates ?? 0} GATES${t !== null ? ` · ${t}s` : ''}${tb ? ` · +${tb} TIME` : ''} · ${r.score} PTS`; }
    case 'surfing': { const flow = n(s, 'bestFlow'), barrels = n(s, 'barrels'); return `${r.score} PTS${barrels !== null ? ` · ${barrels} BARREL${barrels === 1 ? '' : 'S'}` : ''}${flow !== null ? ` · FLOW ${flow}` : ''}`; }
    case 'bigAir': return `${r.score} PTS · ${r.outcome === 'win' ? 'STOMPED' : 'COMPLETE'}`;
    // grade-c (2026-12-23): the count of tricks is `tricksLanded`; `tricks` is their POINTS (an 850-point run read '850 TRICK').
    // A result from before the count was kept (no tricksLanded) shows no count.
    case 'freerun': { const t = n(s, 'timeSec'), tricks = n(s, 'tricksLanded'), combo = n(s, 'bestCombo'), high = n(s, 'highLine'); return `${r.score} PTS${t !== null ? ` · ${t}s` : ''}${tricks !== null ? ` · ${tricks} TRICK${tricks === 1 ? '' : 'S'}` : ''}${combo ? ` · ×${combo}` : ''}${high ? ' · HIGH LINE' : ''}`; }
    case 'sprint': { const st = n(s, 'stumbles'); return `${r.score} PTS${st !== null ? ` · ${st} STUMBLE${st === 1 ? '' : 'S'}` : ''} · ${wl(r)}`; }
    case 'golf': { const strokes = n(s, 'strokes'), holes = n(s, 'holes'); return strokes !== null ? `${strokes} STROKES${holes !== null ? ` · ${holes} HOLES` : ''}` : `${r.score} PTS`; }
    case 'baseball': case 'derby': {   // DERBY-KEY (2026-10-23): the derby's own key reads the same line it did under 'baseball'
      const hr = n(s, 'homers'), outs = n(s, 'outs'), longest = n(s, 'longestFt'), rival = n(s, 'rivalHomers');
      if (hr !== null) return `${hr} HR${rival !== null ? ` vs ${rival}` : ''}${outs !== null ? ` · ${outs} OUTS` : ''}${longest ? ` · LONGEST ${longest} FT` : ''}`;
      const hits = n(s, 'hits'), misses = n(s, 'misses'); return hits !== null ? `${hits}/${hits + (misses ?? 0)} CONTACT · ${r.score} PTS` : null;
    }
    case 'soccer': return `${r.score} PTS · ${r.verdict ?? r.outcome?.replace(/_/g, ' ') ?? wl(r)}`;
    case 'football': { const yards = footballYards(s), ev = n(s, 'evades') ?? n(s, 'evaded'), tr = n(s, 'trucks'); return `${yards} YDS${ev !== null ? ` · ${ev} EVADES` : ''}${tr !== null ? ` · ${tr} TRUCKS` : ''}`; }
    case 'tennis': {
      // IMPROVE (2026-10-06) Tennis #12: the cage's match rides the line when it happened (NetSportMode's cageEnd)
      const tail = ([['wallRuns', 'WALL RUN'], ['smashes', 'SMASH'], ['meteors', 'METEOR'], ['liveSaves', 'LIVE SAVE']] as const)
        .map(([k, w]) => { const v = n(s, k); return v ? ` · ${v} ${w}${v === 1 ? '' : w.endsWith('H') ? 'ES' : 'S'}` : ''; }).join('');
      return `${r.score}–${r.opponentScore ?? 0} · ${wl(r)}${tail}`;
    }
    case 'tiebreak': case 'volleyball': return `${r.score}–${r.opponentScore ?? 0} · ${wl(r)}`;
    case 'carnival': { const ev = n(s, 'events'), rp = n(s, 'rivalPoints'); return `${r.score}–${rp ?? r.opponentScore ?? 0} OVER ${ev ?? '?'} EVENTS · ${r.verdict ?? (r.won ? 'CHAMPION' : 'RUNNER-UP')}`; }
    case 'dance': {
      if (n(s, 'freeDance') === 1) return null;   // lane/dance-extras-2: a free-dance run proves no score, so it has no proof line to share
      const stars = n(s, 'stars'), acc = n(s, 'accuracy'), combo = n(s, 'maxCombo');
      const grade = acc !== null ? gradeFor(acc / 100) : null;
      return `${r.score} PTS${stars !== null ? ` · ${'★'.repeat(Math.max(0, Math.min(5, stars)))}` : ''}${acc !== null ? ` · ${acc}%` : ''}${grade ? ` · GRADE ${grade}` : ''}${combo !== null ? ` · ×${combo} COMBO` : ''}`;
    }
    case 'who_scene_it': case 'whoSceneIt': {
      const c = n(s, 'correct'), t = n(s, 'total'), p = n(s, 'players'), p2 = n(s, 'p2score'), w = n(s, 'winner');
      if (p === 2) return `${r.score}–${p2 ?? 0} · ${w === 0 ? 'P1 TAKES IT' : w === 1 ? 'P2 TAKES IT' : 'TIE'}`;
      return `${c ?? 0}/${t ?? 0} SCENES · ${r.score} PTS · ${wl(r)}`;
    }
    default: return null;
  }
}
