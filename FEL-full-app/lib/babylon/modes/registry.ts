// FEL Babylon mode registry — route-ready ModeDefinitions on the shared cores.
// Rollout policy (M27): dunk is the proof gate and ships first; the remaining
// modes are complete and flip on one at a time behind their routes WITHOUT new
// code, after the dunk passes device playtest.

import type { ModeDefinition } from '../core/ModeHarness';
import { DunkMode } from './DunkMode';
import { KarateEndlessMode } from './KarateEndlessMode';
import { FootballRushMode } from './FootballRushMode';
import { SkateRunMode } from './SkateRunMode';
import { SnowboardSlalomMode } from './SnowboardSlalomMode';
import { SurfBreakMode } from './SurfBreakMode';
import { GolfMode, DerbyMode, PenaltyMode } from './precisionModes';
import { TennisMode } from './TennisMode';        // M74 net-sport replaces precision tennis
import { VolleyballMode } from './VolleyballMode'; // M74
import { OneVOneMode } from './OneVOneMode';
import { ThreeVThreeMode } from './ThreeVThreeMode';
import { CourtCarnivalMode } from './CourtCarnivalMode';
import { KarateVSMode } from './KarateVSMode';
import { MixedCombatMode } from './MixedCombatMode';
import { AeroAcesMode } from './AeroAcesMode';
import { VelocityKartMode } from './VelocityKartMode';
import { DunkDuelMode } from './DunkDuelMode';
import { ShowdownMode } from './ShowdownMode';
import { DuelMode } from './DuelMode';
import { DanceMode } from './DanceMode';        // M75 creative discipline
import { ThreePointMode } from './ThreePointMode'; // Babylon port of the R3F shootout
import { BigAirMode } from './AirSessionMode'; // shared AirSessionCore (big air skin)
import { FreeRunMode } from './FreeRunMode';    // A+ mission #10: free-running tricking replaces the gymnastics vault
import { SprintMode } from './SprintMode';
import { WhoSceneItMode } from './WhoSceneItMode';   // lane 3 W1 — the live venue quiz
import { BrainBrawlMode } from './BrainBrawlMode';   // A+ mission #11 — the trivia deck as a party mode
import { TiebreakMode } from './TiebreakMode';
import { BaseballInningsMode } from './BaseballInningsMode';   // BASEBALL-3INN: three innings at /play/baseball (BaseballMode.ts stays dead)
import { AdventureMode } from './AdventureMode';   // ADVENTURE A4 (2026-10-06): the dev test yard — registered, NOT enabled
import { AdventureBRMode } from './AdventureBRMode';
import { CoastZoneMode } from './CoastZoneMode';
import { SanctuaryMode } from './SanctuaryMode';   // SANCTUARY slices 1-2 (lane/sanctuary, owner 2026-11-25): the partner's home garden — registered, NOT enabled (/play/sanctuary)   // COAST & ISLANDS phase A (2026-11-18): the first open zone — registered, NOT enabled (/play/coast)
import { PhysicsArenaMode } from './PhysicsArenaMode';
import { PhysicsArena3ptMode } from './PhysicsArena3ptMode';
import { PhysicsArenaSoccerMode } from './PhysicsArenaSoccerMode';
import { PhysicsArenaSoccer3v3Mode } from './PhysicsArenaSoccer3v3Mode';   // PHYSICS ARENA §9 slice 2: soccer 3v3 with keepers (arena.soccer3v3)   // PHYSICS ARENA §9: soccer on real physics (/play/arena?sport=soccer)
import { PhysicsArena3v3Mode } from './PhysicsArena3v3Mode';   // PHYSICS ARENA: 3v3 on real physics (/play/arena?sport=threes)   // PHYSICS ARENA phase 3: the three-point contest on real physics (/play/arena?sport=threepoint)   // PHYSICS ARENA (owner 2026-11-23): the sports on real physics — registered, NOT enabled (/play/arena)
import { CityMode } from './CityMode';   // lane/city-shell (2026-12-08): Lanternside, the city shell grown from Venice — registered, NOT enabled (/play/city, unlisted)
import { VeniceHubMode } from './VeniceHubMode';   // VENICE V1 (2026-11-17): the walkable hoops park — registered, Play-door served, NOT a scoring game.   // ADVENTURE C (2026-10-07): the bot BR — registered, NOT enabled (/play/adventure-br, unlisted)

