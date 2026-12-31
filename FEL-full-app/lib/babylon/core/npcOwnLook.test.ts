// lane/rivals-own-look (owner 2026-12-31: the Dunk Contest's five "wear your own saved skin, hair and eyes instead of theirs. Should they get their
// own looks back?" "Yes, pictures first"): an NPC never takes the player's identity, whichever way it is asked for, and the player still does.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NullEngine, Scene, SceneLoader, type AbstractMesh, type PBRMaterial } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { CharacterLibrary, type SpawnedCharacter, type SpawnOpts } from './CharacterLibrary';
import { CharacterPipeline } from './characterPipeline';
import { DEFAULT_HERO_URL, MODE_CAST, normalizeHeroUrl, rosterBodyUrl } from './athleteRoster';
import { DUNK_RIVALS } from './DunkRivals';
import { DUNK_CONFIG } from '../modes/modeConfigs';
import { invalidateIdentity } from './playerIdentity';

const real = SceneLoader.LoadAssetContainerAsync.bind(SceneLoader);
const LOOK = { skins: [], look: { face: { skinTone: '#C68642', faceShape: 'Oval', hairStyle: 'Fade', hairColor: '#0B0B0B', eyeShape: 'Almond', eyeColor: '#3B2A1A', brows: 'Natural', mouth: 'Neutral', nose: 'Straight' },
  equipped: { headwear: null, tops: 'top_lab', shorts: 'shorts_court', shoes: 'shoes_flight', accessory: null }, jersey: { number: 0, name: '' }, skinCardId: null } };
let guest = false;
beforeAll(() => {
  const says = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 401, json: async () => body });
  vi.stubGlobal('fetch', vi.fn(async (u: string) => (/\/closet/.test(u) ? says(guest ? null : LOOK, !guest) : /\/hero-body/.test(u) ? says({ body: 'kit-female', guest, frame: null, palette: null, scanOwned: false }) : says(null, false))));
  vi.spyOn(SceneLoader, 'LoadAssetContainerAsync').mockImplementation(((root: string, file: string, scene: Scene) => real('', `data:model/gltf-binary;base64,${readFileSync(`public${root}${file}`.split('?')[0]).toString('base64')}`, scene)) as never);
  for (const k of ['info', 'warn', 'log'] as const) vi.spyOn(console, k).mockImplementation(() => undefined);
});
beforeEach(() => { guest = false; invalidateIdentity(); });

const opts: SpawnOpts = { startClip: 'idle_stand' };
/** What is drawn on a body, part by part: the part, its material, its colour, its picture. */
async function worn(modeId: string, spawn: (scene: Scene) => Promise<SpawnedCharacter>): Promise<Record<'skin' | 'eyes' | 'hair' | 'clothes', string[]> & { scale: number[] }> {
  const scene = new Scene(new NullEngine()); scene.metadata = { felTier: 'mobile', felModeId: modeId };
  const s = await spawn(scene), bare = (t: string) => t.replace(/_c\d+/g, ''), out = { skin: [], eyes: [], hair: [], clothes: [], scale: s.root.scaling.asArray() } as Awaited<ReturnType<typeof worn>>;
  for (const m of s.root.getChildMeshes().filter((x: AbstractMesh) => x.isVisible && x.isEnabled() && x.getTotalVertices() > 0)) {
    const part = /^Body/.test(m.name) ? 'skin' : /^eyes/.test(m.name) ? 'eyes' : /^Hair/.test(m.name) ? 'hair' : /^Kit/.test(m.name) ? 'clothes' : null, mt = m.material as PBRMaterial;
    if (part) out[part].push(bare(`${m.name} ${mt.name} ${mt.albedoColor?.toHexString()} ${mt.albedoTexture?.name}`));
  }
  scene.dispose(); return out;
}
const PLAYERS_OWN = /_fel_eyes|HairBuilt|skin_skin|\/skins\//;

// (grit's file has no hair: he is bald in 1v1 too)
describe('an NPC wears its own look', () => {
  it.each(DUNK_RIVALS.map((r) => [r.name, r.body] as const))('%s (%s): own skin, hair, eyes and clothes beside a player with a saved look and beside a guest, the person 1v1 puts on the court', async (_n, key) => {
    const his = () => worn('dunk', (s) => CharacterPipeline.spawnNpc(s, rosterBodyUrl(key)!, opts));
    const saved = await his(); guest = true; invalidateIdentity(); const visitor = await his();
    expect(JSON.stringify(saved)).not.toMatch(PLAYERS_OWN); expect(saved.hair).toHaveLength(key === 'grit' ? 0 : 1); expect(visitor).toEqual(saved);
    (MODE_CAST as Record<string, readonly string[]>).onevone = [key];
    const court = await worn('onevone', (s) => CharacterPipeline.spawnNpc(s, DEFAULT_HERO_URL, { ...opts, tint: '#ff2d78' }));
    expect({ skin: saved.skin, eyes: saved.eyes, hair: saved.hair, scale: saved.scale }).toEqual({ skin: court.skin, eyes: court.eyes, hair: court.hair, scale: court.scale });
  }, 60_000);

  it('the player still wears their own', async () => {
    const me = await worn('dunk', (s) => CharacterPipeline.spawnPlayer(s, DEFAULT_HERO_URL, opts));
    expect(me.skin.join()).toMatch(/skin_skin|\/skins\//); expect(me.eyes.join()).toMatch(/_fel_eyes/); expect(me.hair.join()).toMatch(/HairBuilt/); expect(me.clothes.join()).toMatch(/top_lab_wear/);
  }, 60_000);

  it('nobody else changes: every other caller asks for the hero slot, and what comes is what the library gave before', async () => {
    expect(normalizeHeroUrl(DUNK_CONFIG.heroUrl)).toBe(DEFAULT_HERO_URL);
    // the second argument of every spawnNpc in the app; the rule for a new one is the same: the hero slot, or a body of its own that keeps its own look
    const asks: string[] = [], walk = (d: string): void => { for (const e of readdirSync(d, { withFileTypes: true })) { const f = join(d, e.name); if (e.isDirectory()) walk(f); else if (/\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) && e.name !== 'characterPipeline.ts') for (const m of readFileSync(f, 'utf8').matchAll(/CharacterPipeline\.spawnNpc\([\w.]+, ([^{]+?), \{/g)) asks.push(m[1]); } };
    for (const d of ['lib', 'components', 'app']) walk(d);
    expect(asks.length).toBeGreaterThan(15);
    expect([...new Set(asks)].filter((a) => !/^(\w+\.)?(heroUrl|DEFAULT_HERO_URL)$/.test(a))).toEqual(['rosterBodyUrl(who.body) ?? CFG.heroUrl']);   // the Dunk Contest
    const o = { ...opts, tint: '#22d3ee' }; (MODE_CAST as Record<string, readonly string[]>).threevthree = ['jinx'];   // (a mode deals the next person each time)
    expect(await worn('threevthree', (s) => CharacterPipeline.spawnNpc(s, DEFAULT_HERO_URL, o))).toEqual(await worn('threevthree', (s) => CharacterLibrary.spawn(s, DEFAULT_HERO_URL, o)));
  }, 60_000);
});
