'use client';

// quality pass 6, item #59: the front/back muscle map and the 7-day strain summary on Train. Behind mirrorLoop.strainMap
// (0 = nothing drawn, nothing read, nothing stored). The workouts are the athlete's own entries, kept on this device with the
// Mirror sets this phone already keeps; nothing is sent (lib/mirror-loop/strainMap.ts). quality pass 30: plus the sets logged for a
// coach, read (never written) from the athlete's own Today, an existing read (lib/mirror-loop/strainCoachRows.ts), for a
// verified adult only (the `coachRows` prop, owner 2026-12-28); anyone else's map stays device-only.
//
// 390 px: the two figures sit side by side at half width each; every muscle is a button of its own (tap or keyboard) and the same
// muscles are listed under the figures with their label, so nothing depends on colour or on hitting a small shape.
import { useEffect, useMemo, useState } from 'react';
import { ptDay } from '@/lib/wallet/dailyKey';
import { PROGRESS_MOVEMENTS } from '@/lib/mirror/progressReading';
import { readDeviceEntries } from '@/lib/mirror/deviceProgress';
import {
  AREAS, AREA_IDS, EFFORT_MAX, KIND_LABEL, LEVEL_LABEL, NOTE_MAX, SESSION_MINUTES_MAX, addEntry, mirrorSessions, muscleStrain, readStrainState,
  sessionsOf, strainSummary, writeStrainState, type AreaId, type BodySide, type MuscleId, type MuscleStrain, type StrainLevel, type StrainSession,
  type StrainState, type StrainStorage,
} from '@/lib/mirror-loop/strainMap';
import { COLOR } from '@/lib/design/tokens';
import { COACH_TODAY_API, coachSessions } from '@/lib/mirror-loop/strainCoachRows';
import { strainMapOn } from '@/lib/mirror-loop/switches';

export const STRAIN_COPY = {
  title: 'What you worked',
  sub: 'From the workouts you log here and the Mirror sets on this phone.',
  front: 'Front', back: 'Back',
  week: 'Last 7 days',
  sessions: (n: number) => `${n} ${n === 1 ? 'session' : 'sessions'}`,
  minutes: (n: number) => `${n} min`,
  log: 'Log a workout', area: 'What you did', effort: 'How hard', minutesLabel: 'Minutes', note: 'Note (optional)', add: 'Add',
  efforts: ['Easy', 'Solid', 'Hard'] as const,
  onDevice: 'Your workouts stay on this device.',
  none: 'No logged work here in the last 4 days.',
  from: { log: 'your log', mirror: 'Mirror set', coach: 'coach session' } as const,
  coach: 'Also counts the sets you logged for your coach. Those are read from your own plan; nothing new is sent.',
} as const;

/** The shades: a colour AND a pattern word, so the level never rests on colour alone. */
export const LEVEL_FILL: Readonly<Record<StrainLevel, string>> = { worked: COLOR.ember, recovering: COLOR.gold, rested: 'rgba(255,255,255,0.12)' };

/** Where each muscle is drawn on its figure (a 100 x 200 box): [x, y, width, height] rectangles, mirrored pairs listed twice. */
const SHAPES: Readonly<Record<MuscleId, readonly (readonly [number, number, number, number])[]>> = {
  shoulders: [[20, 36, 16, 12], [64, 36, 16, 12]], chest: [[36, 40, 28, 16]], biceps: [[16, 50, 10, 22], [74, 50, 10, 22]], abs: [[40, 58, 20, 30]],
  hipFlexors: [[36, 90, 12, 10], [52, 90, 12, 10]], quads: [[34, 102, 14, 40], [52, 102, 14, 40]], shins: [[36, 150, 10, 36], [54, 150, 10, 36]],
  upperBack: [[34, 36, 32, 14]], lats: [[32, 52, 36, 20]], triceps: [[16, 50, 10, 22], [74, 50, 10, 22]], lowerBack: [[40, 74, 20, 14]],
  glutes: [[34, 90, 32, 16]], hamstrings: [[34, 108, 14, 36], [52, 108, 14, 36]], calves: [[36, 150, 10, 34], [54, 150, 10, 34]],
};

