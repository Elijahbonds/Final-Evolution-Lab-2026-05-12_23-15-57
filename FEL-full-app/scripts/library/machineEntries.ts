// WHAT A MACHINE EXERCISE IS CALLED FOR (lane/workout-moves, owner 2026-12-31: "Yes it's a loaded carry … No it's a machine" and "Make all the movements
// accurate to the type of machines they'd use"). The open seed gives these only a name, and the family's shared words described another movement: a tire flip
// that "takes short, quiet steps", a crunch machine set up "on the floor". Merged into OWNER_ENTRIES (ownerEntries.ts). Wellness wording only.
//   Conan's Wheel          a loaded carry: the wheel's arm in the crooks of the elbows, walked round in a circle
//   Barbell Hack Squat     done in the hack squat machine: no barbell
//   Drag Curl              a barbell curl kept close to the body; "drag" had been read as a sled
// The rest keep their family, muscles and equipment; only their words change. assumption: written from how each machine is widely taught.
import type { LibraryExercise } from '../../lib/library/types';

const COACH = ['Strongman implements need a coach and a clear space.'];
export const MACHINE_ENTRIES: Readonly<Record<string, Partial<LibraryExercise>>> = {
  'conans-wheel': {
    family: 'carry', pattern: 'carry', plane: 'multi', equipment: ['strongman'], category: 'strength', goals: ['grip', 'trunk', 'strength', 'conditioning'], skillLayer: 'strength', cautions: COACH,
    setup: "Stand up close to the wheel's arm and set it in the crooks of both elbows. Clasp your hands in front of your chest, then stand tall.",
    cues: ['Hug the wheel close.', 'Stay tall and take short, quick steps around the circle.', 'Breathe in small sips and keep the wheel level.'],
    faults: [{ fault: 'Leaning back under the load', fix: 'Take some weight off and stack your ribs over your hips.' }, { fault: 'Long steps that make the arm bounce', fix: 'Halve your steps and make them quiet.' }], dosage: { sets: 3, seconds: 30, restSec: 120 },
  },
  // (assumption: its barbell is the barbell plates the machine is loaded with, which is also what tells it from the plain Hack Squat)
  'barbell-hack-squat': {
    equipment: ['machine', 'plate'],
    setup: 'Load the same plates on both sides of the machine. Set your back flat against the pad, shoulders under the shoulder pads, feet hip-width on the platform, toes turned out a little.',
  },
  'drag-curl': { equipment: ['barbell'] },
  'machine-bench-press': {
    setup: 'Sit in the chest press machine with your back flat on the pad. Set the seat so the handles are level with the middle of your chest, feet flat on the floor.',
    cues: ['Push the handles straight out until your arms are long.', 'Stay heavy against the pad the whole set.', 'Bring the handles back slow, to just in front of your chest.'],
  },
  'ab-crunch-machine': {
    setup: 'Sit in the machine with your feet behind the lower pads. Rest the backs of your arms on the upper pads and hold the handles by your head.',
    cues: ['Bring the top pads down toward the seat in one smooth curl.', 'Breathe out as you curl.', 'Come back up slow and stop before the weight rests.'],
  },
  'machine-bicep-curl': { setup: 'Sit with the backs of your upper arms on the pad and hold the handles. Line your elbows up with the machine\'s pivot, arms almost straight.' },
  'calf-machine-shoulder-shrug': { setup: 'Stand in the calf machine with the pads on your shoulders, feet flat and hip-width, arms hanging at your sides.' },
  'lunge-sprint': {
    setup: 'Set the guided bar across your upper back, not your neck. Step into a long split stance with your chest tall.',
    cues: ['Sink straight down into a lunge.', 'Drive the floor away and switch your legs in the air.', 'Land soft in the other lunge, then go again.'],
    faults: [{ fault: 'Landing stiff or loud', fix: 'Bend both knees as your feet touch and lower the load.' }, { fault: 'Chest tipping forward', fix: 'Look straight ahead and shorten the split.' }],
  },
  'tire-flip': {
    cautions: COACH, dosage: { sets: 4, reps: '4-6', restSec: 120 },
    setup: 'Stand close to the tire, feet hip-width. Drop your hips, press your chest to the rubber and hook your fingers under the edge.',
    cues: ['Drive forward and up through the tire, like pushing a car.', 'Step in toward the tire as it rises.', 'Flip your grip and push the tire past standing.'],
    faults: [{ fault: 'Curling the tire up with the arms', fix: 'Push the floor away and let the tire ride up with you.' }, { fault: 'Lifting with a round back', fix: 'Press into the tire first, then drive.' }],
  },
  'circus-bell': {
    cautions: COACH, dosage: { sets: 4, reps: '3-5', restSec: 120 },
    setup: 'Stand over the bell, feet hip-width. Take the thick handle with both hands, back flat.',
    cues: ['Stand up fast and guide the bell to one shoulder with both hands.', 'Dip your knees a little, then drive the bell up with one arm.', 'Finish with the bell still over the middle of your feet.'],
    faults: [{ fault: 'Pressing from a loose shoulder', fix: 'Settle the bell on your shoulder before you dip.' }, { fault: 'Leaning away from the bell', fix: 'Push the floor away evenly with both feet.' }],
  },
  'log-lift': {
    cautions: COACH, dosage: { sets: 4, reps: '3-5', restSec: 150 },
    setup: 'Stand over the log, feet hip-width, a hand on each inside handle, back flat.',
    cues: ['Pull the log into your lap, then roll it up as you stand.', 'Dip straight down, then drive the log to the ceiling.', 'Finish with the log over the middle of your feet.'],
    faults: [{ fault: 'Log drifting away from the body', fix: 'Hug the log close as it rolls.' }, { fault: 'Pressing with the back leaned over', fix: 'Stand tall and push the floor away before you press.' }],
  },
  'sled-drag-harness': {
    setup: 'Put the harness over your shoulders and face away from the sled. Walk out until the strap is tight, then lean in.',
    cues: ['Lean into the strap in one long line.', 'Push the ground back behind you with every step.', 'Take short, strong steps and keep the strap tight.'],
  },
  'forward-drag-with-press': {
    setup: 'Face away from the sled with a handle in each hand at your shoulders. Walk out until the straps are tight, then lean in.',
    cues: ['Step, then press both handles straight out in front.', 'Bring the handles back in before the next step.', 'Hold your lean the whole way.'],
  },
  'sled-reverse-flye': {
    setup: 'Face the sled with a handle in each hand, arms long in front at chest height. Step back until the straps are tight.',
    cues: ['Pull the handles wide toward the walls and drag the sled in.', 'Pause for a beat when the handles are level with your shoulders.', 'Step back until the straps are tight, then go again.'],
  },
  'sled-row': {
    setup: 'Face the sled with a handle in each hand, arms long. Step back until the straps are tight, then sit your hips back a little.',
    cues: ['Drive your elbows toward your back pockets and drag the sled in.', 'Pull the handles to the bottom of your ribs.', 'Step back until the straps are tight, then go again.'],
  },
};
/** Entries whose seed photo shows another movement: its link is dropped. */
export const OTHER_PHOTO: ReadonlySet<string> = new Set(['barbell-hack-squat']);
