'use client';
// My catalogue — the coach's prescribable exercise library, on the /coach Exercises tab (MIRROR-COACH P2, 2026-09-25).
//
// WHY IT EXISTS. The builder on the Clients tab prescribes only from this catalogue (ProgramExercise), and until this
// phase no page the app serves could add a row to it: the only form that could was ExerciseLibrary, mounted only in
// TrainingCoachDashboard, which no route renders (P1 baseline, lib/coach/loop-baseline.test.ts BASELINE 1). So a
// certified coach opened the builder to an empty dropdown, and the Mirror's screen prescriptions matched nothing. This
// is that form, mounted, with what the old one never had: edit, the three P2 tags (pattern, brace mode, skill layer
// from the owner's Playbook), set-up cues from FEL's pick-list, easier/harder links, and a way in from the knowledge
// base ("Add to my catalogue" on any KB exercise, one tab over). The rules are in lib/coach/catalogue.ts; this file
// only draws them.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { readToast } from '@/components/ui/fel/toast';
import { BookOpen, Loader2, Pencil, Play, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import {
  BRACE_INFO, BRACE_MODES, CATALOGUE_CATEGORIES, CATALOGUE_ERROR_COPY, CATALOGUE_LIMITS, PATTERN_INFO, PATTERNS,
  type CommonFault,
} from '@/lib/coach/catalogue';
import { SKILL_LAYERS, setupCuesFor, skillLayer } from '@/lib/coach/taxonomy';
import type { BraceMode, MovementPattern } from '@/lib/generated/prisma';

export interface CatalogueItem {
  id: string; name: string; category: string; demoVideoUrl: string | null; primaryCues: string[];
  commonFaults: CommonFault[] | null; equipment: string[]; defaultTempo: string;
  pattern: MovementPattern | null; braceMode: BraceMode | null; skillLayer: string | null;
  progressionOfId: string | null; regressionOfId: string | null;
}

interface Draft {
  name: string; category: string; pattern: string; braceMode: string; skillLayer: string;
  cues: string[]; faults: CommonFault[]; demoVideoUrl: string; equipment: string; defaultTempo: string;
  regressionOfId: string; progressionOfId: string;
}

const EMPTY: Draft = {
  name: '', category: 'general', pattern: '', braceMode: '', skillLayer: '', cues: ['', '', ''], faults: [{ fault: '', correctionCue: '' }],
  demoVideoUrl: '', equipment: '', defaultTempo: '3-1-1-0', regressionOfId: '', progressionOfId: '',
};

const toDraft = (it: CatalogueItem): Draft => ({
  name: it.name, category: it.category, pattern: it.pattern ?? '', braceMode: it.braceMode ?? '', skillLayer: it.skillLayer ?? '',
  cues: [...it.primaryCues, '', '', ''].slice(0, CATALOGUE_LIMITS.cues),
  faults: it.commonFaults?.length ? it.commonFaults.map((f) => ({ ...f })) : [{ fault: '', correctionCue: '' }],
  demoVideoUrl: it.demoVideoUrl ?? '', equipment: it.equipment.join(', '), defaultTempo: it.defaultTempo,
  regressionOfId: it.regressionOfId ?? '', progressionOfId: it.progressionOfId ?? '',
});

const toBody = (d: Draft) => ({
  name: d.name, category: d.category, pattern: d.pattern || null, braceMode: d.braceMode || null, skillLayer: d.skillLayer || null,
  primaryCues: d.cues.filter((c) => c.trim()), commonFaults: d.faults.filter((f) => f.fault.trim()),
  demoVideoUrl: d.demoVideoUrl || null, equipment: d.equipment, defaultTempo: d.defaultTempo,
  regressionOfId: d.regressionOfId || null, progressionOfId: d.progressionOfId || null,
});

const errorCopy = (e: string | undefined) => (e && e in CATALOGUE_ERROR_COPY ? CATALOGUE_ERROR_COPY[e as keyof typeof CATALOGUE_ERROR_COPY] : 'Could not save that. Try again.');

type Filter = 'all' | 'untagged' | MovementPattern;

export function MyCatalogue({ onBrowseKb, onChange, refreshKey = 0 }: { onBrowseKb?: () => void; onChange?: (rows: readonly { name: string }[]) => void; refreshKey?: number }) {
  const [items, setItems] = useState<CatalogueItem[] | null>(null);
  const [editing, setEditing] = useState<CatalogueItem | 'new' | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/coach/programs/exercises');
      const j = r.ok ? await r.json() : [];
      const rows: CatalogueItem[] = Array.isArray(j) ? j : [];
      setItems(rows);
      onChange?.(rows);   // the tab label's count and the KB's "in your catalogue" ticks read the same list
    } catch { setItems([]); }
  }, [onChange]);
  useEffect(() => { void load(); }, [load, refreshKey]);

  const shown = useMemo(() => (items ?? []).filter((it) => {
    if (filter === 'untagged' && it.pattern) return false;
    if (filter !== 'all' && filter !== 'untagged' && it.pattern !== filter) return false;
    const q = search.trim().toLowerCase();
    return !q || it.name.toLowerCase().includes(q) || it.category.includes(q);
  }), [items, filter, search]);

  const remove = async (it: CatalogueItem) => {
    if (!confirm(`Delete "${it.name}" from your catalogue?`)) return;
    const r = await fetch(`/api/coach/programs/exercises/${it.id}`, { method: 'DELETE' });
    if (r.ok) { toast.success('Deleted'); void load(); return; }
    const j = await r.json().catch(() => ({}));
    toast.error(j.error === 'in_use' && j.count ? `${errorCopy('in_use')} (${j.count} ${j.count === 1 ? 'prescription' : 'prescriptions'})` : errorCopy(j.error));
  };

  // EXERCISE-LIBRARY (2026-10-25): "Submit to library" — a snapshot of this row goes to the owner's moderation queue;
  // the row stays private and the coach's own.
  const submit = async (it: CatalogueItem) => {
    const r = await fetch(`/api/coach/programs/exercises/${it.id}/submit`, { method: 'POST' });
    const j = await r.json().catch(() => ({}));
    if (r.status === 503) { readToast.message('Submitting to the library opens once its review tables are set up.'); return; }
    if (!r.ok) { toast.error(errorCopy(j.error)); return; }
    toast.success(r.status === 201 ? `${it.name} sent to the library for review` : `${it.name} is already waiting for review`);
    if (Array.isArray(j.notes) && j.notes.length) readToast.warning('Heads-up: a cue reads as a body-part or medical cue, so the reviewer may ask for a reword.');
  };

  if (!items) return <div className="flex justify-center py-16 text-fel-dim"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  const untagged = items.filter((i) => !i.pattern).length;
  const byId = new Map(items.map((i) => [i.id, i]));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm text-white">My catalogue <span className="text-fel-dim">· {items.length} exercise{items.length === 1 ? '' : 's'}</span></div>
          <div className="text-xs text-fel-dim">What you can put in a program on the Clients tab.{untagged > 0 && <span className="text-fel-gold/80"> {untagged} without a pattern yet.</span>}</div>
        </div>
        {editing === null && (
          <button onClick={() => setEditing('new')} className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-fel-cyan/40 bg-fel-cyan/10 px-3 py-1.5 text-xs text-fel-cyan">
            <Plus className="h-3.5 w-3.5" /> New exercise
          </button>
        )}
      </div>

      {editing !== null && (
        <CatalogueEditor
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? null : editing}
          others={items.filter((i) => editing === 'new' || i.id !== editing.id)}
          onCancel={() => setEditing(null)}
          onSaved={() => { setEditing(null); void load(); }}
        />
      )}

      {items.length === 0 && editing === null ? (
        <div className="fel-card rounded-xl p-5 text-center space-y-3">
          <div className="text-sm text-fel-white-70">Your catalogue is empty, so the builder has nothing to program yet.</div>
          <div className="flex flex-wrap justify-center gap-2">
            <button onClick={() => setEditing('new')} className="inline-flex items-center gap-1.5 rounded-lg border border-fel-cyan/40 px-3 py-1.5 text-xs text-fel-cyan"><Plus className="h-3.5 w-3.5" /> Write your own</button>
            {onBrowseKb && <button onClick={onBrowseKb} className="inline-flex items-center gap-1.5 rounded-lg border border-fel-wire-15 px-3 py-1.5 text-xs text-fel-white-80"><BookOpen className="h-3.5 w-3.5" /> Copy from the knowledge base</button>}
          </div>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-fel-quiet" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search your catalogue..." className="w-full rounded-xl bg-[#16161a] border border-fel-wire-10 pl-10 pr-4 py-2 text-sm text-white placeholder-white/50 focus:outline-none focus:border-fel-cyan/40" />
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {(['all', ...PATTERNS, 'untagged'] as Filter[]).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`px-2.5 py-1 rounded-lg text-[12px] border ${filter === f ? 'bg-fel-cyan/15 text-fel-cyan border-fel-cyan/30' : 'bg-[#16161a] text-fel-dim border-fel-wire-6 hover:text-fel-white-60'}`}>
                {f === 'all' ? 'All' : f === 'untagged' ? 'No pattern' : PATTERN_INFO[f].label}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            {shown.map((it) => (
              <div key={it.id} className="fel-card rounded-xl p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-white truncate">{it.name}</span>
                      {it.demoVideoUrl && <Play className="h-3.5 w-3.5 shrink-0 text-fel-crimson/100" aria-label="has a demo video" />}
                    </div>
                    <TagRow pattern={it.pattern} braceMode={it.braceMode} layer={it.skillLayer} category={it.category} />
                    <div className="mt-1 text-[12px] text-fel-dim">
                      {it.primaryCues.length} cue{it.primaryCues.length === 1 ? '' : 's'} · {(it.commonFaults ?? []).length} fault{(it.commonFaults ?? []).length === 1 ? '' : 's'}
                      {it.regressionOfId && byId.get(it.regressionOfId) && <> · easier: {byId.get(it.regressionOfId)!.name}</>}
                      {it.progressionOfId && byId.get(it.progressionOfId) && <> · harder: {byId.get(it.progressionOfId)!.name}</>}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button onClick={() => setEditing(it)} aria-label={`Edit ${it.name}`} className="rounded-lg p-1.5 text-fel-dim hover:text-white"><Pencil className="h-4 w-4" /></button>
                    <button onClick={() => void submit(it)} aria-label={`Submit ${it.name} to the library`} title="Submit to library" className="rounded-lg p-1.5 text-fel-quiet hover:text-fel-cyan"><Upload className="h-4 w-4" /></button>
                    <button onClick={() => void remove(it)} aria-label={`Delete ${it.name}`} className="rounded-lg p-1.5 text-fel-quiet hover:text-fel-crimson"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </div>
            ))}
            {shown.length === 0 && <div className="py-8 text-center text-sm text-fel-quiet">Nothing matches. Try another filter.</div>}
          </div>
        </>
      )}
    </div>
  );
}

