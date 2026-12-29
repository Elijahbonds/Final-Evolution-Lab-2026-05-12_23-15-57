// lane/hero-closet: one answer to "which body does this player wear here" (playerBody.ts), and every door asks it. The second half reads the
// source: a screen or a mode that picks its own body file, or spawns the player past the rule, fails here.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { onlyPhase2 } from '@/tests/quality/phase2Switches';
import { resetFeelForTests } from '@/lib/feel-panel/feel';
import { MODES } from '../modes/registry';
import { defaultEquipped, defaultFace } from '../../closet/wearable-catalog';
import { bodyMark, posterHash } from '../../profile-v2/athletePoster';
import { demoStageBodyUrl } from '../../library/demoWarm';
import { COACH_BODY_URL, KIT_BODY_URL, SCAN_BODY_URL } from './heroBody';
import { NO_DEMO_MODEL_FLAGS } from './demoModels';
import { bodyFor, HERO_ONE, HERO_WOMAN_MOBILE_URL, HERO_WOMAN_URL, HERO_ONE_MOBILE_URL, HERO_ONE_URL, HERO_PLACES, HERO_SCREENS, heroOneHere, LOCKED_MODES, placeOf } from './playerBody';
import { castOneUrl } from './castOne';
import { identityFrom, type PlayerIdentity } from './playerIdentity';

const GUEST = identityFrom(null, { body: 'kit-male', guest: true } as never, null);
const player = (face: object = {}, equipped: object = {}, body = 'kit-male', frame: object | null = null): PlayerIdentity =>
  identityFrom({ skins: [], look: { face: { ...defaultFace(), ...face }, equipped: { ...defaultEquipped(), ...equipped }, jersey: { number: 0, name: '' } } }, { body, guest: false, frame } as never, null);
const PLACES = Object.keys(HERO_PLACES), TIERS = ['mobile', 'desktop', 'high'];

