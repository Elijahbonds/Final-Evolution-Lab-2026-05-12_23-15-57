// lane/owner-one: the owner's own finished body (art.ownerOne). It is one person's likeness, so what is held here first is who can never get it.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ on: 0, body: 'scan' as 'scan' | 'kit-male' | 'kit-female', broken: false }));
vi.mock('../../feel-panel/feel', async (orig) => { const real = await orig<typeof import('../../feel-panel/feel')>(); return { ...real, feel: (id: string, def: number) => (id === 'art.ownerOne' ? h.on : real.feel(id, def)) }; });
vi.mock('./playerIdentity', async (orig) => { const real = await orig<typeof import('./playerIdentity')>(); return { ...real, resolveIdentity: vi.fn(async () => ({ ...real.identityFrom(null, { body: h.body, guest: false } as never, null), body: h.body, custom: false })) }; });

import { NullEngine, Scene, SceneLoader } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { DEFAULT_HERO_URL } from './athleteRoster';
import { CharacterLibrary } from './CharacterLibrary';
import { NO_DEMO_MODEL_FLAGS } from './demoModels';
import { COACH_BODY_URL, KIT_BODY_URL, SCAN_BODY_URL } from './heroBody';
import { isOwnerOneUrl, OWNER_ONE, OWNER_ONE_HEIGHT, OWNER_ONE_MOBILE_URL, OWNER_ONE_URL, ownerOneScales, ownerOneUrl } from './ownerOne';
import { bodyFor, HERO_PLACES } from './playerBody';
import { identityFrom } from './playerIdentity';
import { STANDARD_FRAME_MODES } from './playFrame';
import { bodyMark } from '../../profile-v2/athletePoster';

const PLACES = [...Object.keys(HERO_PLACES), 'library', 'a_new_mode', null], TIERS = ['mobile', 'desktop', 'high'];
const who = (body: string) => identityFrom(null, { body, guest: false } as never, null);
const NOT_HIM = [null, identityFrom(null, { body: 'kit-male', guest: true } as never, null), who('kit-male'), who('kit-female')];
const FILES = [OWNER_ONE_URL, OWNER_ONE_MOBILE_URL];

