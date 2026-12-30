'use client';

// quality pass 6, items #45 and #46, on the adult Quick Screen results (app/play/mirror/assess/_components/results-view.tsx).
// Both off by default: at 0 this draws nothing, reads nothing and asks the server nothing.
//
//   mirrorLoop.winsFocus       up to 3 plain wins and 1 to 2 next-focus cues (lib/mirror-loop/plainCues.ts).
//   mirrorLoop.rescreenReveal  last time against today: three panes (front, side, back) on one grid with a plumb line, then
//                              one row per measure with last, today, the change and a trust rating with its one-line reason
//                              (lib/mirror-loop/rescreenReveal.ts). A Low-trust change is never drawn or worded as a win.
//
// "Last time" is the adult's own saved re-screen, read only for a verified adult who opted in to saving (the same rule as the
// save: lib/privacy/screenHistoryClient.ts). Everyone else sees the first-time line. ADULTS ONLY: results-view.tsx mounts this in
// the 18-or-older branch, after its own kid guard.
import { useEffect, useMemo, useState } from 'react';
import type { ScreenSummary } from '@/lib/screen/checks';
import { loadLastAdultScreen, screenRunId } from '@/lib/privacy/screenHistoryClient';
import { CUES_COPY, winsAndFocus } from '@/lib/mirror-loop/plainCues';
import { REVEAL_COPY, buildReveal, runFromSaved, type Reveal, type RevealPane, type RevealRow, type RevealRun } from '@/lib/mirror-loop/rescreenReveal';
import { COLOR } from '@/lib/design/tokens';
import { capTrustRows, heldSetupTrust } from '@/lib/mirror-loop/setupTrust';
import { captureGuideOn, rescreenRevealOn, winsFocusOn } from '@/lib/mirror-loop/switches';
import type { TrustLevel } from '@/lib/screen/trust-rows';

const TRUST_COLOUR = { high: COLOR.emerald, medium: COLOR.gold, low: COLOR.textDim } as const;
const VERDICT_COLOUR: Record<RevealRow['verdict'], string> = { win: COLOR.emerald, same: 'white', focus: COLOR.gold, unsure: COLOR.textDim };

/** One column of a pane: the grid, the plumb line and this run's reads for the view. The same grid object draws both columns. */
function GridColumn({ pane, which }: { pane: RevealPane; which: 'last' | 'today' }) {
  const g = pane.grid;
  return (
    <div className="min-w-0 flex-1">
      <p className="text-[12px] font-bold uppercase tracking-wider text-fel-white-60">{which === 'last' ? REVEAL_COPY.last : REVEAL_COPY.today}</p>
      <svg viewBox="0 0 100 150" role="img" aria-label={`${pane.label}, ${which === 'last' ? REVEAL_COPY.last : REVEAL_COPY.today}`} className="mt-1 w-full rounded-lg border border-fel-wire-10 bg-fel-backdrop-40" data-reveal-grid={which}>
        {g.vertical.map((x) => <line key={`v${x}`} x1={x * 100} x2={x * 100} y1={0} y2={150} stroke="rgba(255,255,255,0.14)" strokeWidth={0.5} />)}
        {g.horizontal.map((y) => <line key={`h${y}`} x1={0} x2={100} y1={y * 150} y2={y * 150} stroke="rgba(255,255,255,0.14)" strokeWidth={0.5} />)}
        <line data-plumb x1={g.plumbX * 100} x2={g.plumbX * 100} y1={0} y2={150} stroke={COLOR.cyan} strokeWidth={1} strokeDasharray="4 3"><title>{REVEAL_COPY.plumb}</title></line>
        {pane.rows.slice(0, 7).map((r, i) => (
          <text key={r.id} x={4} y={16 + i * 19} fontSize={7} fill={r.verdict === 'unsure' ? VERDICT_COLOUR.unsure : 'white'}>{(which === 'last' ? r.last : r.today).slice(0, 18)}</text>
        ))}
      </svg>
    </div>
  );
}

