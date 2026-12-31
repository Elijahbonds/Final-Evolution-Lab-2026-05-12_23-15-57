// lane/cast-24: the opponents' finished bodies. Off is off; on, only a person who has a finished body changes, and only his file does.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { ATHLETE_ROSTER } from './athleteRoster';
import { colourChosen, accentChosen } from './heroOneWho';
import { HAIR_STYLE_NODE } from './hairStyles';
import { linearOf } from './heroOnePaint';
import { OPPONENT_STYLES } from '../creator/hair/fineStyles';
import { LOCKED_MODES as NO_FINISHED_BODY } from './playerBody';
import { LOCKED_DUNK_MODES } from './cleanRiggingSwitch';
import { LOCKED_MODES } from '../scene/lookPolicy';
import { RIVAL_CAN, RIVAL_LOOKS, RIVAL_PLANS, RIVALS_BUILT, RIVALS_ONE, RIVALS_ONE_MODES, HALF_TONE, rivalIdentity, STORY_BAND, rivalOneKey, rivalOneUrl, rivalTone, RIVAL_TONE, shadeLook, STORY_ONE, STORY_ONE_MODES} from './rivalsOne';
import { identityFrom } from './playerIdentity';
import { screen, skinDeep } from '../../closet/skinColour';

const built = Object.keys(RIVAL_LOOKS), DIR = 'public/models/rivals-one';
interface Doc { nodes: { name?: string; mesh?: number; extras?: Record<string, unknown> }[]; meshes: { name: string; extras?: { targetNames?: string[] }; primitives: { indices: number }[] }[]; skins: { joints: number[] }[]; accessors: { count: number }[]; materials: { name: string; extras?: { felDress?: { print?: Record<string, unknown> } } }[] }
const docOf = (f: string): Doc => { const b = readFileSync(f); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as Doc; };
const tris = (g: Doc): number => g.meshes.reduce((s, m) => s + m.primitives.reduce((a, p) => a + g.accessors[p.indices].count / 3, 0), 0);