export const MODES: Record<string, ModeDefinition> = {
  // P3–P4 proof mode — shipped and playtested FIRST
  dunk: DunkMode,
  // Rollout wave 1 (enable after dunk passes playtest)
  karate: KarateEndlessMode,
  football: FootballRushMode,
  // Rollout wave 2 — board family (M39 full rebuilds on boardCore + rideWorlds)
  skateboard: SkateRunMode,
  snowboard_slalom: SnowboardSlalomMode,
  surf: SurfBreakMode,
  // Rollout wave 3 — precision family (M40 full rebuilds on aimSwingCore).
  // Route flag keys map to these registry keys: soccer→penalty. Baseball and derby are separate modes (BASEBALL-3INN,
  // 2026-10-22): derby is the home-run derby at /play/derby (modeId 'derby' since BASEBALL-REGISTER — it played as
  // 'baseball' before); baseball is BaseballInningsMode, three innings at /play/baseball, each on its own body row.
  tennis: TennisMode,
  derby: DerbyMode,
  baseball: BaseballInningsMode,
  penalty: PenaltyMode,
  golf: GolfMode,
  // Rollout wave 4 — basketball simulator family (M48) on PlayerSlot +
  // BasketballCore. 1V1 first-to-11, 3V3 first-to-21 on a 4-minute clock (hoops-flow, owner 2026-11-12; was 90 s).
  onevone: OneVOneMode,
  // Ported off react-three-fiber so the whole basketball family is Babylon.
  threepoint: ThreePointMode,
  // FreeRun (Havok traversal + Skate's combo scoring) took the gymnastics slot; snowboard big air stays on AirSessionCore.
  freerun: FreeRunMode,
  bigair: BigAirMode,
  sprint: SprintMode,
  threevthree: ThreeVThreeMode,
  // Rollout wave 5 — Court Carnival (M49): a NEW hub mode that rotates through
  // four quick minigame bursts. Doesn't replace anything.
  carnival: CourtCarnivalMode,
  // Rollout wave 7 — net-sport family (M74) on RallyCore + NexusVenue
  volleyball: VolleyballMode,
  // Rollout wave 6 — combat/duel family (M53/M56)
  karate_vs: KarateVSMode,
  showdown: ShowdownMode,
  duel: DuelMode,
  mixedcombat: MixedCombatMode,
  // NEW (owner ask 2026-09-12): Aero Aces had never existed here — see the mode's header.
  aeroaces: AeroAcesMode,
  velocitykart: VelocityKartMode,
  dunkduel: DunkDuelMode,
  // Rollout wave 8 — creative disciplines (M75): rhythm dance on the audio clock
  dance: DanceMode,
  // Lane 3 W1 (2026-09-06): Who Scene It as a live mode — the question's venue mounts behind the card
  who_scene_it: WhoSceneItMode,
  // A+ mission #11 — the trivia deck as a Babylon party mode.
  //
  // REGISTERED 2026-09-13 because it never was. BrainBrawlMode shipped with modeId 'brainbrawl' and
  // components/games/brainbrawl-babylon.tsx calls runMode(MODES.brainbrawl, …) — which was UNDEFINED, so
  // that host would have thrown the moment anything mounted it. Nothing does today (the player route still
  // serves the 2D deck), so the mode was simply unreachable work rather than a live crash.
  //
  // This once read "deliberately NOT in ENABLED_BABYLON_MODES" — registering made it reachable from /dev/mode
  // while whether players got the Babylon version stayed an owner call. That call was made: brainbrawl is in the
  // enabled set now (see the note beside it there), and the comment outlived the decision by long enough to say
  // the opposite of the code. Adventure sandbox modes below stay registered but unlisted until their public pass.
  brainbrawl: BrainBrawlMode,
  // Tiebreak's live route builds a grade-specific definition, but the mode still
  // belongs in the central roster so /dev/mode and drift checks can exercise it.
  tiebreak: TiebreakMode,
  // ADVENTURE A4 (2026-10-06, docs/ADVENTURE-PLAN.md): the Adventure's integration sandbox, mounted by /dev/adventure and
  // /dev/mode/adventure. Deliberately NOT in ENABLED_BABYLON_MODES: no public route or picker serves it until Phase B.
  adventure: AdventureMode,
  adventure_br: AdventureBRMode,
  coast_zone: CoastZoneMode,   // COAST & ISLANDS (docs/COAST-ISLANDS-PLAN.md): its own page /play/coast; NOT enabled (no picker serves it)
  venice_hub: VeniceHubMode,   // VENICE V1 (docs/VENICE-HUB-PLAN.md): its own page /play/venice; Play has a Venice door, but it is not a scoring game.   // ADVENTURE C (2026-10-07): the bot Battle Royale; NOT enabled (unlisted route)
  physics_arena: PhysicsArenaMode,   // PHYSICS ARENA (docs/PHYSICS-ARENA-PLAN.md): its own page /play/arena, Play's Physics Arena chip; NOT enabled (no picker serves it); its games post as arenaHoops (lib/sessions/arenaScore.ts)
  physics_arena_3v3: PhysicsArena3v3Mode,   // PHYSICS ARENA: its page is /play/arena?sport=threes; NOT enabled
  physics_arena_soccer: PhysicsArenaSoccerMode,
  physics_arena_soccer_3v3: PhysicsArenaSoccer3v3Mode,   // PHYSICS ARENA §9 slice 2: soccer 3v3 with keepers, the Soccer tab with arena.soccer3v3; NOT enabled   // PHYSICS ARENA §9: soccer 1v1, /play/arena?sport=soccer (arena.soccer); NOT enabled
  physics_arena_3pt: PhysicsArena3ptMode,   // PHYSICS ARENA phase 3: its page is /play/arena?sport=threepoint; NOT enabled
  city: CityMode,   // LANTERNSIDE C1 (docs/WORLD-LOCATIONS-SPEC.md §5.1): the city shell grown from the Venice hub, its own page /play/city (unlisted, city.shellOn); NOT enabled (a place, not a scoring game)
  sanctuary: SanctuaryMode,   // SANCTUARY (docs/SANCTUARY-PLAN.md): the partner's home garden, its own page /play/sanctuary, Play's Sanctuary chip (sanctuary.doorsOn, 2026-12-01); NOT enabled (a place like Venice: no picker serves it, it records no session)
};

