// FIRST-DUNK-BUDGET (2026-10-20, PM): hoopbus.glb comes down from ONE path, once — and so does every prop the dunk loads.
//
// AM's /try log had hoopbus.glb twice: /models/meshy/ and /models/props/meshy/. public/models/props/meshy is a symlink to
// ../meshy, so both URLs are the same 4.7 MB file, and the browser caches them as two. VenueProps' kitDir has read the Meshy kit
// from meshyProps' MESHY_DIR since 2026-10-17. dunkObstacleProps still built its own `/models/props/${kit}/`, so a Meshy obstacle
// would have brought the second path back. Every kit file now comes from the one kitDir.
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FreeCamera, NullEngine, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { copyKitModel, kitDir, mountVenueProps } from '../visual/VenueProps';
import { MESHY_DIR, MESHY_PROP_URL } from '../visual/meshyProps';
import { spawnDunkObstacle } from './dunkObstacleProps';
import { OBSTACLE_SPECS, type ObstacleKind } from '../core/DunkObstacles';

const ROOT = path.resolve(__dirname, '../../..');
const glb = (url: string): string | null => {
  const f = path.join(ROOT, 'public', url.replace(/^\//, ''));
  return existsSync(f) ? 'data:model/gltf-binary;base64,' + readFileSync(f).toString('base64') : null;
};

afterEach(() => { vi.restoreAllMocks(); });

/** A scene whose two GLB loaders (VenueProps' ImportMeshAsync, meshyProps' LoadAssetContainerAsync) record every URL asked. */
function stage() {
  const scene = new Scene(new NullEngine());
  new FreeCamera('cam', new Vector3(0, 5, -12), scene);
  const asked: string[] = [];
  const realImport = SceneLoader.ImportMeshAsync.bind(SceneLoader);
  vi.spyOn(SceneLoader, 'ImportMeshAsync').mockImplementation(((names: string, root: string, file: string, sc: Scene) => {
    asked.push(`${root}${file}`);
    const d = glb(`${root}${file}`);
    return d ? realImport(names, '', d, sc, undefined, '.glb') : Promise.reject(new Error(`missing ${root}${file}`));
  }) as never);
  // meshyProps' container loader: recorded, then failed, so the test needs no Draco worker (spawnMeshyProp resolves null)
  vi.spyOn(SceneLoader, 'LoadAssetContainerAsync').mockImplementation(((root: string, file?: string) => {
    asked.push(`${root}${file ?? ''}`);
    return Promise.reject(new Error('not loaded in this test'));
  }) as never);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  return { scene, asked };
}

describe('one folder for every kit file', () => {
  it('the Meshy kit is meshyProps\' folder, so the venue\'s bus and meshyProps\' bus are one URL', () => {
    expect(kitDir('meshy')).toBe(MESHY_DIR);
    expect(`${kitDir('meshy')}hoopbus.glb`).toBe(MESHY_PROP_URL('hoopbus'));
    expect(kitDir('racing')).toBe('/models/props/racing/');
  });

  it('control: /models/props/meshy is the same files as /models/meshy, so two URLs would be one file downloaded twice', () => {
    const a = path.join(ROOT, 'public/models/meshy/hoopbus.glb');
    const b = path.join(ROOT, 'public/models/props/meshy/hoopbus.glb');
    expect(existsSync(a)).toBe(true);
    expect(realpathSync(b)).toBe(realpathSync(a));
  });

  it('nothing outside VenueProps builds a /models/props/<kit>/ URL: every kit loader asks kitDir', () => {
    const builders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const f = path.join(dir, name);
        if (statSync(f).isDirectory()) { if (name !== 'node_modules') walk(f); continue; }
        if (!/\.(ts|tsx)$/.test(name) || /\.test\.tsx?$/.test(name)) continue;
        if (/\/models\/props\/\$\{/.test(readFileSync(f, 'utf8'))) builders.push(path.relative(ROOT, f));
      }
    };
    for (const d of ['lib', 'components', 'app']) walk(path.join(ROOT, d));
    expect(builders).toEqual([path.join('lib', 'babylon', 'visual', 'VenueProps.ts')]);   // the scan finds kitDir itself
    expect(readFileSync(path.join(ROOT, 'lib/babylon/modes/dunkObstacleProps.ts'), 'utf8')).toContain('SceneLoader.ImportMeshAsync(\'\', kitDir(kit), `${model}.glb`, scene)');
  });
});

describe('the dunk\'s props, all asked at once: hoopbus.glb once, from /models/meshy/ only', () => {
  it('the venue set, the corner bus and tent, and every kit and Meshy obstacle', async () => {
    const { scene, asked } = stage();
    const kinds = (Object.keys(OBSTACLE_SPECS) as ObstacleKind[]).filter((k) => {
      const s = OBSTACLE_SPECS[k].source;
      return ('kit' in s || 'meshy' in s) && !OBSTACLE_SPECS[k].rider;   // a rider is a body (the kit body file), not a prop
    });
    expect(kinds.length).toBeGreaterThanOrEqual(3);   // the car, the barrier, the crate
    const rim = { x: 0, z: -10.28 };
    await Promise.allSettled([
      mountVenueProps(scene, 'venice-dunk'),
      copyKitModel(scene, 'meshy', 'hoopbus', 'dunk_hoopbus'),
      copyKitModel(scene, 'racing', 'tent', 'dunk_tent'),
      ...kinds.map((k) => spawnDunkObstacle(scene, k, rim, `dunk_obstacle_${k}`)),
    ]);
    expect(asked.filter((u) => u.endsWith('/hoopbus.glb'))).toEqual(['/models/meshy/hoopbus.glb']);
    expect(asked.some((u) => u.includes('/props/meshy/'))).toBe(false);
    // every kit obstacle asked its file under kitDir, every Meshy one under MESHY_DIR
    for (const k of kinds) {
      const s = OBSTACLE_SPECS[k].source;
      if ('kit' in s) expect(asked, k).toContain(`${kitDir(s.kit)}${s.model}.glb`);
      if ('meshy' in s) expect(asked, k).toContain(MESHY_PROP_URL(s.meshy));
    }
    scene.getEngine().dispose();
  }, 60_000);
});