describe('the answer', () => {
  it('ships 0; at 0 today’s body stands in every place, for everyone, on every device, and no finished file is named', () => {
    expect(HERO_ONE).toBe(0);
    for (const place of PLACES) for (const tier of TIERS) for (const [id, url] of [[GUEST, KIT_BODY_URL.male], [player({}, {}, 'kit-female'), KIT_BODY_URL.female], [player({}, {}, 'scan'), SCAN_BODY_URL], [null, KIT_BODY_URL.male]] as const) {
      expect(bodyFor({ id, place, tier, on: 0 })).toEqual({ url, fallback: null, finished: false, wear: null, why: [] });
    }
  });
  it('one player, one body: every place that shows the finished body gives the same answer', () => {
    const looks = [GUEST, player(), player({ skinTone: '#3B2219' }), player({ hairStyle: 'Bald' }), player({}, { shoes: 'shoes_evo' }), player({}, {}, 'kit-female'), player({}, {}, 'scan'), player({}, {}, 'kit-male', { heightScale: 104 }), null];
    for (const id of looks) for (const tier of TIERS) for (const on of [2, 3]) {
      const got = PLACES.filter((p) => heroOneHere(p, on)).map((place) => bodyFor({ id, place, tier, on, paint: true }));
      for (const a of got) expect(a).toEqual(got[0]);
    }
    expect(PLACES.filter((p) => heroOneHere(p, 3)).length).toBeGreaterThan(10);
  });
  it('2 reaches the checked places, 3 the ones being checked as well, neither one that does not fit; 1 is the 1v1 preview', () => {
    for (const p of PLACES) expect([heroOneHere(p, 0), heroOneHere(p, 1), heroOneHere(p, 2), heroOneHere(p, 3)], p).toEqual([false, p === 'onevone', HERO_PLACES[p].state === 'on', HERO_PLACES[p].state !== 'no']);
    for (const p of ['nowhere', 'library', 'toString', '', null, undefined]) expect(heroOneHere(p, 3), String(p)).toBe(false);
  });
  it('the modes the owner locked keep today’s body at every value, with every one of these knobs', () => {
    expect([...LOCKED_MODES].sort()).toEqual(['dunk', 'dunkduel', 'karate']);
    for (const place of LOCKED_MODES) for (const tier of TIERS) { expect(HERO_PLACES[place].state).toBe('no'); expect(castOneUrl(place, tier, 1)).toBeNull(); for (const on of [1, 2, 3, 9]) { expect(heroOneHere(place, on)).toBe(false); expect(bodyFor({ id: GUEST, place, tier, on, paint: true })).toEqual({ url: KIT_BODY_URL.male, fallback: null, finished: false, wear: null, why: expect.anything() }); } }
  });
  it('a finished body always has today’s behind it, and the device’s own file', () => {
    expect(bodyFor({ id: GUEST, place: 'onevone', tier: 'mobile', on: 2 })).toEqual({ url: HERO_ONE_MOBILE_URL, fallback: KIT_BODY_URL.male, finished: true, wear: 'dress', why: [] });
    expect(bodyFor({ id: GUEST, place: 'onevone', tier: 'high', on: 1 }).url).toBe(HERO_ONE_URL);
  });
  it('a player who chose a woman’s body gets the finished woman by the same rule, today’s woman behind her (lane/swap-in)', () => {
    const her = player({}, {}, 'kit-female'), file = (tier: string): string => (tier === 'mobile' ? HERO_WOMAN_MOBILE_URL : HERO_WOMAN_URL);
    for (const place of PLACES.filter((p) => heroOneHere(p, 2))) for (const tier of TIERS) expect(bodyFor({ id: her, place, tier, on: 2, paint: true })).toEqual({ url: file(tier), fallback: KIT_BODY_URL.female, finished: true, wear: 'dress', why: [] });
    expect(bodyFor({ id: player({}, { shoes: 'shoes_evo' }, 'kit-female'), place: 'onevone', tier: 'desktop', on: 2 })).toMatchObject({ url: HERO_WOMAN_URL, wear: 'dress', why: [] });   // (what she bought shows on it: lane/builder-bar)
    expect(bodyFor({ id: her, place: 'onevone', tier: 'desktop', on: 2, paint: false })).toMatchObject({ url: KIT_BODY_URL.female, finished: false, why: ['this device cannot recolour the finished body'] });
    expect(bodyFor({ id: her, place: 'onevone', tier: 'desktop', on: 1 }).url).toBe(HERO_ONE_URL);   // 1 stays the owner's first preview: him, whoever plays
  });
  it('a look being edited stands on the body its match will, ready to be changed; a second body in that look stays today’s', () => {
    for (const id of [GUEST, player(), player({ eyeColor: '#3A5A7A' }), player({ brows: 'Thick' })]) expect(bodyFor({ id, place: 'closet', tier: 'desktop', on: 3, live: true }).url).toBe(bodyFor({ id, place: 'onevone', tier: 'desktop', on: 3 }).url);
    expect(bodyFor({ id: GUEST, place: 'closet', tier: 'desktop', on: 3, live: true }).wear).toBe('dress');
    expect(bodyFor({ id: GUEST, place: 'onevone', tier: 'desktop', on: 3, today: true })).toMatchObject({ finished: false, url: KIT_BODY_URL.male });
  });
  it('the owner’s account keeps his scan at every value, and the demo settings still choose under it', () => {
    for (const on of [0, 2, 3]) for (const place of PLACES) {
      expect(bodyFor({ id: player({}, {}, 'scan'), place, tier: 'desktop', on }).url).toBe(SCAN_BODY_URL);
      expect(bodyFor({ id: player({}, {}, 'scan'), place, tier: 'desktop', on, flags: { ...NO_DEMO_MODEL_FLAGS, coachBody: true } })).toMatchObject({ url: COACH_BODY_URL, fallback: SCAN_BODY_URL });
    }
  });
});