/** Modes proven safe to serve on Babylon right now (dunk = the gate; karate +
 * football flipped on as rollout wave 1). */
export const ENABLED_BABYLON_MODES = new Set<string>([
  'dunk', 'karate', 'football',
  // rollout wave 2 — board family
  'skateboard', 'snowboard_slalom', 'surf',
  // rollout wave 3 — timing family (registry keys)
  'tennis', 'derby', 'penalty', 'golf',
  'baseball',   // BASEBALL-REGISTER (2026-10-22): three innings, BB-1..BB-4 pass
  // rollout wave 4 — basketball simulator family (M48)
  'onevone', 'threevthree',
  // rollout wave 5 — Court Carnival hub (M49)
  'carnival',
  // Rollout wave 6 — combat/duel modes (M53/M56)
  'karate_vs', 'mixedcombat', 'dunkduel',
  // REVIVED (owner, 2026-09-13: "i want to include and improve them, wire them in"). These three were retired
  // on 2026-09-01 for ONE stated reason — "no locked benchmark and none chosen" (PHASE2_BENCHMARK_LOCKS TIER
  // B). Phase 0 of the convergence pass locked a benchmark and a defining mechanic for all 28 modes
  // (docs/ROSTER-BASELINE.md), so the blocker that retired them no longer exists. All three boot clean at
  // 60 fps, measured.
  'sprint',      // Track & Field — rhythm, not mashing
  'showdown',    // Naruto Storm — your partner is a resource you spend
  'duel',        // Soul Calibur — reach decides the fight before the hands do
  // Rollout wave 7 — net-sport family (M74)
  'volleyball',
  // Rollout wave 8 — creative disciplines (M75)
  'dance',
  // lane 3 W1 — live venue quiz
  'who_scene_it',
  // A+ mission #10 — FreeRun took the gymnastics slot
  'freerun',
  // A+ P0 CONTACT-lite — the shootout ships with the basketball family
  'threepoint',
  // A+ P0 thin shell — the parked air-session shell ships with its juice (sprint retired, see above)
  'bigair',
  // NEW MODE (owner ask 2026-09-12). Aero Aces Flyer was listed "retired by decision, do not resurrect" and had
  // never existed in this codebase; the owner asked for it, so it is built rather than revived.
  'aeroaces',
  'velocitykart',
  // Brain Brawl was registered in MODES but never in ENABLED, so its Babylon mode was unreachable while the
  // route quietly rendered the 2D version instead.
  'brainbrawl',
  'tiebreak',
]);
