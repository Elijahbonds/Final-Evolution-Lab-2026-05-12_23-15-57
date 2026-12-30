/**
 * lib/mirror-loop/athleteBrain.ts — quality pass 6, item #62: THE ATHLETE BRAIN'S GRAPH, pure. Behind mirrorLoop.athleteBrain,
 * off by default.
 *
 * Personal records, movement findings, workout notes and coaching cues as linked points; opening a point lists every session,
 * cue and note linked to it.
 *
 * THE TWO RULES.
 *   EVERY SAVED RECORD IS ONE POINT, ONCE. A record that arrives twice (the same id) is one point.
 *   A LINK COMES ONLY FROM A SAVED RECORD. A link exists when one record's own `refs` names another record that is in the graph.
 *   Nothing is linked because two records share a day, a word or a body part; a ref to a record that is not there is dropped; a
 *   record never links to itself; a pair is linked once.
 *
 * WHAT IS BUILT: this graph, a flat 2D layout (fixed by the records, no physics, no motion) and the list view that reads it
 * (components/mirror-loop/athlete-brain.tsx). THE 3D MAP IS NOT BUILT in this pass.
 * quality pass 30 (wave 8): the 3D map is built: lib/mirror-loop/brainLayout3d.ts lays this same graph out in 3D, and
 * components/mirror-loop/athlete-brain-3d.tsx draws it, opened by a tap from the panel. It reads this graph and nothing else.
 *
 * Pure: no DOM, no network, no storage.
 */
import { cueOf, checkById, type CheckId } from '@/lib/screen/PROPOSED-thresholds';
import { AREAS, type StrainLogEntry } from './strainMap';

export type BrainKind = 'pr' | 'finding' | 'note' | 'cue' | 'session';
export const BRAIN_KINDS: readonly BrainKind[] = ['pr', 'finding', 'session', 'cue', 'note'];
export const KIND_NAME: Readonly<Record<BrainKind, string>> = { pr: 'Personal records', finding: 'Movement findings', session: 'Sessions', cue: 'Coaching cues', note: 'Notes' };

export interface BrainRecord {
  id: string;
  kind: BrainKind;
  title: string;
  /** YYYY-MM-DD, when the record has one. */
  day?: string | null;
  detail?: string | null;
  /** The ids of the saved records this one was saved against. The ONLY source of links. */
  refs?: readonly string[];
}
export interface BrainPoint extends Required<Pick<BrainRecord, 'id' | 'kind' | 'title'>> { day: string | null; detail: string | null; x: number; y: number; links: number }
export interface BrainLink { a: string; b: string }
export interface BrainGraph { points: BrainPoint[]; links: BrainLink[] }

const isKind = (v: unknown): v is BrainKind => typeof v === 'string' && (BRAIN_KINDS as readonly string[]).includes(v);

/** Where each kind sits in the flat layout (a ring per kind round the centre, in a 0..1 box). Fixed: the same records, the same map. */
const RING_RADIUS: Readonly<Record<BrainKind, number>> = { pr: 0.12, finding: 0.24, session: 0.36, cue: 0.3, note: 0.44 };
const RING_TURN: Readonly<Record<BrainKind, number>> = { pr: 0, finding: 0.5, session: 0.25, cue: 0.9, note: 0.6 };

export function buildBrain(records: readonly unknown[]): BrainGraph {
  const seen = new Map<string, BrainRecord>();
  for (const raw of records) {
    const r = raw as Partial<BrainRecord> | null;
    if (!r || typeof r.id !== 'string' || !r.id || !isKind(r.kind) || typeof r.title !== 'string' || !r.title.trim()) continue;
    if (!seen.has(r.id)) seen.set(r.id, r as BrainRecord);          // every record once
  }
  const links: BrainLink[] = [];
  const have = new Set<string>();
  for (const r of seen.values()) {
    for (const ref of Array.isArray(r.refs) ? r.refs : []) {
      if (typeof ref !== 'string' || ref === r.id || !seen.has(ref)) continue;    // only to a record that is here, never to itself
      const [a, b] = r.id < ref ? [r.id, ref] : [ref, r.id];
      const key = `${a}\u0000${b}`;
      if (have.has(key)) continue;                                                // a pair once
      have.add(key);
      links.push({ a, b });
    }
  }
  const count = new Map<string, number>();
  for (const l of links) { count.set(l.a, (count.get(l.a) ?? 0) + 1); count.set(l.b, (count.get(l.b) ?? 0) + 1); }
  const byKind = new Map<BrainKind, BrainRecord[]>();
  for (const r of seen.values()) byKind.set(r.kind, [...(byKind.get(r.kind) ?? []), r]);
  const points: BrainPoint[] = [];
  for (const kind of BRAIN_KINDS) {
    const list = (byKind.get(kind) ?? []).sort((x, y) => (y.day ?? '').localeCompare(x.day ?? '') || x.id.localeCompare(y.id));
    list.forEach((r, i) => {
      const angle = (RING_TURN[kind] + i / Math.max(1, list.length)) * Math.PI * 2;
      points.push({
        id: r.id, kind, title: r.title.trim(), day: r.day ?? null, detail: r.detail ?? null, links: count.get(r.id) ?? 0,
        x: Math.round((0.5 + RING_RADIUS[kind] * Math.cos(angle)) * 1000) / 1000, y: Math.round((0.5 + RING_RADIUS[kind] * Math.sin(angle)) * 1000) / 1000,
      });
    });
  }
  return { points, links };
}

