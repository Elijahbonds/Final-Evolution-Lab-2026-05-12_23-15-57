// lib/library/musclesLit.ts — LIBRARY slice 1 (2026-12-26): the working muscles lit on the athlete WHILE it moves.
//
// Owner decision (2026-12-26, docs/OWNER-DECISIONS.md "Beating the fitness bars"): an exercise demo shows the player's own
// avatar "with the working muscles lit while it moves". Until now the 28 zones were painted on a body standing still in the
// Muscles tab (anatomy.ts, anatomyLook.ts). This is the same zones on the moving demo: the main muscles strong, the others
// softer, the rest of the athlete as they are.
//
// What it is, and is not: a zone is a WINDOW ON THE SKIN (anatomy.ts MUSCLE_REGIONS: an atom of the body, a band along the
// limb, an arc round it). It lights the right region of the body; it is not the shape of a muscle. The muscle-and-skeleton
// figure is slice 2 (docs/LIBRARY-VS-BAR.md).
//
// ONE FAMILY. The still chart uses two hues (gold main, cyan also). On skin that does not hold. Five tokens were shot on the
// lightest, a middle and the darkest skin tone the Creator offers (scripts/probes/library-s1/lit.mts colors): gold and ember
// sit inside the hue of skin and are lost on the light and middle tones; cyan and emerald read on skin but vanish on the
// guest's own cyan top; crimson (COLOR.crimson) reads on all three skins and on the top. So the lit demo uses that ONE hue.
// Main and Also differ by STRENGTH, never by hue, and the legend names every muscle with "Main" / "Also", so colour is
// never the only cue. assumption: crimson is also the token for errors; here it is never text and never on a control.
// The owner's eye decides; the hue is the one line below.
//
// Pure. No Babylon: the stage half is lib/babylon/library/musclesLit.ts.
import { COLOR } from '@/lib/design/tokens';
import { feel } from '@/lib/feel-panel/feel';
import { MUSCLE_REGIONS, type RegionPart } from './anatomy';

/** `library.musclesLit`: 0 = the demo as before (nothing here is loaded or drawn); 1 = the working muscles are lit on the
 *  moving demo, with a legend and a switch to turn them off. ON since 2026-12-26 on the owner's yes. */
export const LIBRARY_MUSCLES_LIT = 1;
export const musclesLitOn = (): boolean => { try { return feel('library.musclesLit', LIBRARY_MUSCLES_LIT) >= 0.5; } catch { return LIBRARY_MUSCLES_LIT >= 0.5; } };

/** The look, judged on the before/after sheets (scripts/probes/library-s1). */
export const LIT_LOOK = {
  /** the one hue: the `muscle` token, a warm red of its own (owner 2026-12-26; it was the error crimson #FF3366) */
  color: COLOR.muscle,
  /** how much of the skin's (or cloth's) own colour the hue replaces in a main zone, and in an "also" zone */
  primaryMix: 0.86,
  secondaryMix: 0.4,
  /** light the main zones give off by themselves (so they read as lit, not painted, and hold in the body's own shadow) */
  glow: 0.2,
  /** a little more at grazing angles: the zone's edge on the silhouette */
  rim: 0.35,
  /** the zone's eased edge: wider than the still chart's (anatomy.ts SOFT_U 0.035, SOFT_DEG 9), then eased again per pixel */
  soft: { u: 0.075, deg: 17 },
  /** the per-pixel ease over the interpolated weight */
  edge: [0.12, 0.88] as readonly [number, number],
  /** the fade in and out (ms); with reduced motion it is not animated */
  fadeMs: 280,
  /** 'fade' clothes: the share of a garment's pixels kept over a main zone (a faint shell, so the body is never bare), and how
   *  far an "also" zone fades the cloth compared with a main one (0: only a MAIN muscle opens the cloth; at 0.6 a deadlift's
   *  six "also" muscles stippled the whole tee) */
  shell: 0.25,
  alsoFade: 0,
} as const;

/** The zones the lit demo draws: the still chart's (anatomy.ts MUSCLE_REGIONS), but the forearms stop at the wrist. On the
 *  still slate body a coloured hand reads as part of the forearm; on the athlete's own skin it read as a glove (the first
 *  curl strip). Every other zone is the chart's own. */
