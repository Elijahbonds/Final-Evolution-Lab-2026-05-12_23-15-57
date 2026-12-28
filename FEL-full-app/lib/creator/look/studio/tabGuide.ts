// quality pass 9 (plan Phase 2, the builder tabs; docs/PASS-LEDGER.md). The Studio's eight tabs, described once as data:
// what each is for in plain words, what it resets to, and whether it has anything to reset. Pure: no React, no Babylon.
//
// The switch `chars.builderTabs` (0 = the Studio exactly as before) turns on what the Closet draws from this file:
//   - one tool row under the tabs, the same on every tab: Undo, Redo and "Reset this tab" (three tabs had no undo row of
//     their own; no tab had a whole-tab reset);
//   - a line of plain words saying what the open tab changes and where it shows;
//   - the open tab's chip scrolled into view on a phone (the tabs are one sideways row there);
//   - the face options that draw nothing on the 3D body yet gathered under one heading that says so;
//   - the height slider read out in words beside its number.
// A reset is one undo step on the selected character, so Undo brings the tab back.

import { feel } from '@/lib/feel-panel/feel';
import { defaultEquipped, defaultFace } from '@/lib/closet/wearable-catalog';
import { COSMETIC_CLAMP } from '@/lib/babylon/core/playFrame';
import { sanitizeLookBase } from '../sanitize';
import type { CreatorDoc, CreatorSlotV2 } from '../doc';
import type { StudioTab } from './framing';

/** chars.builderTabs: 1 = the tab tool row, the plain-words line and the sketch-only heading; 0 = the Studio as before. */
export const CHARS_BUILDER_TABS = 0;

/** Whether the builder-tabs pass is on (the feel panel's value on this device). */
export function builderTabsOn(): boolean {
  try { return feel('chars.builderTabs', CHARS_BUILDER_TABS) >= 0.5; } catch { return CHARS_BUILDER_TABS >= 0.5; }
}

export interface TabGuide {
  id: StudioTab;
  /** the chip's label, as the Studio already shows it */
  label: string;
  /** what the tab changes, and where it shows, in plain words */
  help: string;
  /** what "Reset this tab" does, in plain words (shown on the button's confirm line) */
  resetSays: string;
  /** true when the tab's reset is an undo step on the character; false when it changes something kept outside it */
  undoable: boolean;
}

/** The tabs, in the Studio's own order (components/closet-view.tsx STUDIO_TABS). */
export const TAB_GUIDE: readonly TabGuide[] = [
  { id: 'face', label: 'Face', help: 'Body type, height and build, skin, face shape and eyes. Shows in every game.', resetSays: 'Puts the face, eyes, height and build back to the starting look. Hair stays.', undoable: true },
  { id: 'hair', label: 'Hair', help: 'Hair style and colour, a second colour, hair accessories and a beard. Shows in every game.', resetSays: 'Puts the hair back to the starting style and colour and takes off the extras.', undoable: true },
  { id: 'shape', label: 'Shape', help: 'Sizes of body parts. Looks only: how far you reach never changes.', resetSays: 'Puts every size back to 1.', undoable: true },
  { id: 'parts', label: 'Parts', help: 'Add shapes to the body, such as horns, armour or a tail. Shows in every game.', resetSays: 'Takes off every part.', undoable: true },
  { id: 'paint', label: 'Paint', help: 'Colour, patterns, stamps and words on the skin and clothes. Shows in every game.', resetSays: 'Takes off every paint layer and turns suit mode off.', undoable: true },
  { id: 'clothes', label: 'Clothing', help: 'Clothes you build yourself. Free. They cover the store item in the same place.', resetSays: 'Takes off every piece you built.', undoable: true },
  { id: 'wear', label: 'Wearables', help: 'Store items, kit colours, and the number and name on your back.', resetSays: 'Puts on the starter items and hands the kit colours back to them. Your number and name stay.', undoable: true },
  { id: 'skins', label: 'Card Skins', help: 'Use one of your Creator Cards as your accent colour.', resetSays: 'Takes the card skin off.', undoable: false },
];

export const guideFor = (tab: StudioTab): TabGuide => TAB_GUIDE.find((t) => t.id === tab) ?? TAB_GUIDE[0];

/** The face fields the Face tab owns (hair style and colour belong to the Hair tab). */
const FACE_TAB_BASE = ['skinTone', 'faceShape', 'eyeShape', 'eyeColor', 'brows', 'mouth', 'nose'] as const;
const HAIR_TAB_BASE = ['hairStyle', 'hairColor'] as const;

