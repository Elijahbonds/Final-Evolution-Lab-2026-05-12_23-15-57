'use client';

// quality pass 5, item #61: the year of training on Train: one square per day shaded by the training done, a bar per month of
// training hours, and the countdown to a target date with its blocks. Behind progress.yearGrid (0 = nothing drawn, nothing read,
// nothing stored). The minutes and the target are the athlete's own entries, kept on this device and sent nowhere.
//
// 390 px: the year is drawn as two half-year rows of 12 px squares (27 columns = 324 px), so it fits a phone without a sideways
// scroll; the bars share the width; every control is 44 px tall.
import { useEffect, useMemo, useState } from 'react';
import { ptDay } from '@/lib/wallet/dailyKey';
import {
  MINUTES_DAY_MAX, SHADE_LEVELS, TARGET_KINDS, TARGET_LABEL, addMinutes, blockTimeline, isDay, logsOf, monthlyHours, readYearState,
  setTarget, writeYearState, yearGrid, type GridDay, type TargetKind, type YearState, type YearStorage,
} from '@/lib/progress/consistency';
import { COLOR } from '@/lib/design/tokens';
import { yearGridOn } from '@/lib/progress/switches';

export const YEAR_COPY = {
  title: 'Your year of training',
  days: (n: number) => `${n} training ${n === 1 ? 'day' : 'days'} in the last year`,
  hours: 'Training hours a month',
  logLabel: 'Minutes trained today',
  log: 'Add',
  target: 'Next target',
  targetDate: 'Date',
  save: 'Save target',
  clear: 'Clear target',
  onDevice: 'Your minutes and your target stay on this device.',
  less: 'Less',
  more: 'More',
} as const;

/** The shades, lightest to strongest (0 = no training). */
export const SHADE_COLORS: readonly string[] = ['rgba(255,255,255,0.07)', `${COLOR.emerald}4d`, `${COLOR.emerald}80`, `${COLOR.emerald}b3`, COLOR.emerald];

const squareLabel = (d: GridDay): string => (d.minutes > 0 ? `${d.day}: ${d.minutes} minutes` : d.trained ? `${d.day}: trained` : `${d.day}: no training`);

function Half({ weeks }: { weeks: (GridDay | null)[][] }) {
  return (
    <div className="flex gap-[2px]" role="presentation">
      {weeks.map((col, i) => (
        <div key={i} className="grid gap-[2px]">
          {col.map((d, j) => (d
            ? <span key={d.day} data-day={d.day} data-level={d.level} title={squareLabel(d)} className="block h-[10px] w-[10px] rounded-[2px]" style={{ background: SHADE_COLORS[d.level] }} />
            : <span key={`pad-${j}`} className="block h-[10px] w-[10px]" aria-hidden />))}
        </div>
      ))}
    </div>
  );
}

