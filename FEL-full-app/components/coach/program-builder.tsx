'use client';
// The program builder — the coach writes a session with a shape (MIRROR-COACH P2, 2026-09-25).
//
// WHAT IT REPLACES. The Clients tab's builder was one row per session: pick an exercise, type sets / reps / load, add
// or remove. Tempo, rest and the coach note could be set by the API but not by any control, nothing could be edited
// after it was added, and a session was a flat list — no warm-up, no main lift, no cool-down, no pairing, no timer.
//
// WHAT IT DOES. Each session reads in running order, section by section (Prep → Prime → Key → Assist → Finish →
// Cool-down, lib/coach/taxonomy.ts SESSION_SECTIONS), with superset labels (A1/A2), the key set marked, and the
// builder's warnings (lib/coach/structure.ts sessionWarnings). Every exercise opens into an edit panel: section,
// key-set switch, superset letter, the dose (sets, reps, load, tempo, rest), a timer for timed work and holds, FEL's
// five effort bands with a one-line meaning each, the set-up cue pick-list (the exercise's pattern first), and the
// note. Up/down moves an exercise inside its section. Every save goes through POST /api/coach/programs/:id/exercises
// and the tree it answers with replaces the one on screen, so what you see is what was stored.
//
// The form state is lib/coach/builder.ts (pure; its test runs the round trip). This file is the layout.
//
// PULL OVER PUSH (MIRROR-COACH P2, compliance-and-roster lane, 2026-09-25). Each week (block) now carries FEL's
// weekly balance check under its label: when the working pressing sets outnumber the pulling sets — or, with a note on
// file that mentions the shoulder, when pulling is short of three for every two — a one-line suggestion says the
// counts and what would balance them (lib/coach/coverage.ts pullPushCheck). It is a suggestion, never a block on
// saving, and it counts tagged exercises only, saying so when untagged sets could change the answer.
//
// OFF DAYS (MIRROR-COACH P6, 2026-09-29). Under each training session, "Off day after this" adds FEL's off-day session
// to the week right behind it (lib/coach/offDay.ts: an easy walk, three rock-and-hold stretches and the recovery
// breath, 18 minutes; builderServer.ts add_off_day), stored as a session of kind 'recovery'. An off day reads as one
// here — its own badge and line instead of one more "Session N" — and one the athlete has not started can be taken
// back out. Its exercises are ordinary prescriptions from the coach's own catalogue, editable like any other.
//
// THE PROTOCOL GATE, FOR THIS CLIENT (MIRROR-COACH P8, 2026-09-29). Under every plyometric and depth drop, one line says
// what the client's Today does with it right now (lib/coach/protocolGate.ts, decided server-side by GET
// /api/coach/programs/:id/gates → lib/coach/protocolGateServer.ts loadProgramGates): shows it as written, shows the easier
// step on its ladder instead, or holds it back — and why. Assigning an item is the coach's override of FEL's youth rule
// for that item only; the intake, red-flag, pain and landing checks still apply, and the line says so. The client's
// health reasons are named only with their coach_view consent. Fetched again whenever the tree's items change (an add,
// a swap of catalogue row, a remove); a failed fetch just shows no lines — the builder never waits on it.
//
// FEL TEMPLATES (MIRROR-COACH P8, 2026-09-29). A BLANK program (nothing prescribed, no session done, no dated week —
// lib/coach/templates/list.ts programIsBlank) opens with "Start from a FEL template": the seven templates (3 and 4 days ×
// bodyweight and full gym for adults, two youth weeks, a camp session), each with its one-line summary, its shape, what
// it needs, the wave line (weeks 1–3 build, week 4 easier: FEL's choice, said so), and for youth and camp templates the
// 60-minute daily activity target. One press sends { action: 'clone_template' } (lib/coach/builderServer.ts); the tree
// that comes back replaces the blank weeks on screen, and `onCatalogueChange` lets the page reload the catalogue the
// clone just filled (so the add row and the pull-over-push line see the new rows and their pattern tags). The server
// refuses an adult template for a client under youth rules, and a program that is not blank, and says why.
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, KeyRound, LayoutTemplate, Leaf, Plus, Scale, Search, Timer, Trash2, TriangleAlert, X } from 'lucide-react';
// EXERCISE-LIBRARY (2026-10-25): "Use in program" straight from the shared library
import { LibraryBrowser } from '@/components/library/library-browser';
import type { LibraryCard } from '@/lib/library/server';
import { ADULT_TEMPLATE_LINE, CLONE_LINE, TEMPLATES, dailyTargetLine, programIsBlank, templateShapeLine } from '@/lib/coach/templates/list';
import { WAVE_LINE } from '@/lib/coach/templates/waves';
import { CoachGateLine } from '@/components/coach/protocol-gate-line';
import type { CoachGateView } from '@/lib/coach/protocolGate';
import { OFF_DAY_ADD_LINE, OFF_DAY_LINE, offDayWouldRewind } from '@/lib/coach/offDay';
import type { MovementPattern, SessionSection } from '@/lib/generated/prisma';
import type { ProgramTree, TreeExercise } from '@/lib/coach/loop';
import { mentionsShoulder, pullPushCheck } from '@/lib/coach/coverage';
import { doseLine, groupBySection, sessionWarnings, supersetLabels, warningText } from '@/lib/coach/structure';
import {
  EFFORT_BANDS, MAX_SETUP_CUES, SESSION_SECTIONS, effortBand, setupCue, setupCuesFor,
} from '@/lib/coach/taxonomy';
import {
  SUPERSET_LETTERS, bandMismatchLine, bodyFromDraft, builderErrorText, draftFromExercise, emptyDraft, suggestedBand, timedSuffixOf, toggleCue, withSection,
  withTimedSuffix,
  type ExerciseDraft,
} from '@/lib/coach/builder';