describe('who gets the owner’s body', () => {
  it('ships off: his account wears the scan in every place, and no picture is taken again', () => {
    expect(OWNER_ONE).toBe(0); expect(bodyMark()).toBe('');
    for (const place of PLACES) for (const tier of TIERS) expect(bodyFor({ id: who('scan'), place, tier })).toEqual({ url: SCAN_BODY_URL, fallback: null, finished: false, wear: null, why: [] });
  });
  it('nobody else, at any value, in any place, on any device, whatever else is on', () => {
    for (const id of NOT_HIM) for (const place of PLACES) for (const tier of TIERS) for (const own of [0, 1, 2, 99]) for (const on of [0, 1, 3]) for (const live of [false, true]) {
      const a = bodyFor({ id, place, tier, own, on, live, paint: true }); expect([isOwnerOneUrl(a.url), isOwnerOneUrl(a.fallback)], `${String(place)} ${own}`).toEqual([false, false]);
    }
    for (const kind of ['kit-male', 'kit-female', 'male', 'female', 'Scan', '', null, undefined]) for (const tier of TIERS) expect(ownerOneUrl(kind, tier, 99), String(kind)).toBeNull();
    for (const kind of ['kit-male', 'kit-female'] as const) expect(isOwnerOneUrl(bodyFor({ id: null, kind, place: 'onevone', tier: 'desktop', own: 1 }).url)).toBe(false);
    // a guest on the /try dunk is a guest, whatever the page says about the body
    expect(isOwnerOneUrl(bodyFor({ id: who('scan'), place: 'dunk', tier: 'desktop', own: 1, context: 'tryDunkGuest' }).url)).toBe(false);
  });
  it('on, his account wears it wherever the scan stands, with the scan behind it; the Physics Arena and the Muscles tab keep the scan', () => {
    for (const place of PLACES) for (const tier of TIERS) for (const on of [0, 1, 3]) {
      const a = bodyFor({ id: who('scan'), place, tier, own: 1, on });
      if (String(place).startsWith('physics_arena')) expect(a.url, String(place)).toBe(SCAN_BODY_URL);
      else expect(a, String(place)).toEqual({ url: tier === 'mobile' ? OWNER_ONE_MOBILE_URL : OWNER_ONE_URL, fallback: SCAN_BODY_URL, finished: true, wear: 'own', why: [] });
    }
    expect(bodyFor({ id: who('scan'), place: 'workouts', tier: 'desktop', own: 1, today: true }).url).toBe(SCAN_BODY_URL);
    expect(bodyFor({ id: who('scan'), place: 'onevone', tier: 'desktop', own: 1, flags: { ...NO_DEMO_MODEL_FLAGS, coachBody: true } }).fallback).toBe(COACH_BODY_URL);   // whatever he wore before is what he falls back to
  });
  it('its files are named in one place only: no roster, preset, builder face, crowd or mode can ask for them', () => {
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' ? [] : e.isDirectory() ? walk(join(d, e.name)) : /\.(tsx?|mts|mjs|json)$/.test(e.name) && !/\.test\./.test(e.name) ? [join(d, e.name)] : []));
    const all = ['app', 'components', 'lib'].flatMap(walk); expect(all.length).toBeGreaterThan(500);
    const named = (re: RegExp): string[] => all.filter((f) => re.test(readFileSync(f, 'utf8'))).sort();
    expect(named(/owner-one[\w.-]*\.glb/)).toEqual(['lib/babylon/core/ownerOne.ts']);
    expect(named(/\bOWNER_ONE(_MOBILE)?_URL\b/)).toEqual(['lib/babylon/core/ownerOne.ts']);
    expect(named(/\bownerOneUrl\b/)).toEqual(['lib/babylon/core/ownerOne.ts', 'lib/babylon/core/playerBody.ts']);
    expect(named(/players\/owner-one/)).toEqual(['lib/babylon/core/ownerOne.ts', 'lib/credits/credits.ts']);
  });
});

describe('his height', () => {
  it('a basketball court and a ranked session draw him at exactly 1.0, as everyone; other places at the scan’s height, inside every player’s range', () => {
    for (const modeId of Object.keys(STANDARD_FRAME_MODES)) expect(ownerOneScales(null, { modeId })).toEqual({ heightScale: 1, buildScale: 1, reachScale: 1 });
    expect(ownerOneScales({ heightScale: 1.04 }, { modeId: 'city', ranked: true }).heightScale).toBe(1);
    expect(ownerOneScales(null, { modeId: 'city' })).toEqual({ heightScale: OWNER_ONE_HEIGHT, buildScale: 1, reachScale: 1 });
    expect([ownerOneScales({ heightScale: 1.04 }, {}).heightScale, ownerOneScales({ heightScale: 0.96 }, {}).heightScale]).toEqual([1.04, 0.96 * OWNER_ONE_HEIGHT]);
  });
});

