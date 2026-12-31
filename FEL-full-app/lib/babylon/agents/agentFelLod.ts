/**
 * FEL BODIES FOR THE AGENTS: which file, which detail level (docs/AGENT-OFFICE-OPEN-WORLD-LINK-SPEC.md §2).
 *
 * Owner, 2026-12-28: "Let their models be as good as our FEL models." The agents wear FEL's finished player bodies,
 * hero-one and cast-one, and never a likeness file (owner-one, elijah-*). Pure: no Babylon.
 */

import { lodUrl } from '@/lib/babylon/core/lodSpec';
import { bodyFor } from '@/lib/babylon/core/playerBody';
import { identityFrom } from '@/lib/babylon/core/playerIdentity';

export type FelBodyKind = 'hero' | 'cast';
/** Near copy (LOD2) or far copy (LOD3). */
export type FelLod = 2 | 3;

const agentBodyBase = (body: 'kit-male' | 'kit-female'): string =>
  bodyFor({ id: identityFrom(null, { body, guest: true } as never, null), place: 'onevone', tier: 'desktop', on: 2, own: 0, paint: true }).url;

export const FEL_BODY_BASE: Readonly<Record<FelBodyKind, string>> = Object.freeze({
  hero: agentBodyBase('kit-male'),
  cast: agentBodyBase('kit-female'),
});

/** The file for a body and a detail level. */
export function felBodyUrl(kind: FelBodyKind, lod: FelLod): string {
  return lodUrl(FEL_BODY_BASE[kind], lod);
}

/** Every file the agents may load. */
export const FEL_BODY_URLS: readonly string[] = Object.freeze([
  felBodyUrl('hero', 2), felBodyUrl('hero', 3), felBodyUrl('cast', 2), felBodyUrl('cast', 3),
]);

/** True only for one of the allowed files: a likeness file is never one. */
export function isAllowedFelBodyUrl(url: string): boolean {
  return FEL_BODY_URLS.includes(url) && !/owner-one|elijah/i.test(url);
}

/** The two bodies alternate along the roster, so the yard is not one person repeated. */
export function felBodyKindFor(index: number): FelBodyKind {
  return index % 2 === 0 ? 'hero' : 'cast';
}

/** Past this distance a body wears its far copy; it comes back to the near copy inside FEL_NEAR_M. [TUNE] */
export const FEL_FAR_M = 40;
export const FEL_NEAR_M = 34;

/** The detail level at a distance, with hysteresis when the current level is known. */
export function felLodForDistance(distanceM: number, current?: FelLod): FelLod {
  if (!Number.isFinite(distanceM)) return 3;
  if (current === 2) return distanceM > FEL_FAR_M ? 3 : 2;
  if (current === 3) return distanceM < FEL_NEAR_M ? 2 : 3;
  return distanceM > (FEL_FAR_M + FEL_NEAR_M) / 2 ? 3 : 2;
}

/** Draws one finished body costs: one per material part. LOD2 has 9 parts, LOD3 has 8 (measured from the files). */
export const FEL_BODY_DRAWS: Readonly<Record<FelLod, number>> = Object.freeze({ 2: 9, 3: 8 });

/** The yard's draws before this pass: 27 bodies, 27 desks, 27 plates, 3 grounds, for 27 agents. */
export function yardDrawsBefore(agents: number): number {
  return agents * 3 + 3;
}

/**
 * The yard's draws with the FEL bodies: each agent's drawn copy, its desk, its tag, the grounds, and the primitive
 * figure for any agent whose body has not loaded (it stays visible as the fallback, one draw).
 */
export function yardDrawsWithFelBodies(lods: readonly (FelLod | null)[]): number {
  let n = lods.length * 2 + 3;
  for (const l of lods) n += l === null ? 1 : FEL_BODY_DRAWS[l];
  return n;
}
