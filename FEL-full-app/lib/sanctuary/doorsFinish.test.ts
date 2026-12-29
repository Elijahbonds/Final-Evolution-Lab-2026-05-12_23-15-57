// lane/sanctuary-finish (2026-12-17; docs/SANCTUARY-PLAN.md §3.7): the Sanctuary's last two doors — the Coast's gate sign by the Landing
// and "Visit the Sanctuary" on the Adventure's chapter end card. Each lands on the garden and the garden's corner link goes back; each has
// its own switch (0 takes that door away and nothing else) and both follow sanctuary.doorsOn. The Coast's own spots are untouched.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NullEngine, Scene } from '@babylonjs/core';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { StoryEndCard } from '@/components/adventure/StoryEndCard';
import type { ChapterEnding } from '@/lib/babylon/adventure/story/progress';
import { DECKS, ZONE_SPOTS, walkable } from '@/lib/adventure/coast/zoneLayout';
import { ALL_SPOTS, townSolids } from '@/lib/adventure/coast/zoneTown';
import {
  SANCTUARY_COAST_DOOR_ON, SANCTUARY_DOOR_WORDS, SANCTUARY_STORY_DOOR_ON, sanctuaryBackFor, sanctuaryCoastDoorOn, sanctuaryHrefFrom, sanctuaryStoryDoorOn,
} from './door';
import { COAST_GATE_AT, COAST_GATE_DRAWS, COAST_GATE_R, coastGateUi, nearCoastGate, type GateSignPlace } from './coastGate';
import { closeCoastGate, coastGateFrame, disposeCoastGates, mountCoastGate } from './coastGateView';
import { CoastGateCard } from './CoastGateCard';

const withKnobs = <T,>(v: Record<string, number>, f: () => T): T => {
  setFeelUser(true); setFeelSession(null);
  for (const [k, x] of Object.entries(v)) setFeelOverride(k, x);
  try { return f(); } finally { for (const k of Object.keys(v)) resetFeelOverride(k); setFeelUser(false); }
};
const ENDING = {
  chapterId: 'ch01', chapterNumber: 1, chapterTitle: 'A chapter', placeholder: false, recap: null, xp: 10, level: 2, spells: [], unlocked: [],
  next: null, continued: null, draft: false,
} as unknown as ChapterEnding;
const endCard = () => renderToStaticMarkup(createElement(StoryEndCard, { ending: ENDING, exit: { href: '/play', label: 'Back to Play' }, onExplore: () => {} }));
const mode = readFileSync('lib/babylon/modes/CoastZoneMode.ts', 'utf8');
const coastPage = readFileSync('app/play/coast/stage.tsx', 'utf8');
const loader = readFileSync('app/play/sanctuary/loader.tsx', 'utf8');

