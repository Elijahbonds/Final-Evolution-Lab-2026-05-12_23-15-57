/**
 * ONE PLAYER, HANDED FROM PLACE TO PLACE (lane/world-integrate, world.one). There is one host and one body in the one scene, so health, energy,
 * pace, clothes and height need nothing. What a place does change is the spells in your hands: the Coast lends four. They are lent, not kept: the
 * moment you leave you hold your own again, in the slots you had them. Pure.
 */
import type { SpellLoadout } from '@/lib/babylon/adventure/magic/cast';

export class Hands {
  private own: SpellLoadout | null = null;
  constructor(private readonly held: SpellLoadout) {}
  get lent(): boolean { return this.own !== null; }
  lend(l: SpellLoadout): void { if (!this.own) this.own = { known: [...this.held.known], equipped: [...this.held.equipped] }; this.set(l); }
  back(): void { if (!this.own) return; const o = this.own; this.own = null; this.set(o); }
  /** The object the magic system reads stays the same one. */
  private set(l: SpellLoadout): void { Object.assign(this.held, { known: [...l.known], equipped: [...l.equipped] }); }
}
