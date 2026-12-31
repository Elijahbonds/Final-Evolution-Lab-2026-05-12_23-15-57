// lane/fel-quality-phase1 (2026-12-21): FEL Quality Phase 1 — Track 1 quick wins (T1.1 … T1.9c) and quality plan items #2 … #6.
//
// Every new behaviour sits behind a NEW switch that ships 0. This one file holds the lane's proof:
//   1. every switch is in the catalogue, ships 0, equals its module's exported constant, and sits at the end of its group;
//   2. with the switch at 0 the thing it guards is exactly what it was (the old strings, numbers and markup, letter for letter);
//   3. with the switch at 1 the new behaviour is there, and only where it was asked for.
// What a test here cannot show is the rendered picture (the deck on a real phone, the camera's framing, the ink on a body): those are
// listed in the lane report as needing live frames.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, beforeEach } from 'vitest';
import { createElement, isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FEEL_KNOBS, FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { feel, resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import type { InputBus } from '@/lib/babylon/core/InputBus';

import * as TQW from '@/lib/babylon/ui/touchQuickWins';
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import * as SH from '@/lib/ui/sanctuaryHint';
import * as MMP from '@/lib/adventure/venice/minimapPaths';
import { MiniMap, toMap } from '@/app/play/venice/wayfinding';
import { BOARDWALK_ROW } from '@/lib/adventure/venice/hubSolids';
import { RING_CHEVRON_FIT, TAG_TEX_PX, ringChevronPoints } from '@/lib/babylon/visual/PlayerRing';
import { PHONE_FEET_POOL, PHONE_FEET_POOL_STRONG, POOL_PROFILE, POOL_STRONG_FEET, POOL_STRONG_PROFILE, feetPoolLook } from '@/lib/babylon/visual/contactShadow';
import * as INK from '@/lib/babylon/visual/AnimeInk';
import { KIT_SEAM_FIX, SEAM_NEAR_M, computeBodyMask, kitSeamFixOn, type MaskInput } from '@/lib/babylon/core/bodyMask';
import { EVO_CHIP_COMPACT, evoChipCompactOn, evoPillText, evoTraitShown } from '@/lib/babylon/hoops/evoChip';
import { HoopsEvoHud } from '@/components/games/hoops-evo';
import { CONTROLS_DEFENCE, HINT_DEFENCE, SHORT_DEFENCE_HINT, hintFor, type HintState } from '@/lib/babylon/modes/onevoneRules';
import { DEFENCE_HINT_SHORT as HINT_DEFENCE_SHORT, defenceHintShown } from '@/lib/ui/defenceHint';
import { isStaticControlsHint } from '@/lib/babylon/ui/staticControls';
import * as CAM from '@/lib/babylon/core/HighSidelineCam';
import * as SAFE from '@/lib/ui/hudSafeZones';
import { HudLine } from '@/components/games/tv-hud';
import { BoostGauge } from '@/components/games/boost-hud';
import { HUD_STRAY_ICON_FIX, strayIconFixOn } from '@/lib/babylon/visual/strayIcon';
import { RING_GLYPH_MESH, RING_MESH, setRingGlyph, type GlyphMesh } from '@/lib/babylon/modes/rideHud';
import { readPlayerIcon } from '@/lib/babylon/visual/playerIcon';
import { PLACEHOLDER_SWEEP, sweepPlaceholder } from '@/lib/ui/placeholderTags';
import * as DUEL from '@/lib/babylon/visual/duelRivalClean';
import * as PS from '@/lib/ui/pauseSheet';
import { PauseActionsContext, PauseSheet, fallbackPauseActions } from '@/components/games/pause-sheet';
import { SplashCard } from '@/components/games/boot-splash';
import { PAUSED_HEADLINE } from '@/components/games/paused-layer';

// ── the harness: this device, with the panel open on an unpaid playtest, holding one switch at 1 ─────────────────────────────────
const g = globalThis as unknown as Record<string, unknown>;
const saved = { window: g.window, navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator') };
const store = new Map<string, string>();
function fakeWindow(search = '', w = 390, h = 844): void {
  g.window = {
    innerWidth: w, innerHeight: h, ontouchstart: null, location: { search, href: `https://fel.test/play${search}`, pathname: '/play' },
    matchMedia: () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }),
    addEventListener: () => {}, removeEventListener: () => {},
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } },
  };
  Object.defineProperty(globalThis, 'navigator', { value: { maxTouchPoints: 5, userAgent: '' }, configurable: true, writable: true });
}
/** Turn switches on the way the owner's panel does. */
function on(...ids: string[]): void {
  if (!g.window) fakeWindow();
  setFeelUser(true); setFeelSession(null);
  for (const id of ids) expect(setFeelOverride(id, 1), id).toBe(1);
}
afterEach(() => {
  resetFeelForTests(); store.clear(); g.window = saved.window;
  if (saved.navigator) Object.defineProperty(globalThis, 'navigator', saved.navigator); else delete g.navigator;
});
/** On since 2026-12-30 (lane/switch-on-2 and lane/switch-on-world, the owner: "Yes turn those switches on"). The "0:" cases below still hold what 0 draws,
 *  so every case starts with these at 0 and turns on what it names. The catalogue case reads the shipped values (`shipped`). */
const SHIPS_ON = ['touch.hideHollowSlots', 'touch.tagsInside', 'look.ringChevronFit', 'look.phoneFeetPoolStrong', 'hud.evoChipCompact', 'hud.shortDefenceHint', 'hud.strayIconFix', 'hoops.cam2kHigh', 'hoops.highCamUprightPreset', 'ui.hudSafeZones',
  'touch.hideWalkHubDpad', 'venue.veniceMinimapPaths', 'ui.placeholderSweep'];
beforeEach(() => { fakeWindow(); setFeelUser(true); setFeelSession(null); for (const id of SHIPS_ON) setFeelOverride(id, 0); });
const shipped = (id: string): 0 | 1 => (SHIPS_ON.includes(id) ? 1 : 0);
const read = (p: string): string => readFileSync(p, 'utf8');
/** A component's returned element tree (its own JSX), for pressing a button with no DOM. */
function treeOf(render: () => ReactNode): ReactNode {
  const box: { el?: ReactNode } = {};
  const Probe = (): null => { box.el = render(); return null; };
  renderToStaticMarkup(createElement(Probe));
  return box.el;
}
function buttons(node: ReactNode, out: { action: string; onClick: () => void }[] = []): { action: string; onClick: () => void }[] {
  if (Array.isArray(node)) { for (const n of node) buttons(n, out); return out; }
  if (!isValidElement(node)) return out;
  const p = node.props as Record<string, unknown>;
  if (node.type === 'button' && typeof p['data-pause-action'] === 'string') out.push({ action: p['data-pause-action'] as string, onClick: p.onClick as () => void });
  buttons(p.children as ReactNode, out);
  return out;
}