describe('the Sanctuary\'s doors from the story and the Coast (lane/sanctuary-finish)', () => {
  it('ship ON beside sanctuary.doorsOn, with the plan\'s words, and each says where it came from', () => {
    expect([SANCTUARY_COAST_DOOR_ON, SANCTUARY_STORY_DOOR_ON]).toEqual([1, 1]);
    expect(sanctuaryCoastDoorOn() && sanctuaryStoryDoorOn()).toBe(true);
    expect(SANCTUARY_DOOR_WORDS).toBe('Visit the Sanctuary');
    expect(sanctuaryHrefFrom('coast')).toBe('/play/sanctuary?from=coast');
    expect(sanctuaryHrefFrom('story')).toBe('/play/sanctuary?from=story');
  });

  it('the garden\'s corner link goes back where the door was: the Coast, the story; the city\'s own first; else Play', () => {
    expect(sanctuaryBackFor('?from=coast')).toEqual({ href: '/play/coast?from=sanctuary&spot=sanctuary.gate', label: 'Coast' });
    expect(sanctuaryBackFor('?from=story')).toEqual({ href: '/play/adventure?from=sanctuary', label: 'Story' });
    expect(sanctuaryBackFor('?from=elsewhere')).toBeNull();
    expect(sanctuaryBackFor('')).toBeNull();
    expect(loader).toContain('cityBackFor(window.location.search) ?? sanctuaryBackFor(window.location.search)');
  });

  it('the end card: one "Visit the Sanctuary" button under the way out, gone with either switch at 0', () => {
    expect(endCard()).toMatch(/<a href="\/play\/sanctuary\?from=story" data-testid="story-end-sanctuary"[^>]*>Visit the Sanctuary<\/a>/);
    expect(endCard()).toContain('story-end-exit');   // the way out is still there
    expect(withKnobs({ 'sanctuary.storyDoorOn': 0 }, endCard)).not.toContain('story-end-sanctuary');
    expect(withKnobs({ 'sanctuary.doorsOn': 0 }, endCard)).not.toContain('story-end-sanctuary');
  });

  it('the gate sign stands on the sand by the Landing: walkable, off the jetty, clear of the boat, the town and every Coast spot', () => {
    const [x, z] = COAST_GATE_AT, dock = DECKS[0];
    expect(walkable(x, z)).toBe(true);
    expect(Math.abs(x - dock.maxX)).toBeLessThan(8);   // by the Landing's beach end
    expect(z + COAST_GATE_R * 0.7).toBeLessThan(dock.minZ);   // its ring is off the boards
    for (const s of ALL_SPOTS) expect(Math.hypot(s.at[0] - x, s.at[1] - z), s.id).toBeGreaterThan(s.radius + COAST_GATE_R);
    for (const t of townSolids()) expect(x < t.minX - COAST_GATE_R || x > t.maxX + COAST_GATE_R || z < t.minZ - COAST_GATE_R || z > t.maxZ + COAST_GATE_R).toBe(true);
    expect(ZONE_SPOTS.map((s) => s.id)).toEqual(['dock.venice']);   // the Coast's own spots are not touched
    expect(nearCoastGate(x + COAST_GATE_R - 0.1, z)).toBe(true);
    expect(nearCoastGate(x + COAST_GATE_R + 0.1, z)).toBe(false);
  });

  it('draws nothing on the Coast (its Landing is at PLACE_DRAWS): no mesh, no texture; the sign is a label; the card shows only at the gate', () => {
    expect(COAST_GATE_DRAWS).toBe(0);
    const scene = new Scene(new NullEngine());
    const before = [scene.meshes.length, scene.textures.length, scene.materials.length];
    withKnobs({ 'sanctuary.coastDoorOn': 0 }, () => mountCoastGate(scene));
    coastGateFrame(scene, COAST_GATE_AT[0], COAST_GATE_AT[1]);
    expect(coastGateUi.getSnapshot()).toBe(false);   // switch off: no gate, no card
    mountCoastGate(scene);
    expect([scene.meshes.length, scene.textures.length, scene.materials.length]).toEqual(before);
    coastGateFrame(scene, COAST_GATE_AT[0], COAST_GATE_AT[1]);
    expect(coastGateUi.getSnapshot()).toBe(true);
    expect(coastGateUi.getPlace().show).toBe(false);   // no canvas under node: the label stays hidden, nothing throws
    const sign = renderToStaticMarkup(createElement(CoastGateCard, { show: true }));
    expect(sign).toMatch(/href="\/play\/sanctuary\?from=coast"[^>]*data-testid="coast-to-sanctuary"/);
    expect(sign).toMatch(/data-testid="coast-sanctuary-sign"[^>]*style="display:none"[^>]*class="pointer-events-none /);
    expect(renderToStaticMarkup(createElement(CoastGateCard, { show: false }))).toBe('');
    coastGateFrame(scene, 0, 0);
    expect(coastGateUi.getSnapshot()).toBe(false);
    expect(renderToStaticMarkup(createElement(CoastGateCard, { show: true }))).not.toContain('coast-to-sanctuary');
    disposeCoastGates();
    coastGateFrame(scene, COAST_GATE_AT[0], COAST_GATE_AT[1]);
    expect(coastGateUi.getSnapshot()).toBe(false);   // disposed: gone
    scene.dispose();
  });

  it('each Coast scene\'s gate closes with its own zone: an older scene closing late leaves the newer gate and its label alone', () => {
    const older = new Scene(new NullEngine()), newer = new Scene(new NullEngine());
    mountCoastGate(older); mountCoastGate(newer);
    closeCoastGate(older, false);   // the older zone closes after the newer one became current
    coastGateFrame(older, COAST_GATE_AT[0], COAST_GATE_AT[1]);
    expect(coastGateUi.getSnapshot()).toBe(false);   // the older scene's gate is gone
    coastGateFrame(newer, COAST_GATE_AT[0], COAST_GATE_AT[1]);
    expect(coastGateUi.getSnapshot()).toBe(true);    // the newer one still stands
    closeCoastGate(newer, true);    // the current zone closes: its gate goes and the label resets
    expect(coastGateUi.getSnapshot()).toBe(false);
    coastGateFrame(newer, COAST_GATE_AT[0], COAST_GATE_AT[1]);
    expect(coastGateUi.getSnapshot()).toBe(false);
    older.dispose(); newer.dispose();
  });

  it('the label moves without a render, and only when it moved half a pixel or showed or hid', () => {
    const seen: GateSignPlace[] = [];
    const off = coastGateUi.onPlace((p) => seen.push(p));
    seen.length = 0;
    coastGateUi.place({ show: true, x: 10, y: 20 });
    coastGateUi.place({ show: true, x: 10.2, y: 20.3 });   // under half a pixel: no move
    coastGateUi.place({ show: true, x: 11, y: 20 });
    coastGateUi.place({ show: false, x: 0, y: 0 });
    coastGateUi.place({ show: false, x: 5, y: 5 });   // still hidden: nothing
    off();
    coastGateUi.place({ show: true, x: 1, y: 1 });   // unsubscribed
    expect(seen).toEqual([{ show: true, x: 10, y: 20 }, { show: true, x: 11, y: 20 }, { show: false, x: 0, y: 0 }]);
    coastGateUi.place({ show: false, x: 0, y: 0 });
  });

  it('the Coast hooks it with one call each (load, the spot check, each zone\'s close) and its page with one card', () => {
    expect(mode.match(/mountCoastGate\(scene\)/g)?.length).toBe(1);
    expect(mode.match(/coastGateFrame\(ctx\.scene, me\.pos\.x, me\.pos\.z\)/g)?.length).toBe(1);
    // lane/movement-depth closes each scene with its own zone (closeZone), so the gate closes per scene there, not all at once in dispose
    expect(mode.match(/closeCoastGate\(scene, wasCurrent\)/g)?.length).toBe(1);
    expect(coastPage).toContain('<CoastGateCard show={phase === \'playing\' && !panelOpen && !spot} />');
  });
});