function withDoc(slot: CreatorSlotV2, fn: (d: CreatorDoc) => CreatorDoc): CreatorSlotV2 {
  return { ...slot, doc: fn({ ...slot.doc }) };
}

/**
 * The selected character with one tab put back to its starting state. Everything the other tabs own is untouched, and so
 * are the character's name, its body type's saved file and its id. `skins` changes nothing here (the card skin is kept
 * beside the characters, not in one): the Closet clears it itself.
 */
export function resetTab(tab: StudioTab, slot: CreatorSlotV2): CreatorSlotV2 {
  const start = sanitizeLookBase(defaultFace());
  switch (tab) {
    case 'face': {
      const base = { ...slot.base };
      for (const k of FACE_TAB_BASE) { if (start[k] === undefined) delete base[k]; else base[k] = start[k]; }
      const next = withDoc({ ...slot, base }, (d) => {
        const { eyes: _eyes, skin: _skin, ...rest } = d; void _eyes; void _skin;   // the eyes and what lives in the skin (freckles, lines, scars) are both this tab's
        const { hide: _hide, ...flags } = rest.flags; void _hide;
        return { ...rest, flags, shape: { ...rest.shape, face: {} } };
      });
      delete next.sliders;
      delete next.frame;
      return next;
    }
    case 'hair': {
      const base = { ...slot.base };
      for (const k of HAIR_TAB_BASE) { if (start[k] === undefined) delete base[k]; else base[k] = start[k]; }
      return withDoc({ ...slot, base }, (d) => { const { hair: _hair, ...rest } = d; void _hair; return rest; });
    }
    case 'shape': {
      const next = withDoc(slot, (d) => ({ ...d, shape: { face: d.shape.face, body: {} } }));
      delete next.presentation;
      return next;
    }
    case 'parts': return withDoc(slot, (d) => ({ ...d, parts: [] }));
    case 'paint': return withDoc(slot, (d) => { const { marks: _marks, ...rest } = d; void _marks; return { ...rest, paint: [], flags: { ...rest.flags, suit: false } }; });
    case 'clothes': return withDoc(slot, (d) => { const { clothes: _clothes, ...rest } = d; void _clothes; return rest; });
    case 'wear': return withDoc({ ...slot, equipped: { ...defaultEquipped() } }, (d) => ({ ...d, colours: {} }));
    default: return slot;
  }
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** True when the tab is already at its starting state for this character (the reset button is then disabled, never dead). */
export function tabIsAtStart(tab: StudioTab, slot: CreatorSlotV2, o: { skinCardId?: string | null } = {}): boolean {
  if (tab === 'skins') return !o.skinCardId;
  if (tab === 'wear') {
    const eq = { ...defaultEquipped(), ...(slot.equipped ?? {}) };
    return same(eq, defaultEquipped()) && Object.keys(slot.doc.colours ?? {}).length === 0;
  }
  return same(resetTab(tab, slot), slot);
}

/** The face fields with no 3D shape behind any option yet: they show in the 2D sketch only. Named here so the Studio can
 *  gather them under one honest heading; which fields these are is decided by faceMorphs.faceFieldRenders at run time. */
export const SKETCH_ONLY_HEADING = 'Sketch only for now';
export const SKETCH_ONLY_NOTE = 'These show in the small drawing above and are saved with your look. The 3D body does not show them yet.';

/**
 * A height multiplier in words. The Closet's height is a look only (playFrame.COSMETIC_CLAMP, 96 to 104 percent of the
 * standard body): it never changes reach, timing or a hitbox. `assumption:` under one half of a percent reads as standard.
 */
export function heightWords(scale: number | null | undefined): string {
  const [lo, hi] = COSMETIC_CLAMP.height;
  const s = typeof scale === 'number' && Number.isFinite(scale) && scale > 0 ? Math.min(hi, Math.max(lo, scale)) : 1;
  const pct = Math.round((s - 1) * 1000) / 10;
  if (Math.abs(pct) < 0.5) return 'Standard height';
  const amount = `${Math.abs(pct) % 1 === 0 ? Math.abs(pct).toFixed(0) : Math.abs(pct).toFixed(1)} percent`;
  return pct > 0 ? `${amount} taller than standard` : `${amount} shorter than standard`;
}

/** The note under the height slider when the pass is on: what height is, and what it is not. */
export const HEIGHT_NOTE = 'Height is a look. It never changes how far you reach or how you score. The hoops builder has its own playing height.';