// ── 1. the catalogue ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const SWITCHES: readonly { id: string; constant: number; source: string; group: string }[] = [
  // Track 1 quick wins
  { id: 'touch.hideHollowSlots', constant: TQW.TOUCH_HIDE_HOLLOW_SLOTS, source: 'lib/babylon/ui/touchQuickWins.ts TOUCH_HIDE_HOLLOW_SLOTS', group: 'Hoops · touch' },
  { id: 'touch.hideWalkHubDpad', constant: TQW.TOUCH_HIDE_WALK_HUB_DPAD, source: 'lib/babylon/ui/touchQuickWins.ts TOUCH_HIDE_WALK_HUB_DPAD', group: 'Hoops · touch' },
  { id: 'ui.sanctuaryHintLift', constant: SH.SANCTUARY_HINT_LIFT, source: 'lib/ui/sanctuaryHint.ts SANCTUARY_HINT_LIFT', group: 'Hoops · screen' },
  { id: 'venue.veniceMinimapPaths', constant: MMP.VENICE_MINIMAP_PATHS, source: 'lib/adventure/venice/minimapPaths.ts VENICE_MINIMAP_PATHS', group: 'Hoops · phone budget' },
  { id: 'look.ringChevronFit', constant: RING_CHEVRON_FIT, source: 'lib/babylon/visual/PlayerRing.ts RING_CHEVRON_FIT', group: 'Look · light and shadow' },
  { id: 'look.phoneFeetPoolStrong', constant: PHONE_FEET_POOL_STRONG, source: 'lib/babylon/visual/contactShadow.ts PHONE_FEET_POOL_STRONG', group: 'Look · light and shadow' },
  { id: 'art.inkDaylightSoft', constant: INK.INK_DAYLIGHT_SOFT, source: 'lib/babylon/visual/AnimeInk.ts INK_DAYLIGHT_SOFT', group: 'Art · players' },
  { id: 'art.kitSeamFix', constant: KIT_SEAM_FIX, source: 'lib/babylon/core/bodyMask.ts KIT_SEAM_FIX', group: 'Art · players' },
  { id: 'hud.evoChipCompact', constant: EVO_CHIP_COMPACT, source: 'lib/babylon/hoops/evoChip.ts EVO_CHIP_COMPACT', group: 'Hoops · screen' },
  { id: 'touch.tagsInside', constant: TQW.TOUCH_TAGS_INSIDE, source: 'lib/babylon/ui/touchQuickWins.ts TOUCH_TAGS_INSIDE', group: 'Hoops · touch' },
  { id: 'hud.shortDefenceHint', constant: SHORT_DEFENCE_HINT, source: 'lib/babylon/modes/onevoneRules.ts SHORT_DEFENCE_HINT', group: 'Hoops · screen' },
  // quality plan, phase 1
  { id: 'hoops.cam2kHigh', constant: CAM.HOOPS_CAM_2K_HIGH, source: 'lib/babylon/core/HighSidelineCam.ts HOOPS_CAM_2K_HIGH', group: 'Hoops · camera' },
  { id: 'ui.hudSafeZones', constant: SAFE.HUD_SAFE_ZONES, source: 'lib/ui/hudSafeZones.ts HUD_SAFE_ZONES', group: 'Screens · phone' },
  { id: 'hud.strayIconFix', constant: HUD_STRAY_ICON_FIX, source: 'lib/babylon/visual/strayIcon.ts HUD_STRAY_ICON_FIX', group: 'Screens · phone' },
  { id: 'ui.placeholderSweep', constant: PLACEHOLDER_SWEEP, source: 'lib/ui/placeholderTags.ts PLACEHOLDER_SWEEP', group: 'Screens · phone' },
  { id: 'art.duelRivalClean', constant: DUEL.DUEL_RIVAL_CLEAN, source: 'lib/babylon/visual/duelRivalClean.ts DUEL_RIVAL_CLEAN', group: 'Art · players' },
  { id: 'ui.pauseSheet', constant: PS.PAUSE_SHEET, source: 'lib/ui/pauseSheet.ts PAUSE_SHEET', group: 'Screens · phone' },
];

describe('fel-quality-phase1: every new switch is in the catalogue, and ships as the owner chose', () => {
  it('the eleven Track 1 switches and the six phase 1 switches: 17, each named once', () => {
    expect(SWITCHES.length).toBe(17);
    expect(new Set(SWITCHES.map((s) => s.id)).size).toBe(17);
  });
  for (const s of SWITCHES) {
    it(`${s.id}: a 0/1 switch, def = its module's constant, read the same by everyone`, () => {
      const k = FEEL_KNOB_BY_ID.get(s.id);
      expect(k, `${s.id} is not in FEEL_KNOBS`).toBeDefined();
      resetFeelForTests(); store.clear();
      expect(s.constant).toBe(shipped(s.id));
      expect(k!.def).toBe(s.constant);
      expect([k!.min, k!.max, k!.step]).toEqual([0, 1, 1]);
      expect(k!.source).toBe(s.source);
      expect(k!.group).toBe(s.group);
      const [file, name] = s.source.split(' ');
      expect(read(file)).toMatch(new RegExp(`export const ${name} = ${shipped(s.id)};`));
      expect(feel(s.id, s.constant)).toBe(shipped(s.id));
    });
  }
  it('each row was APPENDED: in its group, the lane\'s rows come after every row that was there before', () => {
    const mine = new Set(SWITCHES.map((s) => s.id));
    for (const group of new Set(SWITCHES.map((s) => s.group))) {
      const rows = FEEL_KNOBS.filter((k) => k.group === group).map((k) => k.id);
      const first = rows.findIndex((id) => mine.has(id));
      expect(first, group).toBeGreaterThan(0);
      expect(rows.slice(first).every((id) => mine.has(id)), `${group}: ${rows.slice(first).join(', ')}`).toBe(true);
    }
  });
  it('no switch of this lane is read by the files that belong to other owners (the Venice dunk, the endless karate run)', () => {
    for (const f of ['lib/babylon/modes/DunkMode.ts', 'lib/babylon/modes/KarateEndlessMode.ts', 'lib/babylon/nexus/veniceBoardwalk.ts']) {
      const src = read(f);
      for (const s of SWITCHES) expect(src.includes(`'${s.id}'`), `${f} reads ${s.id}`).toBe(false);
      expect(src).not.toContain('fel-quality-phase1');
    }
  });
  it('player-facing words added by the lane name no console or other company\'s game', () => {
    const words = [Object.values(PS.PAUSE_SHEET_COPY).join(' '), HINT_DEFENCE_SHORT, ...SWITCHES.map((s) => `${FEEL_KNOB_BY_ID.get(s.id)!.label} ${FEEL_KNOB_BY_ID.get(s.id)!.hint}`)].join(' ');
    expect(words).not.toMatch(/nintendo|pok[eé]mon|playstation|xbox|switch pro|mixamo|2k\b/i);
  });
});

// ── 2. Track 1: the touch deck (T1.1, T1.2, T1.9b) ───────────────────────────────────────────────────────────────────────────────
const deck = (modeId: string, w = 390, h = 844): string => {
  if (!g.window) fakeWindow('', w, h);
  return renderToStaticMarkup(createElement(TouchOverlay, { bus: { emit: () => {}, gamepadActive: false } as unknown as InputBus, modeId, visible: true }));
};
const DASHED_SLOT = 'pointer-events-none h-[64px] w-[64px] rounded-full border border-dashed border-white opacity-30';
const DASHED_STICK = 'pointer-events-none h-24 w-24 rounded-full border border-dashed border-white opacity-30';
const OLD_VERB = 'h-[64px] w-[64px] touch-none select-none rounded-full border-2 text-[12px] font-black tracking-wide text-white transition-transform duration-75 active:scale-90 active:brightness-150';
const count = (html: string, needle: string): number => html.split(needle).length - 1;