/** The three tags plus the category, as chips. An untagged pattern says so in amber: it is the one tag later phases key on. */
export function TagRow({ pattern, braceMode, layer, category }: { pattern: MovementPattern | null; braceMode: BraceMode | null; layer: string | null; category?: string }) {
  const l = skillLayer(layer);
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px]">
      {pattern ? <span className="rounded-full border border-fel-cyan/30 px-2 py-0.5 text-fel-cyan/90">{PATTERN_INFO[pattern].label}</span>
        : <span className="rounded-full border border-fel-gold/30 px-2 py-0.5 text-fel-gold/80">no pattern</span>}
      {braceMode && <span className="rounded-full border border-fel-wire-15 px-2 py-0.5 text-fel-white-60">{BRACE_INFO[braceMode].label}</span>}
      {l && <span className="rounded-full border border-fel-violet/30 px-2 py-0.5 text-fel-violet-text">{l.label}</span>}
      {category && <span className="text-fel-quiet">{category}</span>}
    </div>
  );
}

/** One labelled control. `group` for a field made of several inputs (cues, faults): a <label> may wrap only one. */
function Field({ label, hint, error, group, children }: { label: string; hint?: string; error?: string | null; group?: boolean; children: ReactNode }) {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className="block space-y-1" {...(group ? { role: 'group', 'aria-label': label } : {})}>
      <span className="block text-[12px] uppercase tracking-wider text-fel-dim">{label}</span>
      {children}
      {error ? <span className="block text-xs text-fel-crimson">{error}</span> : hint ? <span className="block text-[12px] text-fel-quiet">{hint}</span> : null}
    </Tag>
  );
}

