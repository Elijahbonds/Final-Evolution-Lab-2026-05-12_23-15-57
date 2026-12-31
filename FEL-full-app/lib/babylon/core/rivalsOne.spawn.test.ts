// lane/rivals-one: the library itself puts each finished opponent on the court, dressed, on a phone and on a computer (a picture round once
// showed today's people in both rows, because every new one was turned away at the spawn).
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest';
vi.mock('../../feel-panel/feel', async (orig) => { const real = await orig<typeof import('../../feel-panel/feel')>(); return { ...real, feel: (id: string, def: number) => (id === 'art.rivalsOne' ? 1 : real.feel(id, def)) }; });
import { NullEngine, PBRMaterial, Scene, SceneLoader } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { DEFAULT_HERO_URL, MODE_CAST } from './athleteRoster';
import { CharacterLibrary } from './CharacterLibrary';
import { hairMeshesOf } from '../creator/hair/renderHair';
import { paintOf } from './heroOnePaint';
import { LOCKED_MODES } from './playerBody';
import { SLOT_KEYS, tintGarmentSlot } from './playerIdentity';
import { RIVAL_LOOKS, RIVALS_BUILT, rivalOneUrl } from './rivalsOne';

const real = SceneLoader.LoadAssetContainerAsync.bind(SceneLoader), asked: string[] = [];
beforeAll(() => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => null })));
  vi.spyOn(SceneLoader, 'LoadAssetContainerAsync').mockImplementation(((root: string, file: string, scene: Scene) => { asked.push(`${root}${file}`); return real('', `data:model/gltf-binary;base64,${readFileSync(`public${root}${file}`).toString('base64')}`, scene, undefined, '.glb'); }) as never);
});
it.each(RIVALS_BUILT.flatMap((k) => ['desktop', 'mobile'].map((t) => [k, t] as const)))('%s on a %s', async (k, tier) => {
  (MODE_CAST as Record<string, readonly string[]>).onevone = [k]; asked.length = 0; const said: string[] = [], warn = vi.spyOn(console, 'warn').mockImplementation((...a) => { said.push(a.join(' ')); });
  const scene = new Scene(new NullEngine()); scene.metadata = { felTier: tier, felModeId: 'onevone' };
  const s = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { role: 'opponent', tint: '#ff2d78' }); warn.mockRestore();
  expect(said.filter((l) => /FEL-HERO|FEL-CHAR/.test(l))).toEqual([]);
  expect(asked.filter((u) => /\/models\/rivals/.test(u))).toEqual([rivalOneUrl(`/models/rivals/${k}.glb`, 'onevone', tier, 1)]);
  expect(s.root.metadata.felBodyFile).toBe(asked.find((u) => u.includes('/rivals-one/')));
  expect(hairMeshesOf(s.root).length, RIVAL_LOOKS[k].hair).toBeGreaterThan(RIVAL_LOOKS[k].hair === 'Bald' ? -1 : 0);
  const pieces = s.root.getChildMeshes().filter((m) => /^Acc_/.test(m.name)).map((m) => m.name.replace(/_\d+$/, '')).sort(), items = RIVAL_LOOKS[k].wears.items;
  expect(pieces).toEqual([...(items.includes('chain') ? ['Acc_chain'] : []), ...(items.some((i) => i !== 'chain') ? ['Acc_cloth'] : [])]);
  // his shirt, and only it, is plain on its inside (the number on his back showed through the armhole)
  const cloths = [...new Set(s.meshes.map((m) => m.material))].filter((m): m is PBRMaterial => m instanceof PBRMaterial && /^(jersey|shorts|shoes)/.test(m.name)).map((m) => paintOf(m)!); expect(cloths.flatMap((p) => p.parts.filter((_, i) => p.panels[i].w > 1.5))).toEqual(['tops']);
  // the match gives him the other side's colour, as it does today's: on his shirt alone. (Laid over the whole material it turned a phone's shoes and shorts pink,
  // and the colour dealt to every bystander's shoes turned the white pair grey on a computer: both seen in the 1v1, 2026-12-29)
  tintGarmentSlot(s, SLOT_KEYS.jersey, '#ff2d78'); const worn = [...new Set(s.meshes.map((m) => m.material))].filter((m): m is PBRMaterial => m instanceof PBRMaterial && /^(jersey|shorts|shoes)/.test(m.name)); expect(worn.length).toBe(tier === 'mobile' ? 1 : 3);
  const dyed = worn.flatMap((m) => { expect(m.albedoColor.toHexString(), m.name).toBe('#FFFFFF'); const p = paintOf(m)!; expect(p.parts.length, m.name).toBeGreaterThan(0); return p.parts.filter((_, i) => p.dyes[i].w > 0); }); expect(dyed).toEqual(['tops']); scene.dispose();
}, 60_000);
it.each([...LOCKED_MODES])('%s keeps today\'s people at 1 (it is locked)', async (mode) => {
  (MODE_CAST as Record<string, readonly string[]>)[mode] = ['tusk']; asked.length = 0; const quiet = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const scene = new Scene(new NullEngine()); scene.metadata = { felTier: 'mobile', felModeId: mode };
  const s = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { role: 'opponent', tint: '#ff2d78' }); quiet.mockRestore();
  expect(asked.filter((u) => /\/models\/rivals/.test(u))).not.toHaveLength(0); expect(asked.some((u) => u.includes('/rivals-one/'))).toBe(false); expect(s.root.metadata?.felBodyFile).toBeUndefined(); scene.dispose();
}, 60_000);
