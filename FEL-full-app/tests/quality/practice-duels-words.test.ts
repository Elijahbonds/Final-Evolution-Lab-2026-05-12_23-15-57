// Owner, decision card 2026-12-26 ("Yes, rename all"): the room at /arena is Practice Duels wherever a player reads its name, so the
// page's picker heading and the music room's own lines about a staked set say Practice Duels, not "the Arena". Venue names (Triumph
// Arena, Glitch Arena, …) and the Physics Arena keep theirs; identifiers, routes and data-qa marks are unchanged.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ARENA_SET_NOTE, PERFORM_SET_BARS } from '@/lib/babylon/music/performSet';
import { ARENA_FINISH_UNSENT, arenaFinishVerdict, arenaStartVerdict } from '@/lib/babylon/music/arenaAttempt';
import { KEY_HELP } from '@/lib/babylon/music/ui/keys';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
/** A file's code with its comments taken out, so only what can reach the screen is read. */
const code = (src: string) => src.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const walk = (dir: string): string[] => readdirSync(join(process.cwd(), dir)).flatMap((f) => {
  const p = `${dir}/${f}`;
  return statSync(join(process.cwd(), p)).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
});

describe('Practice Duels, in the words a player reads', () => {
  it('the /arena page asks "Choose your duel" and no longer speaks of "the Arena"', () => {
    const src = code(read('components/arena-view.tsx'));
    expect(src).toContain('>Choose your duel<');
    expect(src).not.toMatch(/Choose your arena/i);
    expect(src).not.toMatch(/\b(the|an) Arena\b/i);
    expect(src).toContain('live duels settle when the Practice Duels deadline runs.');
  });

  it('the music room: no line left that says "the Arena", "an Arena set" or "ARENA SET"', () => {
    const left = walk('lib/babylon/music').flatMap((p) => code(read(p)).split('\n')
      .filter((l) => /\b(Arena|ARENA)\b/.test(l)).map((l) => `${p}: ${l.trim().slice(0, 120)}`));
    expect(left).toEqual([]);
  });

  it('the lines themselves', () => {
    expect(ARENA_SET_NOTE).toBe(`Practice Duels set: it ends on its own after ${PERFORM_SET_BARS} bars.`);
    expect(ARENA_FINISH_UNSENT).toContain("didn't reach Practice Duels");
    expect(arenaStartVerdict({ status: 403, body: null })).toEqual({ kind: 'refused', line: 'Practice Duels said no (403).' });
    expect(arenaFinishVerdict({ status: 409, body: { detail: 'x' } })).toMatchObject({ line: 'Your set was refused by Practice Duels: x.' });
    expect(KEY_HELP.map((r) => r.does).join('\n')).toContain('(a Practice Duels set runs to its end)');
    const studio = code(read('lib/babylon/music/StudioMode.tsx'));
    for (const line of [
      'A Practice Duels set runs to its end — there is no pause',
      'is the score Practice Duels checks.',
      'Practice Duels already had a set for this attempt:',
      'Your set was played but never reached Practice Duels — sending it now.',
      'Your set is already in Practice Duels:',
      'PRACTICE DUELS SET · THE HOUSE BEAT',
      'Sending your set to Practice Duels…',
    ]) expect(studio, line).toContain(line);
  });
});