describe('T1.1 touch.hideHollowSlots', () => {
  it('0: the class strings the deck draws are the old ones, letter for letter', () => {
    expect(TQW.HOLLOW_SLOT_CLASS).toBe(DASHED_SLOT);
    expect(TQW.HOLLOW_STICK_CLASS).toBe(DASHED_STICK);
    expect(TQW.VERB_CLASS).toBe(OLD_VERB);
    expect(TQW.hideHollowSlotsOn()).toBe(false);
  });
  it('0: a walk hub draws its two unbound slots (and its unread right stick) as dashed rings', () => {
    for (const m of ['sanctuary', 'venice_hub']) {
      const html = deck(m);
      expect(count(html, DASHED_SLOT), m).toBe(2);
      expect(html, m).not.toContain('data-hollow-hidden');
      expect(html, m).toContain('>JUMP</button>'); expect(html, m).toContain('>DASH</button>');
    }
  });
  it('1: no dashed ring; each hollow keeps its box (64 px slot, 96 px stick) and cannot be pressed; the bound buttons and SLOT_POS are untouched', () => {
    const before = deck('sanctuary');
    on('touch.hideHollowSlots');
    const html = deck('sanctuary');
    expect(html).not.toContain('border-dashed border-white opacity-30');
    expect(count(html, `data-hollow-hidden="true" class="${TQW.HOLLOW_SLOT_HIDDEN_CLASS}"`)).toBe(2);
    expect(count(html, 'data-hollow-hidden')).toBe(count(before, DASHED_SLOT) + count(before, DASHED_STICK));
    expect(TQW.HOLLOW_SLOT_HIDDEN_CLASS).toContain('pointer-events-none'); expect(TQW.HOLLOW_SLOT_HIDDEN_CLASS).toContain('h-[64px] w-[64px]');
    expect(TQW.HOLLOW_STICK_HIDDEN_CLASS).toContain('h-24 w-24');
    // the four slot wrappers are where they were
    for (const pos of ['absolute left-1/2 top-0 -translate-x-1/2', 'absolute left-0 top-1/2 -translate-y-1/2', 'absolute right-0 top-1/2 -translate-y-1/2', 'absolute left-1/2 bottom-0 -translate-x-1/2']) {
      expect(before).toContain(pos); expect(html).toContain(pos);
    }
    expect(html).toContain('>JUMP</button>'); expect(html).toContain('>DASH</button>');
  });
  it('1: a deck with nothing hollow is unchanged', () => {
    const before = deck('onevone');
    on('touch.hideHollowSlots');
    if (!before.includes('border-dashed border-white opacity-30')) expect(deck('onevone')).toBe(before);
    else expect(deck('onevone')).not.toContain('border-dashed border-white opacity-30');
  });
});

describe('T1.2 touch.hideWalkHubDpad', () => {
  it('the walk-only hubs are the four that clear the partner, the fuse and the spell slot; Adventure is not one', () => {
    expect([...TQW.WALK_HUB_DPAD_MODES].sort()).toEqual(['city', 'coast_zone', 'sanctuary', 'venice_hub']);
    expect(TQW.WALK_HUB_DPAD_MODES.has('adventure')).toBe(false); expect(TQW.WALK_HUB_DPAD_MODES.has('adventure_br')).toBe(false);
    for (const f of ['lib/babylon/modes/VeniceHubMode.ts', 'lib/babylon/modes/CoastZoneMode.ts', 'lib/babylon/modes/SanctuaryMode.ts']) {
      const src = read(f);
      expect(src, f).toContain('inp.partner = false; inp.fuse = false;'); expect(src, f).toContain('inp.magicSlot = null;');
    }
    expect(read('lib/babylon/modes/CityMode.ts')).toContain('makeHubMode');
  });
  it('0: every hub draws its d-pad, as before', () => {
    for (const m of TQW.WALK_HUB_DPAD_MODES) {
      expect(TQW.hideWalkHubDpad(m)).toBe(false);
      const html = deck(m);
      expect(html, m).toContain('data-dpad="up"'); expect(html, m).not.toContain('data-dpad-hidden');
    }
  });
  it('1: the four hubs draw an invisible 72 px box in the d-pad\'s place (the stick keeps its place); Adventure keeps its d-pad', () => {
    const before = deck('sanctuary');
    on('touch.hideWalkHubDpad');
    for (const m of TQW.WALK_HUB_DPAD_MODES) {
      expect(TQW.hideWalkHubDpad(m)).toBe(true);
      const html = deck(m);
      expect(html, m).not.toContain('data-dpad="up"');
      expect(html, m).toContain('data-dpad-hidden="true" class="pointer-events-none h-[72px] w-[72px]"');
      expect(html, m).not.toContain('data-fel-deck-slot');   // no hint is portalled into a hub
    }
    for (const m of ['adventure', 'adventure_br', 'tennis']) {
      expect(TQW.hideWalkHubDpad(m)).toBe(false);
      expect(deck(m), m).toContain('data-dpad="up"');
    }
    // the stick after the box is the same markup as the stick after the d-pad
    const stickOf = (html: string) => html.slice(html.indexOf('MOVE') - 400, html.indexOf('MOVE') + 20).replace(/^.*?(<div[^>]*(data-float-stick|h-24 w-24)[^]*)$/, '$1');
    expect(stickOf(deck('sanctuary'))).toBe(stickOf(before));
  });
});

describe('T1.9b touch.tagsInside', () => {
  it('0: a tag is drawn above the button and the button keeps its 12 px class', () => {
    expect(TQW.verbTagPlace('HOLD')).toEqual({ above: true, inside: false, buttonClass: OLD_VERB });
    expect(TQW.verbTagPlace('')).toEqual({ above: false, inside: false, buttonClass: OLD_VERB });
    const html = deck('velocitykart');
    expect(html).toContain('absolute -top-3 left-1/2 -translate-x-1/2');
    expect(html).not.toContain('data-tag-inside');
  });
  it('1: the tag is inside the button under its label, both at the 12 px floor with tight lines; a button with no tag is unchanged; the swipe cues stay', () => {
    const before = deck('velocitykart');
    const tagged = count(before, 'absolute -top-3 left-1/2 -translate-x-1/2');
    expect(tagged).toBeGreaterThan(0);
    on('touch.tagsInside');
    expect(TQW.verbTagPlace('HOLD UP')).toEqual({ above: false, inside: true, buttonClass: TQW.VERB_CLASS_TAGGED });
    expect(TQW.verbTagPlace('').buttonClass).toBe(OLD_VERB);
    expect(TQW.VERB_CLASS_TAGGED).toBe(`${OLD_VERB} leading-none`);
    // the readability floor (docs/READABLE.md): nothing under 12 px, though the spec asked for 11 / 9
    for (const c of [TQW.VERB_CLASS_TAGGED, TQW.TAG_INSIDE_CLASS]) { expect(c).toContain('text-[12px]'); expect(c).not.toMatch(/text-\[(9|10|11)px\]/); }
    const html = deck('velocitykart');
    expect(html).not.toContain('absolute -top-3 left-1/2 -translate-x-1/2');
    expect(count(html, `<span data-tag-inside="true" class="${TQW.TAG_INSIDE_CLASS}">`)).toBe(tagged);
    expect(html).toMatch(/<span data-tag-inside="true"[^>]*>HOLD<\/span><\/button>/);
    expect(TQW.TAG_INSIDE_CLASS).toBe('mt-0.5 block text-[12px] leading-none tracking-normal opacity-80');
    // the pass button's LOB / BOUNCE cues are not tags
    const src = read('lib/babylon/ui/TouchOverlay.tsx');
    expect(src).toContain('↑ LOB'); expect(src).toContain('↓ BOUNCE');
  });
});

// ── T1.3 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('T1.3 ui.sanctuaryHintLift', () => {
  it('0: the hint is at bottom-[11rem], touch or not', () => {
    expect(SH.sanctuaryHintBottom(true)).toBe('bottom-[11rem]');
    expect(SH.sanctuaryHintBottom(false)).toBe('bottom-[11rem]');
    expect(SH.sanctuaryHintBottom(true, false)).toBe('bottom-[11rem]');
  });
  it('1: on a touch screen it clears the 252 px column by 16 px (16.75 rem above the deck\'s own inset); no touch, no change', () => {
    on('ui.sanctuaryHintLift');
    expect(SH.sanctuaryHintBottom(true)).toBe('bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+16.75rem)]');
    expect(SH.sanctuaryHintBottom(false)).toBe('bottom-[11rem]');
    expect(16.75 * 16).toBe(96 + 8 + 148 + 16);   // the stick, the gap, the diamond, and 16 px clear
  });
  it('the stage draws the line through the helper, keeps md:bottom-6 and its words', () => {
    const src = read('app/play/sanctuary/stage.tsx');
    expect(src).toContain('absolute inset-x-4 ${sanctuaryHintBottom(touch)} mx-auto max-w-sm rounded-2xl bg-black/50 p-2 text-center text-base text-white/90 md:bottom-6');
    expect(src).toContain('Walk up to a creature to say hello. Stand under a fruit tree to pick fruit.');
    expect(src).not.toContain('inset-x-4 bottom-[11rem]');
  });
});

