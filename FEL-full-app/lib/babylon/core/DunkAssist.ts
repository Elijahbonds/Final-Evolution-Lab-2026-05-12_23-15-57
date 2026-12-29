// DunkAssist — the dunk contest's helping hand, as pure logic (IMPROVE 2026-10-06, owner-picked items from the
// dunk improvements list). Nothing here touches the scene: the mode reads these and decides what to show.
//
//   - the PROP RING by category (X steps categories, the d-pad picks inside one) — 32 entries one press at a time put the
//     crate or the kangaroo 10–20 presses away;
//   - a GUEST'S FIRST JUMPS get a wider slam window, fading to the tuned 0.28 s over two attempts;
//   - the RUNWAY TIPS a standing player cycles through (the d-pad prop, the L1 call, the Y self-lob, the practice runway);
//   - the INPUT that throws a called dunk, so a call can actually be executed.

/** The prop ring's families, in the order X steps through them. */
export type PropCategory = 'plain' | 'oop' | 'lob' | 'obstacle' | 'dubble' | 'special';
export const PROP_CATEGORY_ORDER: readonly PropCategory[] = ['plain', 'oop', 'lob', 'obstacle', 'dubble', 'special'];
export const PROP_CATEGORY_LABEL: Record<PropCategory, string> = {
  plain: 'NO PROP', oop: 'ALLEY-OOPS', lob: 'SELF-LOBS', obstacle: 'OBSTACLES', dubble: 'DUBBLE UP', special: 'SPECIALS',
};

/** What the picker needs to know about the ring: every prop, in ring order, and each one's family. */
export interface PropRing<P extends string> {
  all: readonly P[];
  categoryOf(p: P): PropCategory;
}

/**
 * X: the next family round the ring that has a prop the player may pick, landing on the one last picked in it (`memory`), or
 * its first allowed one. A family with nothing allowed (the specials off the PRO lane, the aliens off Orbit) is passed over and
 * reported in `passed` so the mode can say why. With nothing allowed anywhere else, the current prop stays.
 */
export function nextPropCategory<P extends string>(
  cur: P, ring: PropRing<P>, allowed: (p: P) => boolean, memory: Partial<Record<PropCategory, P>> = {},
): { prop: P; category: PropCategory; passed: P[] } {
  const from = PROP_CATEGORY_ORDER.indexOf(ring.categoryOf(cur));
  const passed: P[] = [];
  for (let step = 1; step <= PROP_CATEGORY_ORDER.length; step++) {
    const cat = PROP_CATEGORY_ORDER[(from + step) % PROP_CATEGORY_ORDER.length];
    const members = ring.all.filter((p) => ring.categoryOf(p) === cat);
    if (!members.length) continue;
    const remembered = memory[cat];
    if (remembered !== undefined && members.includes(remembered) && allowed(remembered)) return { prop: remembered, category: cat, passed };
    const first = members.find(allowed);
    if (first !== undefined) return { prop: first, category: cat, passed };
    passed.push(members[0]);
  }
  return { prop: cur, category: ring.categoryOf(cur), passed };
}

/** The d-pad inside a family: the next allowed prop of `cur`'s own family (wrapping), or `cur` when it is the only one. */
export function stepPropInCategory<P extends string>(cur: P, ring: PropRing<P>, allowed: (p: P) => boolean, dir: 1 | -1 = 1): P {
  const cat = ring.categoryOf(cur);
  const members = ring.all.filter((p) => ring.categoryOf(p) === cat);
  const at = members.indexOf(cur);
  for (let step = 1; step <= members.length; step++) {
    const p = members[(((at + dir * step) % members.length) + members.length) % members.length];
    if (allowed(p)) return p;
  }
  return cur;
}

/**
 * THE GUEST'S FIRST JUMPS. 0.28 s, shrinking 25 % per style tap, is a hard first window for somebody who has never seen the
 * cue. The window is widened by this factor on a player's first jumps — the same way the TV-mode factor widens it — and it
 * fades to exactly 1 (the tuned window, byte for byte) from the third jump on.
 * TUNED (2026-10-06, conservative): 1.4× on the first jump, 1.2× on the second, then 1×.
 */
export const GUEST_SLAM_FACTORS: readonly number[] = [1.4, 1.2];
export function guestSlamFactor(jumpsBefore: number): number {
  if (!Number.isFinite(jumpsBefore) || jumpsBefore < 0) return GUEST_SLAM_FACTORS[0];
  return GUEST_SLAM_FACTORS[Math.floor(jumpsBefore)] ?? 1;
}

