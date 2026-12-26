'use client';

// NEXUS ⇄ HUB (docs/NEXUS-HUB.md): "PASTE FROM HUB". The owner asks a FEL Hub agent for an addition; the agent answers with a
// Nexus request (one fenced json block, lib/nexus-studio/hubRequest.ts); he pastes the reply here. The panel shows the review —
// what will be applied, and everything dropped, clamped or refused, each with its reason — and Apply runs it as ONE command on
// the Studio's undo stack, so Undo takes the whole request back. Nothing else happens.
//
// IT CALLS NO MODEL AND NO NETWORK: no fetch here, none in hubRequest.ts (hub-paste-panel.test.tsx holds that). So it does not
// wait on the AI switch (ABACUS): it works with the AI builder off. It shows inside the Studio's AI-builder track, behind the
// Studio's own flag (NEXUS_STUDIO_ENABLED); a made-game request applies only while STUDIO_MODES_ENABLED is on (`modes`).
// The pasted text is UNTRUSTED: read as data through the vocabularies' sanitisers, shown as text (React escapes it), never as markup.
// A REQUEST CANNOT PUBLISH: Apply makes a draft in the open project; publishing is the Studio's own step (publish-panel.tsx).

import { useState } from 'react';
import { ClipboardPaste, Check, X } from 'lucide-react';
import { HUB_LIMITS, hubIssueLabel, hubPaste, type HubIssue, type HubRequest, type HubReview } from '@/lib/nexus-studio/hubRequest';
import type { StudioProject } from '@/lib/nexus-studio/doc';
import type { Command } from '@/lib/nexus-studio/commands';
import type { StudioApi } from './use-studio';
import { C, PanelTitle } from './ui';

export const HUB_PASTE_HINT = 'Paste the agent’s reply (or just its json block).';
export const HUB_DRAFT_LINE = 'A draft in this project. Nothing is published; Undo takes it back.';

/** Pure: what the panel shows for a pasted text against the open project — the error, or the review. */
export function hubPanelState(text: string, doc: StudioProject, modes: boolean): { error: string } | { request: HubRequest; review: HubReview } {
  const r = hubPaste(text, doc, { modes });
  return r.ok ? { request: r.request, review: r.review } : { error: `Not a Nexus request: ${r.error}.` };
}

/**
 * Pure: Apply. The request is reviewed AGAIN against the project as it stands now (it may have changed since the paste), and the
 * one command comes from that review — so a stale review can never run. Null: nothing to apply any more.
 */
export function hubApply(request: HubRequest, doc: StudioProject, modes: boolean): { cmd: Command; message: string; goTo: 'venue' | 'ai' } | null {
  const r = hubPaste(JSON.stringify(request), doc, { modes });
  if (!r.ok || !r.review.cmd) return null;
  const left = r.review.issues.filter((i) => i.what !== 'warning').length;
  return {
    cmd: r.review.cmd,
    goTo: request.kind === 'venue' ? 'venue' : 'ai',
    message: `“${request.title}” from the Hub is in ${r.review.lands} as one step — Undo takes it back.${left ? ` ${left} part(s) were not applied as written.` : ''}`,
  };
}

const ISSUE_COLOR: Record<HubIssue['what'], string> = { dropped: C.gold, clamped: C.gold, ignored: C.dim, refused: C.ember, warning: C.gold };