function Figure({ side, strain, picked, onPick }: { side: BodySide; strain: readonly MuscleStrain[]; picked: MuscleId | null; onPick: (id: MuscleId) => void }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="text-center text-[14px] font-bold text-fel-white-80">{side === 'front' ? STRAIN_COPY.front : STRAIN_COPY.back}</p>
      <svg viewBox="0 0 100 200" className="mx-auto w-full max-w-[170px]" data-strain-figure={side}>
        <circle cx={50} cy={20} r={11} fill="rgba(255,255,255,0.08)" />
        <rect x={30} y={34} width={40} height={72} rx={8} fill="rgba(255,255,255,0.04)" />
        {strain.filter((m) => m.side === side).flatMap((m) => SHAPES[m.id].map(([x, y, w, h], i) => (
          <rect key={`${m.id}${i}`} data-muscle={m.id} data-level={m.level} x={x} y={y} width={w} height={h} rx={4} fill={LEVEL_FILL[m.level]}
            stroke={picked === m.id ? 'white' : 'rgba(255,255,255,0.25)'} strokeWidth={picked === m.id ? 2 : 0.6}
            role="button" tabIndex={i === 0 ? 0 : -1} aria-label={`${m.label}: ${m.levelLabel}`} aria-pressed={picked === m.id}
            onClick={() => onPick(m.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(m.id); } }} style={{ cursor: 'pointer' }} />
        )))}
      </svg>
    </div>
  );
}

