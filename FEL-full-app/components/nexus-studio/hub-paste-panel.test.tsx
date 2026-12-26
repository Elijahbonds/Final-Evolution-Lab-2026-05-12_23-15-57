// NEXUS ⇄ HUB: "Paste from Hub" as a server render (no DOM here, like ai-mode-panel.test.tsx), its two pure wiring functions on a
// real command stack (paste → review → apply as ONE step → undo), and where the Studio mounts it.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HUB_DRAFT_LINE, HUB_PASTE_HINT, HubPastePanel, HubReviewCard, hubApply, hubPanelState } from './hub-paste-panel';
import { starterProject, type StudioApi } from './use-studio';
import { createStack, execute, undo } from '@/lib/nexus-studio/commands';

const ROOT = join(__dirname, '..', '..');
const example = (f: string) => readFileSync(join(ROOT, 'drafts/examples', f), 'utf8');
const studio = (): StudioApi => { const doc = starterProject(); return { doc, venue: doc.venues[0], run: () => {} } as unknown as StudioApi; };
const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el).replace(/<!-- -->/g, '');

describe('the panel', () => {
  it('opens on a paste box and a disabled Check; it does not wait on the AI switch (it calls no model)', () => {
    const h = html(createElement(HubPastePanel, { studio: studio() }));
    expect(h).toContain('data-testid="hub-paste-panel"');
    expect(h).toContain('Paste from Hub');
    expect(h).toContain(HUB_PASTE_HINT);
    expect(h).toMatch(/<button(?=[^>]*data-testid="hub-paste-check")[^>]*disabled=""/);
    expect(h).not.toContain('data-testid="hub-paste-review"');
    const src = readFileSync(join(ROOT, 'components/nexus-studio/hub-paste-panel.tsx'), 'utf8').replace(/\/\/.*$/gm, '');
    expect(src).not.toMatch(/\bfetch\(|useAiStatus|\/api\/|dangerouslySetInnerHTML|innerHTML|XMLHttpRequest|WebSocket|sendBeacon/);
  });
  it('the review card: what will apply, what was not applied as written with reasons, and the draft line; hostile text is shown as text', () => {
    const st = hubPanelState(JSON.stringify({ nexusRequest: 1, kind: 'venue', title: 'Night court', target: 'tiebreak', note: 'look at the far stand', publish: true, edits: [
      { op: 'venue', set: { mood: 'nightGame', fov: 3 } },
      { op: 'place', item: 'spec:banner', at: [0, -15], name: '<img src=x onerror=alert(1)>' },
      { op: 'place', item: 'meshy:hoop', at: [0, 0] },
    ] }), starterProject(), false);
    expect('review' in st).toBe(true);
    if (!('review' in st)) return;
    const h = html(createElement(HubReviewCard, { review: st.review }));
    expect(h).toContain('Night court');
    expect(h).toContain('Venue request · goes into the venue “Center Court remix” (Tiebreak)');
    expect(h).toContain('Agent’s note: look at the far stand');
    expect(h).toContain('Will apply (2)');
    expect(h).toContain('<li>Venue: mood nightGame</li>');
    expect(h).toContain('Not applied as written (4)');
    expect(h).toContain('REFUSED</span> envelope &quot;publish&quot;: a request cannot publish, approve or deploy');
    expect(h).toContain('DROPPED</span> edit 3 (place): no catalog item (meshy:hoop)');
    expect(h).toContain(HUB_DRAFT_LINE);
    expect(h).not.toMatch(/<img|onerror=alert|<script/);              // never markup
    expect(h).toMatch(/<button(?=[^>]*data-testid="hub-paste-apply")(?![^>]*disabled="")/);
  });
  it('nothing valid: Apply is disabled; not a request: the reason in plain words', () => {
    const none = hubPanelState(JSON.stringify({ nexusRequest: 1, kind: 'venue', title: 't', target: 'tiebreak', edits: [{ op: 'publish' }] }), starterProject(), false);
    expect('review' in none && html(createElement(HubReviewCard, { review: none.review }))).toMatch(/Nothing to apply[\s\S]*<button(?=[^>]*data-testid="hub-paste-apply")[^>]*disabled=""/);
    expect(hubPanelState('do it please', starterProject(), false)).toEqual({ error: 'Not a Nexus request: no JSON found: a Nexus request is one fenced json block (or the JSON alone).' });
  });
});

describe('paste → review → apply as one step → undo (the two example replies, on a real command stack)', () => {
  it('the venue restyle: a new Volleyball venue, dressed, as ONE undo step; undo restores the project exactly', () => {
    const doc = starterProject();
    const st = hubPanelState(example('hub-venue-restyle.reply.md'), doc, false);
    if (!('review' in st)) throw new Error(st.error);
    expect(st.review.issues).toEqual([]);
    const a = hubApply(st.request, doc, false)!;
    expect(a.goTo).toBe('venue');
    expect(a.message).toBe('“Night beach volleyball” from the Hub is in a new venue over Volleyball, “Night beach volleyball” as one step — Undo takes it back.');
    const s1 = execute(createStack(doc), a.cmd);
    expect(s1.past).toHaveLength(1);
    const v = s1.doc.venues.find((x) => x.id === s1.doc.activeVenueId)!;
    expect(v).toMatchObject({ name: 'Night beach volleyball', mood: 'nightGame', backdrop: 'ocean', weather: 'night', intro: 'walkIn', base: { target: 'volleyball' } });
    expect(v.objects).toHaveLength(4 + 6 + 2 + 4);
    expect(s1.doc.scripts).toHaveLength(1);
    expect(s1.doc.scripts[0].venues).toEqual([v.id]);
    const back = undo(s1);
    expect(JSON.stringify({ ...back.doc, updatedAt: '' })).toBe(JSON.stringify({ ...doc, updatedAt: '' }));
  });
  it('the made game: applies only while made games are on; then one addMode, and undo removes it', () => {
    const doc = starterProject();
    const off = hubPanelState(example('hub-made-game.reply.md'), doc, false);
    if (!('review' in off)) throw new Error(off.error);
    expect(off.review.ok).toBe(false);
    expect(hubApply(off.request, doc, false)).toBeNull();
    const a = hubApply(off.request, doc, true)!;
    expect(a.goTo).toBe('ai');
    const s1 = execute(createStack(doc), a.cmd);
    expect(s1.past).toHaveLength(1);
    expect(s1.doc.modes).toHaveLength(1);
    expect(s1.doc.modes![0].name).toBe('Corner Pockets');
    expect(undo(s1).doc.modes).toBeUndefined();
  });
  it('Apply reviews again against the project as it stands: a stale review cannot run', () => {
    const doc = starterProject();
    const st = hubPanelState(JSON.stringify({ nexusRequest: 1, kind: 'venue', title: 'Dusk', target: 'tiebreak', edits: [{ op: 'venue', set: { mood: 'dusk' } }] }), doc, false);
    if (!('review' in st)) throw new Error(st.error);
    const moved = execute(createStack(doc), hubApply(st.request, doc, false)!.cmd).doc;   // applied once already
    expect(hubApply(st.request, moved, false)).toBeNull();                                  // again: nothing would change
  });
});

describe('the Studio', () => {
  it('mounts the panel once, in the AI-builder track, with no new route and no new flag', () => {
    const app = readFileSync(join(ROOT, 'components/nexus-studio/studio-app.tsx'), 'utf8');
    expect(app.match(/<HubPastePanel\b/g)).toHaveLength(1);
    expect(app).toContain('<HubPastePanel studio={studio} modes={modes} onApplied=');
    expect(app.indexOf('<HubPastePanel')).toBeGreaterThan(app.indexOf("{track === 'ai' && ("));
    expect(app.indexOf('<HubPastePanel')).toBeLessThan(app.indexOf("{track === 'characters'"));
    // the page is the Studio's own, behind its own gate: nothing was added to it
    expect(readFileSync(join(ROOT, 'app/studio/page.tsx'), 'utf8')).not.toMatch(/hub/i);
  });
});
