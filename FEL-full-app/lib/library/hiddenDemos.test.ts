// "Hide the clearly broken demos" (owner, 2026-12-26): a loop on the list draws no demo; every other loop still does.
import { describe, expect, it } from 'vitest';
import { EXERCISE_CLIPS } from '@/lib/babylon/anim/authored/exercise';
import { KNOWN_FAILING } from '@/scripts/library-clip-quality-allowlist';
import { HIDDEN_DEMOS, authoredDemoFor, demoClipFor, demoFor } from './demo';
import { loadLibraryFiles } from './files';
import { toCard } from './search/page';

const ALL = loadLibraryFiles();
const approved = (e: (typeof ALL)[number]) => e.review.status === 'approved';

describe('hidden demos', () => {
  it('a listed loop draws no demo: its exercises get the cue card, and keep their words and muscles', () => {
    const hidden = ALL.filter((e) => { const d = authoredDemoFor(e); return !!d && d.clip in HIDDEN_DEMOS; });
    expect(hidden.length).toBeGreaterThan(0);
    for (const e of hidden) {
      expect(demoFor(e), e.id).toBeNull();
      expect(demoClipFor(e), e.id).toBeNull();
      const card = toCard(e);
      expect(card.avatarClip, e.id).toBeNull();
      expect(card.name).toBe(e.name);
      expect(card.muscleMap.primary.length, e.id).toBeGreaterThan(0);
    }
    // the count the owner was told: approved exercises that lose their demo until the loop is fixed
    expect(hidden.filter(approved).length).toBe(2);   // (8 when the list began; five loops fixed 2026-12-26)
  });
  it('an unlisted loop still draws: nothing else lost its demo', () => {
    let shown = 0;
    for (const e of ALL) {
      const d = authoredDemoFor(e);
      if (d && !(d.clip in HIDDEN_DEMOS)) { expect(demoFor(e), e.id).toEqual(d); shown++; }
      if (!d) expect(demoFor(e), e.id).toBeNull();
    }
    expect(shown).toBeGreaterThan(2500);
    const squat = ALL.find((e) => e.name === 'Bodyweight Squat')!;
    expect(demoFor(squat)?.clip).toBe('ex_squat');
    expect(toCard(squat).avatarClip).toBe('ex_squat');
  });
  it('the list is small, explained, and only names real loops that still fail the motion guard (a fix takes the line out of both lists)', () => {
    const ids = Object.keys(HIDDEN_DEMOS);
    expect(ids.length).toBeLessThanOrEqual(2);   // only shrinks (7 when it began)
    for (const id of ids) {
      expect(EXERCISE_CLIPS, id).toContain(id);
      expect(HIDDEN_DEMOS[id].length, id).toBeGreaterThan(20);
      expect(KNOWN_FAILING[id], `${id} is hidden but no longer on the failing list: show it again`).toBeDefined();
      // every hidden loop is one an approved exercise plays (hiding a loop nobody sees is noise)
      expect(ALL.some((e) => approved(e) && authoredDemoFor(e)?.clip === id), id).toBe(true);
    }
  });
});
