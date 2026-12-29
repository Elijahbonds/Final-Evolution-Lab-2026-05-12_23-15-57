/**
 * FOES AND RAISED STONE (lane/world-change; docs/WORLD-CHANGE-PLAN.md §8b): stone is cover, not a way to win for free. After each step of the
 * host the walk a foe has just decided on is bent round the stones in its way (wayRound.ts); its own mind is not touched. When there is no
 * way at all (you have shut yourself in, or stand on top of the stone) and it has stood pressed against the stone for WAY.pressSec, the stone cracks and goes. What a foe throws
 * breaks on stone, as your own bolts do.
 *
 * Pure: no Babylon.
 */
import type { ActorId, AdventureActor } from '@/lib/babylon/adventure/contracts';
import type { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { BODY_PAD_M, inStone, type ChangeField, type Stamp } from '../state';
import { WAY, stonesUp, wayRound } from '../wayRound';

export class StoneFoes {
  private readonly pressed = new Map<ActorId, number>();
  /** Stones broken by a foe with no other way. */
  cracked = 0;
  constructor(private readonly host: AdventureHost, private readonly field: ChangeField, private readonly land: (x: number, z: number) => number, private readonly onCrack?: (s: Stamp) => void) {}

  step(dt: number): void {
    const up = stonesUp(this.field);
    for (const p of this.host.combat.projectiles.shots) if (p.active && this.field.stoneOver(p.x, p.y, p.z)) p.active = false;
    if (!up.length) { this.pressed.clear(); return; }
    const me = this.host.player;
    for (const a of this.host.world.actors.values()) {
      if (a.kind !== 'monster' && a.kind !== 'boss') continue;
      const inp = this.host.inputs.get(a.id), m = inp ? Math.hypot(inp.move.x, inp.move.y) : 0;
      if (!inp || !(m > 0.01) || a.state !== 'ground' || a.stats.hp.cur <= 0) { if (m <= 0.01) this.ease(a.id, dt); continue; }
      const t = a.lock ? this.host.world.actors.get(a.lock.actorId) ?? me : me, to = this.next(up, a, inp.move, m, t);
      // you, up on a stone it cannot reach: it works at the foot of that stone
      const perch = up.find((q) => q.k !== 'ramp' && inStone(q, t.pos.x, t.pos.z, BODY_PAD_M) && t.pos.y > a.pos.y + 1);
      if (to && !perch) {
        this.ease(a.id, dt);
        this.turn(a, inp.move, m, to);
        continue;
      }
      const s = perch ? (inStone(perch, a.pos.x, a.pos.z, 1) ? perch : undefined) : up.find((q) => inStone(q, a.pos.x, a.pos.z, WAY.pressM));
      const sec = s ? (this.pressed.get(a.id) ?? 0) + dt : 0;
      if (s && sec >= WAY.pressSec) { this.field.remove((q) => q === s); this.pressed.clear(); this.cracked++; this.onCrack?.(s); return; }
      this.pressed.set(a.id, sec);
    }
  }
  /** Foes that have lost you stand where they are (react.ts: the dark). */
  lose(lost: (a: AdventureActor) => boolean): void {
    for (const a of this.host.world.actors.values()) if ((a.kind === 'monster' || a.kind === 'boss') && lost(a)) { const i = this.host.inputs.get(a.id); if (i) { i.move.x = 0; i.move.y = 0; } }
  }

  /** The partner's walk, before it is taken (the party's system asks: AdventureWorld.roundStone). It never breaks a stone: with no way it waits. */
  partner(a: AdventureActor, move: { x: number; y: number }, t: AdventureActor): void {
    const up = stonesUp(this.field), m = Math.hypot(move.x, move.y);
    if (!up.length || !(m > 0.01) || a.state !== 'ground') return;
    const to = this.next(up, a, move, m, t);
    if (to) this.turn(a, move, m, to);
  }

  /** Where this walk goes next: straight on (its own few steps, or all the way to `t` when it heads there), round a corner, or null: no way. */
  private next(up: readonly Stamp[], a: AdventureActor, move: { x: number; y: number }, m: number, t: AdventureActor): { x: number; z: number; straight?: true } | null {
    const ux = move.x / m, uz = move.y / m, dx = t.pos.x - a.pos.x, dz = t.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 1;
    const goal = (ux * dx + uz * dz) / d > 0.5 ? { x: t.pos.x, z: t.pos.z } : { x: a.pos.x + ux * 3, z: a.pos.z + uz * 3 };
    const y = a.pos.y, to = wayRound(up, a.pos, goal, (x, z) => { const g = this.land(x, z); return Math.abs(g - y) < 0.6 || Math.abs(g) < 0.01; });
    return to === goal ? { ...goal, straight: true } : to;
  }
  private turn(a: AdventureActor, move: { x: number; y: number }, m: number, to: { x: number; z: number; straight?: true }): void {
    if (to.straight) return;
    const l = Math.hypot(to.x - a.pos.x, to.z - a.pos.z) || 1;
    move.x = ((to.x - a.pos.x) / l) * m; move.y = ((to.z - a.pos.z) / l) * m;
  }
  private ease(id: ActorId, dt: number): void { const v = this.pressed.get(id); if (v) this.pressed.set(id, Math.max(0, v - dt)); }
}