export const LIT_REGIONS: Readonly<Record<string, readonly RegionPart[]>> = { ...MUSCLE_REGIONS, forearms: [{ atoms: ['forearmL', 'forearmR'] }] };

/**
 * Where the zones are drawn when clothes cover them. Shot three ways (scripts/probes/library-s1):
 *   'through' — the hue on the cloth over the muscle: honest read, it looked like red shorts and a pink patch on the tee;
 *   'skin'    — only on skin that shows: under a shirt and shorts most of a squat, a row or a press lights nothing;
 *   'fade'    — the cloth goes see-through over a lit muscle (a faint shell of it is kept, LIT_LOOK.shell) and the lit skin
 *               shows through. Owner, 2026-12-26: "Clothes fade over the lit area". This is what the knob does.
 */
export const LIT_CLOTHES: 'through' | 'skin' | 'fade' = 'fade';

/** Muscles on the back of the body: when an exercise's MAIN muscles are mostly these, the stage camera goes round behind. */
export const BACK_MUSCLES: ReadonlySet<string> = new Set(['traps', 'lats', 'triceps', 'glutes', 'hamstrings', 'calves', 'soleus']);

export interface LitFrame { alpha: number; beta: number; radius: number; y: number }
/**
 * The stage camera's framing while the muscles are lit (stage camera only: no clip, body or prop moves). The demo's own framing
 * is a front three-quarter; when more than half of the main muscles are on the back, the same framing is mirrored to the rear
 * three-quarter (the body faces +z, so the mirror is the angle's sign). Anything else keeps the demo's framing.
 */
/** Muscles on the front of the trunk: seen from above on a body lying face up, from low at the side on one face down. */
export const FRONT_TRUNK_MUSCLES: ReadonlySet<string> = new Set(['chest', 'abs', 'obliques', 'serratus']);
/** How the body lies in a loop, for the lit framing: on its back on a bench, or face down over the floor (a plank, a push-up). */
export type LitLie = 'up' | 'down' | null;
export const litLieOf = (clip: string | null | undefined, prop: string | null | undefined): LitLie =>
  prop === 'bench' || prop === 'incline' ? 'up' : clip && /plank|pushup|climber|bear_|shoulder_tap/.test(clip) ? 'down' : null;
export function litFrame(base: LitFrame, muscles: { primary: readonly string[] }, lie: LitLie = null): LitFrame {
  const back = muscles.primary.filter((m) => BACK_MUSCLES.has(m)).length;
  if (back * 2 > muscles.primary.length) return { ...base, alpha: -base.alpha };
  const front = muscles.primary.filter((m) => FRONT_TRUNK_MUSCLES.has(m)).length;
  if (front * 2 > muscles.primary.length) {
    // on a bench the chest faces the ceiling: the camera goes up over it (shot 2026-12-27: the chest reads lit from there).
    // Face down (a plank) no framing was kept: a camera at floor level was shot and the abs still face the floor.
    if (lie === 'up') return { ...base, beta: 0.8 };
  }
  return base;
}

/** The legend's marks, as classes on the hue's token: a filled dot for a main muscle, a ring for an "also" one. Shape as
 *  well as strength, so the two are told apart without colour, and both are the full hue (seen at 3:1 on the card). */
export const LIT_MARK = { primary: 'bg-fel-muscle', secondary: 'border-2 border-fel-muscle' } as const;

/**
 * The two weights a vertex carries to the shader: [main, also], each the strongest of its muscles there.
 * `weights(key)` is one muscle's per-vertex weight (cached by the caller per mesh).
 */
export function litWeights(n: number, map: { primary: readonly string[]; secondary: readonly string[] }, weights: (key: string) => Float32Array): Float32Array {
  const out = new Float32Array(n * 2);
  for (const k of map.primary) { const w = weights(k); for (let v = 0; v < n; v++) if (w[v] > out[v * 2]) out[v * 2] = w[v]; }
  for (const k of map.secondary) { const w = weights(k); for (let v = 0; v < n; v++) if (w[v] > out[v * 2 + 1]) out[v * 2 + 1] = w[v]; }
  return out;
}

/** Does anything in these weights light up? (a mesh that lights nothing is left alone: no buffer, no shader change) */
export function litAny(w: Float32Array): boolean {
  for (let i = 0; i < w.length; i++) if (w[i] > 0.02) return true;
  return false;
}