/** The review, as the owner reads it before Apply: what will be applied, then everything that was not applied as written and why. */
export function HubReviewCard({ review, onApply, onDiscard }: { review: HubReview; onApply?(): void; onDiscard?(): void }) {
  return (
    <div className="mx-3 mb-3 rounded-lg border p-2" style={{ borderColor: C.line, background: C.surface2 }} data-testid="hub-paste-review">
      <p className="text-[13px] font-semibold" style={{ color: C.text }}>{review.title}</p>
      <p className="text-[12px]" style={{ color: C.dim }}>{review.kind === 'venue' ? 'Venue request' : 'Game request'} · goes into {review.lands}</p>
      {review.note && <p className="mt-1 text-[12px]" style={{ color: C.dim }}>Agent’s note: {review.note}</p>}
      <p className="mt-2 text-[12px] uppercase tracking-[0.14em]" style={{ color: C.dim }}>{review.applied.length ? `Will apply (${review.applied.length})` : 'Nothing to apply'}</p>
      {review.applied.length > 0 && (
        <ol className="mt-1 max-h-56 list-decimal space-y-0.5 overflow-y-auto pl-5 text-[12px]" style={{ color: C.text }} data-testid="hub-paste-applied">
          {review.applied.map((l, i) => <li key={i}>{l}</li>)}
        </ol>
      )}
      {review.mode && (
        <p className="mt-1 text-[12px]" style={{ color: review.mode.bot.every((b) => b.played) ? C.emerald : C.ember }} data-testid="hub-paste-bot">
          Test bot: {review.mode.bot.map((b) => b.line).join(' · ')}. <span style={{ color: C.dim }}>Practice only: no XP, no rewards, nothing posted.</span>
        </p>
      )}
      <p className="mt-2 text-[12px] uppercase tracking-[0.14em]" style={{ color: C.dim }}>{review.issues.length ? `Not applied as written (${review.issues.length})` : 'Every part of the request is in'}</p>
      {review.issues.length > 0 && (
        <ul className="mt-1 max-h-56 space-y-0.5 overflow-y-auto text-[12px]" data-testid="hub-paste-issues">
          {review.issues.map((i, k) => (
            <li key={k} style={{ color: C.text }}><span className="font-semibold" style={{ color: ISSUE_COLOR[i.what] }}>{hubIssueLabel(i.what)}</span> {i.where}: {i.why}</li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={onApply} disabled={!review.ok} data-testid="hub-paste-apply" className="flex min-h-10 items-center gap-1 rounded-md px-3 text-[12px] font-semibold disabled:opacity-40" style={{ background: C.emerald, color: '#050505' }}>
          <Check className="h-3.5 w-3.5" aria-hidden /> Apply as one step
        </button>
        <button type="button" onClick={onDiscard} className="flex min-h-10 items-center gap-1 rounded-md border px-3 text-[12px]" style={{ borderColor: C.line, color: C.dim }}>
          <X className="h-3.5 w-3.5" aria-hidden /> Discard
        </button>
        <span className="text-[12px]" style={{ color: C.dim }}>{HUB_DRAFT_LINE}</span>
      </div>
    </div>
  );
}

export function HubPastePanel({ studio, modes = false, onApplied }: { studio: StudioApi; modes?: boolean; onApplied?(message: string, goTo: 'venue' | 'ai'): void }) {
  const [text, setText] = useState('');
  const [state, setState] = useState<ReturnType<typeof hubPanelState> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = () => { setError(null); setState(hubPanelState(text, studio.doc, modes)); };
  const apply = () => {
    if (!state || 'error' in state) return;
    const a = hubApply(state.request, studio.doc, modes);
    if (!a) { setError('Nothing to apply: the project changed since you checked. Check it again.'); return; }
    studio.run(a.cmd);   // ONE undo step
    setState(null); setText('');
    onApplied?.(a.message, a.goTo);
  };
  const review = state && 'review' in state ? state.review : null;

  return (
    <section className="flex min-h-0 flex-col border-t" style={{ borderColor: C.line }} aria-label="Paste from Hub" data-testid="hub-paste-panel">
      <PanelTitle right={<span className="text-[12px]" style={{ color: C.dim }}>no AI call · one undo step</span>}>Paste from Hub</PanelTitle>
      <div className="px-3 py-2">
        <textarea
          aria-label="A Nexus request from the Hub" value={text} maxLength={HUB_LIMITS.text} rows={4} spellCheck={false}
          onChange={(e) => { setText(e.target.value); setState(null); setError(null); }} placeholder={HUB_PASTE_HINT}
          className="w-full resize-none rounded-md border bg-transparent px-2 py-1.5 font-mono text-[12px] outline-none focus:border-[color:var(--fel-cyan)]"
          style={{ borderColor: C.line, color: C.text }} data-testid="hub-paste-text"
        />
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={check} disabled={!text.trim()} data-testid="hub-paste-check"
            className="flex min-h-10 items-center gap-1.5 rounded-md px-3 text-[12px] font-semibold disabled:opacity-40" style={{ background: C.cyan, color: '#050505' }}>
            <ClipboardPaste className="h-3.5 w-3.5" aria-hidden /> Check it
          </button>
          <span className="text-[12px]" style={{ color: C.dim }}>Ask an agent in the Hub for a venue look or a small game; paste its reply here.</span>
        </div>
        {state && 'error' in state && <p className="mt-2 text-[12px]" style={{ color: C.ember }} role="alert" data-testid="hub-paste-error">{state.error}</p>}
        {error && <p className="mt-2 text-[12px]" style={{ color: C.ember }} role="alert">{error}</p>}
      </div>
      {review && <HubReviewCard review={review} onApply={apply} onDiscard={() => setState(null)} />}
    </section>
  );
}
