// credits — the outside assets, models, motion, voices, typefaces and engines the app ships, what each is used for,
// and the licence it comes under.
//
// HOTFIX (2026-09-24): the app shipped CMU, Kenney, Quaternius, MakeHuman, MediaPipe and Kokoro material with no
// credits page, and CMU's required acknowledgement appeared nowhere. /credits renders this list, and
// lib/credits/credits.test.ts ties it to the manifests: every file under public/ must resolve to an entry here, and
// every licence string a manifest carries must be one an entry claims.
//
// Nothing here is guessed. Each licence comes from the files in `recordedIn` (this repo) or the records in `evidence`
// (the owner's older repo, or the licensor's own published terms). Where no record settles it, the entry is PENDING:
// the page says "licence being confirmed", `missing` holds the owner's question, and the id sits on PENDING_OWNER.
//
// HOTFIX (2026-09-24): the owner's ban (no NC, ND, SA, personal-use or unlabeled licence) is an ALLOWLIST now, not a
// list of bad words. A licence ships only if it is a named open licence, one of our own first-party statements, or a
// source's own terms that were read and pinned in REVIEWED_TERMS. Anything else counts as unlabeled. PENDING_OWNER is
// an exact list: a new unlabeled entry fails the test, and so does a pending entry whose licence has been recorded.

import { signedPdEntries, type PdEntry } from '../babylon/music/pdShelf';
// G1(a) (Cyber A6): binjgb's upstream LICENSE, bundled as a string from the file itself (never retyped, never served).
import BINJGB_LICENSE_TEXT from '../../third_party/binjgb/LICENSE?raw';

/** CMU's required acknowledgement, word for word. The test fails if a character of it changes. */
export const CMU_ACKNOWLEDGEMENT =
  'The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.';

/** Shown in place of a licence the owner is still confirming. The ban treats it as unlabeled unless it is on PENDING_OWNER. */
export const LICENCE_PENDING = 'licence being confirmed';

export type CreditSection = 'motion' | 'models' | 'sound' | 'software' | 'type' | 'ours';

/**
 * open         a public licence named in OPEN_LICENCES (CC0, Apache-2.0, MIT, OFL-1.1…)
 * terms        the source's own written terms, read and pinned in REVIEWED_TERMS (CMU, Meshy…)
 * first-party  made by the owner or by us
 * pending      no record settles it yet; the owner has been asked (PENDING_OWNER)
 */
export type LicenceStatus = 'open' | 'terms' | 'first-party' | 'pending';

export interface Credit {
  id: string;
  section: CreditSection;
  title: string;
  by: string;
  /** What in the app uses it, in plain words. */
  used: string;
  /** The licence as it is recorded, or LICENCE_PENDING. */
  licence: string;
  licenceUrl?: string;
  status: LicenceStatus;
  /** The source's own site. */
  link?: string;
  /** Text the source requires us to show, rendered word for word. */
  notice?: string;
  /** The files in THIS repo that record this source and its licence (the test checks each exists). */
  recordedIn: string[];
  /** Records outside this repo that settle the licence: the owner's older repo, the licensor's published terms. */
  evidence?: string[];
  /**
   * The files under public/ this entry credits, relative to public/. A path ending in '/' is a folder; any other path
   * is that file, or a folder of that name. The longest match wins, so a folder can hand one file to another entry.
   */
  covers: string[];
  /** The exact licence strings the manifests carry for this source (scripts/mocap/sources.mts, clip data, JSON manifests). */
  manifestLicences: string[];
  /** An installed package whose package.json "license" must equal `licence` (the test reads it). */
  npmPackage?: string;
  /** For a pending licence: the question the owner has to answer. */
  missing?: string;
}

/** The public licences that may ship, each with its text. A licence string outside this list is not "open". */
export const OPEN_LICENCES: Record<string, string> = {
  'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  CC0: 'https://creativecommons.org/publicdomain/zero/1.0/',
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/',
  'Apache-2.0': 'https://www.apache.org/licenses/LICENSE-2.0',
  MIT: 'https://opensource.org/license/mit',
  'BSD-2-Clause': 'https://opensource.org/license/bsd-2-clause',
  'BSD-3-Clause': 'https://opensource.org/license/bsd-3-clause',
  ISC: 'https://opensource.org/license/isc-license-txt',
  Unlicense: 'https://unlicense.org/',
  'OFL-1.1': 'https://openfontlicense.org/',
  // MUSIC-SUITE P5 FIX PASS: not a licence — no copyright is left (a US sound recording published before 1925; the
  // Music Modernization Act's schedule for pre-1972 recordings). Only an owner-signed pdShelf entry carries it.
  'Public domain (US)': 'https://www.copyright.gov/music-modernization/pre1972-soundrecordings/',
};
const PD_LICENCE = 'Public domain (US)';

/** The first-party statements that may ship. */
export const FIRST_PARTY_LICENCES: readonly string[] = [
  "Owner's own capture", "Owner's own artwork", 'Our own work', 'Our own work, dedicated CC0',
];

const CMU_TERMS = 'CMU Graphics Lab terms: free to include in commercially sold products; the data itself may not be resold, even converted';
const MESHY_TERMS = "Made on the owner's Meshy subscription; Meshy's terms give a subscriber's output to the subscriber";
const OPENAI_TERMS = "Owner's own output: OpenAI's terms assign image output to the user";

// HOTFIX (2026-09-24): the SEELE descriptors are gone. Nothing read them, and the pack they came from is licensed to the
// owner and "not redistributable outside this project", so they are no longer shipped or credited.

/** A source's own terms, read and pinned by entry id. A 'terms' entry ships only if its licence is the one pinned here. */
export const REVIEWED_TERMS: Record<string, string> = {
  cmu: CMU_TERMS,
  meshy: MESHY_TERMS,
  'openai-image': OPENAI_TERMS,
};

/**
 * HOTFIX (2026-09-24): the licences no record settles yet, each an entry id whose `missing` line is the owner's
 * question. The test accepts exactly this list and prints it on every run. Add to it only with the owner's say-so;
 * take an id off it in the same change that records its licence.
 *
 * Empty since the owner answered all three (2026-09-24): the Venice court and the story hub are Meshy exports made on
 * the owner's paid subscription (now under the Meshy entry), and the venue card images are the owner's own AI art.
 */
export const PENDING_OWNER: readonly string[] = [];

