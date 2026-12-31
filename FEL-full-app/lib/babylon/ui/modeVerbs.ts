// modeVerbs v7 — uniform controller. Every mode now maps onto the SAME
// fixed A/B/X/Y diamond (position + color per slot never change), a d-pad,
// and both sticks — TouchOverlay always draws the full rig regardless of
// mode, exactly like an emulator showing the whole controller. Modes differ
// only in what pressing a slot DOES (`emit`) and what it's called
// (`label`); a slot a mode has no use for is `emit: null` ("inert") and
// renders HOLLOW — a dashed empty socket with no letter and no label that
// cannot be pressed — so it never reads as a control. Owner decision
// 2026-09-05 ("hide now, build later"): the pad never shows a verb the mode
// does not handle, and never shows a bare letter that looks like a button.
// A label earns its slot only when the mode's onInput (or the
// LocalInputSource it feeds) acts on that button.

import type { FelInput } from '../core/InputBus';

export interface VerbButton {
  label: string;                       // verb, not letter: "SLAM", "JAB" — '' for inert slots
  color: string;
  emit: FelInput | null;               // null = inert (rendered, but a no-op)
  hold?: boolean;                      // analog hold → trigger stream (charge)
  /** lane/touch-2k: a TOGGLE on the touch deck — one tap presses it (and it stays down, lit), the next lets it go. For a verb a pad holds
   *  while the same thumb works another control (1v1's POST UP / SIT DOWN, GLASS: touch2k.oneVOneDeckSlots). Touch only. */
  latch?: boolean;
  /** lane/touch-2k: the small word over the button (default 'HOLD' on a hold verb). */
  tag?: string;
  /** lane/touch-2k: the touch PASS reads a swipe (tap = the pass, up = lob, down = bounce; touch2k.passSwipeRead). Touch only. */
  swipe?: boolean;
  /** lane/touch-3v3 (ui/threesDeck): that swipe also reads sideways = the pass fake. Touch only. */
  swipeFake?: boolean;
  /** lane/touch-3v3: the slot keeps its name and its press while a finger is on it; a change waits for the lift. Touch only. */
  keep?: boolean;
  /** lane/touch-3v3: a number that goes up when the mode wants this toggle let go. Touch only. */
  rev?: number;
}
// Always exactly 4, in A, B, X, Y order — TouchOverlay places them itself.
export type ModeVerbConfig = {
  buttons: [VerbButton, VerbButton, VerbButton, VerbButton];
  /** The R stick's label on the touch rig — 'LOOK' where the mode feeds CameraDirector.look(), 'FLICK' where the
   *  stick is the trick input (skate), null where nothing reads it (drawn as a hollow socket, same as an inert verb). */
  rStick: string | null;
  /** BOOST (FINISH-RELEASE, 2026-09-14): the mode spends the shared BoostKit meter on a HELD R1. TouchOverlay draws a
   *  BOOST pill for it above the face diamond — one boost control in every speed mode, on every input. */
  boost: boolean;
  /** TURBO (owner 2026-10-23, hoops round 2: "Touch R2: add a TURBO pad"): the mode reads a HELD R2 (the 2K turbo and its escapes).
   *  TouchOverlay draws a TURBO pad that sends exactly a pad's R2 (TurboPad.tsx). */
  turbo: boolean;
};

const A = (btn: 'A' | 'B' | 'X' | 'Y'): FelInput => ({ t: 'button', btn, pressed: true });
const RT = (value: number): FelInput => ({ t: 'trigger', side: 'R', value });
/** The LEFT trigger. Added for Aero Aces' rudder — no mode had needed an analog left before. */
const LT = (value: number): FelInput => ({ t: 'trigger', side: 'L', value });
/** Shoulder button. Held verbs like BOX OUT live here, not on the face diamond. */
const L1 = (): FelInput => ({ t: 'button', btn: 'L1', pressed: true });

