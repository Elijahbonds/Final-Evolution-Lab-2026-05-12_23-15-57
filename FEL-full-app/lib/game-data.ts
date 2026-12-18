import { CARD_CATALOG } from './card-catalog';
import { isUnlistedMode } from './unlisted-mode-ids';

export interface Venue {
  key: string;
  name: string;
  image: string;
  modes: string[];
  playable: boolean;
  href?: string;
}

export const VENUES: Venue[] = [
  { key: 'dojo', name: 'Cedar Dojo', image: '/venues/dojo-card.jpg', modes: ['The Hundred', 'Rival Rounds'], playable: true, href: '/play/karate' },
  { key: 'venicebeach', name: 'Venice Beach Court', image: '/venues/venicebeach.jpg', modes: ['Flight Night', 'Ones', 'Threes'], playable: true, href: '/play/dunk' },
  { key: 'tenniscourt', name: 'Venice Tennis Court', image: '/venues/tenniscourt.jpg', modes: ['Match Point'], playable: true, href: '/play/tennis' },
  { key: 'skatepark', name: 'Venice Skatepark', image: '/venues/skatepark.jpg', modes: ['Venice Lines'], playable: true, href: '/play/skateboard' },
  { key: 'mountainslope', name: 'Mountain Slope', image: '/venues/mountainslope.jpg', modes: ['Gate Crasher'], playable: true, href: '/play/snowboard' },
  { key: 'surfbreak', name: 'Surf Break', image: '/venues/surfbreak.jpg', modes: ['The Break'], playable: true, href: '/play/surf' },
  { key: 'links', name: 'Coastal Links', image: '/venues/links.jpg', modes: ['The Loop'], playable: true, href: '/play/golf' },
  { key: 'soccerstadium', name: 'Coastal FC Stadium', image: '/venues/soccerstadium.jpg', modes: ['Twelve Yards'], playable: true, href: '/play/soccer' },
  { key: 'baseballpark', name: 'Catalina Ballpark', image: '/venues/baseballpark.jpg', modes: ['Baseball', 'Moonshot Derby'], playable: true, href: '/play/baseball' },
  { key: 'gridiron', name: 'The Gridiron', image: '', modes: ['Breakaway'], playable: true, href: '/play/football' },
  { key: 'lumaveniceshop', name: 'Luma Venice Shop', image: '/venues/lumaveniceshop.jpg', modes: ['Market Browse'], playable: false },
  { key: 'courtcarnival', name: 'Court Carnival', image: '/venues/courtcarnival.jpg', modes: ['Slam Rush', 'Strike Storm', 'Trick Gauntlet', 'Hot Shot', 'Coin Storm', 'Reversal', '+ mini-game night'], playable: true, href: '/play/carnival' },
  { key: 'octagon', name: 'The Ring Hall', image: '', modes: ["Ring's Edge"], playable: true, href: '/play/mixedcombat' },
  // 'duelarena' (Weapon Duel) RETIRED from the v1 roster (owner, 2026-09-01:
  // the combat family is Karate VS / Karate Endless / Mixed Combat only).
  { key: 'dunkduel', name: 'Dunk Duel Arena', image: '', modes: ['Prove It'], playable: true, href: '/play/dunkduel' },   // QA P1-28: the mode's name
];

export interface RosterAvatar {
  key: string;
  name: string;
  build: 'skinny' | 'athletic' | 'strong' | 'tall' | 'obese';
  /** 'nonbinary' added by LANG-PASS B17 (2026-12-17). */
  sex: 'male' | 'female' | 'nonbinary';
  accent: string;
  tagline: string;
  bias: string[];
}

