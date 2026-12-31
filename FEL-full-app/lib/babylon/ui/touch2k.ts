// touch2k — 1v1 TOUCH AT THE 2K BAR (lane/touch-2k; owner card v14, 2026-12-03 22:38 UTC: "The next deploy basketball wise should
// compete against 2k" and "Make the touch controls feel like 2K too"). The top commercial basketball sim is a FEEL benchmark only:
// nothing here copies its names, button art, layouts or systems (docs/CONSOLE-1V1-AUDIT.md §4 is the measured gap list).
//
// Pure: the numbers, the thumb → stick maths, the pass-swipe reader, the 1v1 deck's context labels and the player's layout settings.
// TouchOverlay draws them; the modes never import this file except for the two knob reads named below. Every switch is a feel knob
// (lib/feel-panel/knobs.ts) whose 0 restores the deck before this lane; all ship ON because the owner picked each one on the card.
//
//   #2 SPRINT ON THE LEFT THUMB (`touch.sprintRing`): push the floating move stick past an outer ring and you sprint. Inside the ring
//      the owner's 2026-11-17 rule holds unchanged (the same push is always the same speed, 10 % dead zone, full speed at the base's
//      rim). The ring sends exactly what the TURBO pad sent (a pad's R2, TurboPad.TURBO_DOWN / TURBO_UP), so no mode reads anything
//      new; the TURBO pad leaves the right thumb's cluster.
//   #3 THE FLOATING DRIBBLE ZONE (`touch.dribbleZone`): the dribble stick's centre lands under the thumb, so a landing is always a
//      standstill and can never throw a move; only the travel from there is read (the real StickHandleReader, unchanged). One finger
//      owns it: a second finger is ignored and its lift changes nothing (audit #11).
//   #4 LAYOUT SETTINGS (`touch.layoutSettingsOn`): a stick-size slider and a left-handed mirror, kept on this device.
//   #6 THE PASS SWIPE (`touch.passSwipe`): on the touch PASS button a tap is the pass (no double-tap wait), a swipe up the lob, a swipe
//      down the bounce pass. The pad and the keys keep `hoops.passVariantsOn` exactly.
//   #7 CONTEXT LABELS AND THE MISSING VERBS (`touch.deckContext`, 1v1): SHOOT becomes STEAL on defence, the hollow slot becomes POST
//      UP on offence and SIT DOWN on defence, GLASS shows where the glass applies, BOX OUT while the ball is off the rim.
//   #8 WIDER SPACING (`touch.wideDiamond`): the hoops diamond 148 → 176 px, so no two buttons touch.
import { feel } from '@/lib/feel-panel/feel';
import type { FelInput } from '../core/InputBus';

// ── the switches (each pinned in lib/feel-panel/knobs.test.ts) ─────────────────────────────────────────────────────────────────────
/** (new) 1 = the move stick sprints past its outer ring (1v1 / 3v3 touch) and the TURBO pad leaves the deck; 0 = the TURBO pad, no ring.
 *  ON: the owner's pick (card v14 #2). */
export const TOUCH_SPRINT_RING = 1;
/** (new) The ring's radius as a share of the stick's full-speed radius (FLOAT_RADIUS_PX, 72 px): 1.25 = 90 px from where the thumb
 *  landed (≈ 14.8 mm; full speed stays at 72 px ≈ 11.8 mm). assumption: the least past full tilt that a firm push reaches and a jog
 *  thumb does not (a thumb at full speed drifts 5–10 px; 18 px of clear travel keeps a jog a jog). */
export const SPRINT_RING_K = 1.25;
/** Once sprinting, the sprint holds until the thumb comes back inside this share of the ring (hysteresis: no flicker on the line). Still
 *  past full speed (0.9 × 1.25 = 1.125 of the radius), so letting the sprint go never drops the jog. */
