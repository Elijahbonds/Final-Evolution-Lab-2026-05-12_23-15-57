// ONE FACE (lane/one-face): the rule for a person's small picture, and where it is wired.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FEEL_KNOB_BY_ID, FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { FACE_COLOURS, FACE_SIZES, UI_ONE_FACE, faceColour, faceFontPx, faceInitials, facePicture, type FaceSize } from './face';

const lum = (hex: string): number => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a: string, b: string): number => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

describe('the switch', () => {
  it('ships off, one switch in Look, its constant in its file', () => {
    const k = FEEL_KNOB_BY_ID.get('ui.oneFace')!; expect(UI_ONE_FACE).toBe(0);
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([0, 0, 1, 1, 'Look']); expect(k.label).not.toMatch(/'/); expect(k.source).toBe('lib/people/face.ts UI_ONE_FACE');
    expect(FEEL_KNOBS.filter((x) => x.id === 'ui.oneFace').length).toBe(1);
  });
  it('each screen keeps what it drew before while it is off, and the feel panel is not pulled into every page', () => {
    const roster = readFileSync('components/coach/coach-queue/roster-strip.tsx', 'utf8'), tile = readFileSync('components/group-sessions-8/tile-grid.tsx', 'utf8'), frame = readFileSync('components/creator-platform/creator-frame.tsx', 'utf8');
    expect(roster).toContain('{oneFace ? <PersonFace name={r.name} size="md" /> : <span className={LOOK.avatar} aria-hidden>{initials(r.name)}</span>}');
    expect(tile).toContain('{oneFace ? <PersonFace name={peer.name} size="md" /> : ('); expect(tile).toContain('border-fel-cyan/40 bg-fel-bg text-sm font-bold text-fel-cyan');
    expect(frame).toContain('off={<OldProfilePhoto name={name} photoUrl={photoUrl} size={size} />}'); expect(frame).not.toMatch(/^'use client'/);
    const hook = readFileSync('lib/people/useOneFace.ts', 'utf8'); expect(hook).toContain("import('@/lib/feel-panel/feel')"); expect(hook).not.toMatch(/^import .*feel-panel/m);
    for (const f of ['lib/people/face.ts', 'components/people/person-face.tsx', 'components/people/one-face-switch.tsx']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/feel-panel\/(feel|knobs)'/);
  });
});

describe('initials', () => {
  it('first and last word; one word gives one letter; never empty', () => {
    expect(faceInitials('Maya Okafor')).toBe('MO'); expect(faceInitials('maya de la cruz')).toBe('MC'); expect(faceInitials('Elijah')).toBe('E');
    expect(faceInitials('  jo   park  ')).toBe('JP'); expect(faceInitials('sam_lee')).toBe('SL'); expect(faceInitials('a.b-c')).toBe('AC');
    expect(faceInitials('')).toBe('·'); expect(faceInitials(null)).toBe('·'); expect(faceInitials(undefined)).toBe('·'); expect(faceInitials('   ')).toBe('·');
  });
  it('whole characters in any script', () => { expect(faceInitials('Élodie Ñandú')).toBe('ÉÑ'); expect(faceInitials('李 小龙')).toBe('李小'); expect(faceInitials('🔥 Blaze')).toBe('🔥B'); expect(faceInitials('ßen')).toBe('SS'); });
});

describe('colour', () => {
  it('the same person is the same colour everywhere, whatever the case or spacing', () => {
    expect(faceColour('Maya Okafor')).toBe(faceColour('  maya   OKAFOR ')); expect(faceColour('Maya Okafor')).toBe(faceColour('Maya Okafor'));
    expect(FACE_COLOURS).toContain(faceColour(null)); expect(FACE_COLOURS).toContain(faceColour(''));
  });
  it('a roster is not one colour: forty names use every one of the eight', () => {
    const names = Array.from({ length: 40 }, (_, i) => `${'ABCDEFGHIJ'[i % 10]}${'aeiou'[i % 5]}n${i} ${'KLMNOPQRST'[(i * 3) % 10]}ee${i * 7}`);
    const used = new Set(names.map((n) => FACE_COLOURS.indexOf(faceColour(n)))); expect(used.size).toBe(8);
    const counts = [...used].map((u) => names.filter((n) => FACE_COLOURS.indexOf(faceColour(n)) === u).length); expect(Math.max(...counts)).toBeLessThanOrEqual(12);
  });
  it('every pair reads: letters on their colour at 7 to 1 or better, and each colour stands off the page', () => {
    expect(FACE_COLOURS.length).toBe(8); expect(new Set(FACE_COLOURS.map((c) => c.bg)).size).toBe(8);
    for (const c of FACE_COLOURS) { expect(c.bg).toMatch(/^#[0-9A-F]{6}$/); expect(contrast(c.bg, c.fg), c.bg).toBeGreaterThanOrEqual(7); expect(contrast(c.bg, '#050505'), c.bg).toBeGreaterThan(1.35); }
  });
});

describe('sizes and pictures', () => {
  it('five sizes, and two letters fit in each', () => {
    expect(Object.values(FACE_SIZES)).toEqual([24, 32, 48, 80, 160]);
    for (const s of Object.keys(FACE_SIZES) as FaceSize[]) { expect(faceFontPx(s)).toBeGreaterThanOrEqual(11); expect(faceFontPx(s) * 1.4, s).toBeLessThanOrEqual(FACE_SIZES[s] * 0.9 + 6); }
  });
  it('only an address a browser may load as a picture is one', () => {
    expect(facePicture('https://example.com/a.jpg')).toBe('https://example.com/a.jpg'); expect(facePicture(' /brand/a.jpg ')).toBe('/brand/a.jpg'); expect(facePicture('data:image/png;base64,AAAA')).toBeTruthy(); expect(facePicture('blob:https://x/1')).toBeTruthy();
    for (const bad of ['', '   ', null, undefined, 'javascript:alert(1)', 'http://example.com/a.jpg', '//evil.example/a.jpg', 'data:text/html;base64,AAAA', 'data:image/svg+xml;base64,AAAA', 'a.jpg']) expect(facePicture(bad), String(bad)).toBeNull();
  });
});
