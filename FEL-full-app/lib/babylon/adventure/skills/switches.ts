/**
 * Quality pass 16 (audit Phase 13, first third: elemental skill trees): the switch. One constant, one `advSkills.*` row in
 * lib/feel-panel/knobs.ts (group "Adventure · skill trees (pass 16)"), `def` = the constant.
 *
 * It ships 0: nothing here has been seen or played (the pass was built headless). 0 = the story exactly as before: no skills
 * button on the pause screen, every cast reads the identity modifiers (skills/resolver.ts), and the save is never written by
 * this pass. `feel()` returns the constant on the server, in tests and wherever the feel panel is closed.
 */
import { feel } from '@/lib/feel-panel/feel';

/** advSkills.trees: 1 = the skill trees (the pause screen's SKILLS button, and owned nodes change the player's casts); 0 = none. */
export const ADV_SKILL_TREES = 0;

export const skillTreesOn = (): boolean => feel('advSkills.trees', ADV_SKILL_TREES) >= 0.5;
