'use client';
// One exercise's sets, as the client logs them (MIRROR-COACH P2, 2026-09-25). A row per set: reps (or seconds on a
// timed item), the weight in the client's unit, reps in reserve 0–5 as chips with the plain anchor under them, and
// effort 1–10 with FEL's band name. Rows open BLANK with the prescription as placeholders, so a set the client did
// not touch saves as nothing (the old card pre-filled the load box with the prescription's "RPE7"). The form state
// and every conversion are lib/coach/setLog.ts; this file only lays it out.
//
// `simple` (a breath or mobility item): reps or seconds only. A weight box, reps-in-reserve and an effort rating on
// crocodile breathing are questions with no answer, and a client who meets them on every prep item learns to skip
// the boxes on the lifts too.
import { useEffect, useState } from 'react';
import { Copy, Minus, Plus } from 'lucide-react';
import {
  EFFORT_ANCHOR, RIR_ANCHORS, effortOptions, SET_LIMITS, copyPrevious, emptySetDraft, isWeightUnit, logsInMinutes, minutesText,
  minutesToSecondsText, rirAnchor, type SetDraft, type WeightUnit,
} from '@/lib/coach/setLog';

/** The client's kg/lb choice: a per-device convenience (localStorage), in try/catch because storage can be blocked. */
export const WEIGHT_UNIT_KEY = 'fel.weightUnit';
export const readWeightUnit = (): WeightUnit => { try { const u = localStorage.getItem(WEIGHT_UNIT_KEY); return isWeightUnit(u) ? u : 'kg'; } catch { return 'kg'; } };
export const writeWeightUnit = (u: WeightUnit) => { try { localStorage.setItem(WEIGHT_UNIT_KEY, u); } catch { /* storage blocked: the switch works for this visit */ } };

/** The kg | lb switch. */
export function UnitSwitch({ unit, onChange }: { unit: WeightUnit; onChange: (u: WeightUnit) => void }) {
  return (
    <div className="flex shrink-0 rounded-lg border border-fel-wire-10 p-0.5 text-xs" role="group" aria-label="Weight unit">
      {(['kg', 'lb'] as const).map((u) => (
        <button key={u} type="button" aria-pressed={unit === u} onClick={() => onChange(u)} className={`rounded-md px-2 py-1 ${unit === u ? 'bg-fel-cyan/15 text-fel-cyan' : 'text-fel-white-50'}`}>{u}</button>
      ))}
    </div>
  );
}

const input = 'w-full min-w-0 rounded-lg bg-fel-wash-5 border border-fel-wire-10 px-2 py-1.5 text-white text-sm placeholder:text-fel-white-50';

/**
 * A long timed set's box, in MINUTES (MIRROR-COACH P6 FIX, 2026-09-29 — lib/coach/setLog.ts logsInMinutes): the off
 * day's walk read "12 min" on its dose line and asked for seconds, so "12" logged 12 seconds. The draft keeps seconds;
 * only the box speaks minutes. Its own text state lets "12." sit mid-typing; a timer run that fills the set re-syncs it.
 */
function MinutesBox({ n, workSeconds, hintSeconds, onSeconds }: { n: number; workSeconds: string; hintSeconds: string; onSeconds: (s: string) => void }) {
  const [text, setText] = useState(() => minutesText(workSeconds));
  useEffect(() => { if (minutesToSecondsText(text) !== workSeconds) setText(minutesText(workSeconds)); }, [workSeconds]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <label className="flex flex-1 min-w-0 items-center gap-1 text-[12px] text-fel-dim">
      <input aria-label={`Set ${n} minutes`} value={text} inputMode="decimal" placeholder={minutesText(hintSeconds)} className={input}
        onChange={(e) => { const t = e.target.value.replace(/[^0-9.]/g, ''); setText(t); const sec = minutesToSecondsText(t); if (sec !== null) onSeconds(sec); }} />min
    </label>
  );
}
const RIR_HINT = 'Reps left: how many more clean reps you could have done.';

