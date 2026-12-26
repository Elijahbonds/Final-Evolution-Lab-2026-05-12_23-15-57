// THE OUTFITS (owner decision card 2026-12-26). The first set per style family, each an ORIGINAL FEL design: the best-looking
// modern games are the quality bar only, and nothing here reproduces another game's outfit, character, logo or name.
//
// WHICH ART PATH (2026-12-26). The scripted tailoring pipeline (scripts/avatar/hero-one/build.py) needs Blender's Python (bpy,
// mathutils), scipy, numba and the unpacked CC0 packs; none of them is on the build machine this was written on, so no new tailored
// garment could be made here and none is faked. Instead:
//   · `hero_one` is the tailored game-day set that already ships (public/models/players/hero-one/), registered as the first finished
//     outfit, behind its own knob (art.heroOne, 0);
//   · the four `*_first` sets are FIRST PASSES built in code from the body by the free clothes builder. They are honest stand-ins:
//     one flat-shaded surface with a trim edge, no sculpted folds, no weave. docs/OUTFITS.md §4 is the brief for the art that
//     replaces each one under the same id.
//
// THE SCANNED BODY wears the male fit: the builder cuts every piece from the surface of whatever body is loaded, so it follows the
// scan's own shape (seen on the rig: JOB=sheet BODIES=scan, docs/OUTFITS.md §8). A finished outfit is a whole character, so it replaces a scan
// rather than dressing it, and is only ever offered for the kit bodies.
// RIVALS do not wear outfits. A rival's clothes are its team's (playerIdentity.tintGuestKit / the seeded roster), which is what
// lets a player tell the sides apart, and 3v3 on a phone has 4 draws to spare (lib/babylon/config/mobileBudget.json).
//
// NAMES. The four first sets carry the OWNER'S names (decision card, 2026-12-26): athletic "Tip-Off Set", adventurer "Wayfarer Coat",
// fighter "First Form", streetwear "After Hours". The two left (the starter kit and hero-one) are still invented and marked
// [PLACEHOLDER]; the owner names them (docs/OUTFITS.md §6).
// COLOURS, FITS, TRIM WIDTHS: all NEW and UNSEEN by the owner (2026-12-26).
import { HERO_ONE_MOBILE_URL, HERO_ONE_URL } from '../babylon/core/playerBody';
import type { OutfitDef, OutfitFamily, OutfitTrim } from './types';

const TRIM_EDGE: OutfitTrim = { id: 'edge', label: 'Edged', tone: {} };
const TRIM_PLAIN: OutfitTrim = { id: 'plain', label: 'Plain', tone: { top: 'none', bottom: 'none', gloves: 'none' } };
const TRIM_STRIPE: OutfitTrim = { id: 'stripe', label: 'Side stripe', tone: { top: 'sleeves', bottom: 'stripe' } };
const TRIM_YOKE: OutfitTrim = { id: 'yoke', label: 'Shoulders', tone: { top: 'yoke', bottom: 'stripe' } };
const TRIM_HALF: OutfitTrim = { id: 'half', label: 'Half and half', tone: { top: 'split', bottom: 'none' } };

/** The art brief's garment ceilings (docs/ART-BRIEF-CONSOLE-GRADE.md §1.5: jersey 8,000, shorts 6,000, shoes 8,000, socks 1,000
 *  triangles; three 2048² maps for the cloth and three 1024² for the shoes), which no outfit's own budget may pass. Desktop: the
 *  three cloth maps at 2048² as RGBA8 with mips are 64 MB, the shoes' 16 MB. Phone: one atlas of three 1024² KTX2 maps (ETC2/ASTC,
 *  1 B/px with mips ≈ 4 MB) and no more draws than the three kit garments it replaces. */
export const OUTFIT_CEILING = { desktop: { tris: 23000, draws: 4, textureMB: 80 }, mobile: { tris: 16500, draws: 3, textureMB: 4.5 } } as const;
/** A layered set (a coat over a shirt, gloves, boots) may spend this much more geometry than a two-piece kit on desktop. */
export const LAYERED_TRIS = 26000;

