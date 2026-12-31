'use client';

// /play/city — quality pass 15 (audit Phase 12, last third). Two small things over the canvas, words only:
//   EventPrompt   `city.worldEvents` (ships 0): the World Event near you or the step you are on, as one chip (the mode writes the
//                 store: lib/adventure/city/cityEventsView.ts). With the switch at 0 the mode never writes it, so this draws nothing.
//   HypePoster    `rep.hype` (ships 0): the poster or banner line of a big game coming up in the district you stand in
//                 (lib/adventure/city/cityRepLink.ts cityHypeNotice). Read after mount, and again when the district changes.
// Neither is a control: nothing here can be tapped and nothing takes a pointer. An event starts by walking up to its marker.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { EVENT_COPY, cityEventsUi, type EventPrompt as Prompt } from '@/lib/adventure/city/cityEvents';
import { cityHypeNotice } from '@/lib/adventure/city/cityRepLink';

const NONE = (): Prompt | null => null;

/** The chip's markup from a prompt (the tests render this). */
export function EventPromptView({ prompt }: { prompt: Prompt }) {
  const head = prompt.phase === 'offer' ? EVENT_COPY[prompt.kind] : prompt.title;
  const where = prompt.meters === null ? (prompt.phase === 'offer' || prompt.phase === 'active' ? EVENT_COPY.near : '') : `${prompt.meters} m`;
  return (
    <div role="status" aria-live="polite" data-testid="city-event-prompt" data-event={prompt.id} data-phase={prompt.phase}
      className="absolute left-1/2 top-28 w-[20rem] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-2xl bg-fel-backdrop-75 px-4 py-2 text-center text-white">
      <p className="text-sm font-bold text-fel-gold">
        {head}
        {prompt.phase === 'active' && <span className="text-fel-white-70"> · {EVENT_COPY.step(prompt.step + 1, prompt.steps)}</span>}
        {where && <span className="text-fel-white-70"> · {where}</span>}
      </p>
      <p className="mt-1 text-base font-bold">{prompt.text}</p>
      {prompt.phase === 'active' && prompt.hold > 0 && (
        <div aria-hidden className="mx-auto mt-2 h-1.5 w-32 overflow-hidden rounded-full bg-fel-wash-15"><div className="h-full bg-fel-gold" style={{ width: `${Math.round(prompt.hold * 100)}%` }} /></div>
      )}
    </div>
  );
}

export function EventPrompt({ on }: { on: boolean }) {
  const prompt = useSyncExternalStore(cityEventsUi.subscribe, cityEventsUi.getSnapshot, NONE);
  if (!on || !prompt) return null;
  return <div className="pointer-events-none absolute inset-0 z-[5]"><EventPromptView prompt={prompt} /></div>;
}

/** The poster's markup from its lines (the tests render this). */
export function HypePosterView({ lines }: { lines: ReadonlyArray<{ id: string; stage: string; line: string }> }) {
  if (lines.length === 0) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-40 z-[5] flex flex-col items-center gap-1 px-4">
      {lines.map((l) => (
        <p key={l.id} data-testid="city-hype-poster" data-hype-stage={l.stage} className="max-w-[22rem] rounded-xl border border-fel-wire-20 bg-fel-backdrop-70 px-3 py-1.5 text-center text-sm font-bold text-white">{l.line}</p>
      ))}
    </div>
  );
}

export function HypePoster({ on, district }: { on: boolean; district: string | null }) {
  // read on the device after mount (the server render and the first paint draw nothing: no hydration mismatch)
  const [lines, setLines] = useState<Array<{ id: string; stage: string; line: string }>>([]);
  useEffect(() => {
    if (!on) { setLines([]); return; }
    try { setLines(cityHypeNotice(district).map((f) => ({ id: f.id, stage: f.stage, line: f.line }))); } catch { setLines([]); }
  }, [on, district]);
  if (!on) return null;
  return <HypePosterView lines={lines} />;
}
