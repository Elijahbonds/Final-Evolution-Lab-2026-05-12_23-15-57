import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  REVIEWERS, approvalBlockers, approve, isApproved, publicWords, rowProblems, wordsHash, type Citation, type WordsRow,
} from './shape';

// Placeholder text on purpose: this file holds no exercise words and no real source.
const cite = (over: Partial<Citation> = {}): Citation => ({
  tier: 'B', title: 'TITLE', authors: 'AUTHORS', year: 2020, publishedBy: 'PUBLISHER', locator: 'LOCATOR',
  supports: ['setup', 'cues', 'faults', 'cautions'], note: 'NOTE', opened: true, openedOn: '2026-12-26', ...over,
});
const row = (over: Partial<WordsRow> = {}): WordsRow => ({
  exerciseId: 'example-id', batch: 'example-batch',
  words: { setup: 'SETUP', cues: ['CUE ONE', 'CUE TWO'], faults: [{ fault: 'FAULT', fix: 'FIX' }], cautions: ['CAUTION'] },
  citations: [cite()], status: 'ready', writtenBy: 'agent', reviewer: null, approvedOn: null, approvedHash: null, ...over,
});
const approved = (r: WordsRow = row()): WordsRow => {
  const a = approve(r, 'owner', '2026-12-27');
  if (!a.ok) throw new Error(a.why.join('; '));
  return a.row;
};

describe('library words: unapproved words never reach a player', () => {
  it('every status but approved gives null', () => {
    for (const status of ['draft', 'ready', 'changes', 'rejected'] as const) {
      expect(publicWords(row({ status })), status).toBeNull();
    }
    expect(publicWords(null)).toBeNull();
    expect(publicWords(undefined)).toBeNull();
  });
  it('an approved row gives its words, as a copy', () => {
    const a = approved();
    const w = publicWords(a);
    expect(w).toEqual(a.words);
    w!.cues.push('ADDED');
    expect(a.words.cues).toHaveLength(2);
  });
  it('the word "approved" typed into a row is not an approval', () => {
    expect(publicWords(row({ status: 'approved' }))).toBeNull();
    expect(publicWords(row({ status: 'approved', reviewer: 'owner', approvedOn: '2026-12-27' }))).toBeNull();                 // no hash
    expect(publicWords(row({ status: 'approved', reviewer: 'owner', approvedOn: '2026-12-27', approvedHash: 'deadbeef' }))).toBeNull();
    expect(publicWords({ ...approved(), reviewer: 'agent' })).toBeNull();
    expect(publicWords({ ...approved(), reviewer: null })).toBeNull();
    expect(publicWords({ ...approved(), approvedOn: null })).toBeNull();
  });
  it('one changed letter after approval makes it a draft again', () => {
    const a = approved();
    expect(isApproved(a)).toBe(true);
    expect(publicWords({ ...a, words: { ...a.words, setup: 'SETUp' } })).toBeNull();
    expect(publicWords({ ...a, words: { ...a.words, cues: ['CUE ONE'] } })).toBeNull();
    expect(publicWords({ ...a, words: { ...a.words, faults: [{ fault: 'FAULT', fix: 'FIX.' }] } })).toBeNull();
    expect(publicWords({ ...a, words: { ...a.words, cautions: [] } })).toBeNull();
  });
  it('taking a source away after approval hides the words', () => {
    const a = approved();
    expect(publicWords({ ...a, citations: [] })).toBeNull();
    expect(publicWords({ ...a, citations: [cite({ opened: false, openedOn: null })] })).toBeNull();
  });
  it('the same words always hash the same, and different words differ', () => {
    expect(wordsHash(row().words)).toBe(wordsHash(row().words));
    expect(wordsHash(row().words)).toMatch(/^[0-9a-f]{8}$/);
    expect(wordsHash({ ...row().words, setup: 'OTHER' })).not.toBe(wordsHash(row().words));
    // moving a line from one field to another is a change
    expect(wordsHash({ setup: 'A', cues: ['B'], faults: [], cautions: [] })).not.toBe(wordsHash({ setup: 'A', cues: [], faults: [], cautions: ['B'] }));
  });
});

