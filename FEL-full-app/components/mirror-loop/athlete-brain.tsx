'use client';

// quality pass 6, item #62: the Athlete Brain on Train, as a LIST AND A FLAT MAP. Behind mirrorLoop.athleteBrain (0 = nothing
// drawn or read). quality pass 30 (wave 8): the 3D map is built in its own file (./athlete-brain-3d.tsx), opened by a tap; the
// flat map below is what shows first and what a device without 3D keeps. This is the graph (lib/mirror-loop/athleteBrain.ts: every saved record one point, links
// only from saved records) with an accessible way to read it.
//
// Touch and keyboard: every point is a real button in the list (44 px), and the flat map's dots are the same buttons drawn in
// place. Nothing moves: there is no animation here at all, so reduced motion has nothing to turn off. Tapping a point opens a panel
// with every session, cue and note linked to it. It reads what this device already keeps (the workout log, the Mirror sets and, for
// an adult, the Quick Screen result held in this tab) and sends nothing.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { ptDay } from '@/lib/wallet/dailyKey';
import { PROGRESS_MOVEMENTS } from '@/lib/mirror/progressReading';
import { readDeviceEntries } from '@/lib/mirror/deviceProgress';
import { readResult, tabStorage } from '@/lib/screen/store';
import { brainRecordsOn, personalRecords } from '@/lib/mirror-loop/brainPrs';
import { BRAIN_COPY, BRAIN_KINDS, KIND_NAME, buildBrain, panelFor, recordsFromDevice, type BrainGraph, type BrainKind, type BrainRecord } from '@/lib/mirror-loop/athleteBrain';
import { readStrainState } from '@/lib/mirror-loop/strainMap';
import { COLOR } from '@/lib/design/tokens';
import { athleteBrainOn } from '@/lib/mirror-loop/switches';

// quality pass 30 (wave 8), item #62: the 3D view, its own lazy chunk. It is fetched only after the athlete taps "See it in 3D";
// Babylon is loaded inside it, so this file and the Train page's first load carry neither.
const AthleteBrain3D = dynamic(() => import('./athlete-brain-3d'), { ssr: false, loading: () => null });

const KIND_COLOUR: Readonly<Record<BrainKind, string>> = { pr: COLOR.gold, finding: COLOR.ember, session: COLOR.cyan, cue: COLOR.emerald, note: COLOR.violetText };

