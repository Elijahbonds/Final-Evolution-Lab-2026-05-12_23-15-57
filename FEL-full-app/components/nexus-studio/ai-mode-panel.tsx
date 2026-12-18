'use client';

// finish-p10 (NEX-07, docs/NEXUS-ROADMAP.md §2.7): "DESCRIBE A MODE". The creator describes a Target Attack mode in words; CELL
// answers with MODE edits in a closed vocabulary (POST /api/cell/mode, lib/nexus-studio/aiModeEdits.ts); the panel shows them as a
// reviewed list, and Apply runs them as ONE command on the Studio's undo stack (an addMode the first time, a patchMode after), so
// Undo takes a draft back whole. Then "Test it" plays the draft to its end with the scripted bot, here, in the browser
// (lib/nexus-studio/modeBot.ts), and shows the practice result.
//
// Shown only while STUDIO_MODES_ENABLED is on (app/studio/page.tsx passes it; off = the Studio exactly as it was), and only sends
// while the ABACUS switch says the AI is available. What leaves the browser is the description and the mode's data
// (aiModeRequestBody: two keys) — never the account, a character, a look or the venue. The answer is sanitised on the server and
// AGAIN here. PRACTICE ONLY: a Studio-made mode has no XP, currency, score submission or reward; the test run posts nothing.

import { useState } from 'react';
import { Sparkles, Check, X, Loader2, Play } from 'lucide-react';
import { useAiStatus } from '@/lib/abacus/useAiStatus';
import { isComingSoonResponse } from '@/lib/abacus/aiStatus';
import { AI_MODE_LIMITS, aiModeRequestBody, compileAiModeEdits, describeModeEdit, sanitizeAiModeEdits, type AiModeEdit } from '@/lib/nexus-studio/aiModeEdits';
import { describeMode, modeProblems } from '@/lib/nexus-studio/modeDef';
import { playWithBot } from '@/lib/nexus-studio/modeBot';
import type { RunResult } from '@/lib/nexus-studio/modeInterpreter';
import type { StudioApi } from './use-studio';
import { C, PanelTitle } from './ui';
import { MadeTestPad } from './made-test-pad';

export const AI_MODE_PATH = '/api/cell/mode';
export const AI_MODE_EXAMPLES = [
  'A ten-shot round: five still targets in a row across the board, a combo bonus every three hits, win at 60.',
  'Time attack: 45 seconds, every hit makes a new target appear somewhere else, win at 100.',
  'Sudden death: twenty shots but one miss ends the round. How many can you hit in a row?',
] as const;
/** The seed the panel's test run uses (fixed: the same draft gives the same test result every time). */
export const TEST_SEED = 7;
export const PRACTICE_LINE = 'Practice only: no XP, no rewards, nothing posted.';

const ERRORS: Record<string, string> = {
  ai_builder_unavailable: 'The AI builder isn’t available on this account.',
  rate_limited: 'That is a lot of drafts in a row — try again in a minute.',
  description_too_long: `Keep it under ${AI_MODE_LIMITS.description} characters.`,
};

/** Pure: the review list and its note. */
export function modeReviewOf(edits: readonly AiModeEdit[], dropped: number): { lines: string[]; note: string | null } {
  const note = !edits.length ? 'CELL’s answer had nothing the Studio can apply.' : dropped ? `${dropped} part(s) of the answer were not mode edits and were left out.` : null;
  return { lines: edits.map(describeModeEdit), note };
}

/** Pure: the test run's result in words. */
export function resultLine(r: RunResult): string {
  const why = { shots: 'out of shots', time: 'the clock ran out', cleared: 'every target down', rule: 'a rule ended it', empty: 'nothing to shoot at', stalled: 'it never ended' }[r.reason];
  return `${r.won ? 'Won' : 'Lost'} with ${r.score} points · ${r.hits}/${r.shots} hits · best combo ${r.bestCombo} · ${why} (${r.elapsed.toFixed(1)} s)`;
}

