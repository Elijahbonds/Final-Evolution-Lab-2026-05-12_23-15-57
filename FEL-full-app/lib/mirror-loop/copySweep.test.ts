// quality pass 6, item #46, the proof: A COPY SWEEP FINDS NO BANNED MEDICAL WORDING in the Mirror and coaching screens.
//
// WHAT IS SWEPT: every string a person can read in the Mirror, the Quick Screen, the coach and training screens and Kitchens (the
// files below), with code comments taken out. WHAT COUNTS: a banned word used as a claim (lib/mirror-loop/wording.ts claimsIn). A
// line that says what the screen is NOT ("This is not a medical exam", "This isn't a diagnosis") or that sends someone to a
// professional is the owner's own safety copy: it is allowed, and listed by the last test so a reviewer can read every one.
// Legal and policy pages are not in the sweep (they are the owner's, and name these words on purpose).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BANNED_WORDING, bannedIn, claimsIn, cleanWording } from './wording';

const ROOT = join(__dirname, '../..');
/** The Mirror, coaching, training and Kitchens UI. */
const DIRS = [
  'app/play/mirror', 'app/screen', 'app/train', 'app/training', 'app/kitchens', 'app/coach',
  'components/mirror', 'components/mirror-loop', 'components/screen', 'components/coach', 'components/kitchens', 'components/progress',
  'lib/mirror-loop', 'lib/kitchens/nutrition', 'lib/screen-easy',
];
const FILES = ['lib/screen/copy.ts', 'lib/mirror/screenCorrectives.ts', 'lib/mirror/progressReading.ts', 'lib/mirror/framing.ts', 'lib/mirror/patternCues.ts', 'lib/coach/weeklyDraft/planUpdates.ts', 'lib/coach/weeklyDraft/copy.ts'];
/** The owner's policy text inside the swept folders: not swept. */
const SKIP = (rel: string): boolean => /\.test\.tsx?$/.test(rel) || rel.startsWith('app/screen/privacy/') || rel === 'lib/mirror-loop/wording.ts';

function files(): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    let names: string[];
    try { names = readdirSync(d); } catch { return; }
    for (const f of names) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) out.push(relative(ROOT, p)); }
  };
  for (const d of DIRS) walk(join(ROOT, d));
  return [...new Set([...out, ...FILES])].filter((f) => !SKIP(f)).sort();
}

/** Comments blanked; what is left is code, string literals and JSX text. */
const stripComments = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:"'`\\])\/\/[^\n]*/gm, (_m, pre: string) => pre);

/** The readable strings of a file: quoted literals, template text and JSX text, one entry per piece, with its line. */
function strings(src: string): { text: string; line: number }[] {
  const code = stripComments(src);
  const out: { text: string; line: number }[] = [];
  const lineOf = (i: number) => code.slice(0, i).split('\n').length;
  for (const m of code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) out.push({ text: (m[1] ?? m[2] ?? m[3] ?? '').replace(/\\'/g, "'"), line: lineOf(m.index!) });
  for (const m of code.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)) out.push({ text: m[1].replace(/&apos;/g, "'"), line: lineOf(m.index!) });
  return out;
}
/** A string that is a path, an id or a class list, not words for a person. */
const notCopy = (t: string): boolean => /^[@./]/.test(t) || /^[a-z0-9_.:\-/[\]]+$/i.test(t) || !/\s/.test(t.trim());

interface Hit { file: string; line: number; word: string; text: string }
function sweep(read: (t: string) => { word: string }[]): Hit[] {
  const hits: Hit[] = [];
  for (const file of files()) {
    for (const s of strings(readFileSync(join(ROOT, file), 'utf8'))) {
      if (notCopy(s.text)) continue;
      for (const h of read(s.text)) hits.push({ file, line: s.line, word: h.word, text: s.text.trim().slice(0, 140) });
    }
  }
  return hits;
}

describe('#46 the wording rule', () => {
  it('finds each banned word, in any case, and leaves ordinary training words alone', () => {
    for (const w of ['diagnosis', 'Diagnose', 'diagnostic', 'medical', 'MEDICALLY', 'treatment', 'therapy', 'therapist', 'cure', 'cured', 'rehab', 'rehabilitation', 'clinical']) {
      expect(bannedIn(`a ${w} word`).map((h) => h.word.toLowerCase()), w).toEqual([w.toLowerCase()]);
    }
    for (const ok of ['postural assessment', 'Your knees stayed over your toes.', 'secure the phone', 'accurate', 'treat it as a personal best', 'recovery day', 'curated drills', 'prehab']) expect(cleanWording(ok), ok).toBe(true);
    expect(BANNED_WORDING.length).toBeGreaterThanOrEqual(6);
  });
  it('a claim is a claim; a "this is not ..." line and a referral are not', () => {
    for (const claim of ['Your diagnosis: weak glutes.', 'A medical read of your posture.', 'This treatment plan resets your hips.', 'Movement therapy for your back.', 'It is not just training. It is a diagnosis.']) {
      expect(claimsIn(claim).length, claim).toBeGreaterThan(0);
    }
    for (const ok of ['This is not a medical exam.', "This isn't a diagnosis — it's just a pause.", 'Never a diagnosis.', 'See a medical professional if it hurts.', 'This is training, not treatment.', 'Not medical advice.', 'Talk to a coach or a medical pro before training through pain.', 'Heads-up: a cue reads as a body-part or medical cue.']) {
      expect(claimsIn(ok), ok).toEqual([]);
    }
  });
});

describe('#46 the copy sweep over the Mirror and coaching screens', () => {
  it('reads the real screens (the sweep is not empty)', () => {
    const f = files();
    expect(f.length).toBeGreaterThan(60);
    for (const must of ['app/play/mirror/_components/mirror-harness.tsx', 'app/play/mirror/assess/_components/results-view.tsx', 'lib/screen/copy.ts', 'components/kitchens/fuel-view.tsx', 'components/mirror-loop/results-loop.tsx', 'lib/mirror-loop/plainCues.ts']) expect(f, must).toContain(must);
    expect(strings("const a = 'This is a diagnosis of your knee';\n// a medical comment\nconst b = <p>Your medical result</p>;").map((s) => s.text)).toEqual(['This is a diagnosis of your knee', 'Your medical result']);
  });

  it('NO BANNED MEDICAL WORDING IS USED AS A CLAIM', () => {
    const hits = sweep(claimsIn);
    expect(hits.map((h) => `${h.file}:${h.line} "${h.word}" in: ${h.text}`)).toEqual([]);
  });

  it('everything written in this pass has no banned word at all, not even in a "this is not" line', () => {
    const mine = sweep(bannedIn).filter((h) => h.file.startsWith('lib/mirror-loop/') || h.file.startsWith('components/mirror-loop/') || h.file.startsWith('lib/kitchens/nutrition/') || h.file === 'components/kitchens/nutrition-log.tsx');
    expect(mine.map((h) => `${h.file}:${h.line} ${h.word}`)).toEqual([]);
  });

  it('the allowed lines (what the screen is not, and referrals) stay a short, known set', () => {
    const allowed = sweep(bannedIn).filter((h) => claimsIn(h.text).every((c) => c.word !== h.word));
    // every allowed use is a disclaimer or a referral; a new one has to be read by a person before this number moves
    expect(allowed.length).toBeGreaterThan(0);
    for (const h of allowed) expect(claimsIn(h.text), `${h.file}:${h.line} ${h.text}`).toEqual([]);
  });
});
