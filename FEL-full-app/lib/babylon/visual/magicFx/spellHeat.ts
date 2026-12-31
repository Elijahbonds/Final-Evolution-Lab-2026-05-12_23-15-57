/**
 * HOT AIR OVER FIRE MAGIC (lane/magic-fx, `fx.heatOne`, ships 0): while a fire spell burns, the air over it bends what is behind it. Nothing new is drawn: the game's own
 * heat pass (scene/HeatHaze.ts, the fire pits' and the lava's) is told where it is hot. So it is computers only, never with reduced motion, and off with that pass.
 * The places are registered empty while the world loads, because the light rig mounts the pass after the load, and only if something may be hot.
 */
import { addHeatSource, HEAT_MAX, type HeatSource } from '../../scene/HeatHaze';
import { CONE, SPLASH, WAVE } from './elements';
import type { FxKit, Painter } from './kit';

export class SpellHeat implements Painter {
  readonly spots: HeatSource[]; private readonly offs: (() => void)[];
  constructor(kit: FxKit) { this.spots = Array.from({ length: HEAT_MAX }, () => ({ x: 0, y: 0, z: 0, halfWidth: 1, height: 1, strength: 0 })); this.offs = this.spots.map((s) => addHeatSource(kit.scene, s)); this.offs.push(kit.add(this)); }
  air(k: FxKit): void {
    let n = 0;
    for (const f of k.fx) {
      if (n >= this.spots.length) break; const wave = f.def === WAVE.fire, cone = f.def === CONE.fire; if (!f.on || !(wave || cone || f.def === SPLASH.fire)) continue;
      const u = f.age / f.life, s = this.spots[n++]; s.x = f.x + (cone ? f.dx * f.r * 0.55 : 0); s.z = f.z + (cone ? f.dz * f.r * 0.55 : 0); s.y = f.gy; s.halfWidth = wave ? f.r : cone ? f.r * 0.6 : 0.9 * f.r; s.height = wave || cone ? 2.6 : 2; s.strength = Math.min(1, u * 5) * Math.min(1, (1 - u) * 2);
    }
    for (; n < this.spots.length; n++) this.spots[n].strength = 0;
  }
  dispose(): void { for (const f of this.offs) f(); this.offs.length = 0; }
}