// Fixed slot colors — the whole point of a uniform rig: A is always this
// cyan, Y is always this gold, everywhere, the same way a real controller's
// face buttons never change color between games.
export const SLOT_COLOR = { A: '#22d3ee', B: '#ff6b3d', X: '#a78bfa', Y: '#ffd75e' } as const;

const inert = (): VerbButton => ({ label: '', color: '#4b5563', emit: null });
/** Build a 4-slot config from up to 4 {slot, label, emit, hold} entries; any
 *  slot not supplied comes back inert (drawn hollow, not pressable). */
function verbs(defs: Partial<Record<'A' | 'B' | 'X' | 'Y', { label: string; emit: FelInput; hold?: boolean; swipe?: boolean }>>): Omit<ModeVerbConfig, 'rStick' | 'boost' | 'turbo'> {
  const slot = (k: 'A' | 'B' | 'X' | 'Y'): VerbButton =>
    defs[k] ? { label: defs[k]!.label, color: SLOT_COLOR[k], emit: defs[k]!.emit, hold: defs[k]!.hold, ...(defs[k]!.swipe ? { swipe: true } : {}) } : inert();
  return { buttons: [slot('A'), slot('B'), slot('X'), slot('Y')] };
}

const VERBS: Record<string, Omit<ModeVerbConfig, 'rStick' | 'boost' | 'turbo'>> = {
  dunk: verbs({
    A: { label: 'SLAM', emit: A('A') },
    B: { label: 'STYLE', emit: A('B') },
    Y: { label: 'RUN', emit: RT(1), hold: true },
    // Venice DualShock pad (2026-09-05): no dead binds — X cycles the PROP (none → alley-oop → obstacle) during the
    // approach, the same job the d-pad does. Mid-air tricks still fire from d-pad + A/B/Y combos (DunkSystem.ts).
    X: { label: 'PROP', emit: A('X') },
  }),
  karate: verbs({
    A: { label: 'JAB', emit: A('A') },
    B: { label: 'KICK', emit: A('B') },
    X: { label: 'DASH', emit: A('X') },   // STORM: a tap dashes (double = chakra dash), a HOLD is the guard
    Y: { label: 'HEAVY', emit: A('Y') },
  }),
  football: verbs({
    A: { label: 'HURDLE', emit: A('A') },
    X: { label: 'JUKE L', emit: A('X') },
    Y: { label: 'JUKE R', emit: A('Y') },
    B: { label: 'TRUCK', emit: RT(1), hold: true },
  }),
  skateboard: verbs({
    A: { label: 'POP', emit: A('A') },
    B: { label: 'FLIP', emit: A('B') },
    X: { label: 'GRAB', emit: A('X') },
    Y: { label: 'PUMP', emit: RT(1), hold: true },
  }),
  // B is TRICKS.spin + boost fill in SnowboardSlalomMode, not a grab. It was
  // labelled GRAB, so a touch player pressing GRAB spun -- and the real grab,
  // which the mode reads on X, was not on the overlay at all. Both fixed: the
  // label now says what the button does, and X exists.
  snowboard_slalom: verbs({
    A: { label: 'JUMP', emit: A('A') },
    B: { label: 'SPIN', emit: A('B') },
    X: { label: 'GRAB', emit: A('X') },
    Y: { label: 'TUCK', emit: RT(1), hold: true },
  }),
  // Surf had TWO of its four verbs. SurfBreakMode reads B (cutback) and X
  // (grab) as well, and the cutback is one of only two scoring actions a player
  // can actively take -- so on a phone, half the mode was missing and nothing
  // reported it, because an absent slot renders as an inert button rather than
  // failing. This is the same silent-degradation shape as the Karate VS verb-key
  // bug that gave this phase its own permanent guard.
  surf: verbs({
    A: { label: 'AIR', emit: A('A') },
    B: { label: 'CUTBACK', emit: A('B') },
    X: { label: 'GRAB', emit: A('X') },
    Y: { label: 'CARVE', emit: RT(1), hold: true },
  }),
  // The four slots ARE the shot vocabulary — the thing that makes the locked
  // benchmark a rally rather than a metronome. It used one of them.
  // Verified 2026-09-05 against NetSportMode.onInput: in a one-touch sport
  // (TENNIS.touchesPerSide === 1) A/B/X/Y each set `pendingShot` to
  // drive/slice/drop/lob and swing, and the type changes the flight — all four
  // are live. (The controls audit of the same day listed B/X/Y as dead; it
  // read the mode's config file, not the engine's onInput.)
  tennis: verbs({
    A: { label: 'DRIVE', emit: A('A') },
    B: { label: 'SLICE', emit: A('B') },
    X: { label: 'DROP', emit: A('X') },
    Y: { label: 'LOB', emit: A('Y') },
  }),
  // TENNIS-TIEBREAK-FOLD (2026-10-22): `tiebreak` is the Tennis tiebreak variant on NetSportMode now, so it plays Tennis's
  // four shots (the old Blitz's two swing buttons went with TiebreakMode's unregistering).
  tiebreak: verbs({
    A: { label: 'DRIVE', emit: A('A') },
    B: { label: 'SLICE', emit: A('B') },
    X: { label: 'DROP', emit: A('X') },
    Y: { label: 'LOB', emit: A('Y') },
  }),
  // PARKOUR DERBY (2026-09-18): B is the BAT-FLIP VAULT, the wind-up trick that fills flow for a KINETIC swing. It
  // shipped with no touch slot, so on a tablet or the on-screen pad the derby's whole trick economy was unreachable —
  // a player could swing, and could never earn the swing that scores.
  derby: verbs({ A: { label: 'SWING', emit: A('A') }, B: { label: 'BAT FLIP', emit: A('B') } }),
  // BASEBALL-3INN (2026-10-22): three innings at /play/baseball (BaseballInningsMode) — one verb, the swing. No bat flip,
  // no quit: B ended the old stub's game and is gone.
  baseball: verbs({ A: { label: 'SWING', emit: A('A') } }),
  // IMPROVE (2026-10-06, Penalty #3): Y at the top of a kick switches it between the breakaway and CLASSIC PENS.
  penalty: verbs({ A: { label: 'STRIKE', emit: A('A') }, Y: { label: 'CLASSIC', emit: A('Y') } }),
  // PARKOUR GOLF (2026-09-18): Y sets the SPRINGBOARD before the swing — a percentage multiplier off the pad, and the
  // only way to get one. Same shape as the derby's bat-flip vault: a new verb on a button with no touch slot.
  golf: verbs({
    A: { label: 'SWING', emit: A('A') },
    B: { label: 'CLUB', emit: A('B') },
    Y: { label: 'PAD', emit: A('Y') },
  }),

  // 1v1 Hoops: shooting is HOLD-then-release on the trigger stream (shot
  // meter). Crossovers come from stick reversal, so no button needed there.
  // Verified 2026-09-05: onInput feeds LocalInputSource, which turns X into
  // intent.steal (read on defense, 1.6 m) and L1 into intent.brace (read for
  // the rebound edge and body contact). Both verbs are live; they stay.
  // THE 2K MAP (suite pass, 2026-09-16), the same diamond the pad plays: SQUARE (X) shoots on a hold and steals on a
  // tap, TRIANGLE (Y) is the block, the BOTTOM button passes, CIRCLE (B) calls a screen on offence and plants for the
  // charge on defence. LocalInputSource decides the verb by the possession, so one label per slot is honest: the
  // overlay used to draw SHOOT on Y as a held trigger and BLOCK on A, which was neither the pad's map nor the hint's.
  onevone: verbs({
    X: { label: 'SHOOT', emit: A('X'), hold: true },
    Y: { label: 'BLOCK', emit: A('Y') },
    B: { label: 'CHARGE', emit: A('B'), hold: true },
    // L1 keeps the box-out it was taught on; it lives on the shoulder, not the diamond.
  }),
  // lane/physics-arena (2026-11-23): the arena's 1v1 on physics. X holds the shot (let go at the top of the jump), A jumps, B passes
  // the check, Y reaches for his dribble; L1 switches the dribbling hand.
  physics_arena: verbs({
    X: { label: 'SHOOT', emit: A('X'), hold: true },
    A: { label: 'JUMP', emit: A('A') },
    B: { label: 'PASS', emit: A('B') },
    Y: { label: 'REACH', emit: A('Y') },
  }),
  // lane/physics-arena: the arena's 3v3. X shoots (or jumps), A jumps, B passes (toward the stick), Y calls for it / reaches.
  physics_arena_3v3: verbs({
    X: { label: 'SHOOT', emit: A('X'), hold: true },
    A: { label: 'JUMP', emit: A('A') },
    B: { label: 'PASS', emit: A('B') },
    Y: { label: 'CALL', emit: A('Y') },
  }),
  // lane/physics-arena phase 3: the arena's three-point contest. X (or A) takes the next ball and jumps; let go at the top.
  physics_arena_3pt: verbs({
    X: { label: 'SHOOT', emit: A('X'), hold: true },
  }),
  // lane/physics-arena §9: the arena's soccer. X holds the shot, A the pass (let go to strike: the hold is the power), B tackles.
  physics_arena_soccer: verbs({
    X: { label: 'SHOOT', emit: A('X'), hold: true },
    A: { label: 'PASS', emit: A('A'), hold: true },
    B: { label: 'TACKLE', emit: A('B') },
  }),
  // §9 slice 2: the 3v3 with keepers. The same, and Y calls for the ball; L1 (Q) switches player (no deck button: the control
  // follows the ball by itself when your side loses it).
  physics_arena_soccer_3v3: verbs({
    X: { label: 'SHOOT', emit: A('X'), hold: true },
    A: { label: 'PASS', emit: A('A'), hold: true },
    B: { label: 'TACKLE', emit: A('B') },
    Y: { label: 'CALL', emit: A('Y') },
  }),
  threevthree: verbs({
    X: { label: 'SHOOT', emit: A('X'), hold: true },
    Y: { label: 'BLOCK', emit: A('Y') },
    A: { label: 'PASS', emit: A('A'), swipe: true },   // lane/touch-2k: on touch a swipe up is the lob, down the bounce (touch.passSwipe)
    B: { label: 'SCREEN', emit: A('B') },
  }),
  // Court Carnival: four rotating events share one deck. CHARGE covers Slam
  // Rush's held trigger + Trick Gauntlet's pump; GO is every event's A verb
  // (slam/jab/jump/shoot); TRICK is B (kick/flip A); POWER is Y (heavy/flip
  // B). The Gauntlet's X spin is the one verb that didn't fit the 4-button
  // budget — B/Y still give two distinct tricks, so variety scoring works.
  carnival: verbs({
    A: { label: 'GO', emit: A('A') },
    B: { label: 'TRICK', emit: A('B') },
    Y: { label: 'POWER', emit: A('Y') },
    X: { label: 'CHARGE', emit: RT(1), hold: true },
  }),

  // Pass-and-play head-to-head dunk contest — no mid-air tricks here (see
  // DunkDuelMode.ts). X arms THE CHAIR: the prop needs a face button because
  // a Controller Link phone's d-pad IS its movement stick.
  dunkduel: verbs({
    A: { label: 'SLAM', emit: A('A') },
    B: { label: 'STYLE', emit: A('B') },
    X: { label: 'PROP', emit: A('X') },
    Y: { label: 'RUN', emit: RT(1), hold: true },
  }),

  // Karate VS uses the exact same verb set as Karate Endless — BLOCK is
  // press-AND-release aware in the mode (hold to guard, tap to parry).
  // NOTE: key must be 'karate_vs' (underscore) — karate-vs-babylon.tsx renders
  // <TouchOverlay modeId="karate_vs">, so a hyphenated key here silently fell
  // through to MODE_VERBS.default (a single ACTION/A button), making KICK,
  // HEAVY, and BLOCK completely unreachable from the touch UI.
  karate_vs: verbs({
    A: { label: 'JAB', emit: A('A') },
    B: { label: 'KICK', emit: A('B') },
    X: { label: 'DASH', emit: A('X') },   // STORM: a tap dashes (double = chakra dash), a HOLD is the guard
    Y: { label: 'HEAVY', emit: A('Y') },
  }),
  // AERO ACES as a kart racer with wings (2026-09-15, owner: "like diddy Kong flyers"): GAS and BRAKE are holds, FIRE
  // spends the balloon item, STUNT is a barrel roll (the stick picks the side; pulled back it loops).
  aeroaces: verbs({
    A: { label: 'FIRE', emit: A('A') },
    B: { label: 'STUNT', emit: A('B') },
    X: { label: 'BRAKE', emit: LT(1), hold: true },
    Y: { label: 'GAS', emit: RT(1), hold: true },
  }),
  // VELOCITY KART (new mode, owner ask 2026-09-12). The THROTTLE is held, DRIFT is held into a corner, and
  // BOOST is the tap that spends what the drift banked — so two of the three verbs are holds, which is what a
  // racing mode needs and what MODE_VERBS.default could never have given a phone.
  velocitykart: verbs({
    A: { label: 'FIRE', emit: A('A') },   // ITEMS (2026-09-18): the balloon item
    Y: { label: 'GAS', emit: RT(1), hold: true },
    X: { label: 'DRIFT', emit: A('X'), hold: true },
    B: { label: 'BRAKE', emit: LT(1), hold: true },
  }),
  mixedcombat: verbs({
    A: { label: 'STRIKE', emit: A('A') },
    B: { label: 'KICK', emit: A('B') },
    X: { label: 'DASH', emit: A('X') },   // STORM: tap = dash, hold = guard
    Y: { label: 'HEAVY', emit: A('Y') },
  }),
  // Soul-Calibur-lane weapon duel (DuelMode.ts). Same A/B/Y buttons do double
  // duty: during weapon select they PICK fists/blade/staff (matching the
  // mode's own on-screen hint), then in the fight they're that weapon's
  // three moves in order. BLOCK on X — hold to guard, flick the left stick
  // toward the opponent at the moment of impact for a GUARD IMPACT no-sell.
  duel: verbs({
    A: { label: 'FISTS', emit: A('A') },
    B: { label: 'BLADE', emit: A('B') },
    X: { label: 'BLOCK', emit: A('X') },
    Y: { label: 'STAFF', emit: A('Y') },
  }),

  // Showdown (Naruto-Storm lane). The mode's four face verbs; its L1 dash-cancel,
  // R1 substitution and SELECT assist are shoulder/system inputs that the touch
  // pad has no slot for — they remain gamepad/keyboard only, which the mode's
  // own on-screen hint already states.
  showdown: verbs({
    A: { label: 'JAB', emit: A('A') },
    B: { label: 'KICK', emit: A('B') },
    X: { label: 'GUARD', emit: A('X') },
    Y: { label: 'ULTIMATE', emit: A('Y') },
  }),

  // FreeRun (A+ mission #10): the stick runs; A jumps / vaults / wall-runs by context, B slides (or rolls a landing),
  // X flips (the stick picks front / back / side), Y twists or cat-leaps a ledge.
  // FREE RUN as the parkour racer (owner brief 2026-09-18): A jumps / vaults / rebounds, B slides, X flips in the air and
  // kicks a hazard on the ground, Y is the kinetic overdrive on the ground and the twist in the air.
  freerun: verbs({
    A: { label: 'JUMP', emit: A('A') },
    B: { label: 'SLIDE', emit: A('B') },
    X: { label: 'FLIP / KICK', emit: A('X') },
    Y: { label: 'OVERDRIVE', emit: A('Y') },
  }),
  // Snowboard big air (air-session core). The RUN is the d-pad cadence, so the face buttons only carry the two air verbs.
  bigair: verbs({
    A: { label: 'SPIN', emit: A('A') },
    B: { label: 'STOMP', emit: A('B') },
  }),

  // Sprint: the race IS the d-pad cadence, so no face verb does anything. All
  // four stay inert rather than pretending a button matters.
  sprint: verbs({}),

  // Rhythm dance. No movement stick use — the body IS the game; one TAP verb
  // judged against the beat. B also taps (mode reads A or B).
  // 3PT Shootout: one verb, the release. Timing is the whole mechanic.
  threepoint: verbs({ A: { label: 'SHOOT', emit: A('A') } }),   // (a pad's SQUARE shoots here too — the mode accepts X — but one SHOOT on the diamond is enough)

  // Volleyball had NO entry at all, so touch fell through to MODE_VERBS.default
  // — one generic ACTION button — which is the original karate_vs bug in a mode
  // that shipped. NetSportMode reads exactly one verb (A, or the R trigger as
  // an analog alias), so one labelled button is the correct entry TODAY. The
  // benchmark wants three: bump / set / spike is the whole loop of Nintendo
  // Switch Sports volleyball, and this mode currently treats all three touches
  // as the same generic hit. That is a Phase 2 change recorded in the concept
  // lock, not something to fake here by adding buttons the mode cannot read.
  volleyball: verbs({
    A: { label: 'HIT', emit: A('A') },
    B: { label: 'BLOCK', emit: A('B') },
    // IMPROVE (2026-10-06): the player calls the set (NetSportMode callSet) — X a quick one, Y a high one
    X: { label: 'QUICK', emit: A('X') },
    Y: { label: 'HIGH', emit: A('Y') },
  }),

  // IMPROVE (2026-10-06, dance #12): MATCH mode puts the move families on the four face buttons (A grooves, B floor,
  // X arms/spins, Y freeze) and Y toggles it on the pick screen, so touch needs all four. Each slot is labelled with
  // its letter — the lane shows the same letter on every cue in MATCH mode. Outside MATCH, B taps like A (the mode
  // reads A or B) and X / Y do nothing during a song.
  dance: verbs({ A: { label: 'TAP', emit: A('A') }, B: { label: 'B', emit: A('B') }, X: { label: 'X', emit: A('X') }, Y: { label: 'Y', emit: A('Y') } }),
  // lane 3 W1 — the four answers ride the four face buttons
  who_scene_it: verbs({ A: { label: 'A', emit: A('A') }, B: { label: 'B', emit: A('B') }, X: { label: 'C', emit: A('X') }, Y: { label: 'D', emit: A('Y') } }),
  // VERB-KEY (2026-09-07): Brain Brawl reads the same answer diamond (FACE index 0..3 → option A/B/C/D, the HUD's
  // optA/optB/optX/optY); before this it fell through to `default` and touch lost three of the four answers.
  brainbrawl: verbs({ A: { label: 'A', emit: A('A') }, B: { label: 'B', emit: A('B') }, X: { label: 'C', emit: A('X') }, Y: { label: 'D', emit: A('Y') } }),
  // ADVENTURE A4 (2026-10-06, the plan's "Default controls"): the face diamond is the run and the fight; lock, cast,
  // guard, slow-time, partner and fuse ride the d-pad and the Adventure's own touch radial (adventure/host/touchRadial)
  adventure: verbs({ A: { label: 'JUMP', emit: A('A') }, B: { label: 'DASH', emit: A('B') }, X: { label: 'LIGHT', emit: A('X') }, Y: { label: 'HEAVY', emit: A('Y') } }),
  adventure_br: verbs({ A: { label: 'JUMP', emit: A('A') }, B: { label: 'DASH', emit: A('B') }, X: { label: 'LIGHT', emit: A('X') }, Y: { label: 'HEAVY', emit: A('Y') } }),   // ADVENTURE C: the BR plays on the same buttons
  // VENICE V1: the hub is a walkable place, not a fight. It uses Adventure's movement mapper but walkOnly() clears attacks,
  // so the touch deck must expose only the verbs that still do something in Venice.
  venice_hub: verbs({ A: { label: 'JUMP', emit: A('A') }, B: { label: 'DASH', emit: A('B') } }),
  // COAST & ISLANDS phase A (2026-11-18): the zone walks like the hub (zoneMoveOnly clears the fight's presses): jump and dash only.
  coast_zone: verbs({ A: { label: 'JUMP', emit: A('A') }, B: { label: 'DASH', emit: A('B') } }),
  // LANTERNSIDE C1 (city-shell, 2026-12-08): the city is the Venice hub grown round: Venice's verbs, jump and dash only.
  city: verbs({ A: { label: 'JUMP', emit: A('A') }, B: { label: 'DASH', emit: A('B') } }),
  // SANCTUARY (2026-11-25): the garden walks like the Coast (walkOnly clears the fight's presses); care is on the page's card.
  sanctuary: verbs({ A: { label: 'JUMP', emit: A('A') }, B: { label: 'DASH', emit: A('B') } }),

  default: verbs({ A: { label: 'ACTION', emit: A('A') } }),
};