export interface BuilderCatalogueItem { id: string; name: string; category?: string | null; pattern?: MovementPattern | null }

export interface ProgramBuilderProps {
  tree: ProgramTree;
  completedSessionIds: readonly string[];
  catalogue: readonly BuilderCatalogueItem[];
  /** Called with the tree the route answered with after every successful save. */
  onTree: (tree: ProgramTree) => void;
  /** Where saves go. Default: the real builder route. The dev harness points it at its in-memory twin. */
  endpoint?: string;
  /**
   * Notes on file for this client beyond the tree's own coach notes — the client's notes on logged exercises in this
   * program (the Clients tab passes them from the inbox). Read for one thing only: whether any mentions the shoulder,
   * which tilts the pull-over-push suggestion. Never shown, never quoted.
   */
  notes?: readonly (string | null | undefined)[];
  /**
   * MIRROR-COACH P8: where the protocol gate's lines come from. Default: the real route for this program; null = none
   * (a harness with no route). `initialGates` seeds them (a test, or a harness that has them already).
   */
  gatesEndpoint?: string | null;
  initialGates?: Readonly<Record<string, CoachGateView>>;
  /** MIRROR-COACH P8: called after a FEL template was cloned into this program (the clone added rows to the catalogue). */
  onCatalogueChange?: () => void;
}

/** What the gates depend on in a tree: which catalogue row sits in which slot. A change re-asks the server. */
export const gateSignature = (tree: ProgramTree): string =>
  tree.blocks.flatMap((b) => b.sessions.flatMap((s) => s.exercises.map((e) => `${e.id}:${e.exerciseId}`))).join('|');

const input = 'rounded-lg bg-fel-wash-5 border border-fel-wire-10 px-2 py-1 text-white text-xs';