export function AiModePanel({ studio, onApplied }: { studio: StudioApi; onApplied?(): void }) {
  const [ai, markComingSoon] = useAiStatus('studio');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ edits: AiModeEdit[]; dropped: number; description: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<RunResult | null>(null);
  const available = ai === 'available';
  const mode = studio.doc.modes?.[0] ?? null;

  const ask = async () => {
    if (!available || busy) return;
    const d = description.trim();
    if (!d) return;
    setBusy(true); setError(null); setPending(null);
    try {
      const res = await fetch(AI_MODE_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: aiModeRequestBody(d, mode) });
      if (await isComingSoonResponse(res)) { markComingSoon(); return; }
      const body = await res.json().catch(() => null);
      if (!res.ok) { setError(ERRORS[body?.error] ?? 'CELL could not draft that — try again.'); return; }
      const clean = sanitizeAiModeEdits(body);   // again, here: the wire is not trusted
      setPending({ edits: clean.edits, dropped: clean.dropped + (typeof body?.dropped === 'number' ? body.dropped : 0), description: d });
    } catch {
      setError('CELL could not be reached.');
    } finally { setBusy(false); }
  };

  const apply = () => {
    if (!pending) return;
    const c = compileAiModeEdits(studio.doc, pending.edits, pending.description);
    if (!c) { setError('Nothing to apply: the mode would not change.'); return; }
    studio.run(c.cmd);   // ONE undo step
    setPending(null); setTest(null);
    onApplied?.();
  };

  const review = pending ? modeReviewOf(pending.edits, pending.dropped) : null;
  const problems = mode ? modeProblems(mode) : [];

  return (
    <section className="flex min-h-0 flex-col border-t" style={{ borderColor: C.line }} aria-label="Describe a mode" data-testid="ai-mode-panel">
      <PanelTitle right={<span className="text-[12px]" style={{ color: C.dim }}>Target Attack · one undo step</span>}>Describe a mode</PanelTitle>
      <div className="px-3 py-2">
        <textarea
          aria-label="Describe the mode" value={description} maxLength={AI_MODE_LIMITS.description} rows={3} disabled={!available || busy}
          onChange={(e) => setDescription(e.target.value)} placeholder={AI_MODE_EXAMPLES[0]}
          className="w-full resize-none rounded-md border bg-transparent px-2 py-1.5 text-[13px] outline-none focus:border-[color:var(--fel-cyan)]"
          style={{ borderColor: C.line, color: C.text }} data-testid="ai-mode-text"
        />
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => void ask()} disabled={!available || busy || !description.trim()} data-testid="ai-mode-draft"
            className="flex min-h-10 items-center gap-1.5 rounded-md px-3 text-[12px] font-semibold disabled:opacity-40" style={{ background: C.cyan, color: '#050505' }}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Sparkles className="h-3.5 w-3.5" aria-hidden />} {mode ? `Change “${mode.name}”` : 'Draft a mode'}
          </button>
          {available && AI_MODE_EXAMPLES.map((x) => (
            <button key={x} type="button" disabled={busy} onClick={() => setDescription(x)} className="rounded-full border px-2 py-0.5 text-left text-[12px] disabled:opacity-40" style={{ borderColor: C.line, color: C.dim }}>{x}</button>
          ))}
        </div>
        {error && <p className="mt-2 text-[12px]" style={{ color: C.ember }} role="alert">{error}</p>}
      </div>
      {review && (
        <div className="mx-3 mb-3 rounded-lg border p-2" style={{ borderColor: C.line, background: C.surface2 }} data-testid="ai-mode-review">
          <p className="text-[12px] uppercase tracking-[0.14em]" style={{ color: C.dim }}>CELL proposes {pending!.edits.length} edit(s) — review, then apply</p>
          <ol className="mt-1 max-h-56 list-decimal space-y-0.5 overflow-y-auto pl-5 text-[12px]" style={{ color: C.text }}>
            {review.lines.map((l, i) => <li key={i}>{l}</li>)}
          </ol>
          {review.note && <p className="mt-1 text-[12px]" style={{ color: C.gold }}>{review.note}</p>}
          <div className="mt-2 flex gap-1.5">
            <button type="button" onClick={apply} disabled={!pending!.edits.length} data-testid="ai-mode-apply" className="flex min-h-10 items-center gap-1 rounded-md px-3 text-[12px] font-semibold disabled:opacity-40" style={{ background: C.emerald, color: '#050505' }}>
              <Check className="h-3.5 w-3.5" aria-hidden /> Apply as one step
            </button>
            <button type="button" onClick={() => setPending(null)} className="flex min-h-10 items-center gap-1 rounded-md border px-3 text-[12px]" style={{ borderColor: C.line, color: C.dim }}>
              <X className="h-3.5 w-3.5" aria-hidden /> Discard
            </button>
          </div>
        </div>
      )}
      {mode && (
        <div className="mx-3 mb-3 rounded-lg border p-2" style={{ borderColor: C.line, background: C.surface2 }} data-testid="ai-mode-card">
          <p className="text-[13px] font-semibold" style={{ color: C.text }}>{mode.name}</p>
          <p className="text-[12px]" style={{ color: C.dim }} data-testid="ai-mode-summary">{describeMode(mode)}</p>
          {problems.length > 0 && <ul className="mt-1 list-disc pl-5 text-[12px]" style={{ color: C.gold }} data-testid="ai-mode-problems">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          <button type="button" onClick={() => setTest(playWithBot(mode, TEST_SEED).result)} data-testid="ai-mode-test"
            className="mt-2 flex min-h-10 items-center gap-1 rounded-md border px-3 text-[12px]" style={{ borderColor: C.line, color: C.text }}>
            <Play className="h-3.5 w-3.5" aria-hidden /> Test it with the bot
          </button>
          {test && (
            <p className="mt-1 text-[12px]" style={{ color: test.won ? C.emerald : C.ember }} data-testid="ai-mode-result" role="status">
              {resultLine(test)}. <span style={{ color: C.dim }}>{PRACTICE_LINE}</span>
            </p>
          )}
          {/* lane/made-mp (§4e): the player fields and the test pad, behind made.testPad (0: nothing) */}
          <MadeTestPad mode={mode} patch={(p) => studio.run({ label: 'Players', ops: [{ op: 'patchMode', id: mode.id, patch: p }] })} />
        </div>
      )}
    </section>
  );
}
