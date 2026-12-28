// quality pass 6, item #46: up to 3 plain wins and 1 to 2 next-focus cues, in everyday words, as a "postural assessment".
import { describe, expect, it } from 'vitest';
import { isPublishable } from '@/lib/share/screen';
import { GRADED_CHECKS, cueOf, type BandWord, type CheckId } from '@/lib/screen/PROPOSED-thresholds';
import { CHECK_MEANING } from '@/lib/screen/copy';
import { CUES_COPY, MAX_FOCUS, MAX_WINS, WIN_WORDS, winsAndFocus } from './plainCues';
import { REVEAL_COPY, revealRows } from './rescreenReveal';
import { ASSESSMENT_NAME, bannedIn } from './wording';

const all = (band: BandWord | null) => GRADED_CHECKS.map((c) => ({ id: c.id, band }));

describe('#46 wins and next focus', () => {
  it('never more than 3 wins, and 1 or 2 focus cues, whatever the screen read', () => {
    for (const band of ['green', 'yellow', 'red', null] as const) {
      for (let n = 0; n <= GRADED_CHECKS.length; n++) {
        const v = winsAndFocus({ checks: all(band), priorities: GRADED_CHECKS.slice(0, n).map((c) => c.id) });
        expect(v.wins.length).toBeLessThanOrEqual(MAX_WINS);
        expect(v.focus.length).toBeGreaterThanOrEqual(1);
        expect(v.focus.length).toBeLessThanOrEqual(MAX_FOCUS);
      }
    }
    expect([MAX_WINS, MAX_FOCUS]).toEqual([3, 2]);
  });

  it('a clean screen: three wins, and one focus line that says to keep going', () => {
    const v = winsAndFocus({ checks: all('green'), priorities: [] });
    expect(v.wins).toHaveLength(3);
    expect(v.wins[0].line).toBe(WIN_WORDS[GRADED_CHECKS[0].id]);
    expect(v.focus).toEqual([{ id: 'keep', line: CUES_COPY.keep }]);
    expect(v.noWinsLine).toBeNull();
  });

  it('the focus cues are the screen\'s own priorities with the cue the card already shows', () => {
    const checks = all('green').map((c) => (c.id === 'ohs.kneeCave' ? { ...c, band: 'red' as const } : c.id === 'ohs.heelLift' ? { ...c, band: 'yellow' as const } : c));
    const v = winsAndFocus({ checks, priorities: ['ohs.kneeCave', 'ohs.heelLift', 'ohs.depth'] });
    expect(v.focus).toEqual([
      { id: 'ohs.kneeCave', line: CHECK_MEANING['ohs.kneeCave'], next: cueOf('ohs.kneeCave') },
      { id: 'ohs.heelLift', line: CHECK_MEANING['ohs.heelLift'], next: cueOf('ohs.heelLift') },
    ]);
    expect(v.wins.some((w) => w.id === 'ohs.kneeCave' || w.id === 'ohs.heelLift')).toBe(false);
  });

  it('a Green read at Low trust is not a win; a change counts first, and only when the reveal calls it a win', () => {
    const v = winsAndFocus({ checks: [{ id: 'ohs.depth', band: 'green' }], priorities: [], trust: [{ id: 'ohs.depth', level: 'low', reasons: ['dim'] }] });
    expect(v.wins).toEqual([]);
    expect(v.noWinsLine).toBe(CUES_COPY.noWins);
    const rows = revealRows({ checks: [{ id: 'sls.hipDrop', band: 'red' }] }, { checks: [{ id: 'sls.hipDrop', band: 'green' }], trust: [{ id: 'sls.hipDrop', level: 'high', reasons: [] }] });
    const w = winsAndFocus({ checks: [...all('green')], priorities: [] }, rows);
    expect(w.wins[0]).toEqual({ id: 'sls.hipDrop', line: `${WIN_WORDS['sls.hipDrop']} ${CUES_COPY.better}` });
    expect(w.wins.filter((x) => x.id === 'sls.hipDrop')).toHaveLength(1);     // not listed twice
  });

  it('says "postural assessment", and every line written for this pass is plain, clean wording', () => {
    expect(ASSESSMENT_NAME).toBe('postural assessment');
    expect(CUES_COPY.title).toContain('postural assessment');
    expect(REVEAL_COPY.noLast).toContain('postural assessment');
    const lines = [...Object.values(WIN_WORDS), ...Object.values(CUES_COPY), ...Object.values(REVEAL_COPY)];
    for (const line of lines) {
      expect(bannedIn(line), line).toEqual([]);
      expect(isPublishable(line), line).toBe(true);                    // the share cards' own honesty rule (lib/share/screen.ts)
      expect(line.length, line).toBeLessThanOrEqual(130);
      expect(line, line).not.toMatch(/\b(valgus|dorsiflexion|kinetic|proprioception|scapular|pronation|lumbar|thoracic)\b/i);
    }
    for (const c of GRADED_CHECKS) expect(WIN_WORDS[c.id as CheckId], c.id).toBeTruthy();
  });
});
