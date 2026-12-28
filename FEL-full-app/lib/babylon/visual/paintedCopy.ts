/**
 * A COPY OF A PAINTED TEXTURE THAT KEEPS ITS PAINT (lane/magic-fx, 2026-12-28). Babylon's `DynamicTexture.clone()` gives back an empty canvas nobody ever draws
 * on: it is never "ready", so what wears it is not drawn, and `scene.executeWhenReady` waits for ever. Met five times in this app so far (the Closet's body, the
 * ground's flats, the shorts' panel, the phone's slam cracks, World 1's second cloud sea). Cloning a MATERIAL clones its textures too, with the same end:
 * there, give the copy the original texture back.
 */
import { DynamicTexture, type Scene } from '@babylonjs/core';

export function paintedCopy(t: DynamicTexture, scene: Scene, mips = true): DynamicTexture {
  const { width, height } = t.getSize(), c = new DynamicTexture(`${t.name}_copy`, { width, height }, scene, mips), from = t.getContext() as CanvasRenderingContext2D, to = c.getContext() as CanvasRenderingContext2D;
  if (from?.canvas && typeof to?.drawImage === 'function') to.drawImage(from.canvas as unknown as CanvasImageSource, 0, 0);
  c.update(true); c.hasAlpha = t.hasAlpha; c.level = t.level; c.wrapU = t.wrapU; c.wrapV = t.wrapV; c.uScale = t.uScale; c.vScale = t.vScale; c.uOffset = t.uOffset; c.vOffset = t.vOffset; c.coordinatesIndex = t.coordinatesIndex; c.anisotropicFilteringLevel = t.anisotropicFilteringLevel; return c;
}