// MODE-STICK-FACE family (2026-09-07): the R stick. TouchOverlay drew a LOOK stick on every mode while nothing read it;
// now every mode with a follow camera feeds CameraDirector.look() (an orbit that springs back), skate keeps its flick
// stick and says so, and the modes with a fixed / cut camera or no camera of their own show an empty socket instead of
// a control that does nothing. Unlisted = 'LOOK'.
const R_STICK: Record<string, string | null> = {
  skateboard: 'FLICK',                                   // the trick input — never stolen for the camera
  onevone: 'DRIBBLE', threevthree: 'DRIBBLE',            // H1: the R stick is the Pro Stick while you hold the ball
  tennis: null, tiebreak: null,                          // the rally camera is a cut behind the baseline
  volleyball: 'AIM',                                     // IMPROVE (2026-10-06): the R stick aims the spike and the serve, apart from the feet
  golf: null, derby: null, penalty: null,                // fixed shots (setFixedBehind) — no orbit to give
  baseball: null,                                        // BASEBALL-3INN: the fixed batting camera, like the derby's
  carnival: null,                                        // the hub's bursts cut between fixed and follow shots
  dance: null, who_scene_it: null,                       // no follow camera
  freerun: null,                                         // the runner cam follows the heading (b8f97fb) but has no look orbit wired
  brainbrawl: null,
};
/** The speed modes that spend the shared boost (lib/babylon/core/BoostKit.ts) on a held R1. */
export const BOOST_MODES: ReadonlySet<string> = new Set(['velocitykart', 'aeroaces', 'skateboard', 'snowboard_slalom', 'surf', 'bigair']);
/** The modes whose R2 is the 2K turbo (PlayerSlot: sprint, and the escapes — the snatch-back, the momentum cross / wrap, the steezo roll). */
export const TURBO_MODES: ReadonlySet<string> = new Set(['onevone', 'threevthree']);
export const MODE_VERBS: Record<string, ModeVerbConfig> = Object.fromEntries(
  Object.entries(VERBS).map(([k, v]) => [k, { ...v, rStick: R_STICK[k] === undefined ? 'LOOK' : R_STICK[k], boost: BOOST_MODES.has(k), turbo: TURBO_MODES.has(k) }]),
);