// LANG-PASS B17 + L5 (owner 2026-12-17, "take every recommendation"): archetype names and lines describe PLAY STYLE, never body
// size; the profile card prints the name and the bias only (never the internal `build` key). A non-binary row of five is added
// (the roster is a plain list and `avatarKey` is a free string checked against it, so no schema change). Keys are stored on
// profiles and stay as they were.
export const ROSTER: RosterAvatar[] = [
  { key: 'male-skinny', name: 'Tempo Setter', build: 'skinny', sex: 'male', accent: '#00E5FF', tagline: 'Endless motor. Pushes the pace and lives in the open floor.', bias: ['Speed', 'Agility'] },
  { key: 'male-athletic', name: 'Court General', build: 'athletic', sex: 'male', accent: '#00FF9D', tagline: 'Balanced all-court player. Does a bit of everything.', bias: ['Balanced'] },
  { key: 'male-strong', name: 'Power Forward', build: 'strong', sex: 'male', accent: '#FF3366', tagline: 'Explosive first step. Lives above the rim.', bias: ['Strength', 'Power'] },
  { key: 'male-tall', name: 'Skyline', build: 'tall', sex: 'male', accent: '#A855F7', tagline: 'Long reach. An edge in every contest at the rim.', bias: ['Power', 'Reach'] },
  { key: 'male-obese', name: 'Paint Boss', build: 'obese', sex: 'male', accent: '#FFD700', tagline: 'Owns the paint. Wins the box-out, then surprises with a burst.', bias: ['Strength', 'Endurance'] },
  { key: 'female-skinny', name: 'Blur', build: 'skinny', sex: 'female', accent: '#00E5FF', tagline: 'First to every loose ball. Change-of-direction specialist.', bias: ['Speed', 'Flexibility'] },
  { key: 'female-athletic', name: 'Prime Mover', build: 'athletic', sex: 'female', accent: '#00FF9D', tagline: 'Two-way engine with elite conditioning and court IQ.', bias: ['Balanced'] },
  { key: 'female-strong', name: 'Anchor', build: 'strong', sex: 'female', accent: '#FF3366', tagline: 'Sets the tone. Wins the contact battles.', bias: ['Strength', 'Power'] },
  { key: 'female-tall', name: 'High Point', build: 'tall', sex: 'female', accent: '#A855F7', tagline: 'High release point. Hard to contest.', bias: ['Power', 'Reach'] },
  { key: 'female-obese', name: 'Glass Cleaner', build: 'obese', sex: 'female', accent: '#FFD700', tagline: 'Owns the boards, with a soft touch around the rim.', bias: ['Strength', 'Mental'] },
  { key: 'nb-skinny', name: 'Quick Step', build: 'skinny', sex: 'nonbinary', accent: '#00E5FF', tagline: 'Gets downhill fast. Changes direction on a dime.', bias: ['Speed', 'Agility'] },
  { key: 'nb-athletic', name: 'Two-Way', build: 'athletic', sex: 'nonbinary', accent: '#00FF9D', tagline: 'Guards anyone, scores from anywhere.', bias: ['Balanced'] },
  { key: 'nb-strong', name: 'Rim Runner', build: 'strong', sex: 'nonbinary', accent: '#FF3366', tagline: 'Beats everyone down the floor and finishes strong.', bias: ['Strength', 'Power'] },
  { key: 'nb-tall', name: 'Lob Threat', build: 'tall', sex: 'nonbinary', accent: '#A855F7', tagline: 'Catches anything near the rim.', bias: ['Power', 'Reach'] },
  { key: 'nb-heavy', name: 'Post Hub', build: 'obese', sex: 'nonbinary', accent: '#FFD700', tagline: 'Plays through the post and finds the open shooter.', bias: ['Strength', 'Mental'] },
];

export interface ShopCard {
  key: string;
  name: string;
  type: 'DRILL' | 'AVATAR' | 'COURSE';
  price: number;
  description: string;
  accent: string;
}

