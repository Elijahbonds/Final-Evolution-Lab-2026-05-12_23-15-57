// play-fixes-b survey (2026-12-24): which venues place scenery that is never drawn where it was put? Headless: the real mountVenueProps on the
// real kit files (NullEngine, no browser), one scene a venue, and then two questions of every drawn thin-instance mesh:
//   · does its GEOMETRY still carry the places it uploaded (Babylon keeps them on the geometry, so a clone that shares it and uploads later wins)?
//   · were the same masters asked for by two sets in one scene (the later set's places replace the first's on the mesh itself)?
//   npx tsx scripts/probes/play-fixes-b/survey.ts            env: ONLY=<name part>
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { DracoDecoder, FreeCamera, NullEngine, Scene, SceneLoader, Vector3, type Mesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { mountVenueProps } from '../../../lib/babylon/visual/VenueProps';
import { VENUE_PROP_SETS, type PropPlacement } from '../../../lib/babylon/visual/venuePropSets';
import { DRACO_DECODER_URLS } from '../../../lib/babylon/visual/meshyProps';
import { aeroCircuits } from '../../../lib/babylon/racing/aeroCircuits';
import { sceneryFor } from '../../../lib/babylon/racing/aeroWorlds';
import { kartCircuits } from '../../../lib/babylon/racing/kartCircuits';
import { kartSceneryFor, kartSettingFor } from '../../../lib/babylon/racing/kartDressing';

const req = createRequire(path.resolve('package.json')), pub = (u: string) => path.resolve('public', u.replace(/^\//, ''));
DracoDecoder.DefaultConfiguration = { ...DRACO_DECODER_URLS, numWorkers: 0, jsModule: req(pub(DRACO_DECODER_URLS.wasmUrl)), wasmBinary: readFileSync(pub(DRACO_DECODER_URLS.wasmBinaryUrl)) } as never;
const real = SceneLoader.ImportMeshAsync.bind(SceneLoader);
SceneLoader.ImportMeshAsync = ((names: string, root: string, file: string, sc: Scene) => {
  const f = pub(`${root}${file}`);
  return existsSync(f) ? real(names, '', 'data:model/gltf-binary;base64,' + readFileSync(f).toString('base64'), sc, undefined, '.glb') : Promise.reject(new Error(`missing ${f}`));
}) as never;
console.info = () => undefined;

type Thin = Mesh & { _thinInstanceDataStorage: { matrixBuffer: unknown; matrixData: Float32Array } };
const venues: Record<string, PropPlacement[][]> = {};
for (const [k, v] of Object.entries(VENUE_PROP_SETS)) venues[k] = [v];
for (const c of aeroCircuits()) venues[`aero-${c.course.id} (${c.theme})`] = [sceneryFor(c)];
for (const c of kartCircuits()) venues[`kart-${c.course.id}`] = [[...kartSceneryFor(c), ...kartSettingFor(c)]];
// Gate Crasher mounts two sets in one scene: the course's rocks (tinted) and the slope
venues['snow (gc-rocks + slope)'] = [['rock_largeA', 'rock_largeB', 'rock_largeC'].map((model, i) => ({ kit: 'nature', model, at: [i, 0, 50] as [number, number, number], scale: 1.55, tint: '#b8c2cf' })), VENUE_PROP_SETS.slope];

async function main(): Promise<void> {
let bad = 0;
for (const [name, sets] of Object.entries(venues)) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) continue;
  const scene = new Scene(new NullEngine()); new FreeCamera('cam', new Vector3(0, 5, -12), scene);
  sets.forEach((s, i) => { VENUE_PROP_SETS[`__survey_${i}`] = s; });
  await Promise.all(sets.map((_, i) => mountVenueProps(scene, `__survey_${i}`)));
  const drawn = scene.meshes.filter((m) => m.isEnabled() && (m as Mesh).thinInstanceCount > 0) as Thin[];
  const lost = drawn.filter((m) => (m.geometry!.getVertexBuffer('world0') as unknown as { _buffer: unknown })?._buffer !== m._thinInstanceDataStorage.matrixBuffer);
  const models = sets.map((s) => new Set(s.map((p) => `${p.kit}/${p.model}`)));
  const twice = models.length > 1 ? [...models[0]].filter((m) => models[1].has(m)) : [];
  const places = lost.reduce((n, m) => n + m.thinInstanceCount, 0);
  if (lost.length || twice.length) bad++;
  console.log(`${lost.length ? 'AFFECTED' : 'ok      '} ${name}: ${sets.flat().length} placed, ${drawn.length} masters${lost.length ? `, ${lost.length} masters / ${places} part places not drawn where they were put: ${lost.map((m) => `${m.name}×${m.thinInstanceCount}`).join(', ')}` : ''}${twice.length ? ` | asked for by two sets: ${twice.join(', ')}` : ''}`);
  scene.dispose();
}
console.log(`${bad} affected of ${Object.keys(venues).length}`);
process.exit(0);
}
void main();