export const OUTFITS: readonly OutfitDef[] = [
  {
    id: 'starter_kit', code: 'k0', family: 'athletic', name: '[PLACEHOLDER] Starter Kit', source: 'kit', offered: true,
    blurb: 'The tee, shorts and trainers every account starts with.',
    fits: { male: { kind: 'kit', equipped: { tops: 'top_lab', shorts: 'shorts_court', shoes: 'shoes_flight' } }, female: { kind: 'kit', equipped: { tops: 'top_lab', shorts: 'shorts_court', shoes: 'shoes_flight' } } },
    colours: { primary: '#A855F7', secondary: '#00E5FF', trim: '#A855F7', metal: '#C9CED6' },
    trims: [TRIM_PLAIN],
    budget: { desktop: { tris: 3300, draws: 5, textureMB: 1 }, mobile: { tris: 3300, draws: 5, textureMB: 1 } },
    requires: [],
  },
  {
    id: 'athletic_first', code: 'a1', family: 'athletic', name: 'Tip-Off Set', source: 'code', offered: true,
    blurb: 'A cut-away game jersey, long shorts and mid-cut shoes.',
    fits: {
      male: { kind: 'built', pieces: [
        { kind: 'top', style: 'tank', colour: 'primary', colour2: 'trim', neck: 'v', fit: 0.42 },
        { kind: 'bottom', style: 'shorts', colour: 'primary', colour2: 'secondary', tone: 'trim', leg: 'knee', fit: 0.8 },
        { kind: 'feet', style: 'shoes', colour: 'secondary', colour2: 'trim', shaft: 'ankle' },
      ] },
      female: { kind: 'built', pieces: [
        { kind: 'top', style: 'tank', colour: 'primary', colour2: 'trim', neck: 'scoop', fit: 0.38 },
        { kind: 'bottom', style: 'shorts', colour: 'primary', colour2: 'secondary', tone: 'trim', leg: 'short', fit: 0.75 },
        { kind: 'feet', style: 'shoes', colour: 'secondary', colour2: 'trim', shaft: 'ankle' },
      ] },
    },
    colours: { primary: '#F4F1EA', secondary: '#B3122B', trim: '#16233F', metal: '#C9CED6' },
    trims: [TRIM_EDGE, TRIM_STRIPE, TRIM_YOKE, TRIM_PLAIN],
    budget: { desktop: { tris: 13000, draws: 1, textureMB: 0.5 }, mobile: { tris: 9500, draws: 1, textureMB: 0.5 } },
    requires: [],
  },
  {
    id: 'adventurer_first', code: 'v1', family: 'adventurer', name: 'Wayfarer Coat', source: 'code', offered: true,
    blurb: 'A long open coat over a high collar, with tall boots.',
    fits: {
      male: { kind: 'built', pieces: [
        { kind: 'top', style: 'highneck', colour: 'secondary', fit: 0.2 },
        { kind: 'top', style: 'jacket', colour: 'primary', colour2: 'trim', hem: 'knee', open: 0.45, flare: 0.5, neck: 'collar', fit: 0.6 },
        { kind: 'bottom', style: 'pants', colour: 'secondary', fit: 0.45 },
        { kind: 'feet', style: 'boots', colour: 'primary', colour2: 'secondary', shaft: 'knee' },
      ], swing: [
        { shape: 'capeStrip', bone: 'Hips', pos: [0.085, -0.04, -0.125], rot: [0, 180, 0], scale: [1.3, 3.6, 1], colour: 'primary', colour2: 'trim', tone: 'band', toneAxis: 'y', toneAt: 0.04, toneWidth: 0.07, finish: 'matte', mirror: true, swing: 0.6 },
      ], parts: [
        { shape: 'belt', bone: 'Hips', pos: [0, 0.075, 0], rot: [0, 0, 0], scale: [1.16, 1, 1.22], colour: 'secondary', finish: 'matte', mirror: false },
        { shape: 'gem', bone: 'Hips', pos: [0, 0.075, 0.135], rot: [0, 0, 0], scale: [0.55, 0.55, 0.4], colour: 'metal', finish: 'metal', mirror: false },
      ], art: { url: '/models/outfits/adventurer_first/adventurer_first-male.glb', mobileUrl: '/models/outfits/adventurer_first/adventurer_first-male.mobile.glb' } },
      female: { kind: 'built', pieces: [
        { kind: 'top', style: 'highneck', colour: 'secondary', fit: 0.15 },
        { kind: 'top', style: 'jacket', colour: 'primary', colour2: 'trim', hem: 'knee', open: 0.4, flare: 0.6, neck: 'collar', fit: 0.5 },
        { kind: 'bottom', style: 'leggings', colour: 'secondary' },
        { kind: 'feet', style: 'boots', colour: 'primary', colour2: 'secondary', shaft: 'knee' },
      ], art: { url: '/models/outfits/adventurer_first/adventurer_first-female.glb', mobileUrl: '/models/outfits/adventurer_first/adventurer_first-female.mobile.glb' } },
    },
    colours: { primary: '#5B3A21', secondary: '#2C3A33', trim: '#C9A25A', metal: '#C9A25A' },
    trims: [TRIM_EDGE, TRIM_YOKE, TRIM_PLAIN],
    // the tailored file's cost (2026-12-26): one mesh, one material, three maps (1024 on desktop, 512 on a phone). The built stand-in is inside it too.
    // desktop texture raised 16.5 -> 49 MB (2026-12-26): the tailored file's base and normal maps went 1024 -> 2048 so the weave and
    // the stitching read in the close-up (measured 47.88 MB; the ceiling is 80). The phone file is unchanged: three 512 maps.
    budget: { desktop: { tris: 16500, draws: 3, textureMB: 49 }, mobile: { tris: 16500, draws: 3, textureMB: 4.5 } },
    requires: [],
  },
  {
    id: 'fighter_first', code: 'f1', family: 'fighter', name: 'First Form', source: 'code', offered: true,
    blurb: 'A wrapped training jacket, loose trousers and hand wraps.',
    fits: {
      male: { kind: 'built', pieces: [
        { kind: 'top', style: 'jacket', colour: 'primary', colour2: 'trim', hem: 'hip', open: 0.22, flare: 0.2, neck: 'v', sleeve: 'elbow', fit: 0.7 },
        { kind: 'bottom', style: 'pants', colour: 'primary', fit: 0.9, flare: 0.3 },
        { kind: 'gloves', style: 'fingerless', colour: 'secondary' },
        { kind: 'feet', style: 'shoes', colour: 'secondary', colour2: 'trim', shaft: 'low' },
      ], parts: [
        { shape: 'belt', bone: 'Hips', pos: [0, 0.085, 0], rot: [0, 0, 0], scale: [1.14, 1.5, 1.2], colour: 'secondary', finish: 'matte', mirror: false },
      ], swing: [
        { shape: 'capeStrip', bone: 'Hips', pos: [0.105, 0.075, 0.105], rot: [0, 20, 0], scale: [0.5, 2.6, 1], colour: 'secondary', finish: 'matte', mirror: false, swing: 0.75 },
        { shape: 'capeStrip', bone: 'Hips', pos: [0.135, 0.075, 0.07], rot: [0, 50, 0], scale: [0.5, 2.1, 1], colour: 'secondary', finish: 'matte', mirror: false, swing: 0.75 },
      ] },
      female: { kind: 'built', pieces: [
        { kind: 'top', style: 'jacket', colour: 'primary', colour2: 'trim', hem: 'hip', open: 0.18, flare: 0.2, neck: 'v', sleeve: 'elbow', fit: 0.6 },
        { kind: 'bottom', style: 'pants', colour: 'primary', fit: 0.85, flare: 0.3 },
        { kind: 'gloves', style: 'fingerless', colour: 'secondary' },
        { kind: 'feet', style: 'shoes', colour: 'secondary', colour2: 'trim', shaft: 'low' },
      ] },
    },
    colours: { primary: '#ECE7DC', secondary: '#1B2550', trim: '#C8102E', metal: '#C9CED6' },
    trims: [TRIM_EDGE, TRIM_HALF, TRIM_PLAIN],
    budget: { desktop: { tris: 19000, draws: 3, textureMB: 0.5 }, mobile: { tris: 12000, draws: 3, textureMB: 0.5 } },
    requires: [],
  },
  {
    id: 'streetwear_first', code: 's1', family: 'streetwear', name: 'After Hours', source: 'code', offered: true,
    blurb: 'A heavy hoodie, loose cargo trousers and court shoes.',
    fits: {
      male: { kind: 'built', pieces: [
        { kind: 'top', style: 'hoodie', colour: 'primary', colour2: 'trim', fit: 0.95 },
        { kind: 'bottom', style: 'pants', colour: 'secondary', colour2: 'trim', tone: 'stripe', fit: 1, flare: 0.15 },
        { kind: 'feet', style: 'shoes', colour: 'trim', colour2: 'primary', shaft: 'ankle' },
      ], parts: [
        { shape: 'box', bone: 'LeftUpLeg', pos: [0.085, 0.24, 0.0], rot: [0, 0, 0], scale: [0.25, 1.05, 0.95], colour: 'secondary', finish: 'matte', mirror: true },
      ] },
      female: { kind: 'built', pieces: [
        { kind: 'top', style: 'hoodie', colour: 'primary', colour2: 'trim', hem: 'waist', fit: 0.9 },
        { kind: 'bottom', style: 'pants', colour: 'secondary', colour2: 'trim', tone: 'stripe', fit: 1, flare: 0.15 },
        { kind: 'feet', style: 'shoes', colour: 'trim', colour2: 'primary', shaft: 'ankle' },
      ] },
    },
    colours: { primary: '#3D4350', secondary: '#4A5240', trim: '#E9E4D8', metal: '#C9CED6' },
    trims: [TRIM_EDGE, TRIM_STRIPE, TRIM_HALF, TRIM_PLAIN],
    budget: { desktop: { tris: 17000, draws: 3, textureMB: 0.5 }, mobile: { tris: 12500, draws: 3, textureMB: 0.5 } },
    requires: [],
  },
  {
    // The tailored set that already ships: draped and sewn by scripts/avatar/hero-one/build.py on a CC0 base (CREDITS.md beside
    // the file). A whole character, so wearing it swaps the body; it stays behind art.heroOne (0) and in 1v1 until the owner's look.
    id: 'hero_one', code: 'h1', family: 'athletic', name: '[PLACEHOLDER] Tailored Game Day', source: 'tailored', offered: false,
    blurb: 'The first finished player: jersey, shorts, socks and shoes cut and draped as one.',
    fits: { male: { kind: 'finished', url: HERO_ONE_URL, mobileUrl: HERO_ONE_MOBILE_URL,
      // no channel can be changed yet: its print (the number, the lettering, the side panels) is baked into one base-colour map, so a
      // tint would dye the lettering too. It needs the colour-mask map docs/OUTFITS.md §5 asks of every new set, from build.py.
      tint: {}, modes: ['onevone'], knob: 'art.heroOne' }, female: null },
    colours: { primary: '#FFFFFF', secondary: '#FFFFFF', trim: '#FFFFFF', metal: '#C9CED6' },
    trims: [TRIM_PLAIN],
    budget: { desktop: { tris: 20200, draws: 3, textureMB: 80 }, mobile: { tris: 16100, draws: 1, textureMB: 4.5 } },
    requires: [],
  },
];

const BY_ID = new Map(OUTFITS.map((o) => [o.id, o]));
const BY_CODE = new Map(OUTFITS.map((o) => [o.code, o]));
export const getOutfit = (id: string | null | undefined): OutfitDef | null => (id ? BY_ID.get(id) ?? null : null);
export const outfitByCode = (code: string): OutfitDef | null => BY_CODE.get(code) ?? null;
/** The outfits on a family's shelf, in registry order. */
export const outfitsForFamily = (family: OutfitFamily): OutfitDef[] => OUTFITS.filter((o) => o.family === family && o.offered);
/** The static thumbnail the Closet card shows (written by scripts/probes/outfits/jobs/thumbs.ts). */
export const outfitThumb = (id: string, body: 'male' | 'female' = 'male'): string => `/outfits/thumbs/${id}-${body}.webp`;