export const SPRINT_RING_HOLD_K = 0.9;
/** (new) 1 = the floating dribble zone on the 1v1 / 3v3 deck; 0 = the fixed 96 px dribble stick (as before). ON: card v14 #3. */
export const TOUCH_DRIBBLE_ZONE = 1;
/** (new) px — the dribble zone's full deflection from where the thumb landed (the fixed stick's was 48 px, from its centre). 40 px puts the
 *  reader's flick ring (0.72) at 29 px ≈ 4.7 mm, so a short 5 mm flick still throws (it did not at 48), and its home ring at 13 px ≈ 2 mm,
 *  so a resting thumb's roll never leaves home. Measured: scripts/probes/console-1v1/touch-flick.mts (kind 'zone'). */
export const DRIBBLE_ZONE_RADIUS_PX = 40;
/** The zone a thumb may land in (CSS px, before the deck's fit scale): upright the diamond's width and the old stick's height (taller would
 *  lift the diamond and put SHOOT further from the thumb); sideways, where it sits inboard of the diamond, narrower so it stays in reach. */
export const DRIBBLE_ZONE_W = 176, DRIBBLE_ZONE_H = 96, DRIBBLE_ZONE_W_COMPACT = 132;
/** (new) 1 = the player's stick-size and left-handed settings apply to the hoops deck (and show on its CONTROLS card); 0 = ignored. */
export const TOUCH_LAYOUT_SETTINGS_ON = 1;
/** (new) 1 = the touch PASS reads a swipe (tap = pass, up = lob, down = bounce); 0 = the press as the pad sends it. ON: card v14 #6. */
export const TOUCH_PASS_SWIPE = 1;
/** (new) px of travel from the press that make a swipe (≈ 3.6 mm). */
export const PASS_SWIPE_PX = 22;
/** (new) ms — a press with no swipe by then is the pass (thrown then, or at the release if that comes first). */
export const PASS_TAP_MS = 90;
/** (new) 1 = 3v3's pass target ring pulses and grows while you hold the ball (the man the pass will reach); 0 = today's steady ring. */
export const PASS_MARK_BOOST = 1;
/** (new) 1 = the 1v1 deck's labels follow the play and the missing verbs have buttons (POST UP / SIT DOWN, GLASS, BOX OUT); 0 = as before. */
export const TOUCH_DECK_CONTEXT = 1;
/** (new) 1 = the hoops diamond is 176 px across (the 64 px buttons 15 px apart, ≈ 2.5 mm); 0 = 148 px (BLOCK overlapped SHOOT by 4.6 px). */
export const TOUCH_WIDE_DIAMOND = 1;
export const DIAMOND_PX = 148, WIDE_DIAMOND_PX = 176;

export const sprintRingOn = (): boolean => feel('touch.sprintRing', TOUCH_SPRINT_RING) >= 0.5;
export const sprintRingK = (): number => feel('touch.sprintRingK', SPRINT_RING_K);
export const dribbleZoneOn = (): boolean => feel('touch.dribbleZone', TOUCH_DRIBBLE_ZONE) >= 0.5;
export const dribbleZoneRadiusPx = (): number => feel('touch.dribbleZoneRadiusPx', DRIBBLE_ZONE_RADIUS_PX);
export const layoutSettingsOn = (): boolean => feel('touch.layoutSettingsOn', TOUCH_LAYOUT_SETTINGS_ON) >= 0.5;
export const passSwipeOn = (): boolean => feel('touch.passSwipe', TOUCH_PASS_SWIPE) >= 0.5;
export const passSwipePx = (): number => feel('touch.passSwipePx', PASS_SWIPE_PX);
export const passTapMs = (): number => feel('touch.passTapMs', PASS_TAP_MS);
export const passMarkBoostOn = (): boolean => feel('hoops.passMarkBoost', PASS_MARK_BOOST) >= 0.5;
export const deckContextOn = (): boolean => feel('touch.deckContext', TOUCH_DECK_CONTEXT) >= 0.5;
export const wideDiamondOn = (): boolean => feel('touch.wideDiamond', TOUCH_WIDE_DIAMOND) >= 0.5;

