/**
 * lib/performance-grade/switches.ts — THE PERFORMANCE GRADE'S SWITCHES (lane/perf-grade). Feel-panel knobs (lib/feel-panel/knobs.ts,
 * group "Performance grade"): `perf.grade` turns the whole grade on or off, and one switch per mode says whether that mode shows it.
 *
 * A mode ships at 1 only where the grade was proved on a played rig run (scripts/probes/perf-grade/ and scripts/probes/grade-rig/,
 * docs/FEEL-PANEL.md "perf-grade", "grade-rig", "grade-b" and "grade-c");
 * every other mode ships at 0 and is on the lane report's list. 0 = the end card and the HUD exactly as before (no card, no chip,
 * nothing stored). The grade pays nothing either way.
 */
import { feel } from '@/lib/feel-panel/feel';

/** The whole grade (1 on, 0 off everywhere). */
export const PERF_GRADE = 1;

export const PERF_GRADE_HOOPS1V1 = 1;
export const PERF_GRADE_HOOPS3V3 = 1;
export const PERF_GRADE_THREE_POINT = 1;
export const PERF_GRADE_DUNK_CONTEST = 1;
export const PERF_GRADE_DUNKDUEL = 1;
export const PERF_GRADE_TENNIS = 1;
export const PERF_GRADE_VOLLEYBALL = 1;
export const PERF_GRADE_TIEBREAK = 1;
export const PERF_GRADE_GOLF = 1;
export const PERF_GRADE_DERBY = 1;
export const PERF_GRADE_BASEBALL = 1;
export const PERF_GRADE_SOCCER = 1;   // grade-c (2026-12-23): rig-proved, docs/FEEL-PANEL.md "grade-c"
export const PERF_GRADE_FOOTBALL = 1;   // grade-c (2026-12-23): rig-proved, docs/FEEL-PANEL.md "grade-c"
export const PERF_GRADE_SPRINT = 1;
export const PERF_GRADE_FREERUN = 1;   // grade-b (2026-12-22): rig-proved, docs/FEEL-PANEL.md "grade-b"
export const PERF_GRADE_BIG_AIR = 1;
export const PERF_GRADE_SKATEBOARDING = 1;   // grade-c (2026-12-23): rig-proved, docs/FEEL-PANEL.md "grade-c"
export const PERF_GRADE_SNOWBOARDING = 1;   // grade-b (2026-12-22): rig-proved, docs/FEEL-PANEL.md "grade-b"
export const PERF_GRADE_SURFING = 1;   // grade-b (2026-12-22): rig-proved, docs/FEEL-PANEL.md "grade-b"
export const PERF_GRADE_VELOCITY_KART = 1;   // grade-c (2026-12-23): rig-proved, docs/FEEL-PANEL.md "grade-c"
export const PERF_GRADE_AERO_ACES = 1;
export const PERF_GRADE_KARATE_VERSUS = 1;   // lane/fight-perf: rig-proved (scripts/probes/grade-rig fighter bot; docs/FEEL-PANEL.md "fight-perf")
export const PERF_GRADE_MIXEDCOMBAT = 1;   // lane/fight-perf: rig-proved (scripts/probes/grade-rig fighter bot; docs/FEEL-PANEL.md "fight-perf")
export const PERF_GRADE_SHOWDOWN = 1;   // lane/fight-perf: rig-proved (scripts/probes/grade-rig fighter bot; docs/FEEL-PANEL.md "fight-perf")
export const PERF_GRADE_DUEL = 1;   // lane/fight-perf: rig-proved (scripts/probes/grade-rig fighter bot; docs/FEEL-PANEL.md "fight-perf")
export const PERF_GRADE_KARATE_ENDLESS = 1;   // lane/fight-b: proven, seeds 7 to 11: good play B 80, A- 88, B 75, A+ 97, A- 87; nobody playing F every time
export const PERF_GRADE_CARNIVAL = 1;   // grade-c (2026-12-23): rig-proved, docs/FEEL-PANEL.md "grade-c"
export const PERF_GRADE_WHO_SCENE_IT = 1;
export const PERF_GRADE_BRAIN_BRAWL = 1;   // grade-b (2026-12-22): rig-proved, docs/FEEL-PANEL.md "grade-b"
export const PERF_GRADE_DANCE = 1;   // grade-b (2026-12-22): rig-proved, docs/FEEL-PANEL.md "grade-b"
export const PERF_GRADE_MUSIC = 1;   // grade-c (2026-12-23): rig-proved, docs/FEEL-PANEL.md "grade-c"

