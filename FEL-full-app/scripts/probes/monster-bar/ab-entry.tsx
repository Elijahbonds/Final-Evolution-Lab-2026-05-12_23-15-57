// MONSTER-BAR: the story's page with the sculpted bodies' mount in reach, so rig.mts JOB=ab can put them beside today's bodies in one running fight.
import '../improve-world/story-entry';
import { mountMonsterOne } from '../../../lib/babylon/creatures/monsterOne';
import { feel, setFeelOverride } from '../../../lib/feel-panel/feel';
(window as unknown as { __AB: unknown }).__AB = { mountMonsterOne, setFeelOverride, feel };
