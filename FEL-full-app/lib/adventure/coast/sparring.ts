/**
 * THE COAST'S SPARRING RING (lane/world-integrate, world.one): the one place in the open world where a fight is had, on empty ground inland of the
 * Landing, far from people, animals, homes and games (sparring.test.ts holds that). Stand in the ring a moment and three restless swarmers rise
 * round it; restore them all, or walk away and they go. Nothing is earned and nothing is lost: if you go down, it ends and you stand up again.
 *
 * Every other place keeps its rule: nobody there is a fighter. Pure: the port does the work. [TUNE] all; assumption: that there is a ring, and where.
 */
import type { ActorId } from '@/lib/babylon/adventure/contracts';

export const RING = { x: 150, z: -25, r: 3, standSec: 1.2, foes: 3, fromM: 9, leaveM: 32, restSec: 6, clearSec: 1.2 } as const;
export type SparPhase = 'quiet' | 'fight' | 'rest';
export interface SparPort {
  now(): number;
  me(): { x: number; z: number; grounded: boolean; hp: number };
  spawn(id: ActorId, x: number, z: number): void;
  hpOf(id: ActorId): number | null;
  despawn(id: ActorId): void;
  /** Back on your feet, whole. */
  stand(): void;
  say(line: string): void;
}

export class Sparring {
  phase: SparPhase = 'quiet';
  /** Fights begun, won. */
  begun = 0; won = 0;
  private stood = 0; private until = 0;
  private foes: { id: ActorId; downAt: number | null }[] = [];
  constructor(private readonly port: SparPort) {}

  step(dt: number): void {
    const p = this.port, m = p.me(), now = p.now(), d = Math.hypot(m.x - RING.x, m.z - RING.z);
    if (this.phase === 'rest') { if (now >= this.until && d > RING.r + 1) this.phase = 'quiet'; return; }
    if (this.phase === 'quiet') {
      this.stood = d <= RING.r && m.grounded ? this.stood + dt : 0;
      if (this.stood < RING.standSec) return;
      this.stood = 0; this.phase = 'fight'; this.begun++;
      for (let i = 0; i < RING.foes; i++) { const a = (i / RING.foes) * Math.PI * 2, id = `spar.${this.begun}.${i}`; p.spawn(id, RING.x + Math.sin(a) * RING.fromM, RING.z + Math.cos(a) * RING.fromM); this.foes.push({ id, downAt: null }); }
      p.say('Restless swarmers! Restore them, or walk away.'); return;
    }
    if (m.hp <= 0) { this.end(); p.stand(); p.say('Up you get. Try again when you like.'); return; }
    if (d > RING.leaveM) { this.end(); p.say('They have calmed.'); return; }
    for (let i = this.foes.length - 1; i >= 0; i--) {
      const f = this.foes[i], hp = p.hpOf(f.id);
      if (hp === null) { this.foes.splice(i, 1); continue; }
      if (hp <= 0) { f.downAt ??= now; if (now - f.downAt >= RING.clearSec) { p.despawn(f.id); this.foes.splice(i, 1); } }
    }
    if (!this.foes.length) { this.won++; this.end(); p.say('All restored.'); }
  }
  get left(): number { return this.foes.filter((f) => f.downAt === null).length; }
  /** Leaving the place, or the fight is over. */
  end(): void { for (const f of this.foes) this.port.despawn(f.id); this.foes = []; this.stood = 0; this.phase = 'rest'; this.until = this.port.now() + RING.restSec; }
}
