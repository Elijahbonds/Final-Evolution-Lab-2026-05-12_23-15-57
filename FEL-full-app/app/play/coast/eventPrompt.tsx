'use client';

// /play/coast — quality pass 25 (audit Phase 15, third pass). One small chip over the canvas, words only: the Coast activity near
// you or the step you are on (`coast.events`, ships 0; the mode writes the store: lib/adventure/coast/coastEventsView.ts). With
// the switch at 0 the mode never writes it, so this draws nothing. It is not a control: nothing here can be tapped and nothing
// takes a pointer. An activity starts by walking up to its marker and stopping there. (The city's chip, app/play/city/
// eventPrompt.tsx, in the Coast's own file so the Coast page does not load the city.)

import { useSyncExternalStore } from 'react';
import { COAST_EVENT_COPY, coastEventsUi, type CoastEventPrompt as Prompt } from '@/lib/adventure/coast/coastEvents';

const NONE = (): Prompt | null => null;

/** The chip's markup from a prompt (the tests render this). */
export function CoastEventPromptView({ prompt }: { prompt: Prompt }) {
  const head = prompt.phase === 'offer' ? COAST_EVENT_COPY[prompt.kind] : prompt.title;
  const where = prompt.meters === null ? (prompt.phase === 'offer' || prompt.phase === 'active' ? COAST_EVENT_COPY.near : '') : `${prompt.meters} m`;
  return (
    <div role="status" aria-live="polite" data-testid="coast-event-prompt" data-event={prompt.id} data-phase={prompt.phase}
      className="absolute left-1/2 top-24 w-[20rem] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-2xl bg-fel-backdrop-75 px-4 py-2 text-center text-white">
      <p className="text-sm font-bold text-fel-gold">
        {head}
        {prompt.phase === 'active' && <span className="text-fel-white-70"> · {COAST_EVENT_COPY.step(prompt.step + 1, prompt.steps)}</span>}
        {where && <span className="text-fel-white-70"> · {where}</span>}
      </p>
      <p className="mt-1 text-base font-bold">{prompt.text}</p>
      {prompt.phase === 'active' && prompt.hold > 0 && (
        <div aria-hidden className="mx-auto mt-2 h-1.5 w-32 overflow-hidden rounded-full bg-fel-wash-15"><div className="h-full bg-fel-gold" style={{ width: `${Math.round(prompt.hold * 100)}%` }} /></div>
      )}
    </div>
  );
}

export function CoastEventPrompt({ on }: { on: boolean }) {
  const prompt = useSyncExternalStore(coastEventsUi.subscribe, coastEventsUi.getSnapshot, NONE);
  if (!on || !prompt) return null;
  return <div className="pointer-events-none absolute inset-0 z-[5]"><CoastEventPromptView prompt={prompt} /></div>;
}