/** The hoops decks this lane changes (the two modes with the dribble stick and the turbo). Dunk, 3-Point and every other deck: untouched. */
export const HOOPS_DECK_MODES: ReadonlySet<string> = new Set(['onevone', 'threevthree']);

// ── #2 the sprint ring ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Is the thumb sprinting now? `dist` px from where it landed; `radius` the stick's full-speed radius; `was` last sample's answer. */
export function sprintRingNext(was: boolean, dist: number, radius: number, k = SPRINT_RING_K): boolean {
  const ring = radius * k;
  return was ? dist >= ring * SPRINT_RING_HOLD_K : dist >= ring;
}

// ── #3 the floating dribble zone ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** The dribble stick's vector for a thumb `dx, dy` (px, +y down) from where it landed, full deflection at `radius`: no dead zone (the
 *  reader's own home ring is the dead zone), clamped to the unit circle. A landing (0, 0) is (0, 0): home. */
export function dribbleZoneVector(dx: number, dy: number, radius = DRIBBLE_ZONE_RADIUS_PX): { x: number; y: number } {
  const r = Math.max(1e-6, radius); const m = Math.hypot(dx, dy) / r; const k = m > 1 ? 1 / m : 1;
  return { x: (dx / r) * k, y: (dy / r) * k };
}

// ── #6 the pass swipe ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Which pass a touch press asks for (FelInput button `pass`): the pass, a lob, a bounce pass. */
export type TouchPassKind = 'tap' | 'lob' | 'bounce';
/**
 * One press on the touch PASS, read sample by sample. `dy` px of travel since the press (+ down), `ms` since the press, `up` the finger
 * left. Returns the pass to throw now, or null (keep reading). Up past the swipe distance = the LOB, down past it = the BOUNCE pass
 * (whichever comes first, at once); a lift, or a press held still past `tapMs`, = the pass. Sideways travel is ignored, unless the slot
 * reads it (`side`, the travel in px: the 3v3's pass fake, ui/threesDeck): past the swipe distance and more sideways than up or down = 'fake'.
 */
export function passSwipeRead(dy: number, ms: number, up: boolean, swipePx?: number, tapMs?: number): TouchPassKind | null;
export function passSwipeRead(dy: number, ms: number, up: boolean, swipePx: number | undefined, tapMs: number | undefined, side: number | null): TouchPassKind | 'fake' | null;
export function passSwipeRead(dy: number, ms: number, up: boolean, swipePx = PASS_SWIPE_PX, tapMs = PASS_TAP_MS, side: number | null = null): TouchPassKind | 'fake' | null {
  if (side !== null && Math.abs(side) >= swipePx && Math.abs(side) > Math.abs(dy)) return 'fake';
  if (dy <= -swipePx) return 'lob';
  if (dy >= swipePx) return 'bounce';
  if (up || ms >= tapMs) return 'tap';
  return null;
}
/** The press and the release a touch pass sends: the pad's A, tagged with the pass asked for (the pad and the keys never tag it). A fake is
 *  the pad's Y, the fake's own button (ui/threesDeck). */
export function passPressEvents(kind: TouchPassKind | 'fake'): [FelInput, FelInput] {
  if (kind === 'fake') return [{ t: 'button', btn: 'Y', pressed: true }, { t: 'button', btn: 'Y', pressed: false }];
  return [{ t: 'button', btn: 'A', pressed: true, pass: kind }, { t: 'button', btn: 'A', pressed: false }];
}