/** The panel's markup from a state (the tests render this). */
export function ConsistencyView({ state, today, trainedDays }: { state: YearState; today: string; trainedDays: readonly string[] }) {
  const logs = useMemo(() => logsOf(state), [state]);
  const grid = useMemo(() => yearGrid(logs, today, trainedDays), [logs, today, trainedDays]);
  const bars = useMemo(() => monthlyHours(logs, today), [logs, today]);
  const top = Math.max(1, ...bars.map((b) => b.hours));
  const line = state.target ? blockTimeline(state.target, today) : null;
  const half = Math.ceil(grid.weeks.length / 2);
  return (
    <>
      <p className="mt-1 text-[14px] text-fel-white-70" data-year-days={grid.trainedDays}>{YEAR_COPY.days(grid.trainedDays)}</p>
      <div className="mt-3 grid gap-2" role="img" aria-label={YEAR_COPY.days(grid.trainedDays)} data-year-grid>
        <Half weeks={grid.weeks.slice(0, half)} />
        <Half weeks={grid.weeks.slice(half)} />
      </div>
      <p className="mt-2 flex items-center gap-1 text-[12px] text-fel-white-60">
        {YEAR_COPY.less}
        {Array.from({ length: SHADE_LEVELS + 1 }, (_, i) => <span key={i} className="block h-[10px] w-[10px] rounded-[2px]" style={{ background: SHADE_COLORS[i] }} aria-hidden />)}
        {YEAR_COPY.more}
      </p>
      <h3 className="mt-5 text-[14px] font-bold text-fel-white-90">{YEAR_COPY.hours}</h3>
      <ol className="mt-2 flex h-28 items-end gap-1" data-year-months>
        {bars.map((b) => (
          <li key={b.month} data-month={b.month} data-hours={b.hours} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[12px] text-fel-white-70">{b.hours > 0 ? b.hours : ''}</span>
            <span className="block w-full rounded-t bg-fel-cyan" style={{ height: `${Math.round((b.hours / top) * 70)}%`, minHeight: b.hours > 0 ? 2 : 0 }} role="img" aria-label={`${b.label}: ${b.hours} hours`} />
            <span className="text-[12px] text-fel-white-60">{b.label}</span>
          </li>
        ))}
      </ol>
      {line && (
        <div className="mt-5" data-year-target data-days-left={line.daysLeft}>
          <p className="text-[18px] font-bold text-white">{line.text}</p>
          {line.blocks.length > 0 && (
            <ol className="mt-2 flex gap-1">
              {line.blocks.map((b) => (
                <li key={b.id} data-block={b.id} data-current={b.current ? '1' : '0'} style={{ flexGrow: b.days, flexBasis: 0 }}
                  className={`min-w-0 rounded-md border px-1.5 py-1 text-[12px] ${b.current ? 'border-fel-emerald/60 bg-fel-emerald/10 text-white' : 'border-fel-wire-15 text-fel-white-70'}`}>
                  <span className="block truncate font-bold">{b.name}</span>
                  <span className="block truncate">{b.days} {b.days === 1 ? 'day' : 'days'}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </>
  );
}

export function ConsistencyPanel({ trainedDays, store, now = () => new Date() }: {
  /** The days the server's Trained today tick knows (null when that line is off). */
  trainedDays: string[] | null;
  store?: YearStorage | null;
  now?: () => Date;
}) {
  const on = yearGridOn();
  const [state, setState] = useState<YearState | null>(null);
  const [minutes, setMinutes] = useState('');
  const [date, setDate] = useState('');
  const [kind, setKind] = useState<TargetKind>('tryout');
  useEffect(() => { if (on) setState(store === undefined ? readYearState() : readYearState(store)); }, [on, store]);
  if (!on || !state) return null;
  const today = ptDay(now());
  const keep = (next: YearState) => { if (next === state) return; if (store === undefined) writeYearState(next); else writeYearState(next, store); setState(next); };
  const field = 'min-h-11 rounded-md border border-fel-wire-20 bg-transparent px-3 text-[16px] text-white';
  const button = 'inline-flex min-h-11 items-center justify-center rounded-md border border-fel-wire-20 px-4 text-[14px] font-bold disabled:opacity-50';
  const m = Number(minutes);
  return (
    <section data-testid="consistency-panel" className="mb-6 rounded-2xl border border-fel-wire-10 bg-white/[0.03] px-4 py-4 text-white">
      <h2 className="text-[16px] font-bold">{YEAR_COPY.title}</h2>
      <ConsistencyView state={state} today={today} trainedDays={trainedDays ?? []} />
      <form className="mt-5 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); keep(addMinutes(state, today, m)); setMinutes(''); }}>
        <label className="grid gap-1 text-[14px] text-fel-white-80">{YEAR_COPY.logLabel}
          <input className={`${field} w-28`} type="number" inputMode="numeric" min={1} max={MINUTES_DAY_MAX} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </label>
        <button type="submit" className={button} disabled={!(m > 0)}>{YEAR_COPY.log}</button>
      </form>
      <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); keep(setTarget(state, { date, kind }, today)); }}>
        <label className="grid gap-1 text-[14px] text-fel-white-80">{YEAR_COPY.target}
          <select className={field} value={kind} onChange={(e) => setKind(e.target.value as TargetKind)}>
            {TARGET_KINDS.map((k) => <option key={k} value={k} className="bg-fel-bg">{TARGET_LABEL[k].charAt(0).toUpperCase() + TARGET_LABEL[k].slice(1)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-[14px] text-fel-white-80">{YEAR_COPY.targetDate}
          <input className={field} type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button type="submit" className={button} disabled={!isDay(date)}>{YEAR_COPY.save}</button>
        {state.target && <button type="button" className={button} onClick={() => keep(setTarget(state, null, today))}>{YEAR_COPY.clear}</button>}
      </form>
      <p className="mt-3 text-[12px] text-fel-white-60">{YEAR_COPY.onDevice}</p>
    </section>
  );
}
