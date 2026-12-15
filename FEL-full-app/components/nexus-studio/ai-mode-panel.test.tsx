// finish-p10 (NEX-07): the "Describe a mode" panel as a server render (no DOM here), useAiStatus stubbed to each switch state; and
// the Studio wiring: with the flag off the page renders `<NexusStudioApp />` exactly as before (no mode panel), with it on `modes`.
import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ai = vi.hoisted(() => ({ state: 'available' as 'loading' | 'available' | 'coming_soon' }));
vi.mock('@/lib/abacus/useAiStatus', () => ({ useAiStatus: () => [ai.state, () => {}] }));

import { AiModePanel, PRACTICE_LINE, modeReviewOf, resultLine } from './ai-mode-panel';
import { starterProject, type StudioApi } from './use-studio';
import { compileAiModeEdits, sanitizeAiModeEdits } from '@/lib/nexus-studio/aiModeEdits';
import { playWithBot } from '@/lib/nexus-studio/modeBot';
import { MODE_DESCRIPTIONS, OFFLINE_DRAFTS } from '@/tests/helpers/aiMode';

const ROOT = join(__dirname, '..', '..');
const studio = (modes = false): StudioApi => {
  const doc = starterProject();
  if (modes) {
    const c = compileAiModeEdits(doc, sanitizeAiModeEdits(OFFLINE_DRAFTS[0]).edits, MODE_DESCRIPTIONS[0])!;
    (doc as { modes?: unknown }).modes = [c.def];
  }
  return { doc, venue: doc.venues[0], run: () => {} } as unknown as StudioApi;
};
const html = (s: StudioApi) => renderToStaticMarkup(createElement(AiModePanel, { studio: s })).replace(/<!-- -->/g, '');

describe('the panel', () => {
  it('switch off or loading: nothing can be sent', () => {
    for (const st of ['coming_soon', 'loading'] as const) {
      ai.state = st;
      const h = html(studio());
      expect(h).toMatch(/<textarea[^>]*disabled=""/);
      expect(h).toMatch(/<button(?=[^>]*data-testid="ai-mode-draft")[^>]*disabled=""/);   // either attribute order
    }
  });
  it('available with no mode yet: "Draft a mode", no card', () => {
    ai.state = 'available';
    const h = html(studio());
    expect(h).not.toMatch(/<textarea[^>]*disabled=""/);
    expect(h).toContain('Draft a mode');
    expect(h).not.toContain('data-testid="ai-mode-card"');
  });
  it('with a mode: its card, its summary and the bot test button; the draft button names the mode it changes', () => {
    ai.state = 'available';
    const h = html(studio(true));
    expect(h).toContain('Change “Five in a Row”');
    expect(h).toContain('10 shots · 5 targets · combo 3 → +10 · win at 60 · 0 rules');
    expect(h).toContain('Test it with the bot');
  });
  it('the review note and the result line are plain words; the practice line says no XP, no rewards, nothing posted', () => {
    expect(modeReviewOf([], 3).note).toBe('CELL’s answer had nothing the Studio can apply.');
    expect(modeReviewOf(sanitizeAiModeEdits(OFFLINE_DRAFTS[1]).edits, 2).note).toBe('2 part(s) of the answer were not mode edits and were left out.');
    const r = playWithBot(studio(true).doc.modes![0], 7).result;
    expect(resultLine(r)).toMatch(/^Won with 60 points · 5\/5 hits · best combo 5 · every target down \(\d+\.\d s\)$/);
    expect(PRACTICE_LINE).toBe('Practice only: no XP, no rewards, nothing posted.');
  });
});

describe('the Studio and the flag', () => {
  it('the panel renders only behind the prop, and the page passes the prop only when STUDIO_MODES_ENABLED is on', () => {
    const app = readFileSync(join(ROOT, 'components/nexus-studio/studio-app.tsx'), 'utf8');
    expect(app.match(/<AiModePanel\b/g)).toHaveLength(1);
    expect(app).toContain('{modes && <AiModePanel studio={studio}');
    expect(app).toContain('export function NexusStudioApp({ modes = false }');
    const page = readFileSync(join(ROOT, 'app/studio/page.tsx'), 'utf8');
    expect(page).toContain('return isStudioModesEnabled() ? <NexusStudioApp modes /> : <NexusStudioApp />;');
  });
  it('STUDIO_MODES_ENABLED: off unless set, and never without NEXUS_STUDIO_ENABLED', async () => {
    const { isStudioModesEnabled } = await import('@/lib/flags');
    vi.stubEnv('NEXUS_STUDIO_ENABLED', '1'); vi.stubEnv('STUDIO_MODES_ENABLED', '');
    expect(isStudioModesEnabled()).toBe(false);
    vi.stubEnv('NEXUS_STUDIO_ENABLED', ''); vi.stubEnv('STUDIO_MODES_ENABLED', '1');
    expect(isStudioModesEnabled()).toBe(false);
    vi.stubEnv('NEXUS_STUDIO_ENABLED', '1'); vi.stubEnv('STUDIO_MODES_ENABLED', '1');
    expect(isStudioModesEnabled()).toBe(true);
    vi.unstubAllEnvs();
  });
});
