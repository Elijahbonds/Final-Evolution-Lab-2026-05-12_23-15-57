// muscleDeformationSwitch — Quality Phase 2 item #64 + #65 (lane/fel-quality-phase2-deformation):
// Pose-driven corrective joint & muscle deformation on builder male/female, coach, and crowd/NPC bodies.
// One switch, off by default. Off (0): today's skinning & animation, byte-identical.
// On (1): runtime bone-angle-driven volume-preserving joint scaling + corrective morph weights so
// shoulders, biceps/forearms, and quads/calves hold clean volume in overhead reaches, squats, sprints, and swings.
import { feel } from '@/lib/feel-panel/feel';

/** ui.muscleDeformation: 1 = pose-driven corrective joint & muscle deformation on; 0 = today's behavior. */
// lane/art-on (2026-12-27): back to 0. The swelling is written as a stretch of the bone, which a bent joint below it takes askew: a hand stands up to 2.7 cm and a
// foot up to 2.3 cm from where the move has it (scripts/probes/art-on/muscle.mts), it costs a step per body per frame, and nobody could see it in the pictures.
export const MUSCLE_DEFORMATION = 0;

export function muscleDeformationOn(): boolean {
  try { return feel('ui.muscleDeformation', MUSCLE_DEFORMATION) >= 0.5; } catch { return MUSCLE_DEFORMATION >= 0.5; }
}
