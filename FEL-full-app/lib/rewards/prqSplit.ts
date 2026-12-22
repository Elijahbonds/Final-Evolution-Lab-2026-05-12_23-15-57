/**
 * lib/rewards/prqSplit.ts — R14 (lane/rewards-a, L4; rewards plan G11 "PRQ mixes measured and played"): the profile shows PRQ in two
 * parts. Display only: the PRQ maths, its entries and what any game reads are unchanged. Behind rewards.prqSplit.
 *
 * An attribute is FROM PLAY when its latest entry came from a game session (source 'drillResult', lib/prq.ts computePrqDelta),
 * and MEASURED otherwise (a scan, a camera estimate, a device, a number the athlete entered). assumption: (new) self-reported and
 * camera-estimated numbers sit with "measured" (the card's own labels still say which is an estimate).
 */
export const PRQ_PLAY_SOURCE = 'drillResult';

export interface PrqSplit { measured: number; fromPlay: number }

export function prqSplit(vec: ReadonlyMap<string, { source: string }>): PrqSplit {
  let fromPlay = 0;
  for (const v of vec.values()) if (v.source === PRQ_PLAY_SOURCE) fromPlay += 1;
  return { measured: vec.size - fromPlay, fromPlay };
}

/** The profile's line, or null with nothing to split. */
export function prqSplitLine(s: PrqSplit | null | undefined): string | null {
  if (!s || s.measured + s.fromPlay === 0) return null;
  return `${s.measured} measured · ${s.fromPlay} from play`;
}
