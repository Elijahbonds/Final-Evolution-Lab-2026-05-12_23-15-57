// lane/fel-quality-phase2-height-silhouette-r2: the coach keeps its own shape, and the builder copies stay modestly athletic.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { NullEngine, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AssetContainer, Mesh, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { applyProportions } from '@/lib/babylon/core/playerIdentity';
import type { SpawnedCharacter } from '@/lib/babylon/core/CharacterLibrary';
import { COACH_STANDING_M, SILHOUETTE_MORPHS } from '@/lib/babylon/core/heightSilhouetteSwitch';
import { measuredStandingHeight, stampSilhouette } from '@/lib/babylon/core/heightSilhouette';

const on = () => { setFeelUser(true); setFeelSession(null); setFeelOverride('ui.heightSilhouette', 1); };
afterEach(() => resetFeelForTests());

const glb = (f: string) => `data:model/gltf-binary;base64,${readFileSync(f).toString('base64')}`;
let n = 0;
async function load(file: string): Promise<SpawnedCharacter> {
  const scene = new Scene(new NullEngine());
  scene.metadata = {};
  const c: AssetContainer = await SceneLoader.LoadAssetContainerAsync('', glb(file), scene, undefined, '.glb');
  const inst = c.instantiateModelsToScene((x) => `${x}_c${++n}`, false, { doNotInstantiate: true });
  const root = inst.rootNodes[0] as TransformNode;
  return { id: `s${n}`, root, meshes: root.getChildMeshes(), skeleton: inst.skeletons[0] } as unknown as SpawnedCharacter;
}
const C = 'public/models/candidates/';

function morphs(sp: SpawnedCharacter): string {
  const out: string[] = [];
  for (const m of sp.meshes) {
    const mgr = (m as Mesh).morphTargetManager;
    if (!mgr) continue;
    for (let i = 0; i < mgr.numTargets; i++) {
      const t = mgr.getTarget(i);
      if ((SILHOUETTE_MORPHS as readonly string[]).includes(t.name)) out.push(`${m.name}:${t.name}=${t.influence}`);
    }
  }
  return out.join(',');
}

function legDepth(sp: SpawnedCharacter, a: number, b: number): number {
  const body = sp.meshes.find((m) => /^Body/.test(m.name)) as Mesh;
  body.computeWorldMatrix(true);
  const pos = body.getVerticesData('position')!;
  const w = body.getWorldMatrix();
  const pts: Vector3[] = [];
  for (let i = 0; i < pos.length; i += 3) pts.push(Vector3.TransformCoordinates(new Vector3(pos[i], pos[i + 1], pos[i + 2]), w));
  const lo = Math.min(...pts.map((v) => v.y)), h = Math.max(...pts.map((v) => v.y)) - lo;
  const band = pts.filter((v) => v.y > lo + a * h && v.y < lo + b * h && v.x > 0.02);
  return (Math.max(...band.map((v) => v.z)) - Math.min(...band.map((v) => v.z))) / h;
}

describe('height silhouette r2', () => {
  it('leaves the coach body and the scan body morphs as they are while the switch is on', async () => {
    for (const [file, url] of [
      ['public/models/coach/fel-elijah-coach.prep2.glb', '/models/coach/fel-elijah-coach.prep2.glb'],
      ['public/models/elijah-meshy.glb', '/models/elijah-meshy.glb'],
    ] as const) {
      const sp = await load(file);
      const before = morphs(sp);
      on();
      stampSilhouette(sp.root, sp.meshes, url);
      applyProportions(sp, { heightScale: 1, buildScale: 1 }, sp.root.scaling.clone());
      expect(morphs(sp)).toBe(before);
      expect(Math.abs(measuredStandingHeight(sp.root, sp.meshes) - COACH_STANDING_M)).toBeLessThan(0.01);
      sp.root.getScene().dispose();
      resetFeelForTests();
    }
  });

  it('keeps the builder copies athletic without inflating the thighs and calves', async () => {
    for (const sex of ['male', 'female'] as const) {
      const a = await load(`${C}fel-kit-${sex}.glb`);
      const b = await load(`${C}fel-kit-${sex}.silhouette.glb`);
      for (const [lo, hi] of [[0.42, 0.48], [0.2, 0.28]] as const) {
        const today = legDepth(a, lo, hi);
        const now = legDepth(b, lo, hi);
        expect(now).toBeGreaterThan(today);
        expect(now).toBeLessThan(today * 1.15);
      }
      a.root.getScene().dispose();
      b.root.getScene().dispose();
    }
  });
});