/** The brain's markup from a graph (the tests render this). */
export function BrainView({ graph, picked, onPick, map = null }: {
  graph: BrainGraph; picked: string | null; onPick: (id: string | null) => void;
  /** quality pass 30: drawn in place of the flat map when given (the 3D view). The panel and the list are the same either way. */
  map?: ReactNode;
}) {
  const panel = picked ? panelFor(graph, picked) : null;
  const at = new Map(graph.points.map((p) => [p.id, p]));
  if (!graph.points.length) return <p className="mt-2 text-[14px] text-fel-white-65" data-brain-empty>{BRAIN_COPY.empty}</p>;
  return (
    <>
      {map ? <div className="relative mt-3 aspect-square w-full max-w-[360px]" data-brain-map-3d>{map}</div> : (
      <div className="relative mt-3 aspect-square w-full max-w-[360px]" data-brain-map role="group" aria-label={BRAIN_COPY.map}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
          {graph.links.map((l) => {
            const a = at.get(l.a), b = at.get(l.b);
            return a && b ? <line key={`${l.a}|${l.b}`} data-brain-link x1={a.x * 100} y1={a.y * 100} x2={b.x * 100} y2={b.y * 100} stroke={picked && (l.a === picked || l.b === picked) ? 'white' : 'rgba(255,255,255,0.25)'} strokeWidth={0.5} /> : null;
          })}
        </svg>
        {graph.points.map((p) => (
          <button key={p.id} type="button" data-brain-dot={p.id} aria-label={`${KIND_NAME[p.kind]}: ${p.title}`} aria-pressed={picked === p.id} onClick={() => onPick(picked === p.id ? null : p.id)}
            className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>
            <span aria-hidden className="block rounded-full" style={{ width: picked === p.id ? 18 : 12, height: picked === p.id ? 18 : 12, background: KIND_COLOUR[p.kind], outline: picked === p.id ? '2px solid white' : 'none' }} />
          </button>
        ))}
      </div>
      )}
      {panel && (
        <aside data-brain-panel={panel.point.id} className="mt-3 rounded-xl border border-fel-wire-20 px-3 py-3" role="region" aria-label={panel.point.title}>
          <p className="text-[12px] font-bold uppercase tracking-wider" style={{ color: KIND_COLOUR[panel.point.kind] }}>{KIND_NAME[panel.point.kind]}</p>
          <p className="text-[16px] font-bold leading-snug">{panel.point.title}</p>
          {panel.point.day ? <p className="text-[14px] text-fel-white-65">{panel.point.day}</p> : null}
          {panel.groups.length ? panel.groups.map((g) => (
            <div key={g.kind} data-panel-group={g.kind} className="mt-2">
              <p className="text-[14px] font-bold text-fel-white-80">{g.name}</p>
              <ul className="space-y-1">
                {g.points.map((q) => <li key={q.id}><button type="button" data-panel-link={q.id} onClick={() => onPick(q.id)} className="min-h-11 w-full rounded-md border border-fel-wire-10 px-2 text-left text-[14px]">{q.title}{q.day ? <span className="text-fel-white-60"> · {q.day}</span> : null}</button></li>)}
              </ul>
            </div>
          )) : <p className="mt-2 text-[14px] text-fel-white-65">{BRAIN_COPY.noLinks}</p>}
          <button type="button" onClick={() => onPick(null)} className="mt-3 inline-flex min-h-11 items-center rounded-md border border-fel-wire-20 px-4 text-[14px] font-bold">{BRAIN_COPY.close}</button>
        </aside>
      )}
      {BRAIN_KINDS.map((kind) => {
        const list = graph.points.filter((p) => p.kind === kind);
        return list.length ? (
          <div key={kind} className="mt-3" data-brain-list={kind}>
            <h3 className="text-[14px] font-bold" style={{ color: KIND_COLOUR[kind] }}>{KIND_NAME[kind]}</h3>
            <ul className="mt-1 space-y-1">
              {list.map((p) => (
                <li key={p.id}><button type="button" data-brain-point={p.id} aria-pressed={picked === p.id} onClick={() => onPick(picked === p.id ? null : p.id)}
                  className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-md border px-2 text-left text-[14px] ${picked === p.id ? 'border-white' : 'border-fel-wire-10'}`}>
                  <span>{p.title}</span><span className="shrink-0 text-fel-white-60">{p.links} linked</span>
                </button></li>
              ))}
            </ul>
          </div>
        ) : null;
      })}
    </>
  );
}

export function AthleteBrainPanel({ records, now = () => new Date() }: { /** Tests hand the records in; the page reads the device. */ records?: readonly BrainRecord[]; now?: () => Date }) {
  const on = athleteBrainOn();
  const [recs, setRecs] = useState<readonly BrainRecord[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  // quality pass 30: the 3D view is asked for by a tap, never opened by itself; a device that cannot draw it gets the flat map back
  const [want3d, setWant3d] = useState(false);
  const [failed3d, setFailed3d] = useState(false);
  useEffect(() => {
    if (!on) return;
    if (records) { setRecs(records); return; }
    const mirror: Record<string, { at: number; value: number }[] | null> = {};
    for (const m of PROGRESS_MOVEMENTS) mirror[m] = readDeviceEntries(m);
    const kept = readResult(tabStorage());
    const src = { workouts: readStrainState().entries, mirror, screen: kept ? kept.summary : null, dayOf: (at: number) => ptDay(new Date(at)), today: ptDay(now()) };
    // quality wave 15 (athleteBrain.records, 0): the bests the same two stores hold, each linked to the record that set it
    setRecs(brainRecordsOn() ? [...recordsFromDevice(src), ...personalRecords(src)] : recordsFromDevice(src));
    // read once when it is turned on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, records]);
  const graph = useMemo(() => buildBrain(recs ?? []), [recs]);
  if (!on || !recs) return null;
  return (
    <section data-testid="athlete-brain" className="mb-6 rounded-2xl border border-fel-wire-10 bg-white/[0.03] px-4 py-4 text-white">
      <h2 className="text-[16px] font-bold">{BRAIN_COPY.title}</h2>
      <p className="mt-1 text-[14px] text-fel-white-70">{BRAIN_COPY.sub}</p>
      {graph.points.length ? (
        <div className="mt-2" data-brain-view={want3d && !failed3d ? '3d' : 'flat'}>
          {failed3d ? <p data-brain-no-3d className="text-[14px] text-fel-white-70">{BRAIN_COPY.no3d}</p> : (
            <button type="button" data-brain-toggle aria-pressed={want3d} onClick={() => setWant3d((v) => !v)}
              className="inline-flex min-h-11 items-center rounded-md border border-fel-wire-20 px-4 text-[14px] font-bold">{want3d ? BRAIN_COPY.seeFlat : BRAIN_COPY.see3d}</button>
          )}
          {want3d && !failed3d ? <p className="mt-1 text-[14px] text-fel-white-70">{BRAIN_COPY.hint3d}</p> : null}
        </div>
      ) : null}
      <BrainView graph={graph} picked={picked} onPick={setPicked}
        map={want3d && !failed3d ? <AthleteBrain3D graph={graph} picked={picked} onPick={setPicked} onFailed={() => setFailed3d(true)} label={BRAIN_COPY.map3d} /> : null} />
      <p className="mt-3 text-[12px] text-fel-white-60">{BRAIN_COPY.onDevice}</p>
    </section>
  );
}