export const SHOP_CARDS: ShopCard[] = [
  { key: 'drill-jab-flow', name: 'Jab Flow Drill', type: 'DRILL', price: 80, description: 'Speed-chain jab timing drill. Sharpens combo windows in The Hundred.', accent: '#00E5FF' },
  { key: 'drill-vert-charge', name: 'Vert Charge Drill', type: 'DRILL', price: 80, description: 'Perfect-charge repetition drill for max hang time in Flight Night.', accent: '#00FF9D' },
  { key: 'drill-baseline-grind', name: 'Baseline Grind Drill', type: 'DRILL', price: 80, description: 'Rally endurance drill. Improves return positioning in Match Point.', accent: '#FFD700' },
  { key: 'avatar-neon-gi', name: 'Neon Gi Avatar', type: 'AVATAR', price: 250, description: 'Cyan-trimmed dojo gi with reactive glow aura.', accent: '#00E5FF' },
  { key: 'avatar-golden-hour', name: 'Golden Hour Avatar', type: 'AVATAR', price: 250, description: 'Venice sunset colorway with gold accents.', accent: '#FFD700' },
  { key: 'avatar-neuro-pulse', name: 'Neuro Pulse Avatar', type: 'AVATAR', price: 250, description: 'Purple neural-circuit skin. ELITE grade energy.', accent: '#A855F7' },
  { key: 'course-dunk-adv', name: 'Advanced Dunk Theory', type: 'COURSE', price: 150, description: 'Deep-dive course: approach vectors, gather steps, contact windows.', accent: '#00FF9D' },
  { key: 'course-karate-adv', name: 'Advanced Strike Systems', type: 'COURSE', price: 150, description: 'Counter-window theory and multi-opponent spacing.', accent: '#FF3366' },
];

// HOTFIX (2026-09-24): /shop is NOT ON SALE. None of the eight cards above unlocks anything: their keys are not ids in
// lib/card-catalog.ts, and lib/entitlements.ts drops every CardOwnership row whose key is not a catalog id, so a /shop
// purchase took Lab Credits and delivered nothing. /shop still shows the cards, marked NOT ON SALE YET, and
// /api/shop/purchase refuses them before any LC moves. A card goes on sale only when someone adds its key to
// SHOP_CARDS_ON_SALE on purpose, and even then only if the key is a catalog id (anything else would still unlock
// nothing). A catalog match on its own never sells a card: /cards already sells catalog cards at card.costLC, and a
// second storefront would mean a second price and a second ledger path for the same card.
export const SHOP_CARDS_ON_SALE: ReadonlySet<string> = new Set<string>([]);

export function shopCardOnSale(key: string, onSale: ReadonlySet<string> = SHOP_CARDS_ON_SALE): boolean {
  return onSale.has(key) && CARD_CATALOG.some((c) => c.id === key);
}

export interface Lesson {
  key: string;
  title: string;
  concept: string;
  drill: string;
}

export interface EduModule {
  key: string;
  title: string;
  lessons: Lesson[];
}

export interface Track {
  key: string;
  title: string;
  subtitle: string;
  accent: string;
  mode: string;
  href: string;
  modules: EduModule[];
}

