// ART PHASE 1 — players in-engine: skin, eyes, hair, brows and the ink on the head (lane/art-p1, owner 2026-12-04:
// "The models should be console grade"; docs/PLAN-ART-10PHASE.md phase 1).
//
// One switch per quality, each a feel-panel knob (group "Art · players") whose 0 is the look before this phase exactly, and each
// also taking a one-load URL value `?art.<name>=<0|1>` (QualityTier.urlLook, as the look knobs do) so a before/after picture and
// the owner's own A/B get exactly the value asked for. All of them are read ONCE, when a body spawns or a scene mounts: every one
// changes a shader (a define or a plugin), and a define flipped mid-play is a compile mid-play.
//
// Shipped ON (owner direction 2026-12-04: the players first, console grade) — all but `art.skinScatter` (below). What each does is in docs/FEEL-PANEL.md
// "art-p1, 2026-12-04".

import { feel } from '../../feel-panel/feel';
import { urlLook } from '../scene/QualityTier';

/** art.skinScatter: 1 = desktop and TV skin scatters light under the surface (the screen-space subsurface pass, Babylon's
 *  pre-pass renderer, on the `skin` materials); phones keep today's translucency. 0 = translucency everywhere, as before.
 *  SHIPPED 0 (the one switch not ON, flagged): on the rig the pre-pass drew the frame WITHOUT the desktop's 4x MSAA — stair-stepped
 *  brows, hairlines and silhouettes (docs/FEEL-PANEL.md "art-p1"). It stays built and testable (`?art.skinScatter=1`); FXAA runs
 *  while it is on but did not cure the brows on the rig; the owner flips it once a real screen passes his eye. */
export const SKIN_SCATTER = 0;
/** art.eyeLife: 1 = wet eyes (a clear-coat and a catch-light), a soft lid shadow on the eyeball, and eyes that follow what the
 *  head is told to watch (the ball), with small glances when it is told nothing. 0 = the eyes as before. */
export const EYE_LIFE = 1;
/** art.hairFlow: 1 = the hair's highlight runs across the strands and breaks along them (an anisotropic highlight steered by a
 *  generated flow map), desktop and TV; phones as before. 0 = as before. */
export const HAIR_FLOW = 1;
/** art.heroBrows: 1 = brows and upper lashes on a body whose file has none (the kit body: every guest and player hero), desktop
 *  and TV. 0 = none, as before. */
export const HERO_BROWS = 1;
/** art.rivalFit: 1 = the forge rivals' headband sits on the head (measured on the head's own skin, the hair's crown excluded) and
 *  their tee's facets are smoothed (its normals welded across the split seams). 0 = as before. */
export const RIVAL_FIT = 1;

const num = (v: number | null, d: number): number => (v === null || !Number.isFinite(v) ? d : v);
export const readSkinScatter = (): number => num(urlLook('art.skinScatter'), feel('art.skinScatter', SKIN_SCATTER));
export const readEyeLife = (): number => num(urlLook('art.eyeLife'), feel('art.eyeLife', EYE_LIFE));
export const readHairFlow = (): number => num(urlLook('art.hairFlow'), feel('art.hairFlow', HAIR_FLOW));
export const readHeroBrows = (): number => num(urlLook('art.heroBrows'), feel('art.heroBrows', HERO_BROWS));
export const readRivalFit = (): number => num(urlLook('art.rivalFit'), feel('art.rivalFit', RIVAL_FIT));

/** Pure: is a switch on (≥ 0.5)? */
export const isOn = (v: number): boolean => v >= 0.5;

// ── lane/players-cc0 (owner 2026-12-07: "close the gap" → "Both": CC0 players now, the art agent's console-grade players later) ──
/** art.faceRig: 1 = every MakeHuman body (the kit bodies and the forge rivals) wears the CC0 face rig (faceRig.ts): 51 face shapes
 *  with the brief's names; on desktop and TV also eyeballs with a cornea, a lid shadow and tear line, teeth, gums, tongue and lashes;
 *  on a phone the shapes on the skin only (no new mesh or draw). 0 = the face as before. */
export const FACE_RIG = 1;
export const readFaceRig = (): number => num(urlLook('art.faceRig'), feel('art.faceRig', FACE_RIG));
