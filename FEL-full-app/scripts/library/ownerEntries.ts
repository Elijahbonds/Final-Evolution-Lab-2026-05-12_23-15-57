// WHAT TWO NAMES MEAN, THE OWNER'S CALL (2026-12-29). The open seed names them and nothing more: "Neck Press" was read as a barbell press overhead, and
// "Leg Lift" had the crunch's words and a standing leg curl for a demo. Applied at every import (import-seed.ts) and to the files on disk
// (apply-coach-muscles.ts), like coachMuscles.ts. Wellness wording only.
//   Neck Press   standing tall, a light still press of the head into the hand, the neck neutral
//   Leg Lift     lying on the back, a straight-leg raise, the lower back flat on the floor
// Their muscles are the owner's answer too (the same day): the neck, and the abs. Neck Press is for adults only (18+), as the other neck exercises are.
// The seed's photo shows the other movement, so its link is dropped. Pure.
import type { LibraryExercise } from '../../lib/library/types';
import { MACHINE_ENTRIES, OTHER_PHOTO } from './machineEntries';

export const OWNER_ENTRIES: Readonly<Record<string, Partial<LibraryExercise>>> = {
  ...MACHINE_ENTRIES,
  'neck-press': {
    family: 'neck', pattern: 'other', plane: 'frontal', equipment: [], goals: ['posture'], braceMode: 'none',
    primaryMuscles: ['neck'], secondaryMuscles: [], youthOk: false,
    setup: 'Stand tall, feet hip-width, head level. Rest one hand flat against the side of the head. Swap sides each set.',
    cues: ['Press gently into the hand and hold still: nothing moves.', 'Look straight ahead at one spot on the wall.', 'Breathe smoothly the whole time.'],
    faults: [
      { fault: 'Head tipping or turning toward the hand', fix: 'Look at one spot ahead and ease off the press.' },
      { fault: 'Pressing too hard', fix: 'Use a light press you could hold while talking.' },
    ],
    cautions: ['Light hand pressure only. Ease off if it feels uncomfortable.'], dosage: { sets: 2, seconds: 10, restSec: 45 },
  },
  'leg-lift': {
    primaryMuscles: ['abs'], secondaryMuscles: [],
    setup: 'Lie on your back, legs long and together, arms on the floor by your sides, lower back flat on the floor.',
    cues: ['Reach both heels long, then lift them toward the ceiling.', 'Keep your shirt pressed flat into the floor the whole way.', 'Lower slow and stop just above the floor.'],
    faults: [
      { fault: 'Lower back arching off the floor', fix: 'Shorten the range so your shirt stays pressed into the floor.' },
      { fault: 'Swinging the legs up', fix: 'Lift on a slow two-count and lower on a slower one.' },
    ],
  },
};

/** The same entry as the owner described it; every other entry comes back unchanged. */
export function ownerEntry<T extends LibraryExercise>(e: T): T {
  const own = OWNER_ENTRIES[e.id];
  if (!own) return e;
  const machine = e.id in MACHINE_ENTRIES;   // (a machine's photo shows the right thing unless it is listed)
  return { ...e, ...own, demo: { ...e.demo, clipKey: own.family === 'neck' ? 'idle' : own.family === 'carry' ? 'carry' : e.demo.clipKey, imageRef: machine && !OTHER_PHOTO.has(e.id) ? e.demo.imageRef : null } };
}
