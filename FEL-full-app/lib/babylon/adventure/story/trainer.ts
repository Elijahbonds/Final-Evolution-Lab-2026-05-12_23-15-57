/**
 * THE TRAINER (lane/open-fire). `story.trainer` (on, owner 2026-12-29). At 0 nothing here is built and the story teaches what it taught before (your
 * partner's bolt in Chapter 1, slow-time in Chapter 2, and no other spell, ever).
 *
 * At 1 every spell can be had in normal play, one at a time:
 *   the trainer  stands on the hub's plaza. Walk up and press the PARTNER button: one press teaches one spell. More lessons open with
 *                each chapter you finish. With nothing new to teach, the same press puts the next spell you know into the slot you
 *                have picked, because you know more spells than you have slots.
 *   the bond     teaches the two partner spells by itself: the first at bond tier 1, the second at tier 2 (the owner's pick of
 *                2026-12-25, "bond tiers teaching Give and Go and Alley-Oop"; which tier teaches which is new tuning).
 * PLAIN WORDS ONLY: the trainer has no name, no story and no lines. Those are the owner's.
 * Pure: the session owns one, the page draws trainerView.ts and shows `line()`. A lesson is a `learned:*` story flag and a known spell,
 * exactly what a chapter's own lesson writes, so saves need nothing new.
 */
import { feel } from '@/lib/feel-panel/feel';
import { fusionTierFor, type AdventureSave, type MoveInput, type Vec3 } from '../contracts';
import { chapterDoneFlag } from './flags';
import { SPELL_NAMES } from './names';

export const STORY_TRAINER = 1;
export const trainerOn = (): boolean => feel('story.trainer', STORY_TRAINER) >= 0.5;

/** Where the trainer stands: the hub's plaza, between the home dais and the landing. [TUNE] new */
export const TRAINER_AT: Readonly<Vec3> = { x: 9, y: 0, z: -15 };
/** How near counts as beside them, metres. [TUNE] new */
export const TRAINER_REACH_M = 2.4;

/** The lessons in order, and how many chapters must be finished before each opens. [TUNE] new; `assumption:` guards and the grab first */
export const LESSONS: readonly { spell: string; chapters: number }[] = [
  { spell: 'mind.barrier', chapters: 1 }, { spell: 'mind.telekinesis', chapters: 1 },
  { spell: 'bolt.wind', chapters: 1 }, { spell: 'bolt.fire', chapters: 1 }, { spell: 'bolt.water', chapters: 1 }, { spell: 'bolt.earth', chapters: 1 },
  { spell: 'mind.slowTime', chapters: 2 },   // Chapter 2 teaches it itself: this is for a story without that chapter
  { spell: 'mind.foresight', chapters: 2 },
  { spell: 'bolt.lightning', chapters: 2 }, { spell: 'bolt.ice', chapters: 2 }, { spell: 'bolt.light', chapters: 2 }, { spell: 'bolt.shadow', chapters: 2 },
];
/** The partner spells, and the bond tier (contracts fusionTierFor) that teaches each. [TUNE] new: the owner chose the rule, not the points */
export const BOND_LESSONS: readonly { spell: string; tier: number }[] = [{ spell: 'partner.surge', tier: 1 }, { spell: 'partner.burst', tier: 2 }];

const nameOf = (id: string): string => SPELL_NAMES[id] ?? id;

/** Write a spell into the save as learned: known, its story flag, and a slot (a free one, else `slot` when given). */
export function learnSpell(save: AdventureSave, id: string, slot: number | null = null): void {
  const sp = save.player.spells;
  if (!sp.known.includes(id)) sp.known.push(id);
  save.story.flags[`learned:${id.split('.')[1]}`] = true;
  if (sp.equipped.includes(id)) return;
  const free = sp.equipped.indexOf(null);
  if (free >= 0) sp.equipped[free] = id;
  else if (slot !== null) sp.equipped[slot] = id;
}

