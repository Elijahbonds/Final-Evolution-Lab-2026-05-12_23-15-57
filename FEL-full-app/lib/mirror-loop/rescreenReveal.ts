/**
 * lib/mirror-loop/rescreenReveal.ts — quality pass 6, item #45: THE BEFORE-AND-AFTER RESCREEN REVEAL, pure.
 *
 * Last time against today, in three panes (front, side, back) drawn on the SAME gridlines and plumb line, and under them one row
 * per measure: last, today, the change, and a High / Medium / Low trust rating with a one-line reason.
 *
 * THE RULE THE PROOF ASKS FOR: A LOW-TRUST CHANGE IS NEVER A WIN. A row's trust is the WORSE of the two reads it compares (a
 * change is only as sure as its shakier side). When that is Low, or either side was not read, the row is 'unsure': it shows both
 * reads and says to film it again, and it is never counted, coloured or worded as an improvement (or as a step back).
 *
 * WHAT IT READS: two runs of the Quick Screen as the device already holds them (lib/screen/checks.ts ScreenSummary: a band per
 * check, the trust rows, the best jump) or as the adult's saved re-screen history holds them (bands and the jump; no trust rows are
 * kept there, so a saved run with none reads Medium, "saved without a trust rating"). No picture, frame or landmark is read or
 * kept: the panes draw the grid and the measures that belong to each view, not a photo.
 *
 * Pure: no DOM, no network, no storage.
 */
import { GRADED_CHECKS, checkById, type BandWord, type CheckId } from '@/lib/screen/PROPOSED-thresholds';
import { TRUST_REASON_LINES, TRUST_WORDS } from '@/lib/screen/copy';
import type { TrustLevel, TrustReason, TrustRow } from '@/lib/screen/trust-rows';

export type RevealView = 'front' | 'side' | 'back';
export const REVEAL_VIEWS: readonly RevealView[] = ['front', 'side', 'back'];
export const VIEW_LABEL: Readonly<Record<RevealView, string>> = { front: 'Front', side: 'Side', back: 'Back' };

/** The grid both columns share, in a 0..1 box: the same lines for last and today, so the eye compares like with like. */
export const REVEAL_GRID = { columns: 4, rows: 6, plumbX: 0.5 } as const;
export interface GridLines { vertical: number[]; horizontal: number[]; plumbX: number }
/** The gridlines (0..1). One function, called for both columns: "the same gridlines and plumb line" by construction. */
export function gridLines(): GridLines {
  const step = (n: number) => Array.from({ length: n - 1 }, (_, i) => (i + 1) / n);
  return { vertical: step(REVEAL_GRID.columns), horizontal: step(REVEAL_GRID.rows), plumbX: REVEAL_GRID.plumbX };
}

/** The view each measure is read from: the Quick Screen films the squat from the front and the side, the ankle test from the
 *  side, the single-leg squat and the landing from the front. Nothing is filmed from the back today, so that pane says so. */
export const MEASURE_VIEW: Readonly<Record<string, RevealView>> = {
  'ohs.kneeCave': 'front', 'ohs.lateralShift': 'front', 'sls.kneeCave': 'front', 'sls.hipDrop': 'front', 'sls.trunkLean': 'front',
  'sls.lrGap': 'front', 'jump.landingKneeCave': 'front',
  'ohs.forwardLean': 'side', 'ohs.armsForward': 'side', 'ohs.heelLift': 'side', 'ohs.depth': 'side', 'ktw.shinAngle': 'side',
  'ktw.lrGap': 'side', 'jump.stiffLanding': 'side', 'jump.height': 'side',
};

/** One run, as the reveal reads it. */
export interface RevealRun {
  /** When it was filmed (ISO or a day), if known: shown as a label only. */
  at?: string | null;
  checks: readonly { id: string; band: BandWord | null }[];
  jumpBestIn?: number | null;
  trust?: readonly TrustRow[] | null;
  /** quality pass 30 (#44): the capture guide's set-up trust for this run, when one was carried (lib/mirror-loop/setupTrust.ts).
   *  A measure's trust is never higher than it. Absent or null: the run reads exactly as before. */
  setupTrust?: TrustLevel | null;
}