describe('art.rivalsOne', () => {
  it('no finished body goes where the owner locked a mode: the one list of locked modes and the two dunk contests', () => {
    expect([...NO_FINISHED_BODY].sort()).toEqual([...LOCKED_DUNK_MODES, ...LOCKED_MODES].sort());
  });
  it('ships 0, and at 0 names no file for anyone anywhere', () => {
    expect(RIVALS_ONE).toBe(0);
    for (const a of ATHLETE_ROSTER) for (const m of [...RIVALS_ONE_MODES, 'karate', null]) for (const t of ['mobile', 'desktop']) expect(rivalOneUrl(a.url, m, t, RIVALS_ONE)).toBeNull();
  });
  it('on, it changes only built people, only in basketball, with the phone file on a phone', () => {
    for (const a of ATHLETE_ROSTER) { const has = built.includes(a.key);
      expect(rivalOneUrl(a.url, 'onevone', 'desktop', 1)).toBe(has ? `/models/rivals-one/${a.key}/${a.key}.glb` : null); expect(rivalOneUrl(a.url, 'threevthree', 'mobile', 1)).toBe(has ? `/models/rivals-one/${a.key}/${a.key}.mobile.glb` : null);
      for (const m of ['dunk', 'dunkduel', 'karate', 'soccer', 'brainbrawl', '', null, undefined]) expect(rivalOneUrl(a.url, m, 'desktop', 1)).toBeNull(); }
    for (const u of ['/models/fel-hero.glb', '/models/players/hero-one/hero-one.glb', '/models/rivals/nobody.glb', '', null]) expect(rivalOneUrl(u, 'onevone', 'desktop', 1)).toBeNull();
    expect(rivalOneKey('/models/players/cast-one/cast-one.glb')).toBeNull(); expect(rivalOneKey(null)).toBeNull();
  });
  it('the story has a switch of its own, at 0: each switch moves its own places and no other', () => {
    expect(STORY_ONE).toBe(0); const story = STORY_ONE_MODES, courts = RIVALS_ONE_MODES;
    for (const m of [...story, ...courts, 'dunk', 'dunkduel', 'karate', 'coast', null]) for (const t of ['mobile', 'desktop']) {
      const at = (on: number, s: number): boolean => rivalOneUrl('/models/rivals/tusk.glb', m, t, on, s) !== null;
      expect(at(0, 0)).toBe(false); expect(at(0, 1), `${m}`).toBe(story.includes(m as string)); expect(at(1, 0), `${m}`).toBe(courts.includes(m as string)); }
    expect(readFileSync('lib/babylon/core/CharacterLibrary.ts', 'utf8')).toContain('readRivalsOne(), readStoryOne()) : null;');
  });
  it('the library asks only for an opponent it picked from the roster, and goes back to today\'s file when the new one fails', () => {
    const lib = readFileSync('lib/babylon/core/CharacterLibrary.ts', 'utf8');
    expect(lib).toContain('const rivalOne = rosterUrl && !rivalRefused.get(scene)?.has(rosterUrl) ? rivalOneUrl('); expect(lib).toContain('} else if (rosterUrl) {'); expect(lib).toContain('|| rival !== null;');
  });
  it('everyone keeps the pieces they are known by: the same ones, colour and arm as today\'s file carries', () => {
    for (const a of ATHLETE_ROSTER) { const today = (docOf(`public${a.url}`).nodes.map((n) => n.extras?.look).find(Boolean)); expect(RIVAL_PLANS[a.key].wears, a.key).toEqual(today); }
    for (const k of built) { const id = rivalIdentity(k)!; expect(id.accessories).toEqual(RIVAL_PLANS[k].wears.items); expect(id.signature.accent).toBe(RIVAL_PLANS[k].wears.accent); }
  });
  it('the band and the wristbands take the colour the match gives that person, as on the body of today', () => {
    expect(rivalIdentity('kite')!.signature.accent).toBe(RIVAL_PLANS.kite.wears.accent); expect(rivalIdentity('kite', '#FF8800')!.signature).toEqual({ ...RIVAL_PLANS.kite.wears, accent: '#FF8800' });
    expect(readFileSync('lib/babylon/core/CharacterLibrary.ts', 'utf8')).toContain('fitForName(String(opts.name ?? opts.tint)).accent : null, storyOneHere(');
  });
  it('a cut of their own is one the hair library builds and nobody can pick', () => {
    const cuts = Object.values(RIVAL_PLANS).flatMap((p) => p.cut ? [[p.cut, p.hair]] : []); expect(cuts.length).toBe(9); for (const [c, h] of cuts) expect(OPPONENT_STYLES[c].like).toBe(h);
  });
  it('the skin is halfway between the roster’s tone and today’s look (the owner), the roster’s at 0, and never deeper than a body may wear', () => {
    expect(RIVAL_TONE).toBe(0.5); const l = (h: string): number => { const [r, g, b] = linearOf(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const deepest = '#' + skinDeep(linearOf('#3B2219') as [number, number, number]).map((v) => Math.round(255 * screen(v)).toString(16).padStart(2, '0')).join('');
    for (const k of Object.keys(RIVAL_PLANS)) { expect(rivalTone(k, 0), k).toBe(RIVAL_PLANS[k].skin); expect(l(rivalTone(k, 0.5)), k).toBeLessThanOrEqual(l(RIVAL_PLANS[k].skin) + 1e-6); expect(l(rivalTone(k, 0.5)), `${k}: lighter than the deepest swatch as a player wears it`).toBeGreaterThan(l(deepest)); }
    for (const k of RIVALS_BUILT) { expect(HALF_TONE[k], `${k}: measured`).toBeTruthy(); expect(rivalIdentity(k)!.face.skinTone, k).toBe(rivalTone(k, 0.5)); expect(rivalTone(k, 0.5), k).not.toBe(RIVAL_PLANS[k].skin); }
  });
  it('the story people are made in what they wear today, as partner and as opponent: gray shorts, yellow letters, and Nyx’s cream sleeve in any match', () => {
    for (const k of ['umber', 'bolt', 'echo', 'nyx']) { const kit = JSON.parse(readFileSync(`scripts/avatar/hero-one/specs/rivals/${k}.json`, 'utf8')).kit; expect([kit.shorts, kit.trim], k).toEqual(['#625f5c', '#e8c547']); }
    // in the story every band is today's cream and the shirt is the file's own; on a court the match's accent, and the shirt in the court's own colour where one colour cannot do both
    for (const k of ['umber', 'bolt', 'echo', 'nyx']) { const court = rivalIdentity(k, '#FF8800')!, story = rivalIdentity(k, '#FF8800', true)!; expect([court.signature.accent, story.signature.accent], k).toEqual(['#FF8800', STORY_BAND]); expect([court.shirt, story.shirt], k).toEqual([RIVAL_PLANS[k].court, undefined]); expect(court.palette.shoes).toBe(story.palette.shoes); }
    expect(Object.keys(RIVAL_PLANS).filter((k) => RIVAL_PLANS[k].court)).toEqual(['echo', 'umber']); expect(Object.keys(RIVAL_PLANS).filter((k) => RIVAL_PLANS[k].shoes)).toEqual(['bolt', 'echo', 'nyx', 'umber']);
    expect(rivalIdentity('nyx', '#FF8800')!.signature.sleeve).toBe('#EBD29A'); expect(rivalIdentity('blaze', '#FF8800')!.signature.sleeve).toBeUndefined();
  });
  it('the shadow wears a plain light top where the player owns no shirt but the first ones; a bought or a numbered one stays', () => {
    const plain = identityFrom({ look: { face: {} } }, { body: 'kit-male' } as never, null), own = { ...plain, palette: { ...plain.palette, jersey: '#C9A7E8' }, wardrobe: { ...plain.wardrobe, tops: 'top_lab' }, jersey: { number: 0, name: '' } } as typeof plain;
    for (const id of [plain, own]) { const s = shadeLook(id); expect([s.plain, s.jersey, s.palette.jersey, s.palette.shorts]).toEqual([true, null, '#DADADA', '#DADADA']); expect(s.face).toBe(id.face); }
    for (const id of [{ ...plain, jersey: { number: 7, name: '' } }, { ...plain, wardrobe: { ...plain.wardrobe, tops: 'something bought' } }] as (typeof plain)[]) expect(shadeLook(id)).toBe(id);
  });
  it('everyone wears the very tone worked out for him, with nothing done to it after: none on the roster is deep enough to need the lift the four deepest swatches get, so eyes and brows read', () => {
    expect(readFileSync('lib/babylon/core/heroOneDress.ts', 'utf8')).toContain("p.tone = 'signature' in id ? tone : ");
    for (const k of Object.keys(RIVAL_PLANS)) { const [r, g, b] = linearOf(RIVAL_PLANS[k].skin); expect(0.2126 * r + 0.7152 * g + 0.0722 * b, k).toBeGreaterThan(0.06); }
  });
  it('a finished folder and a look always come together, and every look is somebody on the roster', () => {
    for (const k of Object.keys(RIVAL_PLANS)) expect(ATHLETE_ROSTER.some((a) => a.key === k), k).toBe(true); for (const k of RIVALS_BUILT) expect(RIVAL_PLANS[k], k).toBeTruthy();
    const dirs = existsSync(DIR) ? readdirSync(DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort() : [];
    expect([...built].sort()).toEqual(dirs);
  });
});

describe.each(built)('%s', (k) => {
  const l = RIVAL_LOOKS[k], desk = docOf(`${DIR}/${k}/${k}.glb`), phone = docOf(`${DIR}/${k}/${k}.mobile.glb`);
  it('wears a hair style the game can build, and nothing else about the look is chosen, so the kit stays as made', () => {
    const id = rivalIdentity(k)!; expect(id.face.hairStyle).toBe(l.hair); expect(Object.keys(HAIR_STYLE_NODE)).toContain(l.hair); expect(RIVAL_CAN.ownHair).not.toBe(l.hair); expect(id.creator?.hair?.beard).toBe(l.beard);
    for (const s of ['tops', 'shorts', 'shoes'] as const) expect(colourChosen(id, s), s).toBe(s === 'shoes' && !!RIVAL_PLANS[k].shoes); expect(accentChosen(id)).toBe(false); expect(id.jersey).toBeNull();
  });
  it('has the 22 joints, is inside the triangle and size limits, and carries nothing only the builder uses', () => {
    for (const g of [desk, phone]) { expect(g.skins[0].joints).toHaveLength(22); expect(g.meshes.flatMap((m) => m.extras?.targetNames ?? [])).not.toContain('faceRound'); expect(g.meshes.flatMap((m) => m.extras?.targetNames ?? [])).toContain('eyeBlinkLeft'); expect(g.nodes.some((n) => n.name === 'Body_under')).toBe(false); }
    // (an empty print note threw at the spawn in a browser only, where a number is drawn: everyone fell back to today's body)
    for (const g of [desk, phone]) for (const m of g.materials) { const p = m.extras?.felDress?.print; expect(p === undefined || ['front', 'back', 'name'].every((n) => p[n]), m.name).toBe(true); }
    // (without it a cut has no hairline and a beard no bed: skin showed between Tusk's hair cards, 2026-12-29)
    const face = (g: Doc): unknown => g.materials.map((m) => (m.extras?.felDress as { face?: unknown } | undefined)?.face).find(Boolean); expect(face(desk)).toEqual({ rect: null }); expect(face(phone)).toEqual({ rect: [0, 0, 0.5, 0.7344] });
    expect(tris(desk)).toBeLessThanOrEqual(80000); expect(tris(phone)).toBeLessThanOrEqual(29062); expect(readFileSync(`${DIR}/${k}/${k}.mobile.glb`).length).toBeLessThanOrEqual(2236296);
  });
});