const input = 'w-full rounded-lg bg-fel-wash-5 border border-fel-wire-10 px-2.5 py-1.5 text-sm text-white placeholder-white/50 focus:outline-none focus:border-fel-cyan/40';

const COACH_VIDEO_API = '/api/coach/catalogue/video';

/** COACH-DELIVERY COA-08: pick a clip → a signed, size-bound PUT straight to FEL's own storage → its URL in the demo field. */
function CoachVideoUpload({ on, onUploaded }: { on: boolean; onUploaded: (url: string) => void }) {
  const [busy, setBusy] = useState(false);
  if (!on) return null;
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const r = await fetch(COACH_VIDEO_API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ contentType: f.type, bytes: f.size }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { toast.error(j.error === 'video_size' ? 'Clips can be up to 60 MB.' : j.error === 'video_type' ? 'An MP4, WebM or MOV, please.' : 'Uploads are not on yet.'); return; }
      const put = await fetch(j.put.url, { method: 'PUT', headers: j.put.headers, body: f });
      if (!put.ok) { toast.error('The upload did not finish. Try again.'); return; }
      onUploaded(j.url);
      toast.success('Uploaded. Save the exercise to keep it.');
    } finally { setBusy(false); }
  };
  return (
    <label className="mt-1.5 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-fel-wire-15 px-3 text-xs text-fel-white-75">
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Upload a clip
      <input type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" disabled={busy} onChange={(e) => void upload(e.target.files?.[0])} />
    </label>
  );
}