/** Each mode's switch, read through the feel panel (a literal read per knob: the catalogue test finds every one). */
function modeSwitch(mode: string): number {
  switch (mode) {
    case 'hoops1v1': return feel('perf.gradeHoops1v1', PERF_GRADE_HOOPS1V1);
    case 'hoops3v3': return feel('perf.gradeHoops3v3', PERF_GRADE_HOOPS3V3);
    case 'threePoint': return feel('perf.gradeThreePoint', PERF_GRADE_THREE_POINT);
    case 'dunkContest': return feel('perf.gradeDunkContest', PERF_GRADE_DUNK_CONTEST);
    case 'dunkduel': return feel('perf.gradeDunkduel', PERF_GRADE_DUNKDUEL);
    case 'tennis': return feel('perf.gradeTennis', PERF_GRADE_TENNIS);
    case 'volleyball': return feel('perf.gradeVolleyball', PERF_GRADE_VOLLEYBALL);
    case 'tiebreak': return feel('perf.gradeTiebreak', PERF_GRADE_TIEBREAK);
    case 'golf': return feel('perf.gradeGolf', PERF_GRADE_GOLF);
    case 'derby': return feel('perf.gradeDerby', PERF_GRADE_DERBY);
    case 'baseball': return feel('perf.gradeBaseball', PERF_GRADE_BASEBALL);
    case 'soccer': return feel('perf.gradeSoccer', PERF_GRADE_SOCCER);
    case 'football': return feel('perf.gradeFootball', PERF_GRADE_FOOTBALL);
    case 'sprint': return feel('perf.gradeSprint', PERF_GRADE_SPRINT);
    case 'freerun': return feel('perf.gradeFreerun', PERF_GRADE_FREERUN);
    case 'bigAir': return feel('perf.gradeBigAir', PERF_GRADE_BIG_AIR);
    case 'skateboarding': return feel('perf.gradeSkateboarding', PERF_GRADE_SKATEBOARDING);
    case 'snowboarding': return feel('perf.gradeSnowboarding', PERF_GRADE_SNOWBOARDING);
    case 'surfing': return feel('perf.gradeSurfing', PERF_GRADE_SURFING);
    case 'velocityKart': return feel('perf.gradeVelocityKart', PERF_GRADE_VELOCITY_KART);
    case 'aeroAces': return feel('perf.gradeAeroAces', PERF_GRADE_AERO_ACES);
    case 'karateVersus': return feel('perf.gradeKarateVersus', PERF_GRADE_KARATE_VERSUS);
    case 'mixedcombat': return feel('perf.gradeMixedcombat', PERF_GRADE_MIXEDCOMBAT);
    case 'showdown': return feel('perf.gradeShowdown', PERF_GRADE_SHOWDOWN);
    case 'duel': return feel('perf.gradeDuel', PERF_GRADE_DUEL);
    case 'karateEndless': return feel('perf.gradeKarateEndless', PERF_GRADE_KARATE_ENDLESS);
    case 'carnival': return feel('perf.gradeCarnival', PERF_GRADE_CARNIVAL);
    case 'whoSceneIt': return feel('perf.gradeWhoSceneIt', PERF_GRADE_WHO_SCENE_IT);
    case 'brainBrawl': return feel('perf.gradeBrainBrawl', PERF_GRADE_BRAIN_BRAWL);
    case 'dance': return feel('perf.gradeDance', PERF_GRADE_DANCE);
    case 'music': return feel('perf.gradeMusic', PERF_GRADE_MUSIC);
    default: return 0;
  }
}

/** The grade shows for this mode (session key, MODE_INFO): the whole grade is on and so is the mode's own switch. */
export function perfGradeOn(mode: string): boolean {
  return feel('perf.grade', PERF_GRADE) >= 0.5 && modeSwitch(mode) >= 0.5;
}