// ── #7 the 1v1 deck's context ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Where the 1v1 hero is, as the deck needs it: with the ball (and inside the glass band or not), on defence, and the ball off the rim. */
export type OneVOneDeck = 'ball' | 'ball-glass' | 'def' | 'ball-board' | 'def-board';
/** The mode's read, pure: `mine` my possession, `board` a ball off the rim or loose, `glass` inside the bank band with the ball. */
export function oneVOneDeckFor(r: { mine: boolean; board: boolean; glass: boolean }): OneVOneDeck {
  if (r.board) return r.mine ? 'ball-board' : 'def-board';
  if (!r.mine) return 'def';
  return r.glass ? 'ball-glass' : 'ball';
}
/** A slot as the deck overrides it (TouchOverlay merges it onto modeVerbs' own). `emit: null` = a hollow socket. */
export interface DeckSlot {
  label: string; emit: FelInput | null; hold?: boolean; latch?: boolean; tag?: string; color?: string;
  /** modeVerbs VerbButton's own fields (the 3v3 deck, ui/threesDeck, writes them). */
  swipe?: boolean; swipeFake?: boolean; keep?: boolean; rev?: number;
}
const B = (btn: 'A' | 'B' | 'X' | 'Y' | 'L1' | 'R1'): FelInput => ({ t: 'button', btn, pressed: true });
const L2: FelInput = { t: 'trigger', side: 'L', value: 1 };
/** The diamond's fixed slot colours (modeVerbs SLOT_COLOR, repeated: a slot keeps its colour whatever it is called). */
const SLOT_COLOR = { A: '#22d3ee', B: '#ff6b3d', X: '#a78bfa', Y: '#ffd75e' } as const;
const HOLLOW: DeckSlot = { label: '', emit: null, hold: false, latch: false, tag: undefined, color: '#4b5563' };
/** Every field set, so a merge onto modeVerbs' slot never keeps a stale `hold` (1v1's B is CHARGE, a hold, under GLASS's toggle). */
const live = (slot: 'A' | 'B' | 'X' | 'Y', label: string, emit: FelInput, o: { hold?: boolean; latch?: boolean; tag?: string } = {}): DeckSlot =>
  ({ label, emit, hold: !!o.hold, latch: !!o.latch, tag: o.tag, color: SLOT_COLOR[slot] });
/**
 * The 1v1 diamond for this moment (A, B, X, Y — modeVerbs' slots; colours stay the slot's own). Every press is a button the pad already
 * has, read the same way by LocalInputSource, so no game rule changes:
 *   with the ball   SHOOT (hold) · POST UP (L2, a toggle) · GLASS (R1, a toggle; only inside the bank band) · Y hollow (a block on offence
 *                   is refused anyway)
 *   on defence      STEAL (tap; hold = hands up) · SIT DOWN (L2, a toggle) · CHARGE (hold) · BLOCK
 *   ball off the rim BOX OUT (L1, held) in the B slot; the post / sit slot hollow; SHOOT / STEAL and BLOCK as the possession has them
 * POST UP and SIT DOWN are toggles because both are held while the same right thumb works the shot stick or the steal: a held button
 * there would be a one-thumb chord (audit T4). GLASS is a toggle because the glass must be held at the shot's release, which is SHOOT
 * under the same thumb.
 * `rev` goes up each time a drift used POST UP's press (OneVOneMode): the toggle switches itself off, as in the 3v3.
 */
export function oneVOneDeckSlots(d: OneVOneDeck, rev = 0): Record<'A' | 'B' | 'X' | 'Y', DeckSlot> {
  const mine = d.startsWith('ball'), board = d.endsWith('board');
  const X = mine ? live('X', 'SHOOT', B('X'), { hold: true }) : live('X', 'STEAL', B('X'), { hold: true, tag: 'HOLD UP' });
  const Y = mine ? HOLLOW : live('Y', 'BLOCK', B('Y'));
  if (board) return { X, Y, A: HOLLOW, B: live('B', 'BOX OUT', B('L1'), { hold: true }) };
  if (!mine) return { X, Y, A: live('A', 'SIT DOWN', L2, { latch: true }), B: live('B', 'CHARGE', B('B'), { hold: true }) };
  return { X, Y, A: { ...live('A', 'POST UP', L2, { latch: true }), rev }, B: d === 'ball-glass' ? live('B', 'GLASS', B('R1'), { latch: true }) : HOLLOW };
}
const DECKS: ReadonlySet<string> = new Set<OneVOneDeck>(['ball', 'ball-glass', 'def', 'ball-board', 'def-board']);
/** The overrides the 1v1 host hands TouchOverlay for the mode's `deck` HUD value; undefined (the deck as modeVerbs has it) when the
 *  switch is off or the value is not a deck. */