export const CREDITS: Credit[] = [
  // ── motion ──────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'cmu',
    section: 'motion',
    title: 'CMU Graphics Lab Motion Capture Database',
    by: 'Carnegie Mellon University',
    used: 'Basketball moves for the player and the rivals (the 29 bball_mc_* captures: dribbles, runs, slides, the jumpshot), 12 strikes for the rivals (karate_mc_jab, karate_mc_hook, karate_mc_roundhouse, karate_mc_high_kick, karate_mc_cross, karate_mc_uppercut, karate_mc_whirl, karate_mc_backspin, karate_mc_typhoon, karate_mc_hammer, karate_mc_heavy, karate_mc_rush), a football run, style motion (capoeira, tricking, parkour) and the body-reading test captures. We read the cgspeed BVH conversion and retarget it onto our rig.',
    licence: CMU_TERMS,
    status: 'terms',
    link: 'http://mocap.cs.cmu.edu/',
    notice: CMU_ACKNOWLEDGEMENT,
    recordedIn: ['scripts/mocap/sources.mts', 'lib/babylon/anim/authored/mocapOpponents.ts', 'lib/babylon/anim/authored/mocapStyles.ts', 'lib/pose/__fixtures__/'],
    evidence: [
      'scripts/mocap/sources.mts header: "free to include in commercially-sold products; the data itself may not be resold, even converted (mocap.cs.cmu.edu). Owner approved these terms 2026-09-14."',
      'mocap.cs.cmu.edu (FAQ / info): the terms above and the acknowledgement text, which the page shows word for word',
    ],
    covers: [],
    manifestLicences: ['CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu) — free in commercial products, not for resale of the data'],
  },
  {
    id: 'quaternius-ual',
    section: 'motion',
    title: 'Universal Animation Library 2 (Standard)',
    by: 'Quaternius',
    used: 'Hit reaction, knockdown, get-up and stagger for the rivals (karate_mc_hit_react, karate_mc_knockdown, karate_mc_get_up, karate_mc_stagger).',
    licence: 'CC0 1.0',
    licenceUrl: OPEN_LICENCES['CC0 1.0'],
    status: 'open',
    recordedIn: ['scripts/mocap/sources.mts', 'lib/babylon/anim/authored/mocapOpponents.ts'],
    covers: [],
    manifestLicences: ['Quaternius Universal Animation Library 2 — CC0 1.0'],
  },
  {
    id: 'owner-captures',
    section: 'motion',
    title: "The owner's own motion captures",
    by: 'Recorded by the owner, converted with DeepMotion Animate 3D',
    used: 'Moves captured from the owner’s own videos: dunks, jumps, and the golf, tennis, volleyball, baseball, football and board takes.',
    licence: "Owner's own capture",
    status: 'first-party',
    recordedIn: ['scripts/mocap/sources.mts', 'scripts/mocap/_inventory.mts', 'docs/history/HUMAN-MODEL-RESEARCH.md'],
    evidence: [
      'rork-final-evolution-lab 0271102 (nexus/assets-qa) infra/ASSET_ATTRIBUTION.md: "DeepMotion mocap: owner\'s own recorded performances processed through the owner\'s DeepMotion account"',
      // HOTFIX (2026-09-24): the files themselves say who made them. Every take here carries a DeepMotion Animate 3D
      // animation named "My Movie 198/199_customModel_…"; the test reads that name, so a clip from anywhere else fails.
      'public/models/clips/*.glb: each take carries a "My Movie 19x_customModel_…" animation, DeepMotion Animate 3D\'s export naming',
    ],
    covers: ['models/clips/', 'mocap/dunk.json'],
    manifestLicences: ["owner's own DeepMotion capture"],
  },

  // ── models and art ──────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'meshy',
    section: 'models',
    title: 'Meshy',
    by: 'The owner’s Meshy exports (meshy.ai)',
    used: 'Rival and crowd bodies, the owner’s own body model, some rival run, walk and strike clips, balls, hoops, boards, helmets, the planes and karts, the kit packs, the venue maps (the Venice court among them), the story mode’s hub map and the backdrop art.',
    licence: MESHY_TERMS,
    status: 'terms',
    link: 'https://www.meshy.ai/',
    recordedIn: [
      'scripts/map/pipeline.mts', 'scripts/backdrop/pipeline.mts', 'docs/history/MESHY-ASSETS-2026-09-05.md',
      'docs/CAST-MESHY-2026-09-22.md', 'public/models/crowd/*.json', 'scripts/mocap/sources.mts',
      'docs/SPEC-COURT-LOCATIONS.md',
    ],
    evidence: [
      'rork-final-evolution-lab 0271102 (nexus/assets-qa) infra/ASSET_ATTRIBUTION.md: "Meshy outputs (venues, props, character rigs, preset animations): generated under the repository owner\'s Meshy subscription; licensed to subscriber per Meshy ToS."',
      'rork-final-evolution-lab ae3bae6 infra/asset_sources.json: "Owner-generated via Meshy subscription (Meshy ToS: outputs licensed to subscriber)"',
      'Meshy\'s terms: a paid plan\'s output belongs to the subscriber; free-plan output is CC BY 4.0 (also recorded in lib/babylon/platform/GenerationService.ts). Either way no banned licence.',
      // HOTFIX (2026-09-24): the five npc_* clips are Meshy animation exports, not DeepMotion takes. Their animations are
      // named "Armature|running|baselayer", "Armature|walking_man|baselayer" and "Armature|Boxing_Guard_…|baselayer",
      // exactly as Meshy names the clips in the owner's 2026-09-22 drop (Meshy_AI_Animation_Running_withSkin.glb).
      'public/models/clips/npc_*.glb: "…|baselayer" animation names, Meshy\'s own export naming',
      // HOTFIX (2026-09-24): the owner settled the two maps our records disagreed on or had no record of.
      'The owner, 2026-09-24: models/maps/venice-blue-court.glb (and its baked copy) and models/story-hub.glb are Meshy exports made on the owner\'s paid Meshy subscription. Older notes call the court "the Luma scan"; the commit that put its current bytes in (e25e9797) calls it the "luma-inspo locked Meshy court"',
    ],
    covers: [
      'models/athletes/', 'models/crowd/', 'models/meshy/', 'models/props/meshy', 'models/vehicles/', 'models/kits/', 'models/maps/',
      'models/candidates/meshy22/', 'models/candidates/elijah-meshy.glb', 'models/candidates/elijah-meshy.mobile.glb',
      'models/elijah.glb', 'models/elijah-hero.glb', 'models/elijah-hero.json', 'models/elijah-meshy.glb', 'models/elijah-meshy.mobile.glb',
      'models/clips/npc_ericnash_combo.glb', 'models/clips/npc_ericnash_run.glb', 'models/clips/npc_ericnash_walk.glb',
      'models/clips/npc_tall_run.glb', 'models/clips/npc_tall_walk.glb',
      'models/story-hub.glb',
      'backdrops/',
    ],
    manifestLicences: ["owner's Meshy animation exports (~/Downloads/FEL_hero_upload/Elijah*.glb)"],
  },
  {
    id: 'kenney',
    section: 'models',
    title: 'Kenney game kits',
    by: 'Kenney (kenney.nl)',
    used: 'Venue props: trees, bushes, barriers, ramps, rails, benches and blocks (the city-suburban, mini-arena, mini-skate, minigolf, nature and racing kits).',
    licence: 'CC0 1.0',
    licenceUrl: OPEN_LICENCES['CC0 1.0'],
    status: 'open',
    link: 'https://kenney.nl/',
    recordedIn: ['public/models/props/manifest.json', 'scripts/venue/curate-props.mts'],
    covers: ['models/props/'],
    manifestLicences: ['CC0 1.0 — Kenney (kenney.nl), via github.com/shorepine/kenney'],
  },
  {
    id: 'polyhaven-stonerise',
    section: 'models',
    title: 'Poly Haven skies and textures (Stonerise, World 1)',
    by: 'Poly Haven (polyhaven.com): Greg Zaal, Jarod Guest, Rob Tuytel, Dario Barresi, Charlotte Baglioni, James Ray Cock, Jenelle van Heerden',
    used: 'World 1\'s sky and its grass, cliff, paving and stone-wall surfaces in the story mode.',
    licence: 'CC0 1.0',
    licenceUrl: OPEN_LICENCES['CC0 1.0'],
    status: 'open',
    link: 'https://polyhaven.com/',
    recordedIn: ['public/art/stonerise/CREDITS.md', 'scripts/art/stonerise-assets.mts'],
    covers: ['art/stonerise/'],
    manifestLicences: [],
  },
  {
    // lane/env-bake (2026-12-08): the worlds' baked light maps and area reflections (art.bakeAo, art.bakeReflect)
    id: 'fel-bake',
    section: 'models',
    title: 'Baked light and reflections (Venice, World 1, the Sanctuary)',
    by: 'Final Evolution Lab',
    used: 'The soft shadow in corners, under props and between buildings, and the area reflections on water, glass and metal, computed once from the worlds\' own scenery (their skies are the Poly Haven photographs credited above).',
    licence: 'Our own work, dedicated CC0',
    status: 'first-party',
    recordedIn: ['scripts/art/bake-light.mts', 'lib/babylon/scene/artBakePlan.ts'],
    covers: ['art/bake/'],
    manifestLicences: [],
  },
  {
    // lane/rich-look (2026-12-30): the showcase court (art.showcaseCourt)
    id: 'showcase-court',
    section: 'models',
    title: 'Poly Haven textures, models and a sky (the showcase court)',
    by: 'Amal Kumar, Charlotte Baglioni, Dario Barresi, Dimitrios Savva, Gonçalo Felício, Greg Zaal, GurJas Studios, Hank Kaamura, James Ray Cock, Jarod Guest, Jenelle van Heerden, MP, Monsta3D, PierreB3D, Rico Cilliers, Rob Tuytel, Sergej Majboroda, Thomas Paul Mouilleron, Ulan Cabanilla and eye-candy.xyz, via Poly Haven (polyhaven.com)',
    used: 'The richest Venice court in 1v1: walls, wood, sand, concrete, blacktop, benches and tables, and the evening sky. The shapes, paint, signs and light are our own work.',
    licence: 'CC0 1.0',
    licenceUrl: OPEN_LICENCES['CC0 1.0'],
    status: 'open',
    link: 'https://polyhaven.com/license',
    recordedIn: ['public/art/showcase/CREDITS.md'],
    covers: ['art/showcase/'],
    manifestLicences: [],
  },
  {
    // lane/env-venice (2026-12-05): the Venice hub's ground photographs on desktop and TV (art.veniceGround)
    id: 'polyhaven-venice',
    section: 'models',
    title: 'Poly Haven textures (Venice ground)',
    by: 'Rob Tuytel and Amal Kumar, via Poly Haven (polyhaven.com)',
    used: 'The Venice hub\'s sand, park concrete and bike path on desktop and TV: colour, normal and roughness maps.',
    licence: 'CC0 1.0',
    licenceUrl: OPEN_LICENCES['CC0 1.0'],
    status: 'open',
    link: 'https://polyhaven.com/license',
    recordedIn: ['public/textures/venice/CREDITS.md'],
    covers: ['textures/venice/'],
    manifestLicences: [],
  },
  {
    // lane/builder-bar (2026-12-25): the hair library's one sheet, painted by our own script (no photograph, no asset pack)
    id: 'fel-hair',
    section: 'models',
    title: 'Hair and beard sheet',
    by: 'Final Evolution Lab',
    used: 'The strands of every hair style and beard on the finished players, painted by code.',
    licence: 'Our own work',
    status: 'first-party',
    recordedIn: ['scripts/avatar/hair/atlas.ts'],
    covers: ['models/hair/'],
    manifestLicences: [],
  },
  {
    id: 'makehuman',
    section: 'models',
    title: 'MakeHuman community assets (MPFB2)',
    by: 'MakeHuman Community',
    used: 'The kit bodies the hero is built from, and the rival and NPC bodies, with their skins, hair and clothes; the basketball and football jerseys (cut from the asset pack shirts01 tees: Elvaerwyn\u2019s crude t-shirt, Toigo\u2019s basic tucked t-shirt, namuhekam\u2019s polo shirt) and the one-piece court short; the finished 1v1 players\u2019 bodies, face shapes and skin (skin by Mindfront).',
    licence: 'CC0',
    licenceUrl: OPEN_LICENCES.CC0,
    status: 'open',
    link: 'https://github.com/makehumancommunity/mpfb2',
    recordedIn: ['public/models/skins/manifest.json', 'scripts/avatar/skins/export-skins.mts', 'scripts/avatar/mpfb/dress-kit.py', 'docs/history/HUMAN-MODEL-RESEARCH.md',
      'scripts/avatar/rivals.mts', 'scripts/avatar/mpfb/rival.py', 'public/models/rivals/*.json',
      // lane/kit-mac-jobs (2026-11-18): the garment sets, built from the CC0 asset packs shirts01 / pants01 (static.makehumancommunity.org)
      'scripts/avatar/mpfb/jersey.py', 'scripts/avatar/mpfb/onepiece-shorts.py', 'scripts/avatar/kit-fit/build-sets.sh',
      // lane/players-cc0 (2026-12-07): the CC0 face rig (faceunits01 by Mika Suominen, the high-poly eyes, teeth_base, tongue01, eyelashes01)
      'scripts/art/face-cc0-build.mts', 'public/models/players/face-cc0/CREDITS.md',
      // lane/hero-one (2026-12-24): the finished 1v1 player (skins02's male skin by Mindfront; the system pack's brow; MakeHuman's face targets)
      'scripts/avatar/hero-one/build.py', 'public/models/players/hero-one/CREDITS.md',
      // lane/cast-one (2026-12-24): the finished woman, by the same builder (the system pack's young_african_female skin for detail)
      'public/models/players/cast-one/CREDITS.md',
      // lane/closet-clothes (2026-12-29): the Closet's tailored clothes, cut and draped by our own scripts on those two bodies; nothing else is used
      'scripts/avatar/tailor/hoodie.py', 'scripts/avatar/tailor/trousers.py', 'scripts/avatar/tailor/court_shoe.py', 'scripts/avatar/tailor/jacket.py', 'public/models/players/clothes/CREDITS.md',
      // outfits (2026-12-26): the Closet's outfit cards are our own renders of these CC0 kit bodies in code-built clothes
      'scripts/probes/outfits', 'docs/OUTFITS.md',
      // tailored outfits (2026-12-26): cloth cut by our own script from the CC0 kit bodies' own surface (their skin weights and 22 joints); nothing else is used
      'scripts/avatar/outfits/build.py', 'public/models/outfits/adventurer_first/CREDITS.md',
      // lane/cast-24 (2026-12-25): the opponents' new bodies, by the same builder, one spec each
      'public/models/rivals-one/CREDITS.md'],
    // HOTFIX (2026-09-24): models/_forge/ left this entry for 'fel': it holds the code-built FORGE hero, not a kit body.
    covers: ['models/skins/', 'models/fel-hero.glb', 'models/fel-hero.json', 'models/fel-hero.mobile.glb', 'models/candidates/', 'models/rivals/', 'models/kits/sets/', 'models/players/face-cc0/', 'models/players/hero-one/', 'models/players/cast-one/', 'models/rivals-one/', 'models/players/clothes/',
      // lane/muscle-view (2026-12-24): the muscle layer's shapes sit on the kit's base mesh; its pictures are ours (the 'fel' entry)
      'models/muscle/hero-one.felm', 'models/muscle/hero-one.mobile.felm', 'models/muscle/kit-female.felm', 'models/muscle/kit-female.mobile.felm', 'models/muscle/kit-male.felm', 'models/muscle/kit-male.mobile.felm', 'outfits/thumbs/', 'models/outfits/'],
    manifestLicences: ['CC0 (MakeHuman community assets)'],
  },
  // DEMO-MODELS-1 (2026-11-09; owner "Yes full swap"): the coach body that replaces the Meshy scan behind DEMO_COACH_BODY_ENABLED
  // and friends. Built on the MPFB2 builder body (the same topology and 22-bone rig as the kit bodies) with the owner's approved
  // likeness (v7.2) and outfit C; files copied byte-for-byte from QC-coach-prep2 (sha256 051adcc0…7643 / e05d1822…9244).
  {
    id: 'coach-body',
    section: 'models',
    title: 'The coach body (MPFB2 builder body with the owner’s likeness)',
    by: 'MakeHuman Community (MPFB2 builder body); likeness and outfit by the owner',
    used: 'The coach and demo body: the owner’s own likeness on the MakeHuman builder body, with its hair, tee, shorts, socks and shoes.',
    licence: 'CC0',
    licenceUrl: OPEN_LICENCES.CC0,
    status: 'open',
    link: 'https://github.com/makehumancommunity/mpfb2',
    recordedIn: ['lib/babylon/core/heroBody.ts', 'lib/babylon/core/demoModels.ts'],
    covers: ['models/coach/'],
    manifestLicences: ['CC0 (MakeHuman community assets)'],
  },
  // lane/owner-one (2026-12-25): the owner's own likeness as a finished body, behind art.ownerOne, on his account only
  {
    id: 'owner-body',
    section: 'models',
    title: 'The owner’s finished body (his own likeness)',
    by: 'Likeness by the owner; MakeHuman Community (base mesh and sculpting targets); skin detail by Mindfront',
    used: 'The owner’s own character, shown on his account only. Built from the MakeHuman base mesh and shaped only to measurements of his own scan, which is already in the game. His likeness is his own: only the sources are CC0.',
    licence: 'CC0',
    licenceUrl: OPEN_LICENCES.CC0,
    status: 'open',
    link: 'https://github.com/makehumancommunity/mpfb2',
    recordedIn: ['lib/babylon/core/ownerOne.ts', 'public/models/players/owner-one/CREDITS.md'],
    covers: ['models/players/owner-one/'],
    manifestLicences: ['CC0 (MakeHuman community assets)'],
  },
  {
    id: 'openai-image',
    section: 'models',
    title: 'Venice golden-hour reference image',
    by: 'Generated by the owner with OpenAI’s image model',
    used: 'A reference picture kept beside the Venice court model. No screen shows it.',
    licence: OPENAI_TERMS,
    status: 'terms',
    recordedIn: ['public/models/maps/venice-golden-hour.png'],
    evidence: [
      'The file\'s own C2PA manifest: claim generator "OpenAI Media Service API", softwareAgent "gpt-image" 2.0, digitalSourceType trainedAlgorithmicMedia, created 2026-07-06',
      'OpenAI Terms of Use, "Ownership of content": the user owns the Output, and OpenAI assigns to the user its right, title and interest in it',
    ],
    covers: ['models/maps/venice-golden-hour.png'],
    manifestLicences: [],
  },
  {
    id: 'venue-cards',
    section: 'models',
    title: 'Venue card images',
    // HOTFIX (2026-09-24): the owner made all sixteen. The files carry no metadata naming the tool, so none is named here.
    by: 'The owner, made with a paid AI image tool',
    used: 'The pictures on the venue cards.',
    licence: "Owner's own artwork",
    status: 'first-party',
    recordedIn: ['lib/game-data.ts'],
    evidence: [
      'The owner, 2026-09-24: the sixteen public/venues/*.jpg images are the owner\'s own AI-generated art, made on a paid plan of an AI image tool. They arrived with the imported web baseline (8721ec28, 2026-08-09) and carry no metadata of their own',
    ],
    covers: ['venues/'],
    manifestLicences: [],
  },

  // lane/visual-p1 (2026-12-29): optional v2 lighting and dojo surfaces, recorded in the 3D Art pack
  {
    id: 'polyhaven-v2-light',
    section: 'models',
    title: 'Poly Haven light environments',
    by: 'Poly Haven (polyhaven.com)',
    used: 'Optional lighting and reflections for golden-hour, night and dojo scenes, on desktop and phone.',
    licence: 'CC0 1.0',
    licenceUrl: OPEN_LICENCES['CC0 1.0'],
    status: 'open',
    link: 'https://polyhaven.com/license',
    recordedIn: [],
    evidence: [
      "3D Art & Assets pack visual-v2-p1-2026-12-29/NOTES.md (2026-12-29), Assets: env/desktop/fel_v2_golden_ibl_128.env: \"Poly Haven venice_sunset\", CC0; env/desktop/fel_v2_night_ibl_128.env: \"Poly Haven moonlit_golf\", CC0; env/desktop/fel_v2_dojo_ibl_128.env: \"Poly Haven wooden_lounge, CC0\"; the three env/phone/ files list the same sources. Licences: \"Poly Haven HDRIs and ambientCG textures are CC0 1.0.\"",
    ],
    covers: [
      'env/fel_v2_dojo_ibl_128.env', 'env/fel_v2_dojo_ibl_64_phone.env',
      'env/fel_v2_golden_ibl_128.env', 'env/fel_v2_golden_ibl_64_phone.env',
      'env/fel_v2_night_ibl_128.env', 'env/fel_v2_night_ibl_64_phone.env',
    ],
    manifestLicences: [],
  },
  {
    id: 'ambientcg-v2-dojo-floor',
    section: 'models',
    title: 'ambientCG WoodFloor051 (dojo floor)',
    by: 'ambientCG',
    used: 'The optional wooden floor of the Storm Duel dojo, adapted by us: colour, normal and surface-detail maps.',
    licence: 'CC0 1.0',
    licenceUrl: OPEN_LICENCES['CC0 1.0'],
    status: 'open',
    link: 'https://ambientcg.com/',
    recordedIn: [],
    evidence: [
      "3D Art & Assets pack visual-v2-p1-2026-12-29/NOTES.md (2026-12-29), Assets: dojo_floor_albedo_1024.jpg: \"ambientCG WoodFloor051, CC0\"; dojo_floor_normalGL_1024.jpg: \"derived in-house from WoodFloor051 displacement + source normal\"; dojo_floor_orm_1024.jpg: \"WoodFloor051 AO/roughness, CC0\"; the three _512.jpg files list the same sources. Licences: \"Poly Haven HDRIs and ambientCG textures are CC0 1.0.\"",
    ],
    covers: [
      'textures/dojo/dojo_floor_albedo_1024.jpg', 'textures/dojo/dojo_floor_albedo_512.jpg',
      'textures/dojo/dojo_floor_normalGL_1024.jpg', 'textures/dojo/dojo_floor_normalGL_512.jpg',
      'textures/dojo/dojo_floor_orm_1024.jpg', 'textures/dojo/dojo_floor_orm_512.jpg',
    ],
    manifestLicences: [],
  },
  {
    id: 'ambientcg-v2-dojo-wall',
    section: 'models',
    title: 'ambientCG Plaster001 (dojo walls)',
    by: 'ambientCG',
    used: 'The optional plaster walls of the Storm Duel dojo, warmed to tan by us: colour, normal and surface-detail maps.',
    licence: 'CC0 1.0',
    licenceUrl: OPEN_LICENCES['CC0 1.0'],
    status: 'open',
    link: 'https://ambientcg.com/',
    recordedIn: [],
    evidence: [
      "3D Art & Assets pack visual-v2-p1-2026-12-29/NOTES.md (2026-12-29), Assets: dojo_wall_albedo_1024.jpg: \"ambientCG Plaster001, CC0, warmed in-house to tan\"; dojo_wall_normalGL_1024.jpg: \"Plaster001 NormalGL, CC0\"; dojo_wall_orm_1024.jpg: \"Plaster001 roughness, CC0\"; the three _512.jpg files list the same sources. Licences: \"Poly Haven HDRIs and ambientCG textures are CC0 1.0.\"",
    ],
    covers: [
      'textures/dojo/dojo_wall_albedo_1024.jpg', 'textures/dojo/dojo_wall_albedo_512.jpg',
      'textures/dojo/dojo_wall_normalGL_1024.jpg', 'textures/dojo/dojo_wall_normalGL_512.jpg',
      'textures/dojo/dojo_wall_orm_1024.jpg', 'textures/dojo/dojo_wall_orm_512.jpg',
    ],
    manifestLicences: [],
  },

  // ── voices and sound ────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'kokoro',
    section: 'sound',
    title: 'Kokoro-82M',
    by: 'hexgrad; ONNX export by onnx-community',
    used: 'The voices of the MC, the crowd, the players, the coach and the quiz host, and the Flip pack’s vocal chops. The words are our own scripts, rendered offline on our own machine.',
    licence: 'Apache-2.0',
    licenceUrl: OPEN_LICENCES['Apache-2.0'],
    status: 'open',
    link: 'https://huggingface.co/hexgrad/Kokoro-82M',
    recordedIn: ['tools/voice/render-mic.py', 'docs/SPEC-THE-MIC.md', 'lib/babylon/audio/mic/cast.ts'],
    covers: ['audio/voice/'],
    manifestLicences: [],
  },
  {
    id: 'fel-808',
    section: 'sound',
    title: '808 drum and synth kit',
    by: 'Final Evolution Lab',
    used: 'The music mode’s drum and synth samples, synthesised from scratch with no samples from anywhere else. Also the drums of the court music in the hoops games and the Last Form Standing bracket (lane/hoops-sound, 2026-12-08), an original groove written in code and played on the device.',
    licence: 'Our own work, dedicated CC0',
    status: 'first-party',
    recordedIn: ['scripts/gen-808-kit.py', 'lib/babylon/audio/court/courtGroove.ts'],
    covers: ['audio/kits/'],
    manifestLicences: [],
  },
  // MUSIC-SUITE P5 (2026-09-25): the Flip's own pack. Every file's record (script, seed, sha256) is
  // public/audio/flip/PROVENANCE.json, held to the bytes by lib/babylon/music/provenance.test.ts.
  // MUSIC-SUITE P7 (2026-09-29): broadened to also cover the six songs (public/audio/songs/**) — both roots
  // are listed in provenance.test.ts's own MUSIC_ROOTS and share the identical manifest licence string
  // ('FEL original, generated'), and lib/credits/credits.test.ts requires the ONE credit that claims a
  // manifest licence string to be the SAME credit that covers the file carrying it — so a second credit
  // reusing that string (rather than widening this one) would make the songs' own PROVENANCE.json fail that
  // check (measured: "audio/songs/PROVENANCE.json is credited to a different source than its own licence
  // names" against a stand-alone 'fel-songs' entry).
  {
    id: 'fel-flip-pack',
    section: 'sound',
    title: 'The FEL Flip pack and the six songs',
    by: 'Final Evolution Lab',
    used: 'Two things, both rendered by our own code with no samples from anywhere else: the Flip’s built-in sounds in the Groove Academy (three FEL themes, ten melodic loops, chord stabs, horn and orchestra hits, drums, textures and vocal chops), and the Cypher’s six original songs (warmup, cypher, goldenhour, battle, canals, evolution — map, preview and stems). The chops’ and songs’ vocals are Kokoro-82M, run on our own machine, saying our own words.',
    licence: 'Our own work',
    status: 'first-party',
    recordedIn: [
      'public/audio/flip/PROVENANCE.json', 'scripts/music/flip-pack/README.md',
      'public/audio/songs/PROVENANCE.json', 'scripts/music/songs/README.md',
      'lib/babylon/music/provenance.test.ts',
    ],
    covers: ['audio/flip/', 'audio/songs/'],
    manifestLicences: ['FEL original, generated'],
  },
  // HOOPS-SOUND (phase 11a, 2026-11-12; owner: basketball sounds from free CC0 recordings): the hoops foley set. Every file is made
  // from a BigSoundBank recording whose page states CC0; public/audio/hoops/CREDITS.md and sources.json (each source's URL and sha256,
  // each output's sha256) are its record and sit in the folder this entry covers, as Kenney's manifest sits under models/props/.
  {
    id: 'bigsoundbank',
    section: 'sound',
    title: 'BigSoundBank recordings (the hoops sounds)',
    by: 'Joseph Sardin (BigSoundBank, bigsoundbank.com)',
    used: 'The basketball court’s recorded sounds in 1v1, 3v3 and the 3-point contest: the ball bouncing, sneaker squeaks, the rim, the net, a pass caught, the crowd’s cheer and its murmur. Cut, faded, levelled and converted by our own script; nothing else in the audio is changed.',
    licence: 'CC0 1.0',
    licenceUrl: OPEN_LICENCES['CC0 1.0'],
    status: 'open',
    link: 'https://bigsoundbank.com/',
    recordedIn: ['public/audio/hoops/CREDITS.md', 'public/audio/hoops/sources.json', 'scripts/audio/hoops-foley/build.mjs'],
    covers: ['audio/hoops/'],
    manifestLicences: ['CC0 1.0 (public domain)'],
  },
  // lane/finish-p6 (phase 6, 2026-12-15): the Sanctuary's care sounds are synthesised on the device by our own code (no file, so no
  // `covers`). They are stand-ins until the recorded care sounds of docs/ART-PROMPTS.md §2d land; that set gets its own entry then.
  {
    id: 'fel-sanctuary-care',
    section: 'sound',
    title: 'Sanctuary care sounds',
    by: 'Final Evolution Lab',
    used: 'The little sounds your partner and the garden creatures make when you pet, feed, play or train with them (a purr, a crunch and gulp, a happy yip, a hup and ping, a no-thanks huff), built from tones and noise in code and played on the device. They follow the sound effects volume and mute.',
    licence: 'Our own work',
    status: 'first-party',
    recordedIn: ['lib/sanctuary/careSound.ts'],
    covers: [],
    manifestLicences: [],
  },

  // ── software the browser runs ───────────────────────────────────────────────────────────────────────────────────
  {
    id: 'babylonjs',
    section: 'software',
    title: 'Babylon.js',
    by: 'The Babylon.js contributors',
    used: 'The 3D engine.',
    licence: 'Apache-2.0',
    licenceUrl: OPEN_LICENCES['Apache-2.0'],
    status: 'open',
    link: 'https://www.babylonjs.com/',
    recordedIn: ['node_modules/@babylonjs/core/package.json'],
    covers: [],
    manifestLicences: [],
    npmPackage: '@babylonjs/core',
  },
  {
    id: 'havok',
    section: 'software',
    title: 'Havok Physics for Babylon.js',
    by: 'Havok',
    used: 'Physics.',
    licence: 'MIT',
    licenceUrl: OPEN_LICENCES.MIT,
    status: 'open',
    recordedIn: ['node_modules/@babylonjs/havok/package.json'],
    covers: ['vendor/havok/'],
    manifestLicences: [],
    npmPackage: '@babylonjs/havok',
  },
  {
    id: 'draco',
    section: 'software',
    title: 'Draco',
    by: 'Google',
    used: 'Decodes compressed meshes.',
    licence: 'Apache-2.0',
    licenceUrl: OPEN_LICENCES['Apache-2.0'],
    status: 'open',
    link: 'https://github.com/google/draco',
    recordedIn: ['node_modules/draco3dgltf/package.json'],
    covers: ['loaders/draco/'],
    manifestLicences: [],
    npmPackage: 'draco3dgltf',
  },
  {
    id: 'basis',
    section: 'software',
    title: 'Basis Universal transcoder',
    by: 'Binomial LLC',
    used: 'Decodes compressed textures.',
    licence: 'Apache-2.0',
    licenceUrl: OPEN_LICENCES['Apache-2.0'],
    status: 'open',
    link: 'https://github.com/BinomialLLC/basis_universal',
    recordedIn: ['public/loaders/basis/README.md'],
    covers: ['loaders/basis/'],
    manifestLicences: [],
  },
  {
    // lane/env-sanctuary (owner 2026-12-05, "Worlds first"; "Build now" with free CC0 textures): the Sanctuary's ground, stone, wood,
    // bark and sky, KTX2 (scripts/art/sanctuary-textures.mts). Licence read on polyhaven.com/license 2026-12-05.
    id: 'polyhaven-sanctuary',
    section: 'models',
    title: 'Poly Haven textures and sky',
    by: 'Poly Haven: Charlotte Baglioni, Rob Tuytel, Dimitrios Savva, Dario Barresi, Greg Zaal, Jarod Guest',
    used: 'The Sanctuary garden: the lawn, paths, cobbles, mossy stone, wood, bark and the partly cloudy sky.',
    licence: 'CC0 1.0',
    licenceUrl: OPEN_LICENCES['CC0 1.0'],
    status: 'open',
    link: 'https://polyhaven.com/',
    recordedIn: ['public/textures/sanctuary/CREDITS.md', 'scripts/art/sanctuary-textures.mts'],
    evidence: ['https://polyhaven.com/license'],
    covers: ['textures/sanctuary/'],
    manifestLicences: [],
  },
  {
    // lane/art-pipeline (owner 2026-12-04: "KTX2 texture compression: Yes, add it", self-hosted, no CDN at runtime): the decoder Babylon
    // loads for the body LOD files' KTX2 maps, copied at Babylon's own version (public/loaders/ktx2/README.md has the checksums).
    id: 'babylon-ktx2',
    section: 'software',
    title: 'Babylon.js KTX2 decoder and Basis Universal transcoders',
    by: 'The Babylon.js team; The Khronos Group; Yann Collet, Facebook, Inc. (Zstandard)',
    used: 'Decodes the compressed (KTX2) textures of the lighter player bodies phones load.',
    licence: 'Apache-2.0',
    licenceUrl: OPEN_LICENCES['Apache-2.0'],
    status: 'open',
    link: 'https://github.com/BabylonJS/Babylon.js',
    notice: 'Contains compiled files developed by The Khronos Group (KTX-Software, Basis-Universal-Transcoders), Apache License 2.0; stb (MIT, © 2017 Sean Barrett); tinyexr (BSD-3-Clause, © 2014-2019 Syoyo Fujita); and zstddec by Don McCurdy, containing the Zstandard library (BSD-3-Clause, © 2016-present Yann Collet, Facebook, Inc.).',
    recordedIn: ['public/loaders/ktx2/README.md', 'public/loaders/ktx2/NOTICE.md'],
    covers: ['loaders/ktx2/'],
    manifestLicences: [],
  },
  {
    // BINJGB-SHELF-1 (spec §3.2, Cyber G3/G5): the Homebrew Shelf's player, vendored at a pinned commit. Text only: no
    // outbound link (G5). Served only while BINJGB_SHELF_ENABLED is on, by app/vendor/binjgb/[file]/route.ts (middleware
    // 404s /vendor/binjgb/* otherwise). G1(a) (Cyber A6): the records live in third_party/binjgb/, outside public/, and the
    // MIT notice is shown on /credits verbatim from that LICENSE file.
    id: 'binjgb',
    section: 'software',
    title: 'binjgb',
    by: 'Ben Smith (binji)',
    used: 'Homebrew player: binjgb by Ben Smith (binji), MIT License.',
    licence: 'MIT',
    licenceUrl: OPEN_LICENCES.MIT,
    status: 'open',
    notice: BINJGB_LICENSE_TEXT,
    recordedIn: ['third_party/binjgb/LICENSE', 'third_party/binjgb/VENDOR.md'],
    covers: ['vendor/binjgb/'],
    manifestLicences: [],
  },
  {
    id: 'mediapipe',
    section: 'software',
    title: 'MediaPipe Tasks Vision and the Pose Landmarker models',
    by: 'Google',
    used: 'Reads body landmarks from the camera, on your device.',
    licence: 'Apache-2.0',
    licenceUrl: OPEN_LICENCES['Apache-2.0'],
    status: 'open',
    link: 'https://github.com/google-ai-edge/mediapipe',
    // HOTFIX (2026-09-24): the pose models and wasm are self-hosted under public/pose/ (d03c24b3), and its README records
    // their licence; the test reads it every run.
    recordedIn: ['node_modules/@mediapipe/tasks-vision/package.json', 'public/pose/README.md'],
    covers: ['pose/'],
    manifestLicences: [],
    npmPackage: '@mediapipe/tasks-vision',
  },
  {
    id: 'mediapipe-face-model',
    section: 'software',
    title: 'MediaPipe Face Landmarker model',
    by: 'Google',
    used: 'The face scan’s landmark model, loaded from Google’s MediaPipe model storage.',
    licence: 'Apache-2.0',
    licenceUrl: OPEN_LICENCES['Apache-2.0'],
    status: 'open',
    link: 'https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker',
    recordedIn: ['components/facescan/face-scan-capture.tsx'],
    evidence: [
      'face_landmarker.task bundles three models, per Google\'s Face Landmarker guide: BlazeFace (short range), Face Mesh V2 and Blendshape V2',
      'Google\'s model cards for those three (storage.googleapis.com/mediapipe-assets/…Model Card….pdf) license each under the Apache License 2.0',
    ],
    covers: [],
    manifestLicences: [],
  },

  // ── typefaces ───────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'fonts',
    section: 'type',
    title: 'Barlow Condensed, IBM Plex Sans, JetBrains Mono and Chakra Petch',
    // HOTFIX (2026-09-24): served from our own origin, so the browser never asks Google for them.
    // FONT-LOCAL (2026-09-30): the files are committed in app/fonts and loaded by next/font/local (no build-time fetch).
    by: 'Google Fonts families, self-hosted from files in app/fonts by next/font/local',
    used: 'The app’s headings, body text and numbers.',
    licence: 'OFL-1.1',
    licenceUrl: OPEN_LICENCES['OFL-1.1'],
    status: 'open',
    recordedIn: ['app/layout.tsx', 'app/fonts/README.md'],
    evidence: [
      'github.com/google/fonts: all four families sit in its ofl/ folder (ofl/barlowcondensed, ofl/ibmplexsans, ofl/jetbrainsmono, ofl/chakrapetch), the SIL Open Font License 1.1 set',
      'Upstream: github.com/IBM/plex LICENSE.txt and github.com/JetBrains/JetBrainsMono OFL.txt are the SIL Open Font License 1.1',
    ],
    covers: [],
    manifestLicences: [],
  },

  // ── ours ────────────────────────────────────────────────────────────────────────────────────────────────────────
  {
    id: 'owner-brand',
    section: 'ours',
    title: 'Final Evolution marks and photographs',
    by: 'The owner',
    used: 'The crest, the wordmark, the badge and the portrait photographs.',
    // public/brand/README.md records the folder as the owner's own artwork. It says the photographs were "supplied"
    // and does not name who took them; that question is in the owner's list, not a gap in this record.
    licence: "Owner's own artwork",
    status: 'first-party',
    recordedIn: ['public/brand/README.md'],
    covers: ['brand/'],
    manifestLicences: [],
  },
  {
    id: 'fel',
    section: 'ours',
    title: 'Final Evolution Lab',
    by: 'Final Evolution Lab',
    used: 'What we make ourselves: the voice scripts, the synthesised sound effects and walk-out music, the places’ sound beds and weather sounds (waves, wind, birds, a distant crowd, a brook, rain and far thunder, made in code from noise), the painted beach sky, the code-built first hero and its rivals, the houses and furniture of your home in the city, the Venice pier and sail-boat props, the muscle pictures in the workout library, the link-preview image, the navigation meshes, the icon and the app’s data files.',
    licence: 'Our own work',
    status: 'first-party',
    recordedIn: [
      'lib/babylon/audio/SoundKit.ts', 'lib/envWeather/beds.ts', 'lib/audio/world/worldAudio.ts', 'lib/babylon/music/WalkOut.ts', 'scripts/backdrop/paint-beach-dome.py', 'scripts/venue/navmesh-gen.mts',
      'scripts/anim-audit.ts', 'scripts/avatar/forge.mts', 'scripts/avatar/roster.mts', 'docs/history/SHIP-PASS-3.md', 'docs/history/SHIP-PASS-6-LOOK.md',
      'scripts/avatar/muscle/anatomy.py', 'public/models/muscle/CREDITS.md', 'scripts/homes-kit/build_kit.py', 'scripts/homes-kit/sheet.py',
      'scripts/creatures/storm/downpour.py', 'public/models/story/CREDITS.md',
      'scripts/brand/make-app-icons.ts', 'public/models/props/smooth/CREDITS.md', 'public/models/crowd-forge-v4/CREDITS.md', 'public/models/crowd-forge-v4set/CREDITS.md',
    ],
    evidence: [
      'models/_forge/: the FORGE hero and its roster, "built from nothing but code" (scripts/avatar/forge.mts, scripts/avatar/roster.mts), archived there 2026-09-04 (docs/history/SHIP-PASS-3.md)',
      'models/props/venice/: "the second writer\'s venice kit (far pier, three sail billboards)" (docs/history/SHIP-PASS-6-LOOK.md); the files are Blender boxes and cylinders (pier_deck, pier_post_*, sail_hull/mast/cloth) with flat materials and no textures',
      'models/homes/: the homes kit (2026-12-28), every wall, window, door, tree and piece of furniture and the sheet they share, made from code by scripts/homes-kit/build_kit.py with Blender as a Python module; no outside model, picture or scan',
      'models/props/smooth/: VENUE-SMOOTH-1 (2026-10-29), the Venice market tent v2, modelled and textured on the box by the 3D Art lane with its own glbw.py writer (geometry and procedural stripe fabric; no outside source); listed in that folder\'s CREDITS.md',
      'models/muscle/: the muscle layer of the workout library (2026-12-24), drawn as fibre lines in scripts/avatar/muscle/ from written anatomy; no anatomy model, scan, picture or atlas was copied or traced; listed in that folder\'s CREDITS.md. The body shape under it is MakeHuman\'s and is credited there',
      'models/story/: the story\'s sculpted monsters (2026-12-26), each modelled, painted, baked, rigged and moved by our own code in scripts/creatures/storm/; no outside model, scan, texture, brush or motion was used; listed in that folder\'s CREDITS.md',
      'og-image.png: the app\'s name and tagline in the brand colours over plain circles and lines; no outside imagery in it',
      'icons/: the installable-app icons (192, 512, maskable 512, apple-touch 180), drawn from favicon.svg by scripts/brand/make-app-icons.ts (APP-FEEL, 2026-10-25); no outside imagery',
      'models/crowd-forge-v4/: CROWD-FORGE-IDLE-1 v4 (2026-11-16), the four per-body front-row cheer clips, authored procedurally in free Blender 4.2.3 by the 3D Art lane on 2026-11-10 ("Original FEL work ... No Mixamo, no mocap, no third-party clip", fel-specs crowd-forge-idle-2026-11-10/NOTES.md, Licence of the clips); listed in that folder\'s CREDITS.md',
      'models/crowd-forge-v4set/: CROWD-FORGE-IDLE-1 v4 body set (2026-11-17), the sixteen per-body front-row idle, clap, seated and seated-clap clips, authored procedurally in free Blender 4.2.3 by the 3D Art lane ("Original FEL work ... No Mixamo, no mocap, no third-party clip", fel-specs crowd-forge-idle-2026-11-10/NOTES.md, v4 body set); listed in that folder\'s CREDITS.md',
      'models/dragon/: the dragon ride partner (v5, phase4-swoop p4s5 LODs), built from scratch in free Blender 4.2.3 by the 3D Art lane (65-bone DR_ rig, clips, sculpt and bakes; sparse morphs by its own script); its build notes record "No Meshy GLB was opened or edited" and free tools only (fel-specs dragon-ride-build/phase4-power/README.md, phase4-detail/README.md)',
    ],
    covers: [
      'favicon.svg', 'models/navmesh/', 'anim-audit/', 'agent-manifest.json', 'backdrops/baked/beach.jpg',
      'models/_forge/', 'models/homes/', 'models/props/venice/', 'models/props/smooth/', 'og-image.png', 'models/dragon/', 'models/muscle/', 'models/story/', 'icons/', 'models/crowd-forge-v4/', 'models/crowd-forge-v4set/',
    ],
    manifestLicences: [],
  },
  // lane/visual-p1 (2026-12-29): optional v2 skies and contact shadows, made in-house
  {
    id: 'fel-v2-sky-shadows',
    section: 'ours',
    title: 'Painted sky gradients and soft contact shadows',
    by: 'Final Evolution Lab',
    used: 'The optional golden-hour, night and dojo sky backgrounds, and the soft shadows under characters and props.',
    licence: 'Our own work',
    status: 'first-party',
    recordedIn: [],
    evidence: [
      "3D Art & Assets pack visual-v2-p1-2026-12-29/NOTES.md (2026-12-29), Assets (\"source / licence\" column): sky_golden_1024x512.jpg: \"in-house procedural gradient\"; sky_night_1024x512.jpg: \"in-house procedural deep-blue night with faint stars\"; sky_dojo_1024x512.jpg: \"in-house warm neutral backdrop\"; contact_shadow_round_256.png and contact_shadow_feet_256.png: \"in-house\"; all six phone variants: \"in-house\". Licences: \"Poly Haven HDRIs and ambientCG textures are CC0 1.0. Everything else is in-house.\"",
    ],
    covers: [
      'textures/sky/sky_dojo_1024x512.jpg', 'textures/sky/sky_dojo_512x256_phone.jpg',
      'textures/sky/sky_golden_1024x512.jpg', 'textures/sky/sky_golden_512x256_phone.jpg',
      'textures/sky/sky_night_1024x512.jpg', 'textures/sky/sky_night_512x256_phone.jpg',
      'textures/fx/contact_shadow_feet_256.png', 'textures/fx/contact_shadow_feet_128_phone.png',
      'textures/fx/contact_shadow_round_256.png', 'textures/fx/contact_shadow_round_128_phone.png',
    ],
    manifestLicences: [],
  },

  // lane/rich-nature (2026-12-30): the nature set. Made in code; no file is downloaded and none is added under public/.
  {
    id: 'fel-nature-set',
    section: 'ours',
    title: 'Palms, trees, bushes, grass, stones and ground',
    by: 'Final Evolution Lab',
    used: 'The nature set (off by default, shown in its test scene only): two palms, a shade tree, a flowering tree and a cypress, bushes, grass, wild flowers and stones, and the sand, grass, dirt and paving they stand on. Every shape and every picture is drawn by our own code when the scene opens.',
    licence: 'Our own work',
    status: 'first-party',
    recordedIn: [
      'lib/babylon/visual/nature/natureOne.ts', 'lib/babylon/visual/nature/natureMath.ts', 'lib/babylon/visual/nature/naturePixels.ts', 'lib/babylon/visual/nature/natureGeo.ts',
      'lib/babylon/visual/nature/natureMaterial.ts', 'lib/babylon/visual/nature/natureField.ts', 'lib/babylon/visual/nature/natureGround.ts', 'lib/babylon/visual/nature/natureShowcase.ts',
    ],
    covers: [],
    manifestLicences: [],
  },

  // lane/rich-street (2026-12-30): the street set. Made in code; no file is downloaded and none is added under public/.
  {
    id: 'fel-street-set',
    section: 'ours',
    title: 'Street lamps, benches and the rest of the pavement',
    by: 'Final Evolution Lab',
    used: 'The street set (off by default, shown in its test scene only): street lamps, benches, bins, bollards, planters, fence panels, bike racks, a bus shelter, signposts and hydrants. Every shape and every picture, the sign faces and the poster included, is drawn by our own code when the scene opens.',
    licence: 'Our own work',
    status: 'first-party',
    recordedIn: [
      'lib/babylon/visual/street/streetOne.ts', 'lib/babylon/visual/street/streetPixels.ts', 'lib/babylon/visual/street/streetGeo.ts',
      'lib/babylon/visual/street/streetMaterial.ts', 'lib/babylon/visual/street/streetField.ts', 'lib/babylon/visual/street/streetShowcase.ts', 'lib/babylon/visual/nature/batches.ts',
    ],
    covers: [],
    manifestLicences: [],
  },

  // MUSIC-SUITE P5 FIX PASS (2026-09-25): one entry per public-domain recording the owner has signed on the Flip shelf
  // (lib/babylon/music/pdShelf.ts — none today, decision #28), crediting the performer by name and year with the reason
  // it is free. PD-CANDIDATES.md's publicity-rights assumption rests on the app naming them; the FLIP tab shows the same.
  ...pdCredits(),
];