export function ProgramBuilder({ tree, completedSessionIds, catalogue, onTree, endpoint, notes, gatesEndpoint, initialGates, onCatalogueChange }: ProgramBuilderProps) {
  const [open, setOpen] = useState<string | null>(null);
  const [templateId, setTemplateId] = useState<string>(TEMPLATES[0].id);
  const [gates, setGates] = useState<Readonly<Record<string, CoachGateView>>>(initialGates ?? {});
  const gatesUrl = gatesEndpoint === undefined ? `/api/coach/programs/${tree.id}/gates` : gatesEndpoint;
  const signature = gateSignature(tree);
  useEffect(() => {
    if (!gatesUrl) return;
    let live = true;
    fetch(gatesUrl).then((r) => (r.ok ? r.json() : null)).then((j) => { if (live && j?.gates && typeof j.gates === 'object') setGates(j.gates); }).catch(() => { /* no lines, never a block */ });
    return () => { live = false; };
  }, [gatesUrl, signature]);
  const [drafts, setDrafts] = useState<Record<string, ExerciseDraft>>({});
  const [adding, setAdding] = useState<Record<string, { exerciseId: string; section: SessionSection }>>({});
  const [busy, setBusy] = useState(false);
  // EXERCISE-LIBRARY: the session (and section) a library pick lands in
  const [libraryFor, setLibraryFor] = useState<{ sessionId: string; section: SessionSection } | null>(null);

  const call = async (body: Record<string, unknown>): Promise<boolean> => {
    setBusy(true);
    try {
      const r = await fetch(endpoint ?? `/api/coach/programs/${tree.id}/exercises`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { toast.error(builderErrorText(j.error)); return false; }
      onTree(j.tree);
      return true;
    } catch {
      toast.error(builderErrorText(null));
      return false;
    } finally { setBusy(false); }
  };

  /** A library pick: copy it into the catalogue (or find the copy), then add it to the session like any catalogue row. */
  const pickFromLibrary = async (entry: LibraryCard) => {
    if (!libraryFor) return;
    const r = await fetch('/api/coach/programs/exercises/from-library', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ libraryId: entry.id }) });
    const j = await r.json().catch(() => ({}));
    const id = (j?.item as { id?: string } | undefined)?.id;
    if (!r.ok || !id) { toast.error('Could not add that from the library. Try again.'); return; }
    onCatalogueChange?.();
    if (await call({ action: 'add', sessionId: libraryFor.sessionId, ...bodyFromDraft(emptyDraft(id, libraryFor.section, entry.pattern as MovementPattern)) })) {
      toast.success(`${entry.name} added${j.already ? '' : ' (and to your catalogue)'}`);
      setLibraryFor(null);
    }
  };

  const edit = (e: TreeExercise) => {
    if (open === e.id) { setOpen(null); return; }
    setDrafts((d) => ({ ...d, [e.id]: draftFromExercise(e) }));
    setOpen(e.id);
  };
  const save = async (e: TreeExercise) => {
    const d = drafts[e.id]; if (!d) return;
    if (await call({ action: 'update', sessionExerciseId: e.id, ...bodyFromDraft(d) })) { setOpen(null); toast.success('Saved'); }
  };
  const patternOf = (exerciseId: string) => catalogue.find((c) => c.id === exerciseId)?.pattern ?? null;
  // a shoulder note anywhere on this program — the coach's own notes on its exercises, or the client's log notes
  const shoulderNote = mentionsShoulder([...(notes ?? []), ...tree.blocks.flatMap((b) => b.sessions.flatMap((s) => s.exercises.map((e) => e.coachNote)))]);

  // MIRROR-COACH P8: start from a FEL template, only while the program is blank (the server checks again)
  const blank = programIsBlank(tree.blocks, completedSessionIds.length);
  const picked = TEMPLATES.find((t) => t.id === templateId) ?? TEMPLATES[0];
  const cloneTemplate = async () => {
    if (await call({ action: 'clone_template', templateId: picked.id })) {
      toast.success(`${picked.name} added. Its exercises are in My catalogue now.`);
      onCatalogueChange?.();
    }
  };
  const templatePicker = blank && (
    <div className="space-y-1.5 rounded-lg border border-fel-cyan/20 bg-fel-cyan/[0.04] p-3" data-testid="template-picker">
      <div className="flex items-center gap-1.5 text-xs font-medium text-white"><LayoutTemplate className="h-3.5 w-3.5 text-fel-cyan/80" aria-hidden="true" /> Start from a FEL template</div>
      <select aria-label="FEL template" value={picked.id} onChange={(ev) => setTemplateId(ev.target.value)} className={`w-full ${input}`}>
        <optgroup label="Adults">
          {TEMPLATES.filter((t) => t.audience === 'adult').map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </optgroup>
        <optgroup label="Youth and camp">
          {TEMPLATES.filter((t) => t.audience === 'youth').map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </optgroup>
      </select>
      <div className="text-[12px] text-fel-white-70" data-template-summary>{picked.summary}</div>
      <div className="text-[12px] text-fel-white-50" data-template-shape>{templateShapeLine(picked)} · Needs: {picked.equipmentLine}</div>
      {picked.kind === 'program' && <div className="text-[12px] text-fel-white-50" data-template-wave>{WAVE_LINE}</div>}
      {picked.audience === 'adult' && <div className="text-[12px] text-fel-white-50" data-template-adult>{ADULT_TEMPLATE_LINE}</div>}
      {picked.dailyTargetMinutes != null && <div className="text-[12px] text-fel-white-50" data-template-target>{dailyTargetLine(picked.dailyTargetMinutes)}</div>}
      <div className="text-[12px] text-fel-dim">{CLONE_LINE}</div>
      <button disabled={busy} onClick={() => void cloneTemplate()} className="rounded-lg border border-fel-cyan/40 px-2.5 py-1 text-xs text-fel-cyan disabled:opacity-30" data-clone-template>
        Use this template
      </button>
    </div>
  );

  if (tree.blocks.length === 0) return <div className="space-y-3">{templatePicker}<div className="text-sm text-fel-white-50">This program has no weeks yet.</div></div>;

  return (
    <div className="space-y-3" data-testid="program-builder">
      {libraryFor && (
        <div className="fixed inset-0 z-[55] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Find in the library">
          <div className="absolute inset-0 bg-fel-backdrop-70" onClick={() => setLibraryFor(null)} />
          <div className="relative max-h-[90vh] w-full overflow-y-auto rounded-t-2xl border border-fel-wire-10 bg-[#0b0b0f] p-4 sm:max-w-xl sm:rounded-2xl">
            <button onClick={() => setLibraryFor(null)} aria-label="Close" className="absolute right-3 top-3 text-fel-dim hover:text-white"><X className="h-5 w-5" /></button>
            <LibraryBrowser canAdd onUse={pickFromLibrary} title={<div className="pr-8 text-sm text-white">Find in the library</div>} />
          </div>
        </div>
      )}
      {templatePicker}
      {tree.blocks.map((b) => {
        const balance = pullPushCheck(
          b.sessions.flatMap((s) => s.exercises.map((e) => ({ pattern: patternOf(e.exerciseId), section: e.section, sets: e.sets }))),
          { shoulderNote, label: b.label },
        );
        return (
        <div key={b.id} className="space-y-2">
          <div className="text-sm text-fel-white-70 font-medium">{b.label}</div>
          {balance && (
            <div className="flex items-start gap-1.5 rounded-md border border-fel-cyan/15 bg-fel-cyan/[0.04] px-2 py-1.5 text-[12px] text-fel-white-70" data-testid="pull-push" data-sure={balance.sure ? '1' : '0'}>
              <Scale className="mt-0.5 h-3 w-3 shrink-0 text-fel-cyan/70" aria-hidden="true" /> <span>{balance.text}</span>
            </div>
          )}
          {b.sessions.map((s) => {
            const done = completedSessionIds.includes(s.id);
            const labels = supersetLabels(s.exercises);
            const warnings = sessionWarnings(s.exercises);
            const add = adding[s.id] ?? { exerciseId: catalogue[0]?.id ?? '', section: 'key' as SessionSection };
            return (
              <div key={s.id} className={`rounded-lg bg-white/[0.03] border p-3 space-y-2 ${s.kind === 'recovery' ? 'border-dashed border-[#7BD389]/30' : 'border-fel-wire-6'}`} data-session={s.id} data-kind={s.kind ?? 'training'}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 text-xs text-white">
                    {s.kind === 'recovery' && <span className="mr-1.5 inline-flex items-center gap-0.5 rounded bg-[#7BD389]/15 px-1 text-[12px] font-semibold text-[#7BD389]" data-off-day-badge><Leaf className="h-2.5 w-2.5" aria-hidden="true" />OFF DAY</span>}
                    {s.label} {done && <span className="text-[#7BD389]">· done</span>}
                    {s.kind === 'recovery' && <div className="mt-0.5 text-[12px] text-fel-dim">{OFF_DAY_LINE}</div>}
                  </div>
                  {s.kind === 'recovery' && !done && (
                    <button disabled={busy} onClick={() => void call({ action: 'remove_off_day', sessionId: s.id })} className="shrink-0 text-fel-quiet hover:text-fel-crimson disabled:opacity-30" aria-label="Remove this off day" data-remove-off-day>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {warnings.map((w) => (
                  <div key={`${w.kind}-${'group' in w ? w.group : ''}`} className="flex items-center gap-1.5 text-[12px] text-fel-gold/85">
                    <TriangleAlert className="h-3 w-3 shrink-0" aria-hidden="true" /> {warningText(w)}
                  </div>
                ))}
                {s.exercises.length === 0 && <div className="text-xs text-fel-dim">Nothing prescribed yet.</div>}
                {groupBySection(s.exercises).map((g) => (
                  <div key={g.section} className="space-y-1" data-section={g.section}>
                    <div className="text-[12px] uppercase tracking-wider text-fel-dim">{g.label}</div>
                    {g.items.map((e, i) => (
                      <div key={e.id} className="rounded-md border border-fel-wire-6 bg-black/20">
                        {/* PLATFORM PHASE 5 (2026-10-27): the name has the whole row and the four controls sit on their own line
                            under it — beside four 44 px tap targets (COA-06's floor) a long name wrapped into a narrow column */}
                        <div className="flex flex-col gap-1 px-2 py-1.5 text-xs text-fel-white-80" data-builder-row>
                          <button onClick={() => edit(e)} className="min-w-0 text-left" aria-expanded={open === e.id}>
                            {labels[e.id] && <span className="mr-1.5 rounded bg-fel-cyan/15 px-1 text-[12px] font-semibold text-fel-cyan">{labels[e.id]}</span>}
                            {e.isKeySet && <span className="mr-1.5 inline-flex items-center gap-0.5 rounded bg-fel-gold/15 px-1 text-[12px] font-semibold text-fel-gold"><KeyRound className="h-2.5 w-2.5" aria-hidden="true" />KEY</span>}
                            <span className="text-white">{e.name}</span>
                            <span className="text-fel-white-50"> — {doseLine(e)}</span>
                            {e.setupCues.length > 0 && <span className="text-fel-quiet"> · {e.setupCues.length} cue{e.setupCues.length > 1 ? 's' : ''}</span>}
                          </button>
                          <span className="flex items-center justify-end gap-1" data-builder-row-controls>
                            <button disabled={busy || i === 0} onClick={() => void call({ action: 'move', sessionExerciseId: e.id, direction: 'up' })} className="text-fel-quiet hover:text-white disabled:opacity-20" aria-label={`Move ${e.name} up`}><ArrowUp className="h-3.5 w-3.5" /></button>
                            <button disabled={busy || i === g.items.length - 1} onClick={() => void call({ action: 'move', sessionExerciseId: e.id, direction: 'down' })} className="text-fel-quiet hover:text-white disabled:opacity-20" aria-label={`Move ${e.name} down`}><ArrowDown className="h-3.5 w-3.5" /></button>
                            <button onClick={() => edit(e)} className="text-fel-quiet hover:text-white" aria-label={`Edit ${e.name}`}>{open === e.id ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}</button>
                            <button disabled={busy} onClick={() => void call({ action: 'remove', sessionExerciseId: e.id })} className="text-fel-quiet hover:text-fel-crimson" aria-label={`Remove ${e.name}`}><Trash2 className="h-3.5 w-3.5" /></button>
                          </span>
                        </div>
                        {/* MIRROR-COACH P8: what the protocol gate does with this item on the client's Today, and why */}
                        {gates[e.id] && <CoachGateLine gate={gates[e.id]} />}
                        {open === e.id && drafts[e.id] && (
                          <ExerciseEditor
                            draft={drafts[e.id]}
                            pattern={patternOf(e.exerciseId)}
                            busy={busy}
                            onChange={(d) => setDrafts((x) => ({ ...x, [e.id]: d }))}
                            onSave={() => void save(e)}
                            onCancel={() => setOpen(null)}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                ))}
                <div className="flex gap-1.5 items-center text-xs pt-1">
                  <select aria-label="Exercise to add" value={add.exerciseId} onChange={(ev) => setAdding((x) => ({ ...x, [s.id]: { ...add, exerciseId: ev.target.value } }))} className={`min-w-0 flex-1 ${input}`}>
                    {catalogue.length === 0 && <option value="">Your catalogue is empty</option>}
                    {catalogue.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <select aria-label="Section to add into" value={add.section} onChange={(ev) => setAdding((x) => ({ ...x, [s.id]: { ...add, section: ev.target.value as SessionSection } }))} className={`shrink-0 ${input}`}>
                    {SESSION_SECTIONS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                  </select>
                  <button
                    disabled={busy || !add.exerciseId}
                    onClick={() => void call({ action: 'add', sessionId: s.id, ...bodyFromDraft(emptyDraft(add.exerciseId, add.section, patternOf(add.exerciseId))) })}
                    className="shrink-0 rounded-lg border border-fel-cyan/40 text-fel-cyan px-2 py-1 disabled:opacity-30"
                    aria-label="Add exercise"
                  ><Plus className="h-3.5 w-3.5" /></button>
                  <button
                    disabled={busy}
                    onClick={() => setLibraryFor({ sessionId: s.id, section: add.section })}
                    className="shrink-0 rounded-lg border border-fel-wire-15 text-fel-white-70 px-2 py-1 disabled:opacity-30"
                    aria-label="Find in the library" title="Find in the library" data-library-pick
                  ><Search className="h-3.5 w-3.5" /></button>
                </div>
                {/* MIRROR-COACH P6 FIX (2026-09-29): not where the off day would land ahead of a session the athlete
                   already did (Today would go back to it; the server refuses it too — offDayWouldRewind) */}
                {s.kind !== 'recovery' && !offDayWouldRewind(tree.blocks, b.id, s.id, completedSessionIds) && (
                  <button disabled={busy} onClick={() => void call({ action: 'add_off_day', blockId: b.id, afterSessionId: s.id })} title={OFF_DAY_ADD_LINE}
                    className="inline-flex items-center gap-1 text-[12px] text-[#7BD389]/80 hover:text-[#7BD389] disabled:opacity-30" data-add-off-day>
                    <Leaf className="h-3 w-3" aria-hidden="true" /> Off day after this
                  </button>
                )}
              </div>
            );
          })}
        </div>
        );
      })}
    </div>
  );
}

interface EditorProps {
  draft: ExerciseDraft;
  pattern: MovementPattern | null;
  busy: boolean;
  onChange: (d: ExerciseDraft) => void;
  onSave: () => void;
  onCancel: () => void;
}

/** The edit panel for one prescribed exercise. */
export function ExerciseEditor({ draft: d, pattern, busy, onChange, onSave, onCancel }: EditorProps) {
  const set = (patch: Partial<ExerciseDraft>) => onChange({ ...d, ...patch });
  const section = SESSION_SECTIONS.find((s) => s.id === d.section);
  const band = effortBand(d.effortBand);
  const suggestion = suggestedBand(d);
  // MIRROR-COACH P2 review (2026-09-26): a load RPE that reads as another band than the one picked (Today shows the band)
  const mismatch = bandMismatchLine(d);
  const label = 'text-[12px] uppercase tracking-wider text-fel-dim';
  return (
    <div className="space-y-3 border-t border-fel-wire-6 px-2 py-2.5 text-xs" data-testid="exercise-editor">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className="space-y-1">
          <span className={label}>Section</span>
          <select value={d.section} onChange={(e) => onChange(withSection(d, e.target.value as SessionSection))} className={`w-full ${input}`}>
            {SESSION_SECTIONS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          {section && <span className="block text-[12px] text-fel-dim">{section.meaning}</span>}
        </label>
        <label className="space-y-1">
          <span className={label}>Superset</span>
          <select value={d.supersetGroup} onChange={(e) => set({ supersetGroup: e.target.value })} className={`w-full ${input}`}>
            <option value="">On its own</option>
            {SUPERSET_LETTERS.map((l) => <option key={l} value={l}>Superset {l}</option>)}
          </select>
          <span className="block text-[12px] text-fel-dim">Same letter = done back to back, set for set.</span>
        </label>
        <label className={`flex items-start gap-2 pt-4 ${d.section === 'key' ? '' : 'opacity-40'}`}>
          <input type="checkbox" checked={d.isKeySet} disabled={d.section !== 'key'} onChange={(e) => set({ isKeySet: e.target.checked })} className="mt-0.5" />
          <span><span className="text-white">Key set</span><span className="block text-[12px] text-fel-dim">The one set this session is built around. {d.section === 'key' ? '' : 'Only in the Key section.'}</span></span>
        </label>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1"><span className={label}>Sets</span><input value={d.sets} onChange={(e) => set({ sets: e.target.value })} inputMode="numeric" className={`w-12 ${input}`} /></label>
        {!d.timed && <label className="space-y-1"><span className={label}>Reps</span><input value={d.reps} onChange={(e) => set({ reps: e.target.value })} className={`w-20 ${input}`} /></label>}
        <label className="space-y-1"><span className={label}>Load</span><input value={d.load} onChange={(e) => set({ load: e.target.value })} className={`w-20 ${input}`} /></label>
        <label className="space-y-1"><span className={label}>Tempo</span><input value={d.tempo} onChange={(e) => set({ tempo: e.target.value })} className={`w-20 ${input}`} /></label>
        <label className="space-y-1"><span className={label}>Rest s</span><input value={d.restSeconds} onChange={(e) => set({ restSeconds: e.target.value })} inputMode="numeric" className={`w-14 ${input}`} /></label>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <label className="flex items-center gap-1.5 pb-1">
          <input type="checkbox" checked={d.timed} onChange={(e) => set({ timed: e.target.checked })} />
          <Timer className="h-3.5 w-3.5 text-fel-white-50" aria-hidden="true" /><span className="text-fel-white-80">Timed</span>
        </label>
        {d.timed && <label className="space-y-1"><span className={label}>Work s / set</span><input value={d.workSeconds} onChange={(e) => set({ workSeconds: e.target.value })} inputMode="numeric" className={`w-16 ${input}`} /></label>}
        {/* P2 review: the reps box is hidden for a timed item, so the text after the seconds ("each side") had nowhere to
            be seen or restored — and changing the timer erased it. It is edited here, and survives a new timer. */}
        {d.timed && <label className="space-y-1"><span className={label}>Each set</span><input value={timedSuffixOf(d)} onChange={(e) => onChange(withTimedSuffix(d, e.target.value))} placeholder="e.g. each side" maxLength={16} className={`w-28 ${input}`} /></label>}
        <label className="space-y-1"><span className={label}>Hold s</span><input value={d.holdSeconds} onChange={(e) => set({ holdSeconds: e.target.value })} inputMode="numeric" placeholder="none" className={`w-16 ${input}`} /></label>
        <span className="pb-1 text-[12px] text-fel-dim">A hold is the pause at the end of each rep or set.</span>
      </div>

      <fieldset className="space-y-1">
        <legend className={label}>Effort band</legend>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Effort band">
          <button type="button" role="radio" aria-checked={!d.effortBand} onClick={() => set({ effortBand: '' })} className={`rounded-lg border px-2 py-1 ${!d.effortBand ? 'border-white/40 text-white' : 'border-fel-wire-10 text-fel-white-50'}`}>Not set</button>
          {EFFORT_BANDS.map((b) => (
            <button key={b.id} type="button" role="radio" aria-checked={d.effortBand === b.id} onClick={() => set({ effortBand: b.id })} title={b.meaning}
              className={`rounded-lg border px-2 py-1 ${d.effortBand === b.id ? 'border-fel-cyan/60 bg-fel-cyan/10 text-fel-cyan' : suggestion === b.id ? 'border-fel-cyan/30 text-fel-white-80' : 'border-fel-wire-10 text-fel-white-60'}`}>
              {b.label} <span className="text-fel-quiet">RPE {b.rpe[0] === b.rpe[1] ? b.rpe[0] : `${b.rpe[0]}–${b.rpe[1]}`}</span>
            </button>
          ))}
        </div>
        <p className="text-[12px] text-fel-white-50">
          {band ? <>{band.label}: {band.meaning} {!band.youthAllowed && <span className="text-fel-gold/80">Adults only.</span>}</>
            : suggestion ? <>Your load says {d.load.trim()}, which reads as {effortBand(suggestion)?.label}. Tap it to use it.</>
            : 'How hard the set should feel, and how much brace to build.'}
        </p>
        {mismatch && <p className="text-[12px] text-fel-gold/80" role="status">{mismatch}</p>}
      </fieldset>

      <fieldset className="space-y-1">
        <legend className={label}>Set-up cues <span className="normal-case tracking-normal text-fel-quiet">({d.setupCues.length}/{MAX_SETUP_CUES})</span></legend>
        <div className="flex flex-wrap gap-1.5">
          {setupCuesFor(pattern).map((c) => {
            const on = d.setupCues.includes(c.id);
            const full = !on && d.setupCues.length >= MAX_SETUP_CUES;
            return (
              <button key={c.id} type="button" aria-pressed={on} disabled={full} onClick={() => onChange(toggleCue(d, c.id))}
                className={`rounded-lg border px-2 py-1 text-left ${on ? 'border-[#7BD389]/60 bg-[#7BD389]/10 text-[#7BD389]' : 'border-fel-wire-10 text-fel-white-60'} disabled:opacity-30`}>
                {c.text}
              </button>
            );
          })}
        </div>
        {d.setupCues.length > 0 && <p className="text-[12px] text-fel-dim">Read before the first rep: {d.setupCues.map((id) => setupCue(id)?.text).filter(Boolean).join(' ')}</p>}
      </fieldset>

      <label className="block space-y-1">
        <span className={label}>Note to your athlete</span>
        <input value={d.coachNote} onChange={(e) => set({ coachNote: e.target.value })} maxLength={300} placeholder="Optional" className={`w-full ${input}`} />
      </label>

      <div className="flex gap-2">
        <button disabled={busy} onClick={onSave} className="rounded-lg border border-fel-cyan/50 bg-fel-cyan/10 px-3 py-1 text-fel-cyan disabled:opacity-40">Save</button>
        <button onClick={onCancel} className="rounded-lg border border-fel-wire-10 px-3 py-1 text-fel-white-60">Cancel</button>
      </div>
    </div>
  );
}
