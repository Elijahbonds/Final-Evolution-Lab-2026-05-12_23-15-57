/**
 * HOMES: the trophy wall (lane/homes-cities). Every trophy is something the player really did, read from the records that exist: the
 * story's chapters and the garden's ribbons on this device, the mastery tiers from the signed-in player's own record. Nothing is
 * stored here and nothing can be bought or placed by hand; an empty stand says what would fill it. Pure.
 */
import { TIERS } from '@/lib/mastery/mastery-core';
import { RIBBONS_FLAG } from '@/lib/sanctuary/exhibition';

export interface Trophy { id: string; piece: 'trophy_cup' | 'trophy_ribbon' | 'trophy_star' | 'trophy_empty'; hex: string; words: string }
export interface TrophyRecord { flags: Readonly<Record<string, unknown>> | null; mastery: ReadonlyArray<{ mode: string; name: string; tier: number }> | null }

export const TROPHY_SLOTS = 12;
const TIER_HEX = ['#C07A46', '#C9D0D6', '#F0BE3C', '#A9E1EC', '#F2849E'] as const;
const CHAPTERS = [1, 2, 3].map((n) => ({ flag: `chapter.ch0${n}.done`, words: `Chapter ${n} finished` }));

/** Is this story flag set? (A flag is stored as true, a number or a word.) */
export const flagOn = (v: unknown): boolean => v === true || v === 'true' || v === 1 || v === '1' || (typeof v === 'number' && v > 0);
const count = (v: unknown): number => { const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : 0; return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; };

/** What stands on the wall: chapters, then the best mastery tiers, then ribbons, then empty stands with what to try next. */
export function trophiesOf(r: TrophyRecord): Trophy[] {
  const won: Trophy[] = [], next: Trophy[] = [];
  const empty = (id: string, words: string): void => { next.push({ id, piece: 'trophy_empty', hex: '#8A8F96', words }); };
  for (const c of CHAPTERS) if (flagOn(r.flags?.[c.flag])) won.push({ id: c.flag, piece: 'trophy_star', hex: '#F4C542', words: c.words });
  for (const m of [...(r.mastery ?? [])].filter((q) => q.tier > 0).sort((a, b) => b.tier - a.tier || (a.name < b.name ? -1 : 1)).slice(0, 6)) {
    const t = Math.min(TIERS.length, Math.floor(m.tier));
    won.push({ id: `mastery.${m.mode}`, piece: 'trophy_cup', hex: TIER_HEX[t - 1], words: `${m.name}: ${TIERS[t - 1]}` });
  }
  const ribbons = count(r.flags?.[RIBBONS_FLAG]);
  if (ribbons) won.push({ id: 'ribbons', piece: 'trophy_ribbon', hex: '#5F9150', words: ribbons === 1 ? 'A garden run won' : `${ribbons} garden runs won` });
  const ch = CHAPTERS.find((c) => !flagOn(r.flags?.[c.flag]));
  if (ch) empty('next.chapter', `Next: ${ch.words.toLowerCase().replace(' finished', '')} of the story`);
  empty('next.mastery', r.mastery === null ? 'Sign in to bring your mastery cups' : 'Next: a mastery tier in any game');
  if (!ribbons) empty('next.ribbon', 'Next: win a garden run with your partner');
  const out = [...won, ...next].slice(0, TROPHY_SLOTS);
  while (out.length < TROPHY_SLOTS) out.push({ id: `empty.${out.length}`, piece: 'trophy_empty', hex: '#8A8F96', words: '' });
  return out;
}
/** Where slot `i` stands on the wall piece (its own frame, m): four a shelf, the top shelf first. */
export const trophySlot = (i: number): [number, number, number] => [-0.84 + (i % 4) * 0.56, [1.905, 1.285, 0.665][Math.floor(i / 4)] ?? 0.665, 0.02];
