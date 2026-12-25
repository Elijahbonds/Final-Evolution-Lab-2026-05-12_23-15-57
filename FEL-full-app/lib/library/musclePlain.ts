// Each muscle in words a beginner knows (lane/muscle-view, 2026-12-24; coordinator: "a label for the working muscle that a beginner
// understands, tap for more"). New wording, for the owner's look. Where it is, and the one thing it does: no health claim, no advice.
// Checked against OpenStax Anatomy and Physiology 2e (11.3 to 11.6) and TeachMeAnatomy; docs/MUSCLE-VIEW.md section 3.
import type { MuscleId } from './vocab';

export interface PlainMuscle { /** what the label says */ name: string; /** one short sentence: what it does */ does: string }
export const MUSCLE_PLAIN: Readonly<Record<MuscleId, PlainMuscle>> = {
  neck: { name: 'Neck', does: 'Holds and turns your head.' },
  traps: { name: 'Upper back and neck', does: 'Lifts your shoulders and pulls them back.' },
  delts: { name: 'Shoulders', does: 'Lift your arms.' },
  'rear-delts': { name: 'Back of the shoulders', does: 'Pull your arms back.' },
  'rotator-cuff': { name: 'Deep shoulder', does: 'Turns your arm and holds the shoulder in its socket.' },
  chest: { name: 'Chest', does: 'Pushes your arms forward and together.' },
  serratus: { name: 'Side of the ribs', does: 'Slides your shoulder blade forward.' },
  biceps: { name: 'Front of the upper arm', does: 'Bends your elbow.' },
  triceps: { name: 'Back of the upper arm', does: 'Straightens your elbow.' },
  forearms: { name: 'Forearms', does: 'Grip, and move your wrists.' },
  lats: { name: 'Sides of the back', does: 'Pull your arms down and back.' },
  'mid-back': { name: 'Between the shoulder blades', does: 'Pulls your shoulder blades together.' },
  'lower-back': { name: 'Lower back', does: 'Keeps your back straight when you lean.' },
  abs: { name: 'Front of the belly', does: 'Bends your body forward.' },
  obliques: { name: 'Sides of the belly', does: 'Turn and bend your body to the side.' },
  'deep-core': { name: 'Deep belly', does: 'Keeps your middle firm.' },
  diaphragm: { name: 'Breathing muscles', does: 'Pull the air in.' },
  'hip-flexors': { name: 'Front of the hips', does: 'Lift your knee.' },
  glutes: { name: 'Butt', does: 'Straightens your hips.' },
  'glute-med': { name: 'Side of the butt', does: 'Moves your leg out and keeps your hips level.' },
  adductors: { name: 'Inner thighs', does: 'Pull your legs together.' },
  abductors: { name: 'Outside of the hips', does: 'Move your legs apart.' },
  quads: { name: 'Front of the thighs', does: 'Straightens your knees.' },
  hamstrings: { name: 'Back of the thighs', does: 'Straightens your hips and bends your knees.' },
  calves: { name: 'Calves', does: 'Push you up onto your toes.' },
  soleus: { name: 'Lower calves', does: 'Push you up onto your toes, more with bent knees.' },
  tibialis: { name: 'Front of the shins', does: 'Lifts your toes.' },
  foot: { name: 'Feet', does: 'Grip the floor and hold your arch.' },
};
/** The stage's label: the main muscles, in plain words, two at most. */
export function plainLabel(primary: readonly string[]): string {
  const n = [...new Set(primary.map((k) => MUSCLE_PLAIN[k as MuscleId]?.name).filter((x): x is string => !!x))].slice(0, 2); return n.map((x, i) => (i ? x[0].toLowerCase() + x.slice(1) : x)).join(' and ');
}
