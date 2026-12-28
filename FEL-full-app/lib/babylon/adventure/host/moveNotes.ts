/**
 * WHY A PRESS DID NOTHING (lane/open-fire). The systems already knew (magic lastRefusal, partner lastFuseRefusal) and no screen said it:
 * a fuse before the story opens it, a spell not learned yet, an empty slot, no stamina left. A few plain words for two seconds, on the HUD.
 * Pure: the modes ask once a frame and put the line in their HUD (`note`).
 */
import type { ActorId, AdventureBus } from '../contracts';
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
  partner: { fuseRefusals(): number; lastFuseRefusal(): FuseRefusal | null } | null;
}

export class MoveNotes {
  private casts = 0;
  private fuses = 0;
  private left = 0;
  private text: string | null = null;
  private rode = false;
  private readonly off: () => void;

  constructor(private readonly src: NoteSource) {
    this.casts = src.magic.refusalsOf(src.playerId);
    this.fuses = src.partner?.fuseRefusals() ?? 0;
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
    if (f !== this.fuses) { this.fuses = f; const r = s.partner?.lastFuseRefusal() ?? null; if (r && !this.rode) this.say(fuseWords(r)); }
    this.rode = false;
    return this.text;
  }

  dispose(): void { this.off(); }
}
