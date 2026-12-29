// threadConsent — may a coach thread with this client be read or written right now?
// SAFETY FIX (owner 2026-12-28; docs/SAFETY-FIX-COACH-THREAD-PARTY-TEXT.md).
//
// THE GAP. A CoachingProgram's thread (ProgramMessage, 2,000 characters either way) asked only "are you this program's
// coach or client". Nothing asked the client's age or a guardian, so an adult's free text could reach a 13 to 17
// account, and theirs the adult, before any parent had said yes. A guardian's consent was read in one place only: a camp
// plan going active (app/api/v1/camp/plans, action 'activate').
//
// THE RULE HERE IS THAT SAME ONE, NOT A NEW ONE: the two reads 'activate' makes and the age line it uses
// (lib/camp/certification.ts needsGuardianConsent: under 18, or no birth year on file). The thread is open when
//   · the client's birth year on file says 18 or over; or
//   · an accepted guardian consent that has not been withdrawn names the client (GuardianConsent, acceptedAt set,
//     revokedAt null), exactly the row 'activate' looks for.
// Otherwise it is closed TO BOTH SIDES: the coach cannot write into it or read it either. A read that fails closes it.
//
// Nothing is deleted or changed: the check runs on every read and write, so an old thread with no consent behind it just
// stops being served until a consent exists, and comes back as it was when one does.
//
// The adult case answers after one read (no consent lookup), so an adult's thread costs one extra query.
//
// (The rule in the paragraph above was the FIRST PASS's. It is kept as the record of what was first closed; the rule in
// force is the one below.)
import { readTeenGate } from './teenGateServer';

// ── OWNER'S ANSWERS, 2026-12-28 7:57 PM PT (docs/OWNER-DECISIONS.md) ────────────────────────────────────────────────────
//
//   (1) A 13 to 17 year old CAN message their coach once a parent has given consent.
//   (2) The consent that unlocks it is the existing COACH-TRAINING parent consent (lib/coach/coachConsent.ts).
//
// So the rule above (the camp plan's consent, the first pass's assumption) is replaced by the coach loop's own teen gate,
// whole and unchanged (lib/coach/teenGate.ts, read by lib/coach/teenGateServer.ts readTeenGate): the gate that already
// decides who may join a coach's roster and save coached training now also decides who may read and write a coach thread.
//   · a verified adult (more than 18 by calendar year): open;
//   · under 13: closed, whatever a guardian said (as before);
//   · 13 to 17, and "18 by calendar year" (who may still be 17): open ONLY when the most recently requested guardian
//     consent is accepted, not withdrawn, AND was asked under the coach-training wording (coversCoachTraining: requested on
//     or after COACH_TRAINING_CONSENT_SINCE);
//   · no birth year: the year an accepted consent recorded, else closed.
// A camp-plan consent (asked before that date) does not open it. A withdrawn consent does not. A read that fails does not.
//
// COACH_TRAINING_CONSENT_SINCE IS NULL TODAY, so no consent on file covers coach training and EVERY 13 to 17 thread is
// closed until the coach-training wording goes live on the guardian's screen and that date is set (the owner's step:
// coachConsent.ts, guardianGate.ts). Nothing here sets it.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a Prisma client, a transaction client or a test store
type ThreadConsentDb = any;

/** The refusal both sides get (the word 'activate' and the teen gate already answer with). */
export const THREAD_CONSENT_REQUIRED = 'guardian_consent_required';

/** The refusal a coach gets for typed words into a thread whose client is not a verified adult. */
export const THREAD_PRESETS_ONLY = 'presets_only';

/**
 * What a program's thread is, for a client:
 *   'adult'   open; the coach may type (the teen gate's band 'adult': a verified adult)
 *   'teen'    open (the teen gate's band 'teen': 13 to 17 with the coach-training consent on record); the coach's words
 *             are presets only, the teen's own are theirs
 *   'closed'  not served to either side
 * Fails closed: a read that throws, no such account, no birth year and no consent, under 13: all 'closed'.
 */
export type ClientThreadState = 'adult' | 'teen' | 'closed';

export async function clientThreadState(db: ThreadConsentDb, clientId: string, now: Date = new Date()): Promise<ClientThreadState> {
  try {
    if (!clientId) return 'closed';
    // THE ACCOUNT MUST EXIST (fail-closed fix, 2026-12-28). The teen gate reads a missing user row as "no birth year" and
    // then takes the year an accepted consent recorded, so a client whose account was gone but whose accepted
    // coach-training consent remained read as an open teen thread. A thread is with an account: no row, or a read of it
    // that fails, is closed, before any consent is looked at. (One extra read by primary key; an existing account is
    // then judged by the gate exactly as before.)
    const account = await db.user.findUnique({ where: { id: clientId }, select: { id: true } });
    if (!account) return 'closed';
    const gate = await readTeenGate(db, clientId, now);   // (it catches its own failed read and answers closed)
    return gate.ok ? gate.band : 'closed';
  } catch (e) {
    console.error('[coach/thread-consent] could not read the age or consent; the thread stays closed', e instanceof Error ? e.message : 'unknown');
    return 'closed';
  }
}

/** True when the thread of a program whose client is `clientId` may be read and written. Fails closed. */
export async function clientThreadOpen(db: ThreadConsentDb, clientId: string, now: Date = new Date()): Promise<boolean> {
  return (await clientThreadState(db, clientId, now)) !== 'closed';
}

/** May the COACH post exactly `text` into a thread in this state? An adult's thread takes any words; a teen's only a
 *  line from `presets` (compared whole, after trimming); a closed one nothing. */
export function coachWordsAllowed(state: ClientThreadState, text: string, presets: readonly string[]): boolean {
  if (state === 'adult') return true;
  if (state === 'closed') return false;
  const t = text.trim();
  return presets.some((p) => p === t);
}

/** The ids of the given clients whose thread is not closed (one state read per distinct client). */
export async function openClientIds(db: ThreadConsentDb, clientIds: readonly string[], now: Date = new Date()): Promise<Set<string>> {
  const out = new Set<string>();
  for (const id of new Set(clientIds)) if ((await clientThreadState(db, id, now)) !== 'closed') out.add(id);
  return out;
}