function CatalogueEditor({ initial, others, onCancel, onSaved }: { initial: CatalogueItem | null; others: CatalogueItem[]; onCancel: () => void; onSaved: () => void }) {
  const [d, setD] = useState<Draft>(() => (initial ? toDraft(initial) : EMPTY));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ field?: string; message: string } | null>(null);
  // COACH-DELIVERY COA-08: is the own-storage upload on? (no button until the owner sets the bucket and switch, OWN-16)
  const [videoOn, setVideoOn] = useState(false);
  useEffect(() => { fetch(COACH_VIDEO_API).then((r) => (r.ok ? r.json() : null)).then((j) => setVideoOn(!!j?.on)).catch(() => {}); }, []);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const fieldErr = (f: string) => (err?.field === f ? err.message : null);

  const pattern = (PATTERNS as readonly string[]).includes(d.pattern) ? (d.pattern as MovementPattern) : null;
  // FEL's set-up cue pick-list (lib/coach/taxonomy.ts), the ones that fit this pattern. The schema keeps set-up cue
  // PICKS per prescription (SessionExercise.setupCues); here a coach can drop one into a cue slot as wording to start from.
  const suggestions = pattern ? setupCuesFor(pattern).filter((c) => c.patterns.includes(pattern)) : [];
  const freeSlot = d.cues.findIndex((c) => !c.trim());

  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const body = JSON.stringify(toBody(d));
      const r = initial
        ? await fetch(`/api/coach/programs/exercises/${initial.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body })
        : await fetch('/api/coach/programs/exercises', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr({ field: j.field ?? (j.error === 'name_taken' ? 'name' : undefined), message: errorCopy(j.error) }); return; }
      if (Array.isArray(j.warnings) && j.warnings.length) {
        const words = [...new Set(j.warnings.map((w: { found: string }) => `"${w.found}"`))].join(', ');
        readToast.warning(`Saved. Heads-up: ${words} reads as medical language. Your athlete sees these cues, so describe the movement instead.`);
      } else toast.success(initial ? 'Saved' : 'Added to your catalogue');
      onSaved();
    } finally { setBusy(false); }
  };

  return (
    <div className="fel-card rounded-xl p-4 space-y-3 border border-fel-cyan/20">
      <div className="flex items-center justify-between">
        <div className="text-sm text-white">{initial ? `Edit ${initial.name}` : 'New exercise'}</div>
        <button onClick={onCancel} aria-label="Close" className="text-fel-dim hover:text-white"><X className="h-4 w-4" /></button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Name" error={fieldErr('name')}>
          <input value={d.name} onChange={(e) => set('name', e.target.value)} maxLength={CATALOGUE_LIMITS.name} placeholder="e.g. Goblet Squat" className={input} />
        </Field>
        <Field label="Category" error={fieldErr('category')}>
          <select value={d.category} onChange={(e) => set('category', e.target.value)} className={input}>
            {!CATALOGUE_CATEGORIES.some((c) => c.id === d.category) && <option value={d.category}>{d.category}</option>}
            {CATALOGUE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </Field>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Field label="Pattern" error={fieldErr('pattern')} hint={pattern ? PATTERN_INFO[pattern].hint : 'What movement it trains. Warm-ups and weekly checks read this.'}>
          <select value={d.pattern} onChange={(e) => set('pattern', e.target.value)} className={input}>
            <option value="">Not tagged</option>
            {PATTERNS.map((p) => <option key={p} value={p}>{PATTERN_INFO[p].label}</option>)}
          </select>
        </Field>
        <Field label="Brace" error={fieldErr('braceMode')} hint={d.braceMode ? BRACE_INFO[d.braceMode as BraceMode]?.hint : 'Built before the rep, or has to show up mid-play?'}>
          <select value={d.braceMode} onChange={(e) => set('braceMode', e.target.value)} className={input}>
            <option value="">Not tagged</option>
            {BRACE_MODES.map((b) => <option key={b} value={b}>{BRACE_INFO[b].label}</option>)}
          </select>
        </Field>
        <Field label="Skill layer" error={fieldErr('skillLayer')} hint={skillLayer(d.skillLayer)?.meaning ?? 'Which Playbook skill it builds.'}>
          <select value={d.skillLayer} onChange={(e) => set('skillLayer', e.target.value)} className={input}>
            <option value="">Not tagged</option>
            {SKILL_LAYERS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </Field>
      </div>

      <Field group label={`Cues (up to ${CATALOGUE_LIMITS.cues})`} error={fieldErr('primaryCues')} hint="Short, and about the floor, the bar, the wall, not a muscle. Your athlete sees these on Today.">
        <div className="space-y-1.5">
          {d.cues.map((c, i) => (
            <input key={i} value={c} onChange={(e) => set('cues', d.cues.map((x, j) => (j === i ? e.target.value : x)))} maxLength={CATALOGUE_LIMITS.cue} placeholder={`Cue ${i + 1}`} className={input} />
          ))}
        </div>
      </Field>
      {suggestions.length > 0 && (
        <div className="space-y-1">
          <div className="text-[12px] text-fel-quiet">Set-up cues for a {PATTERN_INFO[pattern!].label.toLowerCase()}{freeSlot < 0 ? ' (clear a cue slot to use one)' : ', tap to use as a cue'}:</div>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((s) => (
              <button key={s.id} type="button" disabled={freeSlot < 0 || d.cues.includes(s.text)}
                onClick={() => set('cues', d.cues.map((x, j) => (j === freeSlot ? s.text : x)))}
                className="rounded-lg border border-fel-wire-10 px-2 py-1 text-[12px] text-fel-white-70 disabled:opacity-35 hover:border-fel-cyan/40">{s.text}</button>
            ))}
          </div>
        </div>
      )}

      <Field group label="Common faults" error={fieldErr('commonFaults')} hint="What goes wrong, and the cue that fixes the rep.">
        <div className="space-y-1.5">
          {d.faults.map((f, i) => (
            <div key={i} className="flex gap-1.5">
              <input value={f.fault} onChange={(e) => set('faults', d.faults.map((x, j) => (j === i ? { ...x, fault: e.target.value } : x)))} maxLength={CATALOGUE_LIMITS.fault} placeholder="Fault" className={`${input} flex-1`} />
              <input value={f.correctionCue} onChange={(e) => set('faults', d.faults.map((x, j) => (j === i ? { ...x, correctionCue: e.target.value } : x)))} maxLength={CATALOGUE_LIMITS.fault} placeholder="Cue for it" className={`${input} flex-1`} />
              <button type="button" onClick={() => set('faults', d.faults.length > 1 ? d.faults.filter((_, j) => j !== i) : [{ fault: '', correctionCue: '' }])} aria-label="Remove fault" className="text-fel-quiet hover:text-fel-crimson"><X className="h-4 w-4" /></button>
            </div>
          ))}
          {d.faults.length < CATALOGUE_LIMITS.faults && (
            <button type="button" onClick={() => set('faults', [...d.faults, { fault: '', correctionCue: '' }])} className="text-xs text-fel-cyan/80">+ Add a fault</button>
          )}
        </div>
      </Field>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* COACH-DELIVERY COA-08/09: own-storage video (upload, when the owner has switched it on) — no YouTube ask */}
        <Field label="Demo video" error={fieldErr('demoVideoUrl')} hint={videoOn ? 'Upload a short clip, or paste a link.' : 'A video file link, starting https://'}>
          <input value={d.demoVideoUrl} onChange={(e) => set('demoVideoUrl', e.target.value)} placeholder="https://..." className={input} />
          <CoachVideoUpload on={videoOn} onUploaded={(url) => set('demoVideoUrl', url)} />
        </Field>
        <Field label="Equipment" error={fieldErr('equipment')} hint="Comma-separated, e.g. kettlebell, box">
          <input value={d.equipment} onChange={(e) => set('equipment', e.target.value)} className={input} />
        </Field>
        <Field label="Default tempo" error={fieldErr('defaultTempo')} hint="Down-pause-up-pause in seconds. 0-0-0-0 when the dose is time or contacts.">
          <input value={d.defaultTempo} onChange={(e) => set('defaultTempo', e.target.value)} className={input} />
        </Field>
        <div className="hidden sm:block" />
        <Field label="Easier version (step down to)" error={fieldErr('regressionOfId')}>
          <select value={d.regressionOfId} onChange={(e) => set('regressionOfId', e.target.value)} className={input}>
            <option value="">None</option>
            {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </Field>
        <Field label="Harder version (step up to)" error={fieldErr('progressionOfId')}>
          <select value={d.progressionOfId} onChange={(e) => set('progressionOfId', e.target.value)} className={input}>
            <option value="">None</option>
            {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </Field>
      </div>

      {err && !err.field && <div className="text-xs text-fel-crimson">{err.message}</div>}
      <div className="flex justify-end gap-2 pt-1">
        <button onClick={onCancel} className="rounded-lg border border-fel-wire-10 px-3 py-1.5 text-xs text-fel-white-70">Cancel</button>
        <button onClick={() => void save()} disabled={busy || !d.name.trim()} className="inline-flex items-center gap-1.5 rounded-lg border border-fel-cyan/40 bg-fel-cyan/10 px-3 py-1.5 text-xs text-fel-cyan disabled:opacity-40">
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{initial ? 'Save' : 'Add to catalogue'}
        </button>
      </div>
    </div>
  );
}