/** The map's markup from sessions (the tests render this). */
export function StrainView({ sessions, today, picked, onPick }: { sessions: readonly StrainSession[]; today: string; picked: MuscleId | null; onPick: (id: MuscleId) => void }) {
  const strain = useMemo(() => muscleStrain(sessions, today), [sessions, today]);
  const summary = useMemo(() => strainSummary(sessions, today), [sessions, today]);
  const one = picked ? strain.find((m) => m.id === picked) ?? null : null;
  return (
    <>
      <div className="mt-3 flex gap-2">
        <Figure side="front" strain={strain} picked={picked} onPick={onPick} />
        <Figure side="back" strain={strain} picked={picked} onPick={onPick} />
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-fel-white-75" data-strain-legend>
        {(['worked', 'recovering', 'rested'] as const).map((l) => (
          <span key={l} className="inline-flex items-center gap-1"><span aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ background: LEVEL_FILL[l] }} />{LEVEL_LABEL[l]}</span>
        ))}
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-1" data-strain-list>
        {strain.map((m) => (
          <li key={m.id}>
            <button type="button" data-muscle-row={m.id} data-level={m.level} aria-pressed={picked === m.id} onClick={() => onPick(m.id)}
              className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-md border px-2 text-left text-[14px] ${picked === m.id ? 'border-white' : 'border-fel-wire-10'}`}>
              <span className="font-bold">{m.label}</span><span style={{ color: m.level === 'rested' ? 'rgba(255,255,255,0.65)' : LEVEL_FILL[m.level] }}>{m.levelLabel}</span>
            </button>
          </li>
        ))}
      </ul>
      {one && (
        <div data-muscle-detail={one.id} className="mt-3 rounded-xl border border-fel-wire-15 px-3 py-2" role="status">
          <p className="text-[16px] font-bold">{one.label}: {one.levelLabel}</p>
          {one.sessions.length ? (
            <ul className="mt-1 space-y-0.5 text-[14px] text-fel-white-80">
              {one.sessions.map((s, i) => <li key={i}>{s.day} · {KIND_LABEL[s.kind]} · {STRAIN_COPY.efforts[s.effort - 1]} · {STRAIN_COPY.from[s.source]}</li>)}
            </ul>
          ) : <p className="mt-1 text-[14px] text-fel-white-65">{STRAIN_COPY.none}</p>}
        </div>
      )}
      <h3 className="mt-5 text-[16px] font-bold">{STRAIN_COPY.week}</h3>
      <ul className="mt-2 grid grid-cols-3 gap-2" data-strain-summary data-sessions={summary.sessions} data-minutes={summary.minutes}>
        {summary.kinds.map((k) => (
          <li key={k.kind} data-kind={k.kind} data-kind-sessions={k.sessions} data-kind-minutes={k.minutes} className="rounded-xl border border-fel-wire-10 px-2 py-2 text-center">
            <p className="text-[14px] font-bold">{k.label}</p>
            <p className="text-[18px] font-black">{STRAIN_COPY.sessions(k.sessions)}</p>
            <p className="text-[14px] text-fel-white-70">{STRAIN_COPY.minutes(k.minutes)}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

export function StrainMapPanel({ store, now = () => new Date(), fetchImpl, coachRows = false }: {
  store?: StrainStorage | null; now?: () => Date;
  /** quality pass 30 (#59): tests hand a fetch in. With a test store and no fetch handed in, the coach's rows are not read. */
  fetchImpl?: typeof fetch;
  /** Whether the coach rows may be read from the server at all. False unless the page says so. Verified adults only (owner
   *  2026-12-28): the Train page hands in true only from its server check of the account's year of birth
   *  (lib/privacy/scanSaveGate.ts readDobYear + verifiedAdult). An under-18, an unknown age and a failed check get false, so
   *  their map reads nothing from the server and stays on the device (owner 2026-10-07). */
  coachRows?: boolean;
}) {
  const on = strainMapOn();
  const [state, setState] = useState<StrainState | null>(null);
  const [mirror, setMirror] = useState<StrainSession[]>([]);
  const [coach, setCoach] = useState<StrainSession[]>([]);
  const [picked, setPicked] = useState<MuscleId | null>(null);
  const [area, setArea] = useState<AreaId>('legs');
  const [effort, setEffort] = useState(2);
  const [minutes, setMinutes] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!on) return;
    setState(store === undefined ? readStrainState() : readStrainState(store));
    // the Mirror sets this phone already keeps (a movement and a time each); read, never written, by this panel
    const by: Record<string, { at: number }[] | null> = {};
    for (const m of PROGRESS_MOVEMENTS) by[m] = store === undefined ? readDeviceEntries(m) : null;
    setMirror(mirrorSessions(by, (at) => ptDay(new Date(at))));
  }, [on, store]);
  // quality pass 30 (#59): the sets logged for a coach, from the athlete's own Today (an existing read; read only, once, when the
  // map is turned on). A refused or failed read, or no coach, is simply no rows.
  useEffect(() => {
    if (!on || !coachRows) return;
    const f = fetchImpl ?? (store === undefined && typeof fetch === 'function' ? fetch : null);
    if (!f) return;
    let live = true;
    void f(COACH_TODAY_API, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((payload) => { if (live) setCoach(coachSessions(payload, (at) => ptDay(new Date(at)))); });
    return () => { live = false; };
  }, [on, coachRows, store, fetchImpl]);
  if (!on || !state) return null;
  const today = ptDay(now());
  const keep = (next: StrainState) => { if (next === state) return; if (store === undefined) writeStrainState(next); else writeStrainState(next, store); setState(next); };
  const field = 'min-h-11 rounded-md border border-fel-wire-20 bg-transparent px-3 text-[16px] text-white';
  const m = Number(minutes);
  return (
    <section data-testid="strain-map" className="mb-6 rounded-2xl border border-fel-wire-10 bg-white/[0.03] px-4 py-4 text-white">
      <h2 className="text-[16px] font-bold">{STRAIN_COPY.title}</h2>
      <p className="mt-1 text-[14px] text-fel-white-70">{STRAIN_COPY.sub}</p>
      <StrainView sessions={[...sessionsOf(state), ...mirror, ...coach]} today={today} picked={picked} onPick={(id) => setPicked((p) => (p === id ? null : id))} />
      <form className="mt-5 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); keep(addEntry(state, { day: today, area, effort, minutes: m, note })); setMinutes(''); setNote(''); }}>
        <p className="w-full text-[16px] font-bold">{STRAIN_COPY.log}</p>
        <label className="grid gap-1 text-[14px] text-fel-white-80">{STRAIN_COPY.area}
          <select className={field} value={area} onChange={(e) => setArea(e.target.value as AreaId)}>
            {AREA_IDS.map((a) => <option key={a} value={a} className="bg-fel-bg">{AREAS[a].label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-[14px] text-fel-white-80">{STRAIN_COPY.effort}
          <select className={field} value={effort} onChange={(e) => setEffort(Number(e.target.value))}>
            {Array.from({ length: EFFORT_MAX }, (_, i) => <option key={i} value={i + 1} className="bg-fel-bg">{STRAIN_COPY.efforts[i]}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-[14px] text-fel-white-80">{STRAIN_COPY.minutesLabel}
          <input className={`${field} w-24`} type="number" inputMode="numeric" min={1} max={SESSION_MINUTES_MAX} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </label>
        <label className="grid w-full gap-1 text-[14px] text-fel-white-80">{STRAIN_COPY.note}
          <input className={field} type="text" maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-md border border-fel-wire-20 px-4 text-[14px] font-bold disabled:opacity-50" disabled={!(m > 0)}>{STRAIN_COPY.add}</button>
      </form>
      <p className="mt-3 text-[12px] text-fel-white-60">{STRAIN_COPY.onDevice}</p>
      {coach.length ? <p data-strain-coach={coach.length} className="mt-1 text-[12px] text-fel-white-60">{STRAIN_COPY.coach}</p> : null}
    </section>
  );
}
