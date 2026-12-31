// lane/rivals-one (art.storyOne): the story's people as the library itself puts them there. On: the partner and the shadow rival (your own look a second time) in finished
// bodies, drained to grey as before, and you untouched by it; off, or anywhere else: today's.
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest';
const story = vi.hoisted(() => ({ on: 1 }));
vi.mock('../../feel-panel/feel', async (orig) => { const real = await orig<typeof import('../../feel-panel/feel')>(); return { ...real, feel: (id: string, def: number) => (id === 'art.storyOne' ? story.on : real.feel(id, def)) }; });
import { MultiMaterial, NullEngine, Scene, SceneLoader } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { DEFAULT_HERO_URL, MODE_CAST } from './athleteRoster';
import { CharacterLibrary } from './CharacterLibrary';
import { drainLook, isDrained } from './mirrorLook';
import { isHeroOneUrl } from './playerBody';
import { paintOf } from './heroOnePaint';
import { RIVALS_BUILT } from './rivalsOne';

const real = SceneLoader.LoadAssetContainerAsync.bind(SceneLoader);
beforeAll(() => {
  vi.stubGlobal('fetch', vi.fn(async (u: unknown) => (String(u).includes('hero-body') ? { ok: true, status: 200, json: async () => ({ body: 'kit-male' }) } : { ok: false, status: 401, json: async () => ({ error: 'x' }) })));
  vi.spyOn(SceneLoader, 'LoadAssetContainerAsync').mockImplementation(((root: string, file: string, scene: Scene) => real('', `data:model/gltf-binary;base64,${readFileSync(`public${root}${file}`).toString('base64')}`, scene, undefined, '.glb')) as typeof SceneLoader.LoadAssetContainerAsync);
});
const stage = (mode: string, tier: string): Scene => { const s = new Scene(new NullEngine()); s.metadata = { felTier: tier, felModeId: mode }; return s; };
const file = (s: { root: { metadata: { felBodyFile?: string } | null } }): string => s.root.metadata?.felBodyFile ?? 'today';
it.each(['mobile', 'desktop'])('the shadow rival on a %s: your finished body on materials of its own, all of them drained and none of yours', async (tier) => {
  story.on = 1; const sc = stage('adventure', tier), me = await CharacterLibrary.spawn(sc, DEFAULT_HERO_URL, { role: 'player' }), it2 = await CharacterLibrary.spawn(sc, DEFAULT_HERO_URL, { playerLook: true });
  expect(file(me)).toBe('today'); expect(isHeroOneUrl(file(it2))).toBe(true); expect(it2.root.getChildMeshes().map((m) => (m.material ? paintOf(m.material) : null)).filter((p) => p?.kind === 'cloth' && p.parts.includes('tops')).map((p) => [p!.trims[p!.parts.indexOf('tops')].x === p!.mains[p!.parts.indexOf('tops')].x, p!.printRects.every((q) => q.z === 0)]), 'a plain top: letters in its own colour, no number').toContainEqual([true, true]); expect(it2.root.getChildMeshes().filter((m) => /^acc_/.test(m.name))).toEqual([]);
  drainLook(sc, it2.root); const mats = (r: typeof me.root) => r.getChildMeshes().flatMap((m) => (m.material instanceof MultiMaterial ? m.material.subMaterials : [m.material])).filter((m) => !!m);
  expect(mats(it2.root).length).toBeGreaterThan(4); expect(mats(it2.root).filter((m) => !isDrained(m)).map((m) => m!.name)).toEqual([]); expect(mats(me.root).filter((m) => isDrained(m))).toEqual([]); sc.dispose();
}, 90_000);
it('the partner is the same person in a finished body; at 0, and on a court at 1, everybody is as before', async () => {
  const cast = MODE_CAST as Record<string, readonly string[]>; cast.adventure = ['umber']; const ask = async (mode: string, o: object): Promise<string> => { const sc = stage(mode, 'mobile'), s = await CharacterLibrary.spawn(sc, DEFAULT_HERO_URL, o); const f = file(s); sc.dispose(); return f; };
  story.on = 1; expect(await ask('adventure', { role: 'opponent', tint: '#fde68a' })).toBe('/models/rivals-one/umber/umber.mobile.glb'); expect(await ask('onevone', { role: 'opponent', tint: '#ff2d78' })).toBe('today'); expect(await ask('onevone', { playerLook: true })).toBe('today');
  story.on = 0; expect(await ask('adventure', { role: 'opponent', tint: '#fde68a' })).toBe('today'); expect(await ask('adventure', { playerLook: true })).toBe('today'); delete cast.adventure;
}, 90_000);
it.each([...RIVALS_BUILT])('%s in the story on a phone: no heavier than a phone body may be, and the shirt in its story colour', async (who) => {
  (MODE_CAST as Record<string, readonly string[]>).adventure = [who]; story.on = 1; const sc = stage('adventure', 'mobile'), s = await CharacterLibrary.spawn(sc, DEFAULT_HERO_URL, { role: 'opponent', tint: '#fde68a' }), seen = s.root.getChildMeshes().filter((m) => m.isEnabled() && m.isVisible && m.getTotalVertices());
  expect(file(s)).toContain(`/${who}/`); const n = seen.reduce((a, m) => a + m.getTotalIndices() / 3, 0); if (process.env.COUNT) console.log('COUNT', who, n, seen.map((m) => `${m.name}:${m.getTotalIndices() / 3}`).join(' ')); expect(n).toBeLessThan(29_062);
  expect(seen.map((m) => (m.material ? paintOf(m.material) : null)).filter((p) => p?.kind === 'cloth').flatMap((p) => p!.mains.map((q) => q.w))).not.toContain(3); sc.dispose();
}, 90_000);