// ── T1.4 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('T1.4 venue.veniceMinimapPaths', () => {
  const map = (): string => renderToStaticMarkup(createElement(MiniMap, { active: null }));
  it('0: the mini-map has no path layer (the courts follow the background at once)', () => {
    const html = map();
    expect(MMP.minimapPathsOn()).toBe(false);
    expect(html).not.toContain('data-minimap');
    expect(html).toMatch(/opacity="0\.18"(\/>|><\/rect>)<g>/);
  });
  it('the geometry is the world\'s own: the bike path x 34..42 over the whole area, the boardwalk row, two corridors and the gap', () => {
    const p = MMP.minimapPaths();
    expect([p.bike.minX, p.bike.maxX, p.bike.minZ, p.bike.maxZ]).toEqual([34, 42, -142, 14]);
    expect(p.boardwalk).toEqual({ minX: BOARDWALK_ROW.minX, maxX: BOARDWALK_ROW.maxX, minZ: BOARDWALK_ROW.minZ, maxZ: BOARDWALK_ROW.maxZ });
    expect(p.routes.map((l) => [l.x1, l.z1, l.x2, l.z2])).toEqual([[-46, -142, -46, 14], [-6, -142, -6, 14], [-110, -69, 46, -69]]);
  });
  it('1: the band, the row and three dashed routes are drawn, inside the 112 px map and UNDER the courts', () => {
    on('venue.veniceMinimapPaths');
    const html = map();
    expect(count(html, 'data-minimap-bikepath')).toBe(1); expect(count(html, 'data-minimap-boardwalk')).toBe(1); expect(count(html, 'data-minimap-route')).toBe(3);
    expect(html).toContain('fill="#5A5F66" opacity="0.55"'); expect(html).toContain('fill="#C7BBA6" stroke="#8a7a60" stroke-width="1"');
    expect(html).toContain('stroke-dasharray="3 3"');
    expect(html.indexOf('data-minimap-paths')).toBeLessThan(html.indexOf('#3B6E8F'));   // before the first court
    const [x1, y1] = toMap(34, -142), [x2, y2] = toMap(42, 14);
    for (const v of [x1, y1, x2, y2]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(112); }
    expect(x2).toBeGreaterThan(x1);
  });
});

// ── T1.5 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('T1.5 look.ringChevronFit', () => {
  it('0: the old points (the tip at y 292, off the 256 px texture)', () => {
    expect(ringChevronPoints()).toEqual([[96, 236], [160, 236], [128, 292]]);
    expect(ringChevronPoints(false)).toEqual([[96, 236], [160, 236], [128, 292]]);
  });
  it('1: a whole 48 x 22 px triangle inside the texture, its tip 4 px from the foot; nothing drawn on the last row', () => {
    on('look.ringChevronFit');
    const p = ringChevronPoints();
    expect(p).toEqual([[104, 230], [152, 230], [128, 252]]);
    expect(TAG_TEX_PX).toBe(256);
    for (const [x, y] of p) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(TAG_TEX_PX); expect(y).toBeLessThanOrEqual(TAG_TEX_PX - 4); }
    expect(p[1][0] - p[0][0]).toBe(48); expect(p[2][1] - p[0][1]).toBe(22);
  });
  it('the plane and its texture keep their size', () => {
    const src = read('lib/babylon/visual/PlayerRing.ts');
    expect(src).toContain("MeshBuilder.CreatePlane('player_tag', { width: 0.42, height: 0.42 }");
    expect(src).toContain("new DynamicTexture('player_tag_tex', { width: 256, height: 256 }");
  });
});

// ── T1.6 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('T1.6 look.phoneFeetPoolStrong', () => {
  it('0: the pool is look.phoneFeetPool and the old profile, and the shipped look.phoneFeetPool is not touched', () => {
    expect(PHONE_FEET_POOL).toBe(0.6); expect(FEEL_KNOB_BY_ID.get('look.phoneFeetPool')!.def).toBe(0.6); expect(POOL_PROFILE).toBe(1.6);
    for (const f of [0, 0.3, 0.6, 1]) expect(feetPoolLook(f, false)).toEqual({ feet: f, profile: 1.6 });
  });
  it('1: at least 0.8 dark, profile 1.3 (a wider flat core); a darker setting is kept', () => {
    expect([POOL_STRONG_FEET, POOL_STRONG_PROFILE]).toEqual([0.8, 1.3]);
    expect(feetPoolLook(0.6, true)).toEqual({ feet: 0.8, profile: 1.3 });
    expect(feetPoolLook(0.95, true)).toEqual({ feet: 0.95, profile: 1.3 });
    // a wider core: at 70 % of the radius the strong profile is the darker of the two
    const a = (r: number, prof: number) => (1 - r * r) ** prof;
    expect(a(0.7, POOL_STRONG_PROFILE)).toBeGreaterThan(a(0.7, POOL_PROFILE));
  });
  it('it is read where the phone\'s pool is made, and nowhere on the desktop path', () => {
    const src = read('lib/babylon/visual/contactShadow.ts');
    expect(src).toContain("const { feet, profile } = feetPoolLook(Math.max(0, Math.min(1, urlLook('look.phoneFeetPool') ?? feel('look.phoneFeetPool', PHONE_FEET_POOL))), !isKeptMode(sceneModeId(scene)) && feetPoolStrong());");   // not in the four kept modes
    expect(count(src, 'feetPoolStrong()')).toBe(1);
    expect(src).toContain("discMesh(scene, 'fel_discs_contact', 0.5, feet > 0, profile)");
  });
});

// ── T1.7 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const MOODS = ['goldenHour', 'daylight', 'dojoWarm', 'nightGame', 'alpine', 'overcast', 'dusk', 'indoorArena'];
interface FakeInked { renderOutline: boolean; outlineColor: { toHexString(): string } | null; outlineWidth: number; material: null }
const fakeMesh = (): FakeInked => ({ renderOutline: false, outlineColor: null, outlineWidth: 0, material: null });
describe('T1.7 art.inkDaylightSoft', () => {
  it('0: every mood draws the indigo line at 1.5 cm', () => {
    for (const m of [...MOODS, null]) { const l = INK.inkLookFor(m, false, ''); expect([l.hex, l.width], String(m)).toEqual(['#1a1230', 0.015]); }
    expect(INK.inkLookFor('daylight').hex).toBe('#1a1230');   // the default read: off
    const mesh = fakeMesh();
    INK.inkCharacter([mesh as never]);
    expect(mesh.outlineColor!.toHexString().toLowerCase()).toBe('#1a1230'); expect(mesh.outlineWidth).toBe(INK.INK_WIDTH); expect(INK.INK_WIDTH).toBe(0.015);
  });
  it('1: daylight, alpine and overcast draw a slate line at 1.2 cm; golden hour, dusk, night, the arena and the dojo keep the indigo line', () => {
    on('art.inkDaylightSoft');
    for (const m of MOODS) {
      const l = INK.inkLookFor(m);
      if (['daylight', 'alpine', 'overcast'].includes(m)) expect([l.hex, l.width], m).toEqual(['#2b2f3a', 0.012]);
      else expect([l.hex, l.width], m).toEqual(['#1a1230', 0.015]);
    }
    const mesh = fakeMesh();
    INK.inkCharacter([mesh as never], 'anime', INK.inkLookFor('daylight'));
    expect(mesh.outlineColor!.toHexString().toLowerCase()).toBe('#2b2f3a'); expect(mesh.outlineWidth).toBe(0.012); expect(mesh.renderOutline).toBe(true);
  });
  it('1: ?look=legacy keeps today\'s line; the distance style\'s width is not changed', () => {
    expect(INK.inkLookFor('daylight', true, '?look=legacy').hex).toBe('#1a1230');
    expect(INK.inkLookFor('daylight', true, '').hex).toBe('#2b2f3a');
    expect(INK.inkWidthAt('distance', 4)).toBeCloseTo(4 * INK.INK_PER_METRE, 9);
    const stack = read('lib/babylon/core/lookStack.ts');
    expect(stack).toContain('noteInkMood(scene, mood);');
    expect(stack.indexOf('noteInkMood(scene, mood);')).toBeLessThan(stack.indexOf('autoInk(scene, inkStyleFor(o.modeId))'));
    const sceneA = {}, sceneB = {};
    INK.noteInkMood(sceneA, 'daylight');
    expect(INK.inkMoodOf(sceneA)).toBe('daylight'); expect(INK.inkMoodOf(sceneB)).toBeNull();
  });
});

