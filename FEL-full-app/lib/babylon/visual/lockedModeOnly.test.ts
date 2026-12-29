// Karate Endless keeps the crack material and the kit models it had before lane/magic-fx (owner, 2026-12-29); the other fight modes keep the repairs.
import { expect, it } from 'vitest';
import { FreeCamera, MeshBuilder, NullEngine, PBRMaterial, Scene, Vector3, VertexBuffer, type StandardMaterial } from '@babylonjs/core';
import { installOffscreenShim } from '../../../tests/helpers/canvasShim';
import { mountCombatFx } from '../combat/combatFx';
import { surfaceKitMesh } from './kitSurfaces';

installOffscreenShim();
const mk = (felModeId: string): Scene => { const s = new Scene(new NullEngine()); s.metadata = { felTier: 'mobile', felModeId }; new FreeCamera('c', new Vector3(0, 2, -6), s); return s; };
it('the repairs skip Karate Endless and nothing else', () => {
  for (const [id, mended] of [['karate', false], ['karate-vs', true], ['showdown', true], ['duel', true], ['mixed-combat', true]] as const) {
    const s = mk(id); mountCombatFx(s); const m = s.getMeshByName('cfx_cracks')!.material as StandardMaterial, own = s.getMaterialByName('cfx_crack_m_0') as StandardMaterial; expect(m.opacityTexture === own.opacityTexture, id).toBe(mended);
    const b = MeshBuilder.CreateBox('column', { size: 1 }, s); b.material = new PBRMaterial('colormap', s); b.setVerticesData(VertexBuffer.TangentKind, new Float32Array(24 * 4)); surfaceKitMesh(s, b, 'mini-arena', 'column'); expect(b.isVerticesDataPresent(VertexBuffer.TangentKind), id).toBe(!mended); s.dispose();
  }
});