/**
 * The signed public-domain recordings as credits (each covers its own /audio/pd/<id>.mp3), plus — MUSIC-SUITE P7
 * (2026-09-29), once any are signed — one credit for the shared download record, public/audio/pd/PROVENANCE.json: a
 * file under public/ needs an entry to cover it (lib/credits/credits.test.ts), and that record's own per-entry
 * `licence` field ('Public domain (US), sound recording published <year>') is a manifest licence this credit claims,
 * one per signed year, so the same test that screens every manifest licence in public/ passes it through here.
 */
export function pdCredits(entries: readonly PdEntry[] = signedPdEntries()): Credit[] {
  const perFile: Credit[] = entries.map((e) => ({
    id: `pd-${e.id}`,
    section: 'sound' as const,
    title: e.title,
    by: `${e.performer} (${e.year})`,
    used: `A public-domain recording on the Flip's shelf in the Groove Academy. ${e.whyFree}`,
    licence: PD_LICENCE,
    licenceUrl: OPEN_LICENCES[PD_LICENCE],
    status: 'open' as const,
    link: e.sourceUrl,
    recordedIn: ['lib/babylon/music/pdShelf.ts'],
    covers: [`audio/pd/${e.id}.mp3`],
    manifestLicences: [],
  }));
  if (entries.length === 0) return perFile;
  const provenanceCredit: Credit = {
    id: 'pd-shelf-provenance',
    section: 'sound',
    title: "The public-domain shelf's download record",
    by: 'Final Evolution Lab',
    used: "Where each public-domain recording on the Flip's shelf was downloaded from, the checks made before downloading it (the transfer, the archive's terms, the matrix/take), and its sha256 (the stored MP3 and the original download).",
    licence: 'Our own work',
    status: 'first-party',
    recordedIn: ['public/audio/pd/PROVENANCE.json', 'lib/babylon/music/provenance.test.ts'],
    covers: ['audio/pd/PROVENANCE.json'],
    manifestLicences: [...new Set(entries.map((e) => `Public domain (US), sound recording published ${e.year}`))],
  };
  return [...perFile, provenanceCredit];
}