/** The reveal's markup from a built reveal (the tests render this). */
export function RevealView({ reveal }: { reveal: Reveal }) {
  return (
    <section data-rescreen-reveal className="rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-4 text-white">
      <h2 className="text-[18px] font-black">{REVEAL_COPY.title}</h2>
      <div className="mt-3 space-y-4">
        {reveal.panes.map((pane) => (
          <div key={pane.view} data-reveal-pane={pane.view}>
            <h3 className="text-[16px] font-bold">{pane.label}</h3>
            {/* the back view has nothing read from it yet: it still gets the same grid, and says so */}
            <div className="mt-1 flex gap-2"><GridColumn pane={pane} which="last" /><GridColumn pane={pane} which="today" /></div>
            {pane.empty ? <p className="mt-1 text-[14px] text-fel-white-60">{pane.empty}</p> : null}
          </div>
        ))}
      </div>
      <ul className="mt-4 space-y-2">
        {reveal.rows.map((r) => (
          <li key={r.id} data-reveal-row={r.id} data-verdict={r.verdict} data-trust={r.trust} className="rounded-xl border border-fel-wire-10 px-3 py-2" style={{ borderLeft: `4px solid ${VERDICT_COLOUR[r.verdict]}` }}>
            <p className="text-[16px] font-bold leading-snug">{r.label}</p>
            <p className="mt-0.5 text-[14px] text-fel-white-80">{REVEAL_COPY.last}: <b>{r.last}</b> · {REVEAL_COPY.today}: <b>{r.today}</b></p>
            <p className="text-[14px] text-fel-white-80">{REVEAL_COPY.change}: <b data-reveal-change>{r.change}</b></p>
            <p className="mt-0.5 text-[14px]" style={{ color: TRUST_COLOUR[r.trust] }}><b data-reveal-trust>{r.trustLabel}</b><span className="text-fel-white-65">: {r.reason}</span></p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The wins and next-focus card's markup (the tests render this). */
export function WinsFocusView({ summary, rows }: { summary: Pick<ScreenSummary, 'checks' | 'priorities' | 'trust'>; rows: readonly RevealRow[] }) {
  const v = winsAndFocus(summary, rows);
  return (
    <section data-wins-focus className="rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-4 text-white">
      <h2 className="text-[18px] font-black">{v.title}</h2>
      <p className="mt-1 text-[14px] text-fel-white-65">{CUES_COPY.what}</p>
      <h3 className="mt-3 text-[16px] font-bold text-fel-emerald">{CUES_COPY.wins}</h3>
      {v.wins.length ? <ul className="mt-1 space-y-1">{v.wins.map((w) => <li key={w.id} data-win={w.id} className="text-[16px] leading-snug">{w.line}</li>)}</ul>
        : <p className="mt-1 text-[16px] leading-snug text-fel-white-75">{v.noWinsLine}</p>}
      <h3 className="mt-3 text-[16px] font-bold text-fel-gold">{CUES_COPY.focus}</h3>
      <ul className="mt-1 space-y-2">
        {v.focus.map((f) => <li key={f.id} data-focus={f.id} className="text-[16px] leading-snug">{f.line}{f.next ? <span className="block text-fel-white-75">{f.next}</span> : null}</li>)}
      </ul>
    </section>
  );
}

export function ResultsLoop({ summary, load = loadLastAdultScreen, setupTrust }: {
  summary: ScreenSummary; load?: typeof loadLastAdultScreen;
  /** quality pass 30 (#44): tests hand the set-up trust in; the page reads the one the capture guide left in this page's memory. */
  setupTrust?: TrustLevel | null;
}) {
  const revealOn = rescreenRevealOn(), cuesOn = winsFocusOn();
  // quality pass 30 (#44): the capture guide's trust, only with mirrorLoop.captureGuide on (off, or nothing carried: as before)
  const setup = setupTrust !== undefined ? setupTrust : captureGuideOn() ? heldSetupTrust() : null;
  const [last, setLast] = useState<RevealRun | null | undefined>(undefined);
  const todayId = useMemo(() => screenRunId({ checks: summary.checks.map((c) => ({ id: c.id, band: c.band })), flags: summary.priorities, jumpBestIn: summary.jumpBestIn }), [summary]);
  useEffect(() => {
    if (!revealOn) return;
    let live = true;
    void load(todayId).then((r) => { if (live) setLast(r ? runFromSaved(r.metrics, r.at) : null); });
    return () => { live = false; };
  }, [revealOn, todayId, load]);
  if (!revealOn && !cuesOn) return null;
  const today: RevealRun = { checks: summary.checks, jumpBestIn: summary.jumpBestIn, trust: summary.trust ?? null, setupTrust: setup };
  // the wins card reads today's rows with the set-up counted, so a measure the set-up made Low is not listed as a win
  const counted = setup && summary.trust ? { ...summary, trust: capTrustRows(summary.trust, setup) } : summary;
  const reveal = revealOn && last ? buildReveal(last, today) : null;
  return (
    <div data-results-loop {...(setup ? { 'data-setup-trust': setup } : {})} className="space-y-3">
      {cuesOn ? <WinsFocusView summary={counted} rows={reveal?.rows ?? []} /> : null}
      {revealOn ? (reveal ? <RevealView reveal={reveal} /> : last === null ? <p data-reveal-first className="rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-4 text-[16px] leading-snug text-fel-white-75">{REVEAL_COPY.noLast}</p> : null) : null}
    </div>
  );
}