export function oneVOneDeckOverrides(deck: unknown, rev: unknown = 0): Record<'A' | 'B' | 'X' | 'Y', DeckSlot> | undefined {
  if (!deckContextOn() || typeof deck !== 'string' || !DECKS.has(deck)) return undefined;
  return oneVOneDeckSlots(deck as OneVOneDeck, Number(rev) || 0);
}
/** A slot's identity: when it changes under a thumb, the deck lets the old press go (a held or toggled button never sticks). */
export function slotSig(s: { label: string; emit: FelInput | null; hold?: boolean; latch?: boolean; rev?: number }): string {
  return `${s.label}|${s.emit ? JSON.stringify(s.emit) : '-'}|${s.hold ? 'h' : ''}${s.latch ? 'l' : ''}${s.rev ? `#${s.rev}` : ''}`;
}
/** The release a press sends: a button's up, a trigger's 0. */
export function releaseOf(e: FelInput): FelInput | null {
  if (e.t === 'button') return { t: 'button', btn: e.btn, pressed: false };
  if (e.t === 'trigger') return { t: 'trigger', side: e.side, value: 0 };
  if (e.t === 'dpad') return { t: 'dpad', dir: e.dir, pressed: false };
  return null;
}

// ── #4 the player's layout settings (this device only) ────────────────────────────────────────────────────────────────────────────────
export interface TouchLayout { size: number; mirror: boolean }
export const TOUCH_LAYOUT_KEY = 'fel.touch.layout.v1';
export const TOUCH_SIZE_MIN = 0.8, TOUCH_SIZE_MAX = 1.3, TOUCH_SIZE_STEP = 0.05;
export const TOUCH_LAYOUT_DEFAULT: TouchLayout = Object.freeze({ size: 1, mirror: false });
/** A stored value made safe: a size inside the slider's range on its grid, a boolean mirror; anything else is the default. */
export function cleanTouchLayout(v: unknown): TouchLayout {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const s = typeof o.size === 'number' && Number.isFinite(o.size) ? o.size : 1;
  const size = Math.round(Math.min(TOUCH_SIZE_MAX, Math.max(TOUCH_SIZE_MIN, s)) / TOUCH_SIZE_STEP) * TOUCH_SIZE_STEP;
  return { size: +size.toFixed(2), mirror: o.mirror === true };
}
let cached: TouchLayout | null = null;
const listeners = new Set<() => void>();
export function readTouchLayout(): TouchLayout {
  if (cached) return cached;
  let v: unknown = null;
  try { const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(TOUCH_LAYOUT_KEY); v = raw ? JSON.parse(raw) : null; } catch { v = null; }
  cached = cleanTouchLayout(v);
  return cached;
}
export function writeTouchLayout(p: Partial<TouchLayout>): TouchLayout {
  const next = cleanTouchLayout({ ...readTouchLayout(), ...p });
  cached = next;
  try { localStorage.setItem(TOUCH_LAYOUT_KEY, JSON.stringify(next)); } catch { /* private mode: this page only */ }
  listeners.forEach((fn) => fn());
  return next;
}
export function subscribeTouchLayout(fn: () => void): () => void {
  listeners.add(fn);
  const onStorage = (e: StorageEvent): void => { if (e.key === TOUCH_LAYOUT_KEY) { cached = null; fn(); } };
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
  return () => { listeners.delete(fn); if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage); };
}
/** The layout the deck uses for this mode: the player's settings on a hoops deck with the switch on, else the default. */
export function touchLayoutFor(modeId: string): TouchLayout {
  return HOOPS_DECK_MODES.has(modeId) && layoutSettingsOn() ? readTouchLayout() : TOUCH_LAYOUT_DEFAULT;
}
/** Test seam: forget the cached read. */
export function _resetTouchLayoutCache(): void { cached = null; }
