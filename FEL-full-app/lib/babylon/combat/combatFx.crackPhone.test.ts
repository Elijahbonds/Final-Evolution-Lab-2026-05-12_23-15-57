// lane/magic-fx (2026-12-28): on a phone the slam cracks are one mesh wearing a copy of the crack's material. Babylon's DynamicTexture.clone() gives back a blank
// texture that is never ready, so the crack was never drawn and `scene.executeWhenReady` never fired in a fight. The copy must wear the painted texture itself.
import { describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3, type StandardMaterial } from '@babylonjs/core';
import { installOffscreenShim } from '../../../tests/helpers/canvasShim';
import { mountCombatFx } from './combatFx';

installOffscreenShim();
describe('a slam on a phone', () => {
  it('its cracks wear the painted texture, not a blank copy, and no copy is left behind', () => {
    const scene = new Scene(new NullEngine()); scene.metadata = { felTier: 'mobile' }; new FreeCamera('c', new Vector3(0, 2, -6), scene); const fx = mountCombatFx(scene);
    const one = scene.getMeshByName('cfx_cracks'), own = scene.getMaterialByName('cfx_crack_m_0') as StandardMaterial; expect(!!one, 'the phone draws the cracks as one mesh').toBe(true); const m = one!.material as StandardMaterial;
    /* (compared as yes or no: a scene is too big to print) */ expect(m !== own && !!own.opacityTexture).toBe(true); expect(m.opacityTexture === own.opacityTexture, 'the shape').toBe(true); expect(m.emissiveTexture === own.emissiveTexture, 'the colour').toBe(true); expect(scene.textures.filter((t) => t.name === 'cfx_crack')).toHaveLength(1);
    fx.slam(new Vector3(0, 0, 0)); fx.tick(1 / 60); expect(one!.isEnabled()).toBe(true); fx.dispose(); scene.dispose();
  });
});