describe('library words: who approves, and what blocks it', () => {
  it('only the owner approves, for now', () => {
    expect([...REVIEWERS]).toEqual(['owner']);
    for (const who of ['agent', 'coach', '', 'Owner', 'claude']) expect(approve(row(), who, '2026-12-27').ok, who).toBe(false);
    expect(approve(row(), 'owner', '2026-12-27').ok).toBe(true);
  });
  it('only a row marked ready can be approved', () => {
    for (const status of ['draft', 'changes', 'rejected', 'approved'] as const) expect(approve(row({ status }), 'owner', '2026-12-27').ok, status).toBe(false);
    expect(approve(row(), 'owner', 'tomorrow').ok).toBe(false);
  });
  it('no source, no approval', () => {
    expect(approvalBlockers(row({ citations: [] }))).toContain('no source');
    expect(approve(row({ citations: [] }), 'owner', '2026-12-27').ok).toBe(false);
  });
  it('a source nobody opened blocks approval', () => {
    const r = row({ citations: [cite(), cite({ opened: false, openedOn: null })] });
    expect(approvalBlockers(r)).toContain('a source was not opened');
  });
  it('tier C alone is not enough', () => {
    expect(approvalBlockers(row({ citations: [cite({ tier: 'C' })] }))).toContain('no tier A or B source');
    expect(approvalBlockers(row({ citations: [cite({ tier: 'C' }), cite({ tier: 'A' })] }))).toEqual([]);
  });
  it('the cues, the faults and the cautions each need a source behind them', () => {
    expect(approvalBlockers(row({ citations: [cite({ supports: ['setup'] })] }))).toEqual(['the cues have no source', 'the faults have no source', 'the cautions have no source']);
    const noExtras = row({ words: { setup: 'SETUP', cues: ['CUE'], faults: [], cautions: [] }, citations: [cite({ supports: ['cues'] })] });
    expect(approvalBlockers(noExtras)).toEqual([]);
  });
});

describe('library words: the shape', () => {
  it('a sound row has no problems', () => {
    expect(rowProblems(row())).toEqual([]);
  });
  it('names what is wrong', () => {
    expect(rowProblems(null)).toEqual(['row: missing']);
    expect(rowProblems(row({ exerciseId: ' ' }))).toContain('exerciseId: empty');
    expect(rowProblems(row({ status: 'live' as never }))[0]).toMatch(/^status:/);
    expect(rowProblems(row({ words: { setup: '', cues: [], faults: [{ fault: 'x', fix: '' }], cautions: [''] } }))).toHaveLength(4);
    expect(rowProblems(row({ words: { setup: 'S', cues: ['1', '2', '3', '4'], faults: [], cautions: [] } }))).toEqual(['words.cues: 1 to 3 lines, none empty']);
    expect(rowProblems(row({ citations: [cite({ tier: 'D' as never, year: 1800, supports: [], title: '' })] }))).toHaveLength(4);
    expect(rowProblems(row({ citations: [cite({ opened: true, openedOn: null })] }))).toEqual(['citations[0].openedOn: the day it was opened']);
    expect(rowProblems(row({ citations: 'none' as never }))).toContain('citations: a list');
  });
});

describe('library words: nothing reads this folder, and no words are in the repo yet', () => {
  const skip = new Set(['node_modules', '.next', '.git', 'public', 'docs']);
  const walk = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir) : []).flatMap((name) => {
    if (skip.has(name)) return [];
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return walk(p);
    return /\.(ts|tsx|mts|js|mjs|json)$/.test(name) ? [p] : [];
  });

  it('no page, component, route or library file imports the words folder or its data', () => {
    const users = ['app', 'components', 'lib', 'scripts'].flatMap(walk)
      .map((f) => f.replace(/\\/g, '/'))
      // lib/nav/modules.test.ts names this folder in its list of modules that nothing imports yet: that is not a reader.
      .filter((f) => !f.startsWith('lib/library-words/') && f !== 'lib/nav/modules.test.ts' && /\.(ts|tsx|mts|js|mjs)$/.test(f))
      .filter((f) => /library-words/.test(readFileSync(f, 'utf8')));
    expect(users).toEqual([]);
  }, 60_000);

  it('every words file that exists holds only sound rows, and every row marked approved really is', () => {
    // data/library-words/<batch>.json: a list of rows. None exists today. When one does, this test reads it.
    const files = walk('data/library-words').filter((f) => f.endsWith('.json'));
    for (const f of files) {
      const rows = JSON.parse(readFileSync(f, 'utf8')) as WordsRow[];
      expect(Array.isArray(rows), f).toBe(true);
      for (const r of rows) {
        expect(rowProblems(r), `${f} ${r?.exerciseId}`).toEqual([]);
        if (r.status === 'approved') expect(isApproved(r), `${f} ${r.exerciseId}: marked approved but is not`).toBe(true);
      }
    }
    expect(files.length).toBeGreaterThanOrEqual(0);
  });

  it('the words never sit under data/library, where the library would load them as exercises', () => {
    expect(existsSync('data/library/words')).toBe(false);
    expect(existsSync('data/library/library-words')).toBe(false);
  });
});