/** The runway's standing tips: the controls the opening line has no room for, one at a time. */
export const RUNWAY_TIPS: readonly string[] = [
  'X — NEXT PROP FAMILY · D-PAD picks inside: RIGHT oops, LEFT lobs, DOWN the rest, UP none',
  'L1 — CALL YOUR DUNK: land it for a bonus, miss it and it costs',
  'Y — SELF-LOB standing: toss it up, then run and catch it in the air',
  'R1 — PRACTICE RUNWAY: free dunks, no judges, no rival',
  // dunk-next phase 1 (core/DunkBeats): the flight is a four-beat bar, and nothing on the runway said so
  'IN THE AIR — hit your tricks ON THE BEAT: tick · tick · tick · SLAM — all of them and the slam is a PERFECT FLIGHT',   // DUNK-NO-PRESS-MISS (c): the NOW! call is gone
];
/** Knob `anim.wholeDunkOn`: 1 = the contest's between-the-legs is the owner's whole take, with the world slowed in the air. The owner said yes to the
 *  between-the-legs (2026-12-25); it was held back because it also started every other two-foot dunk. It starts only this one now; he saw that on film and
 *  said yes again (2026-12-26): 0 -> 1. (Here, not in WholeDunk.ts, so the controls sheet can read it without the 3D engine.) */
export const WHOLE_DUNK_ON = 1;
/** With it on, down + B in the last strides is the between-the-legs (it was the kick-up there): said on the run, standing, and on the controls sheet. */
export const WHOLE_TEACH = 'B+DOWN on the last steps BETWEEN THE LEGS';
export const WHOLE_TIP = 'D-PAD DOWN + B on the last steps — BETWEEN THE LEGS, off two feet (earlier on the run it is the KICK-UP)';
export const WHOLE_SHEET_ROW = { input: 'D-PAD ▼ + B', action: 'LAST STEPS: BETWEEN THE LEGS' } as const;
/** Knob `anim.wholeScoopOn`: 1 = the contest's 360 off two feet is the owner's own 360 scoop. Shipped 0 until he saw it on film beside his own video; he said yes
 *  (2026-12-28, by the coordinator): 0 -> 1. (Here for the controls sheet, as above.) */
export const WHOLE_SCOOP_ON = 1;
/** With it on, right + B in the last strides is the 360, the turn begun on the floor. THE KICK-UP IS B ON ITS OWN, all the way to the line: right + B only ever threw
 *  it because that direction had no move of its own (core/DunkSystem runwayTrickFor), so no new button is needed. Said in the same three places. */
export const SCOOP_TEACH = 'B+RIGHT 360';
export const SCOOP_TIP = 'STICK or D-PAD RIGHT + B on the last steps — THE 360, off two feet, the turn starts on the floor (the KICK-UP is B on its own)';
export const SCOOP_SHEET_ROWS = [{ input: 'STICK OR D-PAD ▶ + B', action: 'LAST STEPS: 360', touch: 'STICK ▶ + STYLE' }, { input: 'B ALONE', action: 'ON THE RUN: KICK-UP', touch: 'STYLE ALONE' }] as const;
/** The left stick held this far to the right, and more right than up or down, calls it as the d-pad does: a phone's left thumb is on the stick (its d-pad is small and above it). */
export const STICK_CALL = 0.6;
export const stickCallsRight = (x: number, y: number): boolean => x >= STICK_CALL && x > Math.abs(y);
/** Standing still this long before the first tip, then a new tip every IDLE_TIP_EVERY_SEC. */
export const IDLE_TIP_AFTER_SEC = 3, IDLE_TIP_EVERY_SEC = 3.5;
/** The tip for a player who has stood on the runway `idleSec` seconds, or null before the first one is due. */
export function idleTip(idleSec: number, tips: readonly string[] = RUNWAY_TIPS): string | null {
  if (!(idleSec >= IDLE_TIP_AFTER_SEC) || !tips.length) return null;
  return tips[Math.floor((idleSec - IDLE_TIP_AFTER_SEC) / IDLE_TIP_EVERY_SEC) % tips.length];
}

const DIR_WORD: Record<'up' | 'down' | 'left' | 'right', string> = { up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT' };
/** How a trick is thrown, in words the HUD can show: "D-PAD UP + A". */
export function trickInput(t: { dir: 'up' | 'down' | 'left' | 'right'; btn: string }): string {
  return `D-PAD ${DIR_WORD[t.dir]} + ${t.btn}`;
}