export function SetLogger({ name, rows, unit, timed, simple = false, youth = false, repsHint, workHint, onChange, only, compact = false, weightHint }: {
  name: string;
  rows: SetDraft[];
  unit: WeightUnit;
  /** A timed item logs seconds instead of reps. */
  timed: boolean;
  /** A breath or mobility item: reps or seconds only — no weight, reps left or effort. */
  simple?: boolean;
  /** The client is under youth rules: the effort picker names no adults-only band (MIRROR-COACH P2 review). */
  youth?: boolean;
  /** The prescription, shown as placeholders: "8-10", "30". */
  repsHint: string;
  workHint: string;
  onChange: (rows: SetDraft[]) => void;
  /** PLAT-P06 (2026-10-28): the session player's inline row — this one set only (0-based), no add/remove footer. */
  only?: number;
  /** PLAT-P06: reps and weight only (no "same as above", reps left or effort): the player's rest sheet. */
  compact?: boolean;
  /** PLAT-P06: the weight box's placeholder (last time's, or this session's set before); "—" when absent. */
  weightHint?: string;
}) {
  const set = (i: number, patch: Partial<SetDraft>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-2" data-set-logger={name}>
      {rows.map((r, i) => {
        if (only !== undefined && i !== only) return null;
        const n = i + 1;
        const anchor = rirAnchor(r.rir);
        // the anchor for the chip picked; the plain question once, on the first row, until one is picked
        const hint = anchor ? anchor.text : i === 0 ? RIR_HINT : null;
        return (
          <div key={i} className="rounded-lg border border-fel-wire-6 bg-white/[0.02] p-2 space-y-1.5" data-set-row={i}>
            <div className="flex items-center gap-2">
              <div className="w-10 shrink-0 text-[12px] uppercase tracking-wider text-fel-dim">Set {n}</div>
              {timed && logsInMinutes(workHint) ? (
                <MinutesBox n={n} workSeconds={r.workSeconds} hintSeconds={workHint} onSeconds={(workSeconds) => set(i, { workSeconds })} />
              ) : timed ? (
                <label className="flex flex-1 min-w-0 items-center gap-1 text-[12px] text-fel-dim">
                  <input aria-label={`Set ${n} seconds`} value={r.workSeconds} onChange={(e) => set(i, { workSeconds: e.target.value })} inputMode="numeric" placeholder={workHint} className={input} />s
                </label>
              ) : (
                <label className="flex flex-1 min-w-0 items-center gap-1 text-[12px] text-fel-dim">
                  <input aria-label={`Set ${n} reps`} value={r.reps} onChange={(e) => set(i, { reps: e.target.value })} inputMode="numeric" placeholder={repsHint} className={input} />reps
                </label>
              )}
              {!simple && (
                <label className="flex flex-1 min-w-0 items-center gap-1 text-[12px] text-fel-dim">
                  <input aria-label={`Set ${n} weight in ${unit}`} value={r.weight} onChange={(e) => set(i, { weight: e.target.value })} inputMode="decimal" placeholder={weightHint || '—'} className={input} />{unit}
                </label>
              )}
              {!compact && <button type="button" disabled={i === 0} onClick={() => onChange(copyPrevious(rows, i))} aria-label={`Set ${n}: same as set ${i}`} title="Same as the set above" className="shrink-0 rounded-md border border-fel-wire-10 p-1.5 text-fel-white-50 disabled:opacity-20"><Copy className="h-3.5 w-3.5" /></button>}
            </div>
            {!simple && !compact && (
              <>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <div className="flex items-center gap-1" role="group" aria-label={`Set ${n} reps left`}>
                    <span className="text-[12px] text-fel-dim mr-0.5">Reps left</span>
                    {RIR_ANCHORS.map((a) => (
                      <button key={a.rir} type="button" aria-pressed={r.rir === a.rir} aria-label={`Set ${n} reps left ${a.short}`} title={a.text}
                        onClick={() => set(i, { rir: r.rir === a.rir ? null : a.rir })}
                        className={`min-w-[28px] rounded-md border px-1.5 py-1 text-xs ${r.rir === a.rir ? 'border-fel-cyan/60 bg-fel-cyan/15 text-fel-cyan' : 'border-fel-wire-10 text-fel-white-60'}`}>
                        {a.short}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-1 text-[12px] text-fel-dim">Effort
                    <select aria-label={`Set ${n} effort`} value={r.effort ?? ''} onChange={(e) => set(i, { effort: e.target.value ? Number(e.target.value) : null })} className="rounded-lg bg-fel-wash-5 border border-fel-wire-10 px-1.5 py-1 text-white text-xs">
                      <option value="">—</option>
                      {effortOptions(youth).map((o) => <option key={o.effort} value={o.effort}>{o.label}</option>)}
                    </select>
                  </label>
                </div>
                {hint && <div className="text-[12px] text-fel-dim" data-rir-hint>{hint}</div>}
              </>
            )}
          </div>
        );
      })}
      {only === undefined && <div className="flex flex-wrap items-center gap-2 text-xs">
        <button type="button" disabled={rows.length >= SET_LIMITS.maxSets} onClick={() => onChange([...rows, emptySetDraft()])} className="inline-flex items-center gap-1 rounded-md border border-fel-wire-10 px-2 py-1 text-fel-white-70 disabled:opacity-30"><Plus className="h-3 w-3" /> Add a set</button>
        <button type="button" disabled={rows.length <= 1} onClick={() => onChange(rows.slice(0, -1))} className="inline-flex items-center gap-1 rounded-md border border-fel-wire-10 px-2 py-1 text-fel-white-50 disabled:opacity-30"><Minus className="h-3 w-3" /> Remove the last</button>
        {!simple && <span className="ml-auto text-[12px] text-fel-quiet hidden sm:inline">Effort: {EFFORT_ANCHOR}</span>}
      </div>}
    </div>
  );
}