interface Doc { nodes: { name: string; translation?: number[]; rotation?: number[]; children?: number[] }[]; skins: { joints: number[] }[]; meshes: { name: string; primitives: { indices: number }[] }[]; accessors: { count: number }[] }
const docOf = (u: string): Doc => { const b = readFileSync('public' + u); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as Doc; };
describe('his files', () => {
  it.each(FILES)('%s: the scan’s own 22 joints, in the scan’s own resting places, so every move he has he keeps', (u) => {
    const at = (d: Doc) => { const up = new Map<number, number>(); d.nodes.forEach((n, i) => n.children?.forEach((c) => up.set(c, i))); return new Map(d.skins[0].joints.map((j) => [d.nodes[j].name, { t: d.nodes[j].translation ?? [0, 0, 0], q: d.nodes[j].rotation ?? [0, 0, 0, 1], up: d.nodes[up.get(j) ?? -1]?.name ?? '' }])); };
    const mine = at(docOf(u)), scan = at(docOf(SCAN_BODY_URL)); expect(mine.size).toBe(22); expect([...mine.keys()].sort()).toEqual([...scan.keys()].sort());
    for (const [n, j] of scan) { const m = mine.get(n)!; j.t.forEach((v, i) => expect(Math.abs(v - m.t[i]), `${n} place`).toBeLessThan(0.0015)); expect(Math.abs(j.q.reduce((a, v, i) => a + v * m.q[i], 0)), `${n} turn`).toBeGreaterThan(0.99999); if (n !== 'Hips') expect(m.up, n).toBe(j.up); }
  });
  it('are inside the finished players’ limits, on a computer and on a phone, with the credit beside them', () => {
    const tris = (u: string) => { const d = docOf(u); return d.meshes.flatMap((m) => m.primitives).reduce((a, p) => a + d.accessors[p.indices].count / 3, 0); };
    expect(tris(OWNER_ONE_URL)).toBeLessThanOrEqual(80_000); expect(tris(OWNER_ONE_MOBILE_URL)).toBeLessThanOrEqual(29_062); expect(statSync('public' + OWNER_ONE_MOBILE_URL).size).toBeLessThanOrEqual(2_236_296);
    expect(existsSync('public/models/players/owner-one/CREDITS.md')).toBe(true);
  });
});

describe('the spawn', () => {
  const realLoad = SceneLoader.LoadAssetContainerAsync.bind(SceneLoader), asked: string[] = []; let kit = '';
  beforeAll(() => {
    kit = `data:model/gltf-binary;base64,${readFileSync(`public${KIT_BODY_URL.male}`).toString('base64')}`;
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => null })));
    vi.spyOn(SceneLoader, 'LoadAssetContainerAsync').mockImplementation(((root: string, file: string, scene: Scene) => { asked.push(`${root}${file}`); return h.broken && isOwnerOneUrl(`${root}${file}`) ? Promise.reject(new Error('404')) : realLoad('', kit, scene, undefined, '.glb'); }) as never);
  });
  afterEach(() => { h.on = 0; h.body = 'scan'; h.broken = false; asked.length = 0; });
  const spawn = async (mode: string, o: object = {}): Promise<{ glb: string[]; scale: number }> => {
    const scene = new Scene(new NullEngine()); scene.metadata = { felTier: 'desktop', felModeId: mode }; const quiet = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const s = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { role: 'player', ...o }); const out = { glb: asked.filter((u) => u.endsWith('.glb')), scale: s.root.scaling.y }; quiet.mockRestore(); scene.dispose(); return out;
  };
  it('off, his file is never asked for; on, it is, and only for him; an opponent never', async () => {
    expect((await spawn('onevone')).glb).toEqual([SCAN_BODY_URL]); asked.length = 0; h.on = 1;
    expect((await spawn('onevone')).glb).toEqual([OWNER_ONE_URL]); asked.length = 0;
    expect((await spawn('onevone', { role: 'opponent' })).glb.some(isOwnerOneUrl)).toBe(false); asked.length = 0;
    expect((await spawn('onevone', { role: 'opponent', playerLook: true })).glb.some(isOwnerOneUrl)).toBe(false);
    for (const b of ['kit-male', 'kit-female'] as const) { asked.length = 0; h.body = b; expect((await spawn('onevone')).glb.some(isOwnerOneUrl), b).toBe(false); }
  }, 60_000);
  it('his file missing: the scan plays', async () => { h.on = 1; h.broken = true; expect((await spawn('onevone')).glb).toEqual([OWNER_ONE_URL, SCAN_BODY_URL]); }, 60_000);
  it('he stands at 1.0 in 1v1 and at the scan’s height in the city', async () => { h.on = 1; expect((await spawn('onevone')).scale).toBeCloseTo(1, 6); expect((await spawn('city')).scale).toBeCloseTo(OWNER_ONE_HEIGHT, 6); }, 60_000);
});