/** Every mode switch's knob id and constant (the catalogue rows and their test read this). */
export const PERF_GRADE_MODE_KNOBS: ReadonlyArray<{ mode: string; id: string; constant: string }> = [
  { mode: 'hoops1v1', id: 'perf.gradeHoops1v1', constant: 'PERF_GRADE_HOOPS1V1' },
  { mode: 'hoops3v3', id: 'perf.gradeHoops3v3', constant: 'PERF_GRADE_HOOPS3V3' },
  { mode: 'threePoint', id: 'perf.gradeThreePoint', constant: 'PERF_GRADE_THREE_POINT' },
  { mode: 'dunkContest', id: 'perf.gradeDunkContest', constant: 'PERF_GRADE_DUNK_CONTEST' },
  { mode: 'dunkduel', id: 'perf.gradeDunkduel', constant: 'PERF_GRADE_DUNKDUEL' },
  { mode: 'tennis', id: 'perf.gradeTennis', constant: 'PERF_GRADE_TENNIS' },
  { mode: 'volleyball', id: 'perf.gradeVolleyball', constant: 'PERF_GRADE_VOLLEYBALL' },
  { mode: 'tiebreak', id: 'perf.gradeTiebreak', constant: 'PERF_GRADE_TIEBREAK' },
  { mode: 'golf', id: 'perf.gradeGolf', constant: 'PERF_GRADE_GOLF' },
  { mode: 'derby', id: 'perf.gradeDerby', constant: 'PERF_GRADE_DERBY' },
  { mode: 'baseball', id: 'perf.gradeBaseball', constant: 'PERF_GRADE_BASEBALL' },
  { mode: 'soccer', id: 'perf.gradeSoccer', constant: 'PERF_GRADE_SOCCER' },
  { mode: 'football', id: 'perf.gradeFootball', constant: 'PERF_GRADE_FOOTBALL' },
  { mode: 'sprint', id: 'perf.gradeSprint', constant: 'PERF_GRADE_SPRINT' },
  { mode: 'freerun', id: 'perf.gradeFreerun', constant: 'PERF_GRADE_FREERUN' },
  { mode: 'bigAir', id: 'perf.gradeBigAir', constant: 'PERF_GRADE_BIG_AIR' },
  { mode: 'skateboarding', id: 'perf.gradeSkateboarding', constant: 'PERF_GRADE_SKATEBOARDING' },
  { mode: 'snowboarding', id: 'perf.gradeSnowboarding', constant: 'PERF_GRADE_SNOWBOARDING' },
  { mode: 'surfing', id: 'perf.gradeSurfing', constant: 'PERF_GRADE_SURFING' },
  { mode: 'velocityKart', id: 'perf.gradeVelocityKart', constant: 'PERF_GRADE_VELOCITY_KART' },
  { mode: 'aeroAces', id: 'perf.gradeAeroAces', constant: 'PERF_GRADE_AERO_ACES' },
  { mode: 'karateVersus', id: 'perf.gradeKarateVersus', constant: 'PERF_GRADE_KARATE_VERSUS' },
  { mode: 'mixedcombat', id: 'perf.gradeMixedcombat', constant: 'PERF_GRADE_MIXEDCOMBAT' },
  { mode: 'showdown', id: 'perf.gradeShowdown', constant: 'PERF_GRADE_SHOWDOWN' },
  { mode: 'duel', id: 'perf.gradeDuel', constant: 'PERF_GRADE_DUEL' },
  { mode: 'karateEndless', id: 'perf.gradeKarateEndless', constant: 'PERF_GRADE_KARATE_ENDLESS' },
  { mode: 'carnival', id: 'perf.gradeCarnival', constant: 'PERF_GRADE_CARNIVAL' },
  { mode: 'whoSceneIt', id: 'perf.gradeWhoSceneIt', constant: 'PERF_GRADE_WHO_SCENE_IT' },
  { mode: 'brainBrawl', id: 'perf.gradeBrainBrawl', constant: 'PERF_GRADE_BRAIN_BRAWL' },
  { mode: 'dance', id: 'perf.gradeDance', constant: 'PERF_GRADE_DANCE' },
  { mode: 'music', id: 'perf.gradeMusic', constant: 'PERF_GRADE_MUSIC' },
];