describe('the doors', () => {
  const read = (f: string): string => readFileSync(f, 'utf8');
  const code = (f: string): string => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' ? [] : e.isDirectory() ? walk(join(d, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [join(d, e.name)] : []));
  const ALL = ['app', 'components', 'lib'].flatMap(walk);

  it('the four screens the owner named are checked: value 2 shows the finished body there', () => { for (const p of ['profile', 'closet', 'creator', 'workouts']) expect(HERO_PLACES[p].state, p).toBe('on'); });
  it('every mode is in the table, by its registry name and by the name its scene carries, and every row is a mode or a screen', () => {
    const names = new Set<string>(HERO_SCREENS);
    for (const [k, m] of Object.entries(MODES)) { names.add(k); names.add(m.modeId); expect(HERO_PLACES[m.modeId], `${k} (${m.modeId})`).toBeTruthy(); }
    for (const p of PLACES) { expect(names.has(p), p).toBe(true); expect(HERO_PLACES[p].state === 'on' || HERO_PLACES[p].needs.length > 5, p).toBe(true); }
    expect([placeOf({ metadata: { felModeId: 'library', felPlace: 'profile' } }), placeOf({ metadata: { felModeId: 'dunk' } }), placeOf(null)]).toEqual(['profile', 'dunk', null]);
  });
  it('every screen says which place it is and spawns the player through the one spawn', () => {
    const DOORS: Record<(typeof HERO_SCREENS)[number], [string, boolean]> = {   // true: it edits the look, so it hands the draft in
      profile: ['components/profile-v2/athlete-3d.tsx', false], workouts: ['components/library/exercise-stage.tsx', false], lesson: ['components/motion-lesson/motion-stage.tsx', false],
      closet: ['components/closet/avatar-preview.tsx', true], creator: ['components/creator/editor/creator-preview.tsx', true],
    };
    for (const s of HERO_SCREENS) {
      const [f, edits] = DOORS[s], src = code(f);
      expect(src, f).toContain(`felPlace = '${s}'`);
      const spawns = [...src.matchAll(/CharacterLibrary\.spawn\(scene, ([^,]+), \{([^}]*)\}/g)]; expect(spawns.length, f).toBeGreaterThan(0);
      for (const [, url, opts] of spawns) { expect(url === 'DEFAULT_HERO_URL' || url === "'/models/fel-hero.glb'", `${f}: ${url}`).toBe(true); expect(opts, f).toContain("role: 'player'"); if (url === 'DEFAULT_HERO_URL') expect(/\bwears:/.test(opts), f).toBe(edits); }
      if (edits) { expect(src, f).toContain('CharacterLibrary.bodyFor(scene,'); expect(src, f).toContain('CharacterLibrary.wear(scene,'); expect(src, f).not.toMatch(/\bapplyIdentity\(/); }
    }
  });
  it('only what is placed on bare skin asks for today’s body by name: the Muscles tab, and the Closet’s paint and parts tools where the finished body cannot be painted', () => {
    expect(ALL.filter((f) => /\btodayBody\b/.test(code(f)))).toEqual(['components/closet/avatar-preview.tsx', 'components/library/exercise-stage.tsx', 'lib/babylon/core/CharacterLibrary.ts']);
    const muscles = code('components/library/exercise-stage.tsx'); expect(muscles.match(/applyAnatomy\(scene, bare, /g)).toHaveLength(2); expect(muscles).not.toMatch(/applyAnatomy\(scene, hero/);
    expect(code('components/closet/avatar-preview.tsx')).toMatch(/onSkin = \(\): boolean => !canFor\(bodyKind\)\.layers && \(studioRef\.current\?\.tab === 'paint' \|\| studioRef\.current\?\.tab === 'parts'\)/);
  });
  it('nobody else picks a player’s body file', () => {
    // the files that spell or map the body files (the rule, its parts, the fallbacks), and one that is not a player: the crowd's cast fans
    const MAY = new Set(['lib/babylon/core/heroBody.ts', 'lib/babylon/core/demoModels.ts', 'lib/babylon/core/playerBody.ts', 'lib/babylon/core/CharacterLibrary.ts', 'lib/babylon/core/kitGarmentSet.ts',
      'lib/babylon/core/athleteRoster.ts', 'lib/babylon/scene/phoneTextureCap.ts', 'lib/library/demoWarm.ts', 'lib/nexus-studio/castLayer.ts',
      'lib/outfits/registry.ts']);   // the outfit list names the finished body as a set, not offered; wear.ts dresses nobody in it
    MAY.add('lib/babylon/adventure/story/trainerView.ts');   // lane/open-fire (story.trainer, 0): the story's trainer, who is not a player either; held to that below
    const PICKS = /\b(urlForHeroBody|planPlayerBody|KIT_BODY_URL|KIT_BODY_MOBILE_URL|SCAN_BODY_URL|COACH_BODY_URL|HERO_ONE_URL|HERO_ONE_MOBILE_URL|HERO_WOMAN_URL|HERO_WOMAN_MOBILE_URL)\b/;
    expect(ALL.length).toBeGreaterThan(500);
    expect(ALL.filter((f) => !MAY.has(f) && f !== 'lib/babylon/core/heroOne.ts' && f !== 'lib/babylon/core/castOne.ts' && PICKS.test(code(f)))).toEqual([]);
    const cast = code('lib/nexus-studio/castLayer.ts'); expect(cast).toMatch(/DEFAULT_HERO_URL, \{\s*wears: id,/); expect(cast.match(/urlForHeroBody\(/g)).toHaveLength(1); expect(cast).toMatch(/urlForHeroBody\(id\.body\), \{\s*identity: false, role: 'opponent'/);
    const trainer = code('lib/babylon/adventure/story/trainerView.ts'); expect(trainer.match(/\bspawn\(/g)).toHaveLength(1); expect(trainer).toMatch(/spawn\(scene, HERO_WOMAN_MOBILE_URL, \{[^}]*role: 'opponent', identity: false/); expect(trainer).not.toMatch(/HERO_ONE|HERO_WOMAN_URL|spawnPlayer|playerLook|resolveIdentity/);
    // the finished body's files are spelled in one place
    expect(ALL.filter((f) => /players\/(hero-one\/hero-one|cast-one\/cast-one)(\.mobile)?\.glb/.test(code(f)))).toEqual(['lib/babylon/core/playerBody.ts']);
  });
  it('every mode’s player goes through the same spawn: no mode names a player’s body', () => {
    for (const f of ALL.filter((x) => /^lib\/(babylon\/modes|babylon\/racing|adventure)\//.test(x))) for (const [, url] of code(f).matchAll(/spawnPlayer\(\s*[\w.]+,\s*([^,]+),/g)) expect(url, f).toMatch(/^(DEFAULT_HERO_URL|DUNK_CONFIG\.heroUrl|CFG\.heroUrl|cfg\.heroUrl)$/);
    const lib = code('lib/babylon/core/CharacterLibrary.ts'); expect(lib.match(/\bbodyFor\(\{/g)).toHaveLength(1); expect(lib).not.toMatch(/\bplanPlayerBody\(|\bheroOneFor\(/);
  });
  it('the early download fetches the file the stage will ask for', () => {
    onlyPhase2();
    for (const id of [GUEST, player({ skinTone: '#3B2219' }), player({ hairStyle: 'Bald' })]) for (const on of [0, 3]) expect(demoStageBodyUrl({ body: id.body }, 'desktop', { place: 'workouts', id, on })).toBe(bodyFor({ id, place: 'workouts', tier: 'desktop', on }).url);
    expect(demoStageBodyUrl({ body: 'kit-female' }, 'desktop', { place: 'workouts', on: 0 })).toBe(KIT_BODY_URL.female);
    // lane/art-on: with the face morphs on, a computer fetches the face copy; a phone only for a look that uses it (CharacterLibrary.loadHero's rule)
    onlyPhase2('ui.closetFaceMorphs'); const plain = player({}), wide = player({ nose: 'Wide' });
    const ask = (id: typeof plain, tier: string) => demoStageBodyUrl({ body: id.body }, tier, { place: 'workouts', id, on: 0 }).split('/').pop();
    expect([ask(plain, 'desktop'), ask(plain, 'mobile'), ask(wide, 'mobile')]).toEqual(['fel-kit-male.face.glb', 'fel-kit-male.mobile.glb', 'fel-kit-male.mobile.face.glb']);
    resetFeelForTests();
  });
  it('a kept profile picture is of the body worn: a new one is taken the day it changes, and none is dropped while it is off', () => {
    expect([bodyMark(0, 1), bodyMark(1, 1)]).toEqual(['', '']);
    expect(new Set([posterHash('s', null, bodyMark(0, 1)), posterHash('s', null, bodyMark(2, 1)), posterHash('s', null, bodyMark(2, 2))]).size).toBe(3);
    expect(code('components/profile-v2/athlete-3d.tsx')).toMatch(/identityHash\(isFinishedBody\(hero\.root\) \? \{ id, body: HERO_ONE_BUILD \} : id\)/);
  });
});
