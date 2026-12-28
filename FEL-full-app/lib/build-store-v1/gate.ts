// Server-side access & age gate for FEL Build Store V1 (Cyber C-11 & C-12).
// Mirrors lib/binjgb/gate.ts:
//   - flag off         -> not-found (404 before any DB/session read)
//   - under 13         -> not-found (404, including direct URL)
//   - unknown age      -> age-prompt (never renders the store)
//   - teen (13-17)     -> free V1 store only (adultOnlyFeatures: false)
//   - verified adult   -> free V1 store (adultOnlyFeatures: true; V1.2 paid still off in V1)

import { ageScreenOutcome } from '@/lib/privacy/ageScreen';
import { verifiedAdult } from '@/lib/privacy/verifiedAdult';

export type BuildStoreAccess =
  | { kind: 'not-found' }
  | { kind: 'age-prompt' }
  | { kind: 'store'; adultOnlyFeatures: boolean };

export interface BuildStoreAccessInput {
  storeOn: boolean;
  /** User.dobYear from the database; null/undefined when never answered. */
  dobYear: number | null | undefined;
  now?: Date;
}

export function buildStoreAccess(input: BuildStoreAccessInput): BuildStoreAccess {
  if (!input.storeOn) return { kind: 'not-found' };
  const now = input.now ?? new Date();
  const outcome = ageScreenOutcome(input.dobYear, now);
  if (outcome === 'blocked') return { kind: 'not-found' };
  if (outcome === 'invalid') return { kind: 'age-prompt' };
  const adult =
    outcome === 'adult' &&
    typeof input.dobYear === 'number' &&
    verifiedAdult(input.dobYear, now);
  return { kind: 'store', adultOnlyFeatures: adult };
}