/** The next lesson: a spell to teach now, a chapter to finish first, or null when everything is known. `chapterIds` = the story's, in order. */
export function nextLesson(save: AdventureSave, chapterIds: readonly string[]): { spell: string; open: boolean } | null {
  const done = chapterIds.filter((c) => save.story.flags[chapterDoneFlag(c)] === true).length;
  const left = LESSONS.filter((l) => !save.player.spells.known.includes(l.spell));
  if (!left.length) return null;
  // a story with fewer chapters than a lesson asks for opens it at its end: every spell stays reachable
  const open = left.find((l) => done >= Math.min(l.chapters, chapterIds.length));
  return open ? { spell: open.spell, open: true } : { spell: left[0].spell, open: false };
}

/** The known spell that would go into `slot` next: the first after the one in it that is in no slot. Null = every known spell has a slot. */
export function nextForSlot(save: AdventureSave, slot: number): string | null {
  const { known, equipped } = save.player.spells, from = known.indexOf(equipped[slot] ?? '');
  for (let i = 1; i <= known.length; i++) { const id = known[(from + i) % known.length]; if (!equipped.includes(id)) return id; }
  return null;
}

export interface TrainerHost {
  save: AdventureSave;
  playerPos(): Readonly<Vec3>;
  bond(): number;
  slot(): number;
  chapterIds: readonly string[];
  /** A lesson or a swap is worth keeping now. */
  onChange(): void;
}

export type TrainerEvent = { kind: 'learned' | 'slotted'; spell: string };

export class Trainer {
  private events: TrainerEvent[] = [];
  constructor(private readonly h: TrainerHost) {}

  near(): boolean {
    const p = this.h.playerPos();
    return Math.abs(p.y - TRAINER_AT.y) < 1 && Math.hypot(p.x - TRAINER_AT.x, p.z - TRAINER_AT.z) <= TRAINER_REACH_M;
  }

  /** The player's input for this step: beside the trainer the PARTNER press is theirs (and the partner does not hear it). */
  input(inp: MoveInput): void {
    if (!inp.partner || !this.near()) return;
    inp.partner = false;
    const s = this.h.save, slot = this.h.slot(), next = nextLesson(s, this.h.chapterIds);
    if (next?.open) this.learn(next.spell, slot);
    else {
      const id = nextForSlot(s, slot);
      if (!id) return;
      s.player.spells.equipped[slot] = id;
      this.events.push({ kind: 'slotted', spell: id }); this.h.onChange();
    }
  }

  /** Once a step: what the bond has come to teach. */
  step(): void {
    const tier = fusionTierFor(this.h.bond());
    if (tier < BOND_LESSONS[0].tier) return;
    for (const l of BOND_LESSONS) if (tier >= l.tier && !this.h.save.player.spells.known.includes(l.spell)) this.learn(l.spell, null);
  }

  private learn(id: string, slot: number | null): void {
    learnSpell(this.h.save, id, slot);
    this.events.push({ kind: 'learned', spell: id }); this.h.onChange();
  }

  /** What just happened (the page says and sounds it), oldest first. */
  drain(): TrainerEvent[] { if (!this.events.length) return []; const e = this.events; this.events = []; return e; }

  /** The words beside the trainer, or null away from them. */
  line(): string | null {
    if (!this.near()) return null;
    const s = this.h.save, next = nextLesson(s, this.h.chapterIds);
    if (next?.open) return `PARTNER button: learn ${nameOf(next.spell)}`;
    const slot = this.h.slot(), id = nextForSlot(s, slot);
    if (id) return `PARTNER button: put ${nameOf(id)} in slot ${slot + 1}`;
    return next ? 'Finish the next chapter for a new spell' : 'You know every spell';
  }
}
export const trainerWords = (e: TrainerEvent): string => (e.kind === 'learned' ? `You learned ${nameOf(e.spell)}` : `${nameOf(e.spell)} is ready`);