// ── T1.8 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Two 5 cm squares of cloth 1 cm off the skin with a 2 cm seam between them; skin A under the left, B under the right, C in the seam, D far away. */
function seamRig(margin: number, seamFix?: boolean): MaskInput {
  const quad = (x0: number, x1: number) => ({
    P: [x0, 0, 0.01, x1, 0, 0.01, x1, 0.05, 0.01, x0, 0.05, 0.01], N: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], ind: [0, 1, 2, 0, 2, 3],
  });
  return {
    bodyP: [-0.035, 0.02, 0, 0.035, 0.02, 0, 0, 0.02, 0, 1, 1, 0], bodyN: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
    bodyInd: [0, 1, 2, 0, 1, 3],
    slots: [{ slot: 'tops', surfaces: [quad(-0.06, -0.01), quad(0.01, 0.06)], margin }],
    ...(seamFix === undefined ? {} : { seamFix }),
  };
}
describe('T1.8 art.kitSeamFix', () => {
  it('0: the mask is as before — the rim triangle (two hidden corners, one kept) is drawn, and no seam count is reported', () => {
    expect(kitSeamFixOn()).toBe(false);
    for (const input of [seamRig(0.001), seamRig(0.001, false)]) {
      const r = computeBodyMask(input);
      expect(Array.from(r.hidden)).toEqual([1, 1, 0, 0]);
      expect(r.hiddenBySlot).toEqual({ tops: 2 });
      expect(r.indices).toEqual([0, 1, 2, 0, 1, 3]);
      expect(r.trisAfter).toBe(2);
      expect('seamRing' in r).toBe(false);
    }
  });
  it('1: the one ring goes — the rim triangle whose kept corner lies under close cloth; the hidden set and its counts are identical', () => {
    const off = computeBodyMask(seamRig(0.001)), r = computeBodyMask(seamRig(0.001, true));
    expect(Array.from(r.hidden)).toEqual(Array.from(off.hidden));
    expect(r.hiddenBySlot).toEqual(off.hiddenBySlot);
    expect(r.indices).toEqual([0, 1, 3]);   // the far triangle stays: its third corner is under no cloth
    expect(r.seamRing).toBe(1); expect(r.trisAfter).toBe(1); expect(r.trisBefore).toBe(2);
    expect(Math.hypot(0.01, 0.01)).toBeLessThanOrEqual(SEAM_NEAR_M);   // the seam skin is within the ink width of the cloth
  });
  it('1: skin inside a garment\'s open-edge band is never taken (the band that closed the old holes at hems, cuffs and armholes)', () => {
    const r = computeBodyMask(seamRig(0.03, true));   // the seam skin is within 3 cm of an open edge
    expect(Array.from(r.hidden)).toEqual([1, 1, 0, 0]);
    expect(r.indices).toEqual([0, 1, 2, 0, 1, 3]);
    expect(r.seamRing).toBe(0);
  });
  it('1: a triangle with no hidden corner is never dropped, however close the cloth', () => {
    const input = seamRig(0.001, true);
    input.bodyInd = [2, 3, 3];
    expect(computeBodyMask(input).indices).toEqual([2, 3, 3]);
  });
  it('the running mask asks for the ring only with the switch on', () => {
    expect(read('lib/babylon/core/bodyMask.ts')).toContain('...(kitSeamFixOn() ? { seamFix: true } : null)');
    on('art.kitSeamFix');
    expect(kitSeamFixOn()).toBe(true);
  });
});