export type RevealVerdict = 'win' | 'same' | 'focus' | 'unsure';
export interface RevealRow {
  id: string;
  label: string;
  view: RevealView;
  last: string;
  today: string;
  /** The change in plain words ("Yellow to Green", "+1.5 in", "No change"). */
  change: string;
  trust: TrustLevel;
  trustLabel: string;
  /** One line: why the trust is what it is. */
  reason: string;
  verdict: RevealVerdict;
}

const BAND_RANK: Record<BandWord, number> = { green: 2, yellow: 1, red: 0 };
const BAND_SAY: Record<BandWord, string> = { green: 'Green', yellow: 'Yellow', red: 'Red' };
export const NOT_READ = 'Not read';
const TRUST_RANK: Record<TrustLevel, number> = { high: 2, medium: 1, low: 0 };

/** The jump has to move by more than this to count as a change. assumption: (new) half an inch, about the read's own ± on a phone. */
export const JUMP_SAME_BAND_IN = 0.5;

export const REVEAL_COPY = {
  title: 'Last time and today',
  last: 'Last time',
  today: 'Today',
  change: 'Change',
  noLast: 'This is your first postural assessment on record. Next time, last time and today sit side by side here.',
  nothingFromBack: 'Nothing is filmed from the back yet.',
  nothingHere: 'No measure from this view in this run.',
  unsure: 'Film this one again before reading a change into it.',
  savedNoTrust: 'saved without a trust rating',
  clear: 'the camera saw this clearly both times',
  notRead: 'one of the two runs did not read this',
  setUp: 'the set-up check before filming did not fully pass',
  plumb: 'Plumb line',
} as const;

/** The worse of a measure's trust rows in one run; a run with no rows for it reads Medium (it was saved without a rating). */
function trustOf(run: RevealRun, id: string): { level: TrustLevel; reasons: TrustReason[]; rated: boolean; setup: boolean } {
  const rows = (run.trust ?? []).filter((t) => t.id === id);
  const worst = rows.length ? rows.reduce((a, b) => (TRUST_RANK[b.level] < TRUST_RANK[a.level] ? b : a)) : null;
  const own = worst
    ? { level: worst.level, reasons: [...new Set(rows.filter((r) => r.level === worst.level).flatMap((r) => r.reasons))], rated: true }
    : { level: 'medium' as TrustLevel, reasons: [] as TrustReason[], rated: false };
  // quality pass 30 (#44): the set-up's trust caps the measure's; when it is the lower one, it is also the reason
  const setup = run.setupTrust ?? null;
  if (setup && TRUST_RANK[setup] < TRUST_RANK[own.level]) return { level: setup, reasons: [], rated: true, setup: true };
  return { ...own, setup: false };
}

function rowTrust(last: RevealRun, today: RevealRun, id: string, read: boolean): Pick<RevealRow, 'trust' | 'trustLabel' | 'reason'> {
  const a = trustOf(last, id), b = trustOf(today, id);
  let level: TrustLevel = TRUST_RANK[a.level] <= TRUST_RANK[b.level] ? a.level : b.level;
  let reason: string;
  if (!read) { level = 'low'; reason = REVEAL_COPY.notRead; }
  else {
    const worse = TRUST_RANK[a.level] <= TRUST_RANK[b.level] ? a : b;
    const first = worse.reasons[0];
    reason = worse.setup ? REVEAL_COPY.setUp : first ? TRUST_REASON_LINES[first] : !a.rated || !b.rated ? REVEAL_COPY.savedNoTrust : REVEAL_COPY.clear;
  }
  return { trust: level, trustLabel: TRUST_WORDS[level], reason };
}

const labelOf = (id: string): string => { try { return checkById(id as CheckId).name; } catch { return id; } };

/**
 * One row per measure both runs know (graded checks in check order, then the jump). A measure neither run read is left out.
 * Verdict: 'unsure' when the trust is Low or a side was not read; else 'win' when today is better, 'focus' when it is worse,
 * 'same' when it did not move.
 */