export interface BrainPanel { point: BrainPoint; groups: { kind: BrainKind; name: string; points: BrainPoint[] }[]; total: number }

/** The side panel for a point: every record linked to it, grouped by kind (sessions, cues and notes among them). Null for an unknown id. */
export function panelFor(graph: BrainGraph, id: string): BrainPanel | null {
  const point = graph.points.find((p) => p.id === id);
  if (!point) return null;
  const ids = new Set(graph.links.filter((l) => l.a === id || l.b === id).map((l) => (l.a === id ? l.b : l.a)));
  const linked = graph.points.filter((p) => ids.has(p.id));
  const groups = BRAIN_KINDS.map((kind) => ({ kind, name: KIND_NAME[kind], points: linked.filter((p) => p.kind === kind) })).filter((g) => g.points.length > 0);
  return { point, groups, total: linked.length };
}

export const BRAIN_COPY = {
  title: 'Athlete Brain',
  sub: 'Your records, findings, notes and cues, and what each one is linked to.',
  empty: 'Nothing saved on this device yet. Log a workout or run a check and it shows up here.',
  noLinks: 'Nothing is linked to this yet.',
  close: 'Close',
  onDevice: 'Built from what is saved on this device. Nothing is sent.',
  map: 'Map of your records',
  // quality pass 30 (wave 8): the 3D view
  see3d: 'See it in 3D',
  seeFlat: 'Back to the flat map',
  map3d: '3D map of your records. Drag sideways to turn it. Tap a point to open it. Every point is also in the list below.',
  hint3d: 'Drag sideways to turn it. Tap a point to open it.',
  no3d: '3D is not available on this device, so this is the flat map.',
} as const;

// ── records from what the device already holds ──

export interface DeviceSources {
  /** The device's workout log (lib/mirror-loop/strainMap.ts). */
  workouts?: readonly StrainLogEntry[];
  /** The phone's kept Mirror sets (lib/mirror/deviceProgress.ts), per movement. */
  mirror?: Readonly<Record<string, readonly { at: number; value: number }[] | null | undefined>>;
  /** The adult's kept Quick Screen result in this tab (lib/screen/store.ts readResult), if any. */
  screen?: { checks: readonly { id: string; band: string | null }[]; jumpBestIn?: number | null } | null;
  dayOf: (at: number) => string;
  today: string;
}

const MIRROR_NAME: Readonly<Record<string, string>> = { squat: 'squat', lunge: 'lunge', hinge: 'hip hinge', pushup: 'push-up', pressRow: 'press and row' };

/** Every saved record as a brain record, each with the refs it was saved against. Nothing is added that is not in a source. */
export function recordsFromDevice(src: DeviceSources): BrainRecord[] {
  const out: BrainRecord[] = [];
  for (const w of src.workouts ?? []) {
    const sid = `workout:${w.id}`;
    out.push({ id: sid, kind: 'session', title: `${AREAS[w.area]?.label ?? 'Workout'}, ${w.minutes} min`, day: w.day });
    if (w.note) out.push({ id: `note:${w.id}`, kind: 'note', title: w.note, day: w.day, refs: [sid] });
  }
  for (const [movement, entries] of Object.entries(src.mirror ?? {})) {
    for (const e of entries ?? []) {
      if (!e || !Number.isFinite(e.at)) continue;
      out.push({ id: `mirror:${movement}:${e.at}`, kind: 'session', title: `Mirror set: ${MIRROR_NAME[movement] ?? movement}`, day: src.dayOf(e.at) });
    }
  }
  if (src.screen) {
    const sid = 'screen:latest';
    out.push({ id: sid, kind: 'session', title: 'Postural assessment', day: src.today });
    for (const c of src.screen.checks) {
      if (c.band !== 'yellow' && c.band !== 'red') continue;
      let name: string, cue: string;
      try { name = checkById(c.id as CheckId).name; cue = cueOf(c.id as CheckId); } catch { continue; }
      out.push({ id: `finding:${c.id}`, kind: 'finding', title: name, day: src.today, refs: [sid] });
      if (cue) out.push({ id: `cue:${c.id}`, kind: 'cue', title: cue, day: src.today, refs: [`finding:${c.id}`] });
    }
    if (typeof src.screen.jumpBestIn === 'number' && src.screen.jumpBestIn > 0) {
      out.push({ id: 'pr:jump', kind: 'pr', title: `Best jump: ${src.screen.jumpBestIn} in`, day: src.today, refs: [sid] });
    }
  }
  return out;
}
