// Look pass C3 (lane/look-world, 2026-11-24; docs/LOOK-PASS-AUDIT.md finding 13): the Closet held sideways on a phone showed
// almost no athlete — the walkthrough card (Place a part / Next) sat over the stage's middle, where the 3D preview stands
// (look-audit shots/b1-landscape-closet.jpg). With ui.closetSideways on, a short sideways screen (landscape, at most 520 px tall:
// a phone, never a tablet or a desktop) moves that card to the top of the editor beside the stage, as an upright phone already has
// it. Same card, same words, same steps. 0 = as before.

export { CLOSET_SIDEWAYS } from '@/lib/ui/closetSideways';

// The short-sideways screen is the repo's phone-landscape query (tv-hud/banner.tsx, the 3-Point HUD). The classes are written out
// whole: Tailwind only emits a class it finds spelled in the source.

/** The classes for the walkthrough's two places: `stage` (over the 3D preview, md and up) and `editor` (the editor's top, below md). */
export function walkthroughPlaces(on: boolean): { stage: string; editor: string } {
  return on
    ? { stage: '[@media(orientation:landscape)_and_(max-height:520px)]:hidden', editor: '[@media(orientation:landscape)_and_(max-height:520px)]:block' }
    : { stage: '', editor: '' };
}

// VISUAL-PASS-3 (2026-12-26): the stage's own buttons on that same short sideways screen. At 844 x 390 the stage is 424 x 334 px and
// the athlete stands in its middle 85 px; the tool row (Spin, Before, Pose, Photo, Code: five labelled buttons, 360 px) ran straight
// across the body and the camera row (Full, Bust, Face) across the chest (measured in the rig). With the switch on they keep to a
// rail down the stage's right edge, 146 px wide: the tools as icons in a 3-column grid (their names stay in each button's title, as
// an upright phone already has them), the buttons' side padding 6 px. Nothing moves on any other screen; 0 = as before.

/** The classes for the stage's tool rail: `btn` (on a button group: its buttons' side padding), `label` (a tool's written name) and
 *  `tools` (the tool group's grid). */
export function toolRail(on: boolean): { btn: string; label: string; tools: string } {
  return on
    ? {
      btn: '[@media(orientation:landscape)_and_(max-height:520px)]:[&>button]:px-1.5',
      label: '[@media(orientation:landscape)_and_(max-height:520px)]:hidden',
      tools: '[@media(orientation:landscape)_and_(max-height:520px)]:grid [@media(orientation:landscape)_and_(max-height:520px)]:grid-cols-3',
    }
    : { btn: '', label: '', tools: '' };
}