export function revealRows(last: RevealRun, today: RevealRun): RevealRow[] {
  const out: RevealRow[] = [];
  const bandIn = (run: RevealRun, id: string): BandWord | null | undefined => run.checks.find((c) => c.id === id)?.band;
  for (const c of GRADED_CHECKS) {
    const l = bandIn(last, c.id), t = bandIn(today, c.id);
    if (l === undefined && t === undefined) continue;
    if ((l ?? null) === null && (t ?? null) === null) continue;
    const read = !!l && !!t;
    const tr = rowTrust(last, today, c.id, read);
    const delta = read ? BAND_RANK[t!] - BAND_RANK[l!] : 0;
    const verdict: RevealVerdict = tr.trust === 'low' || !read ? 'unsure' : delta > 0 ? 'win' : delta < 0 ? 'focus' : 'same';
    out.push({
      id: c.id, label: c.name, view: MEASURE_VIEW[c.id] ?? 'front',
      last: l ? BAND_SAY[l] : NOT_READ, today: t ? BAND_SAY[t] : NOT_READ,
      change: !read ? REVEAL_COPY.unsure : delta === 0 ? 'No change' : `${BAND_SAY[l!]} to ${BAND_SAY[t!]}`,
      ...tr, verdict,
    });
  }
  const lj = last.jumpBestIn ?? null, tj = today.jumpBestIn ?? null;
  if (lj !== null || tj !== null) {
    const read = lj !== null && tj !== null;
    const tr = rowTrust(last, today, 'jump.height', read);
    const d = read ? Math.round((tj! - lj!) * 10) / 10 : 0;
    const moved = Math.abs(d) > JUMP_SAME_BAND_IN;
    const verdict: RevealVerdict = tr.trust === 'low' || !read ? 'unsure' : !moved ? 'same' : d > 0 ? 'win' : 'focus';
    out.push({
      id: 'jump.height', label: labelOf('jump.height'), view: MEASURE_VIEW['jump.height'],
      last: lj !== null ? `${lj} in` : NOT_READ, today: tj !== null ? `${tj} in` : NOT_READ,
      change: !read ? REVEAL_COPY.unsure : !moved ? 'No change' : `${d > 0 ? '+' : '−'}${Math.abs(d)} in`,
      ...tr, verdict,
    });
  }
  return out;
}

export interface RevealPane { view: RevealView; label: string; grid: GridLines; rows: RevealRow[]; empty: string | null }
export interface Reveal { panes: RevealPane[]; rows: RevealRow[]; wins: RevealRow[]; lastAt: string | null; todayAt: string | null }

/** The whole reveal, or null when there is no last run to compare with. All three panes are always there, on one grid. */
export function buildReveal(last: RevealRun | null | undefined, today: RevealRun): Reveal | null {
  if (!last) return null;
  const rows = revealRows(last, today);
  const grid = gridLines();
  const panes = REVEAL_VIEWS.map((view): RevealPane => {
    const mine = rows.filter((r) => r.view === view);
    return { view, label: VIEW_LABEL[view], grid, rows: mine, empty: mine.length ? null : view === 'back' ? REVEAL_COPY.nothingFromBack : REVEAL_COPY.nothingHere };
  });
  return { panes, rows, wins: winsOf(rows), lastAt: last.at ?? null, todayAt: today.at ?? null };
}

/** The rows that may be shown as wins: better today AND not Low trust. The one place a win is decided. */
export const winsOf = (rows: readonly RevealRow[]): RevealRow[] => rows.filter((r) => r.verdict === 'win' && r.trust !== 'low');

/** A saved re-screen row (WorkoutScan kind 'rescreen' metrics: lib/privacy/numberScan.ts) as a run. Junk reads as no run. */
export function runFromSaved(metrics: unknown, at?: string | null): RevealRun | null {
  if (!metrics || typeof metrics !== 'object') return null;
  const m = metrics as { checks?: unknown; jumpBestIn?: unknown };
  if (!Array.isArray(m.checks)) return null;
  const checks: { id: string; band: BandWord | null }[] = [];
  for (const c of m.checks) {
    const r = c as { id?: unknown; band?: unknown } | null;
    if (!r || typeof r.id !== 'string') continue;
    checks.push({ id: r.id, band: r.band === 'green' || r.band === 'yellow' || r.band === 'red' ? r.band : null });
  }
  return { at: at ?? null, checks, jumpBestIn: typeof m.jumpBestIn === 'number' && Number.isFinite(m.jumpBestIn) ? m.jumpBestIn : null, trust: null };
}
