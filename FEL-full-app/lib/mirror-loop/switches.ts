/**
 * lib/mirror-loop/switches.ts — quality pass 6 (Phase 8, Mirror & Coaching Loop): the switches. One constant per switch, each a
 * `mirrorLoop.*` row in lib/feel-panel/knobs.ts (group "Mirror & coaching loop"), `def` = the constant.
 *
 * Every one ships 0: each is a new surface nobody has seen on a screen yet (this pass was built headless), and items #59, #60 and
 * #62 ask for off by default in their own words. 0 = the app exactly as before: nothing drawn, nothing read, nothing stored.
 *
 * NOTHING HERE IS AN AGE OR CONSENT GATE. No switch in this file opens a camera, a save or a page to anyone the page's own rule
 * refuses: the 18+ camera rule (lib/screen/store.ts cameraAllowed), the save gates (lib/privacy) and the Kitchens youth floor
 * (lib/kitchens/audience.ts) are read first, by the pages, and are not feel knobs. NOTHING HERE PAYS either.
 * `feel()` returns the constant on the server, in tests and wherever the feel panel is closed.
 */
import { feel } from '@/lib/feel-panel/feel';

const on = (v: number): boolean => v >= 0.5;

/** #44: the frame guide, the four live set-up checks and the "match last time" outline on the Quick Screen's camera stage. */
export const MIRROR_LOOP_CAPTURE_GUIDE = 0;
/** #44: the light and plain-background checks may read a 32 x 18 grey copy of the preview, on the device, never kept. At 0 the
 *  light check is the framing check's own visibility read and the background check is not run (PM 2026-10-23: "no pixel is read"). */
export const MIRROR_LOOP_CAPTURE_PIXELS = 0;
/** #45: the last-vs-today reveal (front, side, back; each measure with last, today, the change and its trust) on the results. */
export const MIRROR_LOOP_RESCREEN_REVEAL = 0;
/** #46: the "up to 3 wins, 1 to 2 next-focus cues" card on the results. */
export const MIRROR_LOOP_WINS_FOCUS = 0;
/** #47: the links from a change to the plan blocks that targeted it, and the suggestions a coach approves, on Train. */
export const MIRROR_LOOP_PLAN_LINKS = 0;
/** #59: the front/back muscle map and the 7-day strain summary on Train. */
export const MIRROR_LOOP_STRAIN_MAP = 0;
/** #60: the plain-text meal log and the calorie, protein, carb and fat rings on the adult Fuel floor. */
export const MIRROR_LOOP_NUTRITION_LOG = 0;
/** #62: the Athlete Brain (records, findings, notes and cues as linked points) on Train. */
export const MIRROR_LOOP_ATHLETE_BRAIN = 0;

export const captureGuideOn = (): boolean => on(feel('mirrorLoop.captureGuide', MIRROR_LOOP_CAPTURE_GUIDE));
export const capturePixelsOn = (): boolean => on(feel('mirrorLoop.capturePixels', MIRROR_LOOP_CAPTURE_PIXELS));
export const rescreenRevealOn = (): boolean => on(feel('mirrorLoop.rescreenReveal', MIRROR_LOOP_RESCREEN_REVEAL));
export const winsFocusOn = (): boolean => on(feel('mirrorLoop.winsFocus', MIRROR_LOOP_WINS_FOCUS));
export const planLinksOn = (): boolean => on(feel('mirrorLoop.planLinks', MIRROR_LOOP_PLAN_LINKS));
export const strainMapOn = (): boolean => on(feel('mirrorLoop.strainMap', MIRROR_LOOP_STRAIN_MAP));
export const nutritionLogOn = (): boolean => on(feel('mirrorLoop.nutritionLog', MIRROR_LOOP_NUTRITION_LOG));
export const athleteBrainOn = (): boolean => on(feel('mirrorLoop.athleteBrain', MIRROR_LOOP_ATHLETE_BRAIN));