/** Files under public/ that are not assets, each with the reason. */
export const NOT_ASSETS: Record<string, string> = {
  '_prisma/': 'the generated Prisma client, copied into public/ for the deploy bundle (docs/DEPLOY-NOTES-PRISMA.md): server code, not an asset',
  'sw.js': 'the service worker (APP-FEEL, 2026-10-25): hand-written code served from the site root, not an asset',
  'offline.html': 'the offline fallback page the service worker shows (APP-FEEL, 2026-10-25): FEL\'s own text, not an asset',
};

const matches = (path: string, cover: string) =>
  cover.endsWith('/') ? path.startsWith(cover) : path === cover || path.startsWith(cover + '/');

/** The entry that credits a file under public/ (path relative to public/, no leading slash), or null. Longest match wins. */
export function creditForPublicPath(path: string, credits: Credit[] = CREDITS): Credit | null {
  const p = path.replace(/^\/+/, '').replace(/^public\//, '');
  let best: Credit | null = null, bestLen = -1;
  for (const c of credits) for (const cover of c.covers) {
    if (matches(p, cover) && cover.length > bestLen) { best = c; bestLen = cover.length; }
  }
  return best;
}

/** The reason a public/ path is not an asset, or null. */
export function notAssetReason(path: string): string | null {
  const p = path.replace(/^\/+/, '').replace(/^public\//, '');
  for (const [cover, why] of Object.entries(NOT_ASSETS)) if (matches(p, cover)) return why;
  return null;
}

/** The entry that claims a licence string a manifest carries, or null. */
export function creditForManifestLicence(licence: string, credits: Credit[] = CREDITS): Credit | null {
  return credits.find((c) => c.manifestLicences.includes(licence)) ?? null;
}

export type BannedRule = 'NC' | 'ND' | 'SA' | 'personal-use' | 'copyleft' | 'unlabeled';

/**
 * Names the banned kind a piece of text describes (a licence, a sidecar's `source`, a model's copyright line), or null.
 * This only NAMES the rule for a failure message and screens free text; it never lets a licence through. That is
 * licenceRule's allowlist. "SA" and "ND" count only as licence terms (BY-SA, BY-NC-ND), never a company suffix ("Google SA").
 */
export function bannedTerms(text: string): Exclude<BannedRule, 'unlabeled'> | null {
  const t = text ?? '';
  if (/\bBY[- _]NC\b|\bnon[- ]?commercial\b|\bnot for (?:any )?commercial\b|\bno commercial\b|\bcommercial use (?:is )?(?:prohibited|forbidden|not (?:allowed|permitted))\b/i.test(t)) return 'NC';
  if (/\bBY[- _](?:NC[- _])?ND\b|\bno[- ]?deriv/i.test(t)) return 'ND';
  if (/\bBY[- _](?:NC[- _])?SA\b|\bshare[- ]?alike\b/i.test(t)) return 'SA';
  if (/\bpersonal[- ](?:use|projects?|licen[cs]e)\b|\bfor personal\b|\b(?:educational|editorial|evaluation|demo(?:nstration)?) (?:use|purposes) only\b/i.test(t)) return 'personal-use';
  if (/\b(?:A|L)?GPL\b|\bGNU (?:Affero |Lesser )?General Public\b|\bODbL\b|\bOpen Database License\b/i.test(t)) return 'copyleft';
  return null;
}

/**
 * The owner's ban (RORK addendum, 2026-09-24): no non-commercial, no-derivatives, share-alike, personal-use or
 * unlabeled licence ships. Returns the rule an entry's licence breaks, or null. An allowlist: a licence that is not a
 * named open licence, one of our first-party statements, or terms pinned for that entry id, counts as unlabeled.
 * A pending licence counts as unlabeled too; PENDING_OWNER is what lets the known ones through (licenceProblems).
 */
export function licenceRule(c: Pick<Credit, 'id' | 'licence' | 'status'>): BannedRule | null {
  const l = (c.licence ?? '').trim();
  const named = bannedTerms(l);
  if (named) return named;
  const own = (o: Record<string, string>, k: string) => Object.prototype.hasOwnProperty.call(o, k);
  switch (c.status) {
    case 'open': return own(OPEN_LICENCES, l) ? null : 'unlabeled';
    case 'first-party': return FIRST_PARTY_LICENCES.includes(l) ? null : 'unlabeled';
    case 'terms': return own(REVIEWED_TERMS, c.id) && REVIEWED_TERMS[c.id] === l ? null : 'unlabeled';
    default: return 'unlabeled';
  }
}

/**
 * Everything wrong with the list's licences, as sentences. Empty means the ban holds. A banned licence is always a
 * problem; an unlabeled one is a problem unless its id is on the pending list (with a question for the owner); and a
 * pending id whose licence is now recorded, or that no entry has, is a problem too, so the list cannot go stale.
 */
export function licenceProblems(credits: Credit[] = CREDITS, pending: readonly string[] = PENDING_OWNER): string[] {
  const out: string[] = [];
  const ids = new Set(credits.map((c) => c.id));
  for (const c of credits) {
    const rule = licenceRule(c);
    if (rule && rule !== 'unlabeled') out.push(`${c.id}: BANNED ${rule} licence "${c.licence}". Remove the asset or replace it.`);
    else if (rule === 'unlabeled' && !pending.includes(c.id)) out.push(`${c.id}: UNLABELED licence "${c.licence}". Record a permitted licence; PENDING_OWNER takes new ids only with the owner's say-so.`);
    else if (rule === 'unlabeled' && (c.status !== 'pending' || c.licence !== LICENCE_PENDING || (c.missing?.trim().length ?? 0) < 20)) {
      out.push(`${c.id}: on PENDING_OWNER, so it must be status "pending", show "${LICENCE_PENDING}" and say in \`missing\` what the owner must answer.`);
    }
    for (const l of c.manifestLicences) {
      const named = bannedTerms(l);
      if (named) out.push(`${c.id}: BANNED ${named} manifest licence "${l}".`);
    }
  }
  for (const id of pending) {
    if (!ids.has(id)) out.push(`${id}: on PENDING_OWNER but no entry has this id.`);
    else if (!licenceRule(credits.find((c) => c.id === id)!)) out.push(`${id}: its licence is recorded now; take it off PENDING_OWNER.`);
  }
  return out;
}

export const SECTION_TITLES: Record<CreditSection, string> = {
  motion: 'Motion',
  models: 'Models and art',
  sound: 'Voices and sound',
  software: 'Software the browser runs',
  type: 'Typefaces',
  ours: 'Our own work',
};

export const SECTION_ORDER: CreditSection[] = ['motion', 'models', 'sound', 'software', 'type', 'ours'];

export function creditsInSection(section: CreditSection, credits: Credit[] = CREDITS): Credit[] {
  return credits.filter((c) => c.section === section);
}