export const TRACKS: Track[] = [
  {
    key: 'dunk-fundamentals',
    title: 'Dunk Fundamentals',
    subtitle: 'Vertical power · hang time · style scoring',
    accent: '#00E5FF',
    mode: 'dunkContest',
    href: '/play/dunk',
    modules: [
      {
        key: 'm1',
        title: 'Module 1 — The Vertical',
        lessons: [
          { key: 'l1', title: 'Charge Mechanics', concept: 'Jump power scales with charge time. A full charge bar maximizes launch velocity — but overcharging past the sweet spot costs control. Watch the bar: release inside the highlighted band.', drill: 'Play Flight Night and land 3 jumps with 80%+ charge.' },
          { key: 'l2', title: 'Hang Time Physics', concept: 'In the air, the game slows down a little, so jumps feel floaty. A higher PRQ grade (your readiness score) gives you a bit more hang time. More hang means more time to finish your trick.', drill: 'Score at least 2 hang-time points in one dunk.' },
          { key: 'l3', title: 'The Gather Step', concept: 'Elite dunkers convert horizontal speed into vertical lift through the gather. In-game, your approach speed multiplies with your Speed attribute.', drill: 'Win a dunk round with a PERFECT timing bonus.' },
        ],
      },
      {
        key: 'm2',
        title: 'Module 2 — Style Systems',
        lessons: [
          { key: 'l1', title: 'Trick Complexity', concept: 'POWER (\u2191) dunks are safe: moderate complexity, high consistency. FLASHY (\u2190\u2192) raises complexity but makes the timing tap harder. SIGNATURE (\u2193) is max complexity — reserve it for full-charge jumps.', drill: 'Execute one of each style in a single contest.' },
          { key: 'l2', title: 'Timing Windows', concept: 'Tap at the top of your jump. The tap is graded: PERFECT +1.0, GREAT +0.5, GOOD +0. A MISS costs a full point. The harder the trick, the smaller the window.', drill: 'Chain two consecutive PERFECT dunks.' },
          { key: 'l3', title: 'Reading the Scoreboard', concept: 'First to 21 style points wins. Score = hang time (0-2) + complexity (0-2) + timing bonus. Bank safe POWER dunks when leading; go SIGNATURE when trailing.', drill: 'Beat your rival in a full contest.' },
        ],
      },
    ],
  },
  {
    key: 'karate-fundamentals',
    title: 'Karate Fundamentals',
    subtitle: 'Strike chains · block cones · wave survival',
    accent: '#FF3366',
    mode: 'karateEndless',
    href: '/play/karate',
    modules: [
      {
        key: 'm1',
        title: 'Module 1 — Strike Vocabulary',
        lessons: [
          { key: 'l1', title: 'The Jab', concept: 'Fastest strike, 1 point. The jab starts every chain, and its quick recovery keeps your combo going. Speed beats power early in a chain.', drill: 'Land a 5-hit chain in The Hundred.' },
          { key: 'l2', title: 'The Kick', concept: 'Slower, 2 points, longer reach. Kicks are chain finishers — cash in the multiplier before the window closes.', drill: 'Finish a 3+ chain with a kick.' },
          { key: 'l3', title: 'The Special', concept: '3 points, big commitment. Whiffing a special drops your chain and leaves you open. Land it only on staggered opponents.', drill: 'Land 3 specials in one session.' },
        ],
      },
      {
        key: 'm2',
        title: 'Module 2 — Defense & Waves',
        lessons: [
          { key: 'l1', title: 'The Block', concept: 'Holding block covers what is in front of you. Blocked hits do no damage and open a short counter window: strike inside it for bonus damage.', drill: 'Execute 3 counter-hits after blocks.' },
          { key: 'l2', title: 'Neural Burst', concept: 'NeuralDrive builds as you land clean hits. When it is nearly full, your burst kicks in: your boost makes your hits count for more, and you glow purple. Spend it on crowded waves.', drill: 'Trigger Neural Burst in a session.' },
          { key: 'l3', title: 'Wave Scaling', concept: 'Early waves send one opponent at a time. Later waves send three at once, and the rivals get more aggressive and faster. Keep moving, and never let them get behind you.', drill: 'Reach wave 5 in The Hundred.' },
        ],
      },
    ],
  },
];

