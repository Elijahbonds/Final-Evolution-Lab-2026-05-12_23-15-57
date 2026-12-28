// lib/group-sessions/templates/stationCircuit.ts — GROUP-SESSIONS (2026-12-26): the default template, as DATA.
//
// THE OWNER'S SESSION, in his words (docs/OWNER-DECISIONS.md, decision cards 2026-12-26):
//   "25 min strength and conditioning  25 min skill/ movement/ plyos"   two blocks
//   "5-6 stations, quick rotations"                                      five stations a block, one set, 20 s to move
//   "Body weight and a band"                                             nothing else is needed for any station
//   "Graded reps only" · "Jump measures where possible, coach-entered otherwise"
//   testing: "Vertical / broad jump", "Strength numbers"                 the session ends on a vertical jump test
//
// Every station is an APPROVED library entry (data/library, review.status 'approved';
// lib/group-sessions/template.test.ts reads the files and holds that).
//
//   BLOCK 1, strength and conditioning (5 stations × 5 rounds, 40 s work: 24:40)
//     bodyweight-squat            camera (squat)
//     pushups                     camera (push-up)
//     band-good-morning           camera (hip hinge)       the band
//     bodyweight-walking-lunge    camera (lunge)           assumption: done on the spot, in view of the phone
//     mountain-climbers           NOT SCORED               the camera has no grader for it (assumption: conditioning
//                                                          is worked, not scored; the coach could enter a count)
//   BLOCK 2, skill, movement and plyometrics (5 stations × 6 rounds, 30 s work: 24:40)
//     rocket-jump                 jump measure (cm)        the phone's jump check
//     standing-long-jump          coach-entered            a broad jump is a distance along the floor: the phone's
//                                                          jump check measures height, so it is not faked
//     lateral-bound               coach-entered
//     double-leg-butt-kick        coach-entered            assumption: stands in for "skill". No sport-skill entry is
//                                                          approved yet, so the skill station is the owner's pick
//     worlds-greatest-stretch     NOT SCORED               movement
//
// WHICH EXERCISES, AND EVERY NUMBER, ARE FIRST VALUES (assumption) for the owner to set. Work and moving-on seconds are
// lib/group-sessions/switches.ts's constants, so the feel panel can move them.
//
// EVERY COACH LINE IS A PLACEHOLDER SLOT. The words are the owner's; none is written here.
import { GROUP_ROTATE_SEC, GROUP_SKILL_WORK_SEC, GROUP_STRENGTH_WORK_SEC } from '../switches';
import { PLACEHOLDER, type SessionTemplate, type Station, type VoiceSlot } from '../template';

const slot = (id: string, when: VoiceSlot['when'], ref: Pick<VoiceSlot, 'partId' | 'stationId'> = {}): VoiceSlot => ({ id, when, ...ref, text: PLACEHOLDER, audioUrl: null });

const STRENGTH: Station[] = [
  { id: 'squat', libraryId: 'bodyweight-squat', name: 'Bodyweight Squat', grading: 'camera', movement: 'squat', equipment: [] },
  { id: 'pushup', libraryId: 'pushups', name: 'Pushups', grading: 'camera', movement: 'pushup', equipment: [] },
  { id: 'hinge', libraryId: 'band-good-morning', name: 'Band Good Morning', grading: 'camera', movement: 'hinge', equipment: ['band'] },
  { id: 'lunge', libraryId: 'bodyweight-walking-lunge', name: 'Bodyweight Walking Lunge', grading: 'camera', movement: 'lunge', equipment: [] },
  { id: 'climbers', libraryId: 'mountain-climbers', name: 'Mountain Climbers', grading: 'none', movement: null, equipment: [] },
];
const SKILL: Station[] = [
  { id: 'jump', libraryId: 'rocket-jump', name: 'Rocket Jump', grading: 'jump', movement: null, equipment: [] },
  { id: 'broad', libraryId: 'standing-long-jump', name: 'Standing Long Jump', grading: 'coach', movement: null, equipment: [] },
  { id: 'bound', libraryId: 'lateral-bound', name: 'Lateral Bound', grading: 'coach', movement: null, equipment: [] },
  { id: 'kick', libraryId: 'double-leg-butt-kick', name: 'Double Leg Butt Kick', grading: 'coach', movement: null, equipment: [] },
  { id: 'stretch', libraryId: 'worlds-greatest-stretch', name: 'World\'s Greatest Stretch', grading: 'none', movement: null, equipment: [] },
];

export const STATION_CIRCUIT: SessionTemplate = {
  id: 'station-circuit',
  name: 'Station circuit',
  parts: [
    {
      id: 'strength', name: 'Strength and conditioning', stations: STRENGTH,
      rounds: 5,                // FIRST VALUE (assumption): what fills 25 minutes
      setsPerStation: 1,        // "quick rotations": one set, then move
      workSec: GROUP_STRENGTH_WORK_SEC, restSec: 0, rotateSec: GROUP_ROTATE_SEC,
      roundBreakSec: 0,         // no longer break between rounds: the move is the rest (FIRST VALUE, assumption)
      scored: true,
    },
    {
      id: 'skill', name: 'Skill, movement and plyometrics', stations: SKILL,
      rounds: 6,                // FIRST VALUE (assumption)
      setsPerStation: 1,
      workSec: GROUP_SKILL_WORK_SEC, restSec: 0, rotateSec: GROUP_ROTATE_SEC,
      roundBreakSec: 0,
      scored: true,
    },
  ],
  countInSec: 10,               // FIRST VALUE (assumption)
  partBreakSec: 60,             // FIRST VALUE (assumption)
  // "Vertical / broad jump" is what he tracks session to session: the session ends on a 60-second vertical jump test,
  // measured by each phone, best jump kept. The broad jump and the strength numbers are coach-entered (plan, section 8).
  test: { stationId: 'jump', seconds: 60 },   // FIRST VALUE (assumption)
  finisher: null,
  voice: [
    slot('welcome', 'welcome'),
    slot('part-strength', 'part', { partId: 'strength' }),
    slot('part-skill', 'part', { partId: 'skill' }),
    ...[...STRENGTH, ...SKILL].map((s) => slot(`station-${s.id}`, 'station', { stationId: s.id })),
    slot('work', 'work'),
    slot('ten-left', 'tenLeft'),
    slot('rest', 'rest'),
    slot('rotate', 'rotate'),
    slot('round-break', 'roundBreak'),
    slot('part-break', 'partBreak'),
    slot('test', 'test'),
    slot('finisher', 'finisher'),
    slot('wrap', 'wrap'),
  ],
};