// ── T1.9a ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const EVO_HUD = { evoMe: 'FAST TWITCH', evoMeForm: 'SLASHER', evoMeK: 40, evoMeColor: '#22d3ee', evoMeTrait: 'Quick first step', evoUs: '', evoThem: 'BIG|WALL|80|12' };
const evo = (hud: Record<string, unknown> = EVO_HUD, phase = 'playing'): string => renderToStaticMarkup(createElement(HoopsEvoHud, { hud, phase, onEvolve: () => {} }));
describe('T1.9a hud.evoChipCompact', () => {
  it('0: the two-line card with the trait line under it, as before', () => {
    expect(evoChipCompactOn()).toBe(false);
    const html = evo();
    expect(html).toContain('pointer-events-auto relative min-h-11 overflow-hidden rounded-xl border-2 bg-black/70 px-3 py-1 text-left');
    expect(html).toContain('>SLASHER</span>'); expect(html).toContain('>FAST TWITCH</span>');
    expect(html).toContain('Quick first step');
    expect(html).not.toContain('data-evo-compact');
    expect(evoTraitShown(false, false, false)).toBe(true);
  });
  it('1: one pill "FORM · POWER" with a thin meter, still a button with a 44 px hit box; the trait line waits for a tap or READY; the others\' chips stay', () => {
    on('hud.evoChipCompact');
    const html = evo();
    expect(html).toContain('data-evo-compact="true"');
    expect(html).toContain('rounded-full border bg-black/70 px-2 py-0.5 text-[12px]');
    expect(html).toContain('SLASHER · FAST TWITCH');
    expect(html).toMatch(/data-evo-meter="true"[^>]*style="width:40%/);
    expect(html).toContain('min-h-11 min-w-11');
    expect(html).toContain('aria-label="Evolve — FAST TWITCH"'); expect(html).toContain('data-evo-chip="charging"');
    expect(html).not.toContain('Quick first step');
    expect(html).toContain('THEM · WALL 12s');
    expect(evo({ ...EVO_HUD, evoMeReady: true })).toContain('Quick first step');   // ready: the trait line is up
    expect(evoTraitShown(true, false, false)).toBe(false); expect(evoTraitShown(true, true, false)).toBe(true); expect(evoTraitShown(true, false, true)).toBe(true);
    expect(evoPillText('SLASHER', 'FAST TWITCH')).toBe('SLASHER · FAST TWITCH'); expect(evoPillText('', 'FAST TWITCH')).toBe('FAST TWITCH');
  });
  it('1: before the tip nothing changes (the chip is drawn in play only)', () => {
    const before = evo(EVO_HUD, 'countdown');
    on('hud.evoChipCompact');
    expect(evo(EVO_HUD, 'countdown')).toBe(before);
  });
});

// ── T1.9c ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const HINT: HintState = { possession: 'defense', loose: false, shooting: false, dunking: false, showtime: false, posting: false, carrying: false, set: false, nearRim: false, paintWarn: false } as HintState;
const OLD_DEFENCE = 'STAY IN FRONT · SQUARE (L) STEAL ON THE CROSSOVER · HOLD CIRCLE (K) TAKE THE CHARGE';
/** The 1v1 hint as the mode publishes it (OneVOneMode.tickHint). */
const shownHint = (st: HintState): string => defenceHintShown(hintFor(st));
describe('T1.9c hud.shortDefenceHint', () => {
  it('0: the on-ball defence line is the long one, letter for letter', () => {
    expect(HINT_DEFENCE).toBe(OLD_DEFENCE);
    expect(hintFor(HINT)).toBe(OLD_DEFENCE);
    expect(shownHint(HINT)).toBe(OLD_DEFENCE);
    expect(defenceHintShown(OLD_DEFENCE, false)).toBe(OLD_DEFENCE);
  });
  it('1: the short line with no button names; every other line and the pause\'s full list are unchanged', () => {
    const others = [{ ...HINT, loose: true }, { ...HINT, gathering: true }, { ...HINT, possession: 'mine' as const, carrying: true }, { ...HINT, possession: 'mine' as const, carrying: true, nearRim: true }];
    const before = others.map((st) => shownHint(st as HintState)), full = CONTROLS_DEFENCE;
    on('hud.shortDefenceHint');
    expect(shownHint(HINT)).toBe('STAY IN FRONT · STEAL ON THE CROSSOVER · HOLD TO TAKE CHARGE');
    expect(HINT_DEFENCE_SHORT).not.toMatch(/SQUARE|CIRCLE|TRIANGLE|\(/);
    expect(HINT_DEFENCE_SHORT.length).toBeLessThan(OLD_DEFENCE.length);
    // a LIVE prompt, like the line it replaces: the play screen does not strip it as a static button map
    expect(isStaticControlsHint(HINT_DEFENCE_SHORT)).toBe(false); expect(isStaticControlsHint(OLD_DEFENCE)).toBe(false);
    expect(others.map((st) => shownHint(st as HintState))).toEqual(before);
    expect(CONTROLS_DEFENCE).toBe(full); expect(CONTROLS_DEFENCE).toContain('HOLD CIRCLE (K): plant and TAKE THE CHARGE');
  });
  it('the mode publishes the line through the switch; the rules file itself stays import-free and its hintFor unchanged', () => {
    expect(read('lib/babylon/modes/OneVOneMode.ts')).toContain('putHud(ctx, { hint: defenceHintShown(want) });');
    const rules = read('lib/babylon/modes/onevoneRules.ts');
    expect(rules.match(/^import (?!type\b).*$/gm) ?? []).toEqual([]);
    on('hud.shortDefenceHint');
    expect(hintFor(HINT)).toBe(OLD_DEFENCE);
  });
});

// ── #2 the 2K High camera ────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('#2 hoops.cam2kHigh', () => {
  const COURT: CAM.CourtFrame = { rimX: 0, rimZ: -0.6, axisX: 0, axisZ: 1, side: 1 };
  it('0: the high view\'s parameters are the shipped ones (swung 32° to the sideline), wide and upright', () => {
    for (const aspect of [undefined, 16 / 9, 390 / 844]) {
      const p = CAM.highCamParams(aspect);
      expect([p.sideDeg, p.height, p.dist, p.focusM], String(aspect)).toEqual([CAM.HIGH_CAM_SIDE_DEG, CAM.HIGH_CAM_HEIGHT_M, CAM.HIGH_CAM_DIST_M, CAM.HIGH_CAM_FOCUS_M]);
    }
    expect(CAM.HIGH_CAM_SIDE_DEG).toBe(32);
  });
  it('1: the view stands behind the play (swing 0) in 1v1 and 3v3, at the same height, distance and fit', () => {
    const before = CAM.highCamParams();
    on('hoops.cam2kHigh');
    for (const aspect of [undefined, 16 / 9, 390 / 844]) {
      const p = CAM.highCamParams(aspect);
      expect(p.sideDeg, String(aspect)).toBe(CAM.HIGH_2K_SIDE_DEG);
      expect({ ...p, sideDeg: before.sideDeg }, String(aspect)).toEqual(before);
    }
    expect(CAM.HIGH_2K_SIDE_DEG).toBe(0);
    // behind the play: the eye is on the court's long axis, looking down it at the rim, and nowhere off to a side
    const pose = CAM.highPose(COURT, CAM.highCamParams(), { x: 0, z: 0, pull: 1 });
    expect(pose.eye.x).toBeCloseTo(COURT.rimX, 6); expect(pose.target.x).toBeCloseTo(COURT.rimX, 6);
    expect(pose.eye.z).toBeGreaterThan(pose.target.z); expect(pose.target.z).toBeGreaterThan(COURT.rimZ);
    expect(pose.eye.y).toBeCloseTo(CAM.HIGH_CAM_HEIGHT_M, 6);
  });
  it('1: with the upright preset on too, the swing is still 0 (the preset\'s closer, lower eye is kept)', () => {
    on('hoops.cam2kHigh', 'hoops.highCamUprightPreset');
    const p = CAM.highCamParams(390 / 844);
    expect(p.sideDeg).toBe(0); expect(p.dist).toBeCloseTo(CAM.HIGH_CAM_UPRIGHT_DIST_M, 6); expect(p.height).toBeCloseTo(CAM.HIGH_CAM_UPRIGHT_HEIGHT_M, 6);
  });
  it('0: the sideline pose really is off the axis (the control for the test above)', () => {
    const pose = CAM.highPose(COURT, CAM.highCamParams(), { x: 0, z: 0, pull: 1 });
    expect(Math.abs(pose.eye.x - COURT.rimX)).toBeGreaterThan(3);
  });
});