export const MODE_INFO: Record<string, { name: string; venue: string; href: string }> = {
  karateEndless: { name: 'The Hundred', venue: 'Cedar Dojo', href: '/play/karate' },
  // BOTH OF THESE SHIPPED UNREACHABLE (owner, 2026-09-19: "its also missing from the registry on the link"). They are
  // in ENABLED_BABYLON_MODES and they have routes, but with no MODE_INFO row nothing on /modes ever linked to them —
  // the only way in was to type the URL.
  // HOTFIX (2026-09-24): keyed by what their GameShells save the session under ('velocityKart', 'aeroAces'), not by the
  // Babylon modeId. Under 'velocitykart' / 'aeroaces' the counsellor matched no racing session, ever. See LEGACY_MODE_KEYS.
  velocityKart: { name: 'Velocity Kart', venue: 'Sovereign Circuit', href: '/play/velocity-kart' },
  aeroAces: { name: 'Aero Aces', venue: 'The Flyway', href: '/play/aero-aces' },
  dunkContest: { name: 'Flight Night', venue: 'Venice Beach Court', href: '/play/dunk' },
  tennis: { name: 'Match Point', venue: 'Venice Tennis Court', href: '/play/tennis' },
  brainBrawl: { name: 'Brain Brawl', venue: 'NeuroArena', href: '/play/brain-brawl' },
  skateboarding: { name: 'Venice Lines', venue: 'Venice Skatepark', href: '/play/skateboard' },
  soccer: { name: 'Twelve Yards', venue: 'Coastal FC Stadium', href: '/play/soccer' },
  // BASEBALL-3INN (2026-10-22): /play/baseball is three innings (BaseballInningsMode), and the home-run derby moved to
  // /play/derby. DERBY-KEY (owner, 2026-10-23): the derby saves under its own key, 'derby', so it has its own row again
  // and is back on the shelf and the Catalina Ballpark card. A row is keyed by what its shell saves (sessionModeKeys.test.ts).
  // Derby sessions saved before DERBY-KEY are still stored under 'baseball'; nothing was migrated.
  baseball: { name: 'Baseball', venue: 'Catalina Ballpark', href: '/play/baseball' },
  derby: { name: 'Moonshot Derby', venue: 'Catalina Ballpark', href: '/play/derby' },
  snowboarding: { name: 'Gate Crasher', venue: 'Mountain Slope', href: '/play/snowboard' },
  surfing: { name: 'The Break', venue: 'Surf Break', href: '/play/surf' },
  golf: { name: 'The Loop', venue: 'Coastal Links', href: '/play/golf' },
  freerun: { name: 'Free Run', venue: 'The Yard', href: '/play/freerun' },
  training: { name: 'Sand Pit Circuit', venue: 'The Sand Pit Gym', href: '/play/training' },
  hoops1v1: { name: 'Ones', venue: 'Venice Beach Court', href: '/play/onevone' },
  hoops3v3: { name: 'Threes', venue: 'Venice Beach Court', href: '/play/threevthree' },
  carnival: { name: 'Game Night', venue: 'Venice Beach Court', href: '/play/carnival' },
  threePoint: { name: 'Downtown', venue: 'Venice Beach Court', href: '/play/threepoint' },
  karateVersus: { name: 'Rival Rounds', venue: 'Cedar Dojo', href: '/play/karate-vs' },
  whoSceneIt: { name: 'Spot the Scene', venue: 'Scene Vault', href: '/play/who-scene-it' },
  bigAir: { name: 'Stomp', venue: 'Mountain Slope', href: '/play/big-air' },
  tiebreak: { name: 'Tiebreak Blitz', venue: 'Venice Tennis Court', href: '/play/tiebreak' },
  // sprint / duel / showdown were retired from the v1 roster on 2026-09-01, then revived when the owner asked
  // to include and improve them. They are enabled Babylon routes now; keep the catalogue rows live.
  storyMode: { name: 'Archive: The Nexus Initiative', venue: 'The Nexus', href: '/story' },   // LANG-PASS B21: relabelled as an archive, never deleted
  football: { name: 'Breakaway', venue: 'The Gridiron', href: '/play/football' },
  mixedcombat: { name: "Ring's Edge", venue: 'The Ring Hall', href: '/play/mixedcombat' },
  dunkduel: { name: 'Prove It', venue: 'Venice Beach Court', href: '/play/dunkduel' },
  volleyball: { name: 'Beach Rally', venue: 'Venice Volleyball Court', href: '/play/volleyball' }, // LANG-PASS B20: was Nexus Volleyball Court
  showdown: { name: 'Showdown', venue: 'Cedar Dojo', href: '/play/showdown' },
  duel: { name: 'Duel', venue: 'Neon Cage', href: '/play/duel' },   // QA P1-16/P1-28: the Duel never fights in the dojo; its default arena
  sprint: { name: 'Beach Sprint', venue: 'Stadium Straight', href: '/play/sprint' },   // QA P1-19: its home place, not the gym
  // HOTFIX (2026-09-24): keyed 'music', the mode the Academy's GameShell saves the session under. The Arena and the
  // counsellor read sessions by this key; under 'musicAcademy' they matched none. See LEGACY_MODE_KEYS.
  music: { name: 'Groove Academy', venue: 'Studio', href: '/play/music' },
  dance: { name: 'The Cypher', venue: 'The Cypher', href: '/play/dance' },
  acting: { name: 'The Read', venue: 'Acting Stage', href: '/play/acting' },
  irl: { name: 'Hang Time', venue: 'Real World', href: '/play/irl' },
  // The Neuro-Mechanic Mirror is a real session experience (pose pipeline,
  // on-device) — it belongs on the Lab menu, not just at a bare URL.
  mirror: { name: 'Neuro-Mechanic Mirror', venue: 'Real World', href: '/play/mirror' },
  marketplace: { name: 'Marketplace', venue: 'The Market', href: '/market' },
  kitchens: { name: 'FEL Kitchens', venue: 'The Kitchen', href: '/kitchens' },
};

