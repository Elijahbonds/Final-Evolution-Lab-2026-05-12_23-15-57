/**
 * WHY A PRESS DID NOTHING (lane/open-fire). The systems already knew (magic lastRefusal, partner lastFuseRefusal) and no screen said it:
 * a fuse before the story opens it, a spell not learned yet, an empty slot, no stamina left. A few plain words for two seconds, on the HUD.
 * Pure: the modes ask once a frame and put the line in their HUD (`note`).
 */
import { partnerCanCarry, type ActorId, type AdventureActor, type AdventureBus } from '../contracts';
import type { CombatSystem } from '../combat';
import type { MovementSystem } from '../movement';
import type { PartnerSystem } from '../partner';
import type { Refusal } from '../magic/cast';
import type { FuseRefusal } from '../partner/fusion';

/** Seconds a line stays. [TUNE] new, this lane */
export const NOTE_SEC = 2;

const CAST: Record<Refusal, string | null> = {
  unknown: 'You have not learned this yet',
  'not-equipped': 'No spell in this slot',
  level: 'You need a higher level for this',
  fusion: 'Grow your bond for this',   // it asks for the bond's tier, fused or not
  cooldown: 'Not ready yet',
  energy: 'Not enough stamina',
  busy: null,           // the cast before is still coming
  stunned: null,        // the fall says it
  'no-target': 'Nobody close enough',
  'too-heavy': 'Too heavy to lift',
  'no-element': 'You need your partner for this',
  shape: 'This spell does not work here',
};
const FUSE: Record<FuseRefusal, string | null> = {
  already: null,
  locked: 'Fusing opens later in the story',
  tier: 'Grow your bond to fuse',
  meter: 'Fill the bond bar to fuse',
  energy: 'Not enough stamina to fuse',
  riding: null,         // the same button gets you off
  down: null,
  partnerDown: 'Help your partner up first',
};
export const castWords = (r: Refusal): string | null => CAST[r];
export const fuseWords = (r: FuseRefusal): string | null => FUSE[r];
/** The battle royale's own partner call. */
export const SUMMON_WORDS = { cooldown: 'Your partner is not ready yet', cap: 'No room for more partners', state: 'Not right now' } as const;

export interface NoteSource {
  playerId: ActorId;
  bus: AdventureBus;
  magic: { refusalsOf(id: ActorId): number; lastRefusal(id: ActorId): Refusal | null };
  partner: { fuseRefusals(): number; lastFuseRefusal(): FuseRefusal | null; tooFarToRide?(): boolean } | null;
  combat?: Pick<CombatSystem, 'vanishRefusal'>;
}

/** A partner that would carry you, but stands out of reach: the FUSE / RIDE press then talks about the ride, not the bond bar. */
export const FAR_WORDS = 'Your partner is too far to ride';
export function partnerNotes(host: { player: AdventureActor; partnerActor: AdventureActor | null; partner: PartnerSystem | null; movement: Pick<MovementSystem, 'params'> }): NoteSource['partner'] {
  const p = host.partner;
  if (!p) return null;
  return {
    fuseRefusals: () => p.fuseRefusals(), lastFuseRefusal: () => p.lastFuseRefusal(),
    tooFarToRide: () => {
      const q = host.partnerActor, a = host.player;
      return !!q && q.stats.hp.cur > 0 && partnerCanCarry(p.def()).ride && Math.hypot(q.pos.x - a.pos.x, q.pos.y - a.pos.y, q.pos.z - a.pos.z) > host.movement.params.ride.mountReach;
    },
  };
}

export class MoveNotes {
  private casts = 0;
  private fuses = 0;
  private vanishes = 0;
  private left = 0;
  private text: string | null = null;
  private rode = false;
  private readonly off: () => void;

  constructor(private readonly src: NoteSource) {
    this.casts = src.magic.refusalsOf(src.playerId);
    this.fuses = src.partner?.fuseRefusals() ?? 0;
    this.vanishes = src.combat?.vanishRefusal(src.playerId)?.n ?? 0;
    this.off = src.bus.on('mount', (e) => { if (e.riderId === src.playerId) this.rode = true; });
  }

  say(text: string | null): void { if (text) { this.text = text; this.left = NOTE_SEC; } }

  /** Once per frame. The line to show, or null. */
  update(dt: number): string | null {
    this.left = Math.max(0, this.left - Math.max(0, dt));
    if (this.left <= 0) this.text = null;
    const s = this.src, c = s.magic.refusalsOf(s.playerId), f = s.partner?.fuseRefusals() ?? 0;
    if (c !== this.casts) { this.casts = c; const r = s.magic.lastRefusal(s.playerId); if (r) this.say(castWords(r)); }
    // the one FUSE / RIDE button: a press that did not fuse but got you on (or off) your partner did its work
    if (f !== this.fuses) { this.fuses = f; const r = s.partner?.lastFuseRefusal() ?? null; if (r && !this.rode) this.say((r === 'meter' || r === 'locked' || r === 'tier') && s.partner?.tooFarToRide?.() ? FAR_WORDS : fuseWords(r)); }
    const v = s.combat?.vanishRefusal(s.playerId);
    if (v && v.n !== this.vanishes) { this.vanishes = v.n; this.say(castWords(v.why)); }
    this.rode = false;
    return this.text;
  }

  dispose(): void { this.off(); }
}