// ── #3 HUD safe zones ────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('#3 ui.hudSafeZones', () => {
  const line = (cls?: string): string => renderToStaticMarkup(createElement(HudLine, cls ? { text: 'HOLD PUMP', className: cls } : { text: 'HOLD PUMP' }));
  const gauge = (cls: string): string => renderToStaticMarkup(createElement(BoostGauge, { hud: { boost: 50 }, className: cls }));
  /** The class attribute of a piece's own element, as the CSS attribute selector reads it. */
  const classOf = (html: string, marker: string): string => {
    const tag = html.slice(html.lastIndexOf('<', html.indexOf(marker)), html.indexOf('>', html.indexOf(marker)));
    return /class="([^"]*)"/.exec(tag)![1];
  };
  it('0: the deck publishes no rule, so no HUD piece moves: every screen as before', () => {
    expect(SAFE.hudSafeZonesOn()).toBe(false);
    for (const m of ['skateboard', 'velocitykart', 'mixedcombat']) { const html = deck(m); expect(html, m).not.toContain('data-hud-safe-css'); expect(html, m).not.toContain(SAFE.HUD_SAFE_VAR); }
  });
  it('the shared pieces are not edited: the same markup with the switch on, and no rule imported into the presentation-only HUD', () => {
    const before = [line('bottom-14'), line('top-1/3'), gauge('absolute inset-x-0 bottom-24')];
    on('ui.hudSafeZones');
    expect([line('bottom-14'), line('top-1/3'), gauge('absolute inset-x-0 bottom-24')]).toEqual(before);
    expect(read('components/games/tv-hud/banner.tsx')).not.toContain('hudSafe'); expect(read('components/games/boost-hud.tsx')).not.toContain('hudSafe');
  });
  it('1: the rule picks out bottom-anchored lines and the boost gauge by what they already carry, and no top-anchored piece', () => {
    expect(SAFE.HUD_SAFE_PIECES).toEqual(['[data-hud-line][class*=" bottom-"]', '[data-testid="boost-gauge"][class*=" bottom-"]']);
    // the real markup: a line's and a gauge's class attribute holds " bottom-…" exactly when the host anchored it to the bottom
    for (const cls of ['bottom-14', 'bottom-16', 'bottom-[22%]', 'bottom-[30%]']) { const html = line(cls); expect(html).toContain('data-hud-line'); expect(classOf(html, 'data-hud-line'), cls).toContain(` ${cls}`); }
    expect(classOf(line(), 'data-hud-line')).toContain(' bottom-16');   // the default slot
    expect(classOf(line('top-1/3'), 'data-hud-line')).not.toContain(' bottom-');
    expect(classOf(gauge('absolute inset-x-0 bottom-24'), 'data-testid="boost-gauge"')).toContain(' bottom-24');
    expect(classOf(gauge('absolute right-4 top-24'), 'data-testid="boost-gauge"')).not.toContain(' bottom-');
    expect(SAFE.hudSafeMoves('bottom-16')).toBe(true); expect(SAFE.hudSafeMoves('absolute inset-x-0 bottom-[22%]')).toBe(true);
    expect(SAFE.hudSafeMoves('top-24')).toBe(false); expect(SAFE.hudSafeMoves(undefined)).toBe(false); expect(SAFE.hudSafeMoves('md:bottom-6')).toBe(false);
  });
  it('1: the upright deck carries the rule (the pieces move up by the published shift, by `translate`, not `transform`); never the dunk, never sideways', () => {
    on('ui.hudSafeZones');
    for (const m of ['skateboard', 'velocitykart', 'mixedcombat', 'onevone', 'sanctuary']) expect(deck(m), m).toContain('<style data-hud-safe-css="true">html[data-fel-deck-safe] [data-hud-line][class*=');
    for (const m of ['dunk', 'dunkduel']) { expect(SAFE.hudSafeMode(m)).toBe(false); expect(deck(m), m).not.toContain('data-hud-safe-css'); }
    expect(SAFE.HUD_SAFE_CSS).toBe('html[data-fel-deck-safe] [data-hud-line][class*=" bottom-"],html[data-fel-deck-safe] [data-testid="boost-gauge"][class*=" bottom-"]{translate:0 calc(-1 * var(--fel-deck-shift, 0px))}');
    expect(SAFE.HUD_SAFE_CSS).not.toContain('transform');
    resetFeelForTests(); g.window = undefined; fakeWindow('', 844, 390);
    on('ui.hudSafeZones');
    expect(deck('skateboard', 844, 390)).not.toContain('data-hud-safe-css');
  });
  it('the shift: the deck\'s own height when the stage has room above it, nothing when it has none', () => {
    expect(SAFE.hudSafeShift(264, 844)).toBe(264);      // a full-height stage on a 390 x 844 phone
    expect(SAFE.hudSafeShift(318.4, 844)).toBe(318);    // with BOOST over the diamond
    expect(SAFE.hudSafeShift(222, 234)).toBe(0);        // a 16:10 stage on a phone: shorter than the deck, left as it was
    expect(SAFE.hudSafeShift(300, 690)).toBe(0);        // under the headroom
    expect(SAFE.hudSafeShift(0, 844)).toBe(0); expect(SAFE.hudSafeShift(-5, 844)).toBe(0); expect(SAFE.hudSafeShift(200, 0)).toBe(0);
  });
});

// ── #4 stray and placeholder items ───────────────────────────────────────────────────────────────────────────────────────────────
const glyphScene = (ringOn: boolean, tagOn: boolean): (GlyphMesh & { on: boolean })[] => [RING_MESH, RING_GLYPH_MESH].map((name, i) => {
  const m = { name, on: i === 0 ? ringOn : tagOn, isEnabled() { return m.on; }, setEnabled(v: boolean) { m.on = v; } };
  return m;
});
describe('#4 hud.strayIconFix', () => {
  it('0: a ride mode\'s HUD switch turns the badge on by itself, ring hidden or not (as before)', () => {
    expect(strayIconFixOn()).toBe(false);
    const s = glyphScene(false, false);
    expect(setRingGlyph(s, true)).toBe(1);
    expect(s.map((m) => m.on)).toEqual([false, true]);   // the badge floating with no ring under it
    expect(setRingGlyph(s, false)).toBe(1); expect(s[1].on).toBe(false);
  });
  it('1: the badge is never turned on while its ring is hidden; with the ring shown it behaves as before; hiding always works', () => {
    on('hud.strayIconFix');
    const hidden = glyphScene(false, false);
    expect(setRingGlyph(hidden, true)).toBe(0); expect(hidden.map((m) => m.on)).toEqual([false, false]);
    const shown = glyphScene(true, false);
    expect(setRingGlyph(shown, true)).toBe(1); expect(shown.map((m) => m.on)).toEqual([true, true]);
    expect(setRingGlyph(shown, false)).toBe(1); expect(shown[1].on).toBe(false);
    const lone = [glyphScene(true, false)[1]];   // a scene with a badge and no ring mesh at all: nothing to go by, as before
    expect(setRingGlyph(lone, true)).toBe(1);
  });
  it('0: a chosen basketball is drawn in any mode (as before)', () => {
    fakeWindow('?icon=basketball');
    for (const m of ['skateboard', 'karate-vs', 'onevone']) expect(readPlayerIcon(null, m), m).toBe('basketball');
  });
  it('1: a chosen basketball shows only in hoops; a skater and a fighter get their own sport\'s badge; any other choice is kept', () => {
    fakeWindow('?icon=basketball');
    on('hud.strayIconFix');
    expect(readPlayerIcon(null, 'skateboard')).toBe('skate');
    expect(readPlayerIcon(null, 'karate-vs')).not.toBe('basketball');
    expect(readPlayerIcon(null, 'duel')).not.toBe('basketball');
    for (const m of ['onevone', 'threevthree']) expect(readPlayerIcon(null, m), m).toBe('basketball');
    resetFeelForTests(); g.window = undefined; fakeWindow('?icon=music');
    on('hud.strayIconFix');
    expect(readPlayerIcon(null, 'skateboard')).toBe('music');
  });
});
describe('#4 ui.placeholderSweep', () => {
  const NAMES = ['Evolution Hall [PLACEHOLDER]', '[PLACEHOLDER] Highpine', 'The Nexus [PLACEHOLDER]', 'Plain Name', '[DRAFT] A line [TUNE]'];
  it('0: a name is drawn exactly as given', () => {
    for (const n of NAMES) { expect(sweepPlaceholder(n)).toBe(n); expect(sweepPlaceholder(n, false)).toBe(n); }
  });
  it('1: no working mark survives at either end, and a clean name is untouched', () => {
    on('ui.placeholderSweep');
    expect(NAMES.map((n) => sweepPlaceholder(n))).toEqual(['Evolution Hall', 'Highpine', 'The Nexus', 'Plain Name', 'A line']);
    for (const n of NAMES) expect(sweepPlaceholder(n)).not.toMatch(/\[|\]/);
  });
  it('the city\'s map names, street signs and room cards are drawn through it', () => {
    const map = read('app/play/city/map.tsx');
    expect(map).not.toContain('<title>{d.name}</title>');
    expect(count(map, '<title>{sweepPlaceholder(d.name)}</title>')).toBe(5);
    expect(map).toContain("sweepPlaceholder(d.name.replace('[PLACEHOLDER] ', ''))");
    expect(read('lib/adventure/city/cityView.ts')).toContain("g.fillText(sweepPlaceholder(t.replace('[PLACEHOLDER] ', '')),");
    expect(count(read('app/play/city/stage.tsx'), '<RoomExitBody name={sweepPlaceholder(')).toBe(4);
  });
});