/**
 * HOTFIX (2026-09-24): ONE KEY PER MODE, and it is the key the mode's GameShell saves its sessions under.
 *
 * Three catalogue keys had drifted from their shells. The Academy was 'musicAcademy' while its shell posts 'music'. The
 * two racers took their Babylon modeIds 'velocitykart' / 'aeroaces' while their shells post 'velocityKart' / 'aeroAces',
 * as they have since the routes were added; no app code ever posted a session under the old spellings. The Arena's
 * ghost draw and the counsellor read GameSession rows by the catalogue key, so they matched nothing. The catalogue now
 * uses the session key.
 *
 * The old spellings are still out there: stored Arena duels, a first-game pick saved in a browser, and creator cards,
 * which store the multiplayer challenge key ('velocitykart'). Anything that reads a stored key goes through
 * canonicalModeKey, so an old spelling still resolves. New rows are written under the new key.
 */
export const LEGACY_MODE_KEYS: Readonly<Record<string, string>> = {
  musicAcademy: 'music',
  velocitykart: 'velocityKart',
  aeroaces: 'aeroAces',
};

/** A mode key as the catalogue spells it now: an old spelling maps to its current key, anything else is returned as is. */
export function canonicalModeKey(key: string | null | undefined): string {
  const k = String(key ?? '');
  return Object.prototype.hasOwnProperty.call(LEGACY_MODE_KEYS, k) ? LEGACY_MODE_KEYS[k] : k;
}

/**
 * IRON-PARADISE-OUT (2026-10-03): the catalogue LISTING — MODE_INFO minus the parked modes (lib/unlisted-modes.ts,
 * 'training' / Iron Paradise at Muscle Beach Gym today). MODE_INFO itself keeps every row: stored keys (a saved
 * first-game pick, an open duel, a GameSession row) still resolve their name and venue through it. Only
 * enumerations that OFFER a mode to a player read this list. There is no Muscle Beach Gym tile in VENUES — the
 * venue grid never listed it — so the row above is the whole of that venue's listing; Beach Sprint keeps its own
 * 'Muscle Beach Gym' venue line and stays listed.
 */
export function listedModeEntries(): [string, { name: string; venue: string; href: string }][] {
  return Object.entries(MODE_INFO).filter(([key]) => !isUnlistedMode(key));
}

/** The listed mode keys (the catalogue a picker may offer), in MODE_INFO order. */
export function listedModeKeys(): string[] {
  return listedModeEntries().map(([key]) => key);
}
