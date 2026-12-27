// lane/rig-bar: the hoop's glass must survive a copy. A made shot copies the hoop's materials (HoopJuice.punch); a plugin Babylon cannot find by
// name throws inside the copy, and that stops the game's frame loop.
import { NullEngine, PBRMaterial, Scene } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { glassCutOf } from './glassBackboard';

describe('the glass backboard', () => {
  it('its material can be copied, cut and all', () => {
    const scene = new Scene(new NullEngine()), mat = new PBRMaterial('board', scene); glassCutOf(mat).isEnabled = true;
    const copy = mat.clone('board_juice'); expect(copy.pluginManager).toBeTruthy(); expect(glassCutOf(copy)).not.toBe(glassCutOf(mat)); expect(glassCutOf(copy).isEnabled).toBe(true);
  });
});
