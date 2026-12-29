// NAMES OVER HEADS (lane/br-online): the real people in an online battle royale, named over their fighters. Drawn in the page like the small
// health bars (lib/babylon/combat/overheadBars.ts): a fixed pool of divs over the canvas, so a name costs no draw call, mesh or texture.
import { Matrix, Vector3, type Scene } from '@babylonjs/core';

/** Five other people at most (six in a room). */
export const NAME_POOL = 5;
/** A name shows this near (the small bars' own range). */
export const NAME_RANGE_M = 40;

export interface NameIn { id: string; name: string; x: number; y: number; z: number; mate: boolean }
export interface NameTags { sync(list: readonly NameIn[]): void; dispose(): void }

export function mountNameTags(scene: Scene): NameTags {
  const canvas = scene.getEngine().getRenderingCanvas(), parent = canvas?.parentElement;
  if (!canvas || !parent || typeof document === 'undefined') return { sync() {}, dispose() {} };
  const root = document.createElement('div');
  root.setAttribute('data-fel-overlay', 'br-names');
  root.setAttribute('aria-hidden', 'true');
  root.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:8;overflow:hidden;';   // under the HUD (z 10)
  parent.appendChild(root);
  const slots = Array.from({ length: NAME_POOL }, () => {
    const el = document.createElement('div');
    el.style.cssText = 'position:absolute;left:0;top:0;padding:1px 6px;border-radius:4px;background:rgba(6,9,14,0.6);color:#fff;font:700 12px/16px ui-monospace,monospace;white-space:nowrap;display:none;will-change:transform;';
    root.appendChild(el);
    return { el, name: '', mate: false, on: false };
  });
  const world = new Vector3(), out = new Vector3(), ident = Matrix.Identity();
  return {
    sync(list) {
      const cam = scene.activeCamera, w = canvas.clientWidth, h = canvas.clientHeight;
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i], n = list[i];
        let show = !!n && !!cam && w > 0 && h > 0;
        if (show) {
          world.set(n.x, n.y, n.z);
          Vector3.ProjectToRef(world, ident, scene.getTransformMatrix(), cam!.viewport.toGlobal(w, h), out);
          show = out.z >= 0 && out.z <= 1 && out.x > 0 && out.x < w && out.y > 0 && out.y < h;
        }
        if (show !== s.on) { s.on = show; s.el.style.display = show ? 'block' : 'none'; }
        if (!show) continue;
        if (n.name !== s.name) { s.name = n.name; s.el.textContent = n.name; }
        if (n.mate !== s.mate) { s.mate = n.mate; s.el.style.color = n.mate ? '#7dd3fc' : '#fff'; }
        s.el.style.transform = `translate(${Math.round(out.x)}px, ${Math.round(out.y)}px) translate(-50%, -100%) translateY(-14px)`;
      }
    },
    dispose() { root.remove(); },
  };
}
