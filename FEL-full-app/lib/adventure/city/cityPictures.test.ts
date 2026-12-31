import { describe, expect, it } from 'vitest';
import { NullEngine, PBRMaterial, RawTexture, Scene } from '@babylonjs/core';
import { leanPictures } from './cityPictures';

const tex = (s: Scene) => RawTexture.CreateRGBATexture(new Uint8Array(4), 1, 1, s);
describe('the city lets the palm trunks\' bump pictures go on a phone', () => {
  it('those there now and those that come later; the colour and every other material stay; a computer keeps them all', () => {
    for (const phone of [true, false]) {
      const e = new NullEngine(), s = new Scene(e), make = (n: string) => { const m = new PBRMaterial(n, s); m.albedoTexture = tex(s); m.bumpTexture = tex(s); return m; };
      const a = make('palm_trunk'), other = make('wall'), l = leanPictures(s, phone);
      s.onBeforeRenderObservable.notifyObservers(s);
      const b = make('palm_trunk'); s.onBeforeRenderObservable.notifyObservers(s);
      expect([!!a.bumpTexture, !!b.bumpTexture, !!other.bumpTexture, !!a.albedoTexture]).toEqual([!phone, !phone, true, true]);
      expect(l.freed).toBe(phone ? 2 : 0); // (one of them is the scene's own light table)
      expect(s.textures.length).toBe(phone ? 5 : 7);
      l.dispose(); make('palm_trunk'); s.onBeforeRenderObservable.notifyObservers(s); expect(l.freed).toBe(phone ? 2 : 0);
      e.dispose();
    }
  });
});
