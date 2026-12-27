// lib/group-sessions/switches.ts — GROUP-SESSIONS (2026-12-26): the switch and the first numbers, where the feel catalogue
// will read them. docs/GROUP-SESSIONS-PLAN.md is the plan. NOT YET IN THE CATALOGUE (lib/feel-panel/knobs.ts): an existing
// test pins another knob as the very last entry, and no existing assertion was to be changed; the four entries are
// written out in the plan (section 15) for whoever may move that pin. Until then feel() returns these constants.
//
// Owner, 2026-12-26: "Make my training sessions in the app group sessions. Mirror what I was doing at the dstrkt."
// His session, in his words: "25 min strength and conditioning  25 min skill/ movement/ plyos", run as stations the
// group rotates through, 3 to 8 athletes, live online, each on their own phone.
//
// SHIPS OFF. Nothing a player can reach reads GROUP_SESSIONS_ON yet: the only screen is the dev harness
// (/dev/group-session), which 404s outside development.
//
// THE THREE NUMBERS UNDER IT ARE FIRST VALUES nobody has felt. The owner gave the two 25-minute blocks and "5-6 stations,
// quick rotations", not the seconds; these are a starting point for him to set.
import { feel } from '@/lib/feel-panel/feel';

/** train.groupSessions: 1 = group sessions may be offered once their pages exist; 0 = off (today). */
export const GROUP_SESSIONS_ON = 0;
/** train.groupStrengthWorkSec: seconds of work at a strength and conditioning station. FIRST VALUE (assumption). */
export const GROUP_STRENGTH_WORK_SEC = 40;
/** train.groupSkillWorkSec: seconds of work at a skill, movement or plyometric station. FIRST VALUE (assumption). */
export const GROUP_SKILL_WORK_SEC = 30;
/** train.groupRotateSec: seconds to move to the next station and set the phone, in both blocks. FIRST VALUE (assumption). */
export const GROUP_ROTATE_SEC = 20;

const read = (id: string, def: number): number => { try { const v = feel(id, def); return Number.isFinite(v) ? v : def; } catch { return def; } };

export const groupSessionsOn = (): boolean => read('train.groupSessions', GROUP_SESSIONS_ON) >= 0.5;
export const groupStrengthWorkSec = (): number => read('train.groupStrengthWorkSec', GROUP_STRENGTH_WORK_SEC);
export const groupSkillWorkSec = (): number => read('train.groupSkillWorkSec', GROUP_SKILL_WORK_SEC);
export const groupRotateSec = (): number => read('train.groupRotateSec', GROUP_ROTATE_SEC);