// ── #5 the Storm Duel rival ──────────────────────────────────────────────────────────────────────────────────────────────────────
describe('#5 art.duelRivalClean', () => {
  it('0: Storm Duel\'s line is the fixed anime line and the rival\'s spawn is given nothing extra', () => {
    expect(DUEL.duelRivalCleanOn()).toBe(false);
    for (const m of DUEL.DUEL_CLEAN_MODES) { expect(INK.inkStyleFor(m, ''), m).toBe('anime'); expect(DUEL.duelThinInk(m), m).toBe(false); }
    expect(DUEL.duelRivalSpawn()).toEqual({});
    expect(INK.inkStyleFor('duel', '')).toBe('anime'); expect(INK.inkStyleFor('onevone', '')).toBe('off');   // no outline since art.showcaseCourt ships 1 (the owner, 2026-12-30)
  });
  it('1: Storm Duel draws the thin distance contour (about a pixel), the rival spawns with no accessories; no other mode changes; ?ink= still wins', () => {
    on('art.duelRivalClean');
    for (const m of DUEL.DUEL_CLEAN_MODES) expect(INK.inkStyleFor(m, ''), m).toBe('distance');
    expect(INK.inkWidthAt('distance', 4)).toBeLessThan(INK.INK_WIDTH / 3);   // 3.6 mm at 4 m, was 15 mm
    expect(DUEL.duelRivalSpawn()).toEqual({ accessories: false });
    expect(INK.inkStyleFor('duel', '')).toBe('anime'); expect(INK.inkStyleFor('showdown', '')).toBe('anime'); expect(INK.inkStyleFor('onevone', '')).toBe('off');   // no outline since art.showcaseCourt ships 1 (the owner, 2026-12-30)
    expect(INK.inkStyleFor('karate-vs', '?ink=anime')).toBe('anime'); expect(INK.inkStyleFor('karate-vs', '?look=legacy')).toBe('anime');
  });
  it('the mode hands the switch\'s options to the rival\'s spawn only (the player\'s is untouched), and the endless run is not this mode', () => {
    const src = read('lib/babylon/modes/KarateVSMode.ts');
    expect(count(src, '...duelRivalSpawn()')).toBe(1);
    expect(src).toMatch(/tint: '#8b1e2d', startClip: IDLE_CLIP,\n\s+\.\.\.duelRivalSpawn\(\)/);
    expect(DUEL.DUEL_CLEAN_MODES.has('karate')).toBe(false);
  });
});

// ── #6 the shared pause sheet ────────────────────────────────────────────────────────────────────────────────────────────────────
type SplashProps = Parameters<typeof SplashCard>[0];
const paused = (modeId: string, onStart = () => {}): string =>
  renderToStaticMarkup(createElement(SplashCard, { modeId, title: 'TEST', phase: 'paused', onStart, onRetry: () => {} } as SplashProps));
// TEST CHANGED (owner, in-game screens card 2026-12-26: "Yes, on for the four", ui.inGameKit 0 -> 1): onevone is in both lists and dunk / threevthree are on the
// kit's, and the kit's sheet is drawn first. The two reads below are about ui.pauseSheet alone, so they hold ui.inGameKit at 0;
// what they assert is unchanged.
const kitOff = (): void => { if (!g.window) fakeWindow(); setFeelUser(true); setFeelSession(null); expect(setFeelOverride('ui.inGameKit', 0)).toBe(0); };
describe('#6 ui.pauseSheet', () => {
  it('the first modes: 1v1, the karate duels, the kart and the three boards — never the endless karate run or the dunk', () => {
    expect([...PS.PAUSE_SHEET_MODES].sort()).toEqual(['duel', 'karate_vs', 'mixedcombat', 'onevone', 'showdown', 'skateboard', 'snowboard_slalom', 'surf', 'velocitykart']);
    for (const m of ['karate', 'dunk', 'dunkduel']) expect(PS.PAUSE_SHEET_MODES.has(m), m).toBe(false);
    // each id is the one its host hands the splash
    expect(read('components/games/basketball-babylon.tsx')).toContain('modeId="onevone"');
    expect(read('components/games/karate-vs-babylon.tsx')).toContain('modeId="karate_vs"');
    expect(read('components/games/velocity-kart-babylon.tsx')).toContain('modeId="velocitykart"');
    for (const [dir, key] of [['skateboard', 'skateboard'], ['snowboard', 'snowboard_slalom'], ['surf', 'surf']]) expect(read(`app/play/${dir}/_components/loader.tsx`)).toContain(`modeKey: '${key}'`);
  });
  it('0: every mode\'s pause is the tap-to-resume layer, as before', () => {
    kitOff();
    for (const m of PS.PAUSE_SHEET_MODES) {
      expect(PS.pauseSheetFor(m), m).toBe(false);
      const html = paused(m);
      expect(html, m).toContain(PAUSED_HEADLINE); expect(html, m).not.toContain('data-pause-sheet');
    }
  });
  it('1: the listed modes show one sheet with Resume, Restart and Quit to games (48 px buttons); every other mode keeps the layer', () => {
    on('ui.pauseSheet'); kitOff();
    for (const m of PS.PAUSE_SHEET_MODES) {
      expect(PS.pauseSheetFor(m), m).toBe(true);
      const html = paused(m);
      expect(html, m).toContain('data-pause-sheet="true"'); expect(html, m).toContain('role="dialog" aria-modal="true" aria-label="Paused"');
      expect(html, m).not.toContain(PAUSED_HEADLINE);
      expect(html.match(/data-pause-action="(\w+)"/g), m).toEqual(['data-pause-action="resume"', 'data-pause-action="restart"', 'data-pause-action="quit"']);
      for (const label of ['>Resume</button>', '>Restart</button>', '>Quit to games</button>']) expect(html, m).toContain(label);
      expect(count(html, 'min-h-[48px]'), m).toBe(3);
    }
    for (const m of ['karate', 'dunk', 'threevthree', 'golf']) {
      expect(PS.pauseSheetFor(m), m).toBe(false);
      const html = paused(m);
      expect(html, m).toContain(PAUSED_HEADLINE); expect(html, m).not.toContain('data-pause-sheet');
    }
  });
  it('1: each button does its one thing — Resume is the host\'s START, Restart and Quit are the shell\'s', () => {
    const calls: string[] = [];
    const tree = treeOf(() => PauseSheet({ onResume: () => calls.push('resume'), actions: { restart: () => calls.push('restart'), quit: () => calls.push('quit') } }));
    const bs = buttons(tree);
    expect(bs.map((b) => b.action)).toEqual(['resume', 'restart', 'quit']);
    for (const b of bs) b.onClick();
    expect(calls).toEqual(['resume', 'restart', 'quit']);
  });
  it('1: the shell\'s actions reach the sheet through the context; with no shell, Restart reloads and Quit goes to the games shelf', () => {
    const calls: string[] = [];
    const html = renderToStaticMarkup(createElement(PauseActionsContext.Provider, { value: { restart: () => calls.push('restart'), quit: () => calls.push('quit') } }, createElement(PauseSheet, { onResume: () => {} })));
    expect(html).toContain('data-pause-sheet');
    const went: string[] = [];
    const fb = fallbackPauseActions({ location: { reload: () => went.push('reload'), assign: (h: string) => went.push(h) } } as unknown as Window);
    fb.restart(); fb.quit();
    expect(went).toEqual(['reload', '/play']); expect(PS.PAUSE_QUIT_HREF).toBe('/play');
  });
  it('the shell hands the sheet its own restart (the PLAY AGAIN remount) and its own way out', () => {
    const shell = read('components/games/game-shell.tsx');
    expect(shell).toContain('<PauseActionsContext.Provider value={pauseActions}>');
    expect(shell).toContain('restart: () => { replaying.current = false; replay(); replaying.current = false; },');
    expect(shell).toContain('quit: () => router.push(leaveHref),');
    const splash = read('components/games/boot-splash.tsx');
    expect(splash).toContain("if (props.phase === 'paused' && pauseSheetFor(props.modeId)) return <PauseSheet onResume={props.onStart} />;");
    expect(splash).toContain("if (props.phase === 'paused') return <PausedLayer onResume={props.onStart} modeId={props.modeId} hint={props.controls} />;");
  });
});
