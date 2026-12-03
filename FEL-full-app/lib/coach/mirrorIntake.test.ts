// PASSION-3: the Mirror intake's pure rules (lib/coach/mirrorIntake.ts) and its switch (lib/flags.ts).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isCoachMirrorIntakeEnabled } from '../flags';
import { DISCLAIMER } from '@/lib/screen/copy';
import { INTAKE_COPY, MIRROR_INTAKE_HREF, TEEN_FREE_LINK, intakeAccess, intakeNextStep } from './mirrorIntake';

const ORIGINAL = process.env.COACH_MIRROR_INTAKE_ENABLED;
afterEach(() => { if (ORIGINAL === undefined) delete process.env.COACH_MIRROR_INTAKE_ENABLED; else process.env.COACH_MIRROR_INTAKE_ENABLED = ORIGINAL; });

const NOW = new Date(2026, 11, 2);
const Y = NOW.getFullYear();
const ROOT = join(__dirname, '..', '..');

describe('PASSION-3: COACH_MIRROR_INTAKE_ENABLED', () => {
  it('is off unset and for every falsy spelling; on only for 1/true/on/yes', () => {
    delete process.env.COACH_MIRROR_INTAKE_ENABLED;
    expect(isCoachMirrorIntakeEnabled()).toBe(false);
    for (const v of ['', '0', 'false', 'off', 'no']) { process.env.COACH_MIRROR_INTAKE_ENABLED = v; expect(isCoachMirrorIntakeEnabled(), v).toBe(false); }
    for (const v of ['1', 'true', ' ON ', 'yes']) { process.env.COACH_MIRROR_INTAKE_ENABLED = v; expect(isCoachMirrorIntakeEnabled(), v).toBe(true); }
  });
});

describe('PASSION-3: who may enter', () => {
  it('verified adult = open; 13–17 (and exactly 18 by year) = teen; under 13 = blocked; no year = age step', () => {
    expect(intakeAccess(Y - 30, NOW)).toBe('open');
    expect(intakeAccess(Y - 18, NOW)).toBe('teen');
    expect(intakeAccess(Y - 15, NOW)).toBe('teen');
    expect(intakeAccess(Y - 10, NOW)).toBe('blocked');
    expect(intakeAccess(Y - 13, NOW)).toBe('blocked');
    expect(intakeAccess(null, NOW)).toBe('age_required');
    expect(intakeAccess(undefined, NOW)).toBe('age_required');
  });

  it('a teen is sent to free training, never to the screen or the intake', () => {
    expect(TEEN_FREE_LINK.href).toBe('/train');
    expect(MIRROR_INTAKE_HREF).toBe('/welcome/mirror-intake');
  });
});

describe('PASSION-3: the next step is the screen\'s own lane pick', () => {
  it('no result = run the screen; no pick = retake; a lane = that lane\'s free program page', () => {
    expect(intakeNextStep(null)).toEqual({ kind: 'none' });
    expect(intakeNextStep({ lane: null })).toEqual({ kind: 'retake' });
    expect(intakeNextStep({ lane: 'bogus' })).toEqual({ kind: 'retake' });
    expect(intakeNextStep({ lane: 'posture' })).toEqual({ kind: 'program', lane: 'posture', name: 'Static & Dynamic Posture', href: '/screen/program/posture' });
  });
});

describe('PASSION-3: no new camera, upload, grader or data path', () => {
  const files = ['lib/coach/mirrorIntake.ts', 'components/mirror/mirror-intake.tsx', 'app/welcome/mirror-intake/page.tsx']
    .map((f) => readFileSync(join(ROOT, f), 'utf8'));

  it('never opens a camera, fetches, uploads or stores anything itself', () => {
    for (const src of files) {
      expect(src).not.toMatch(/getUserMedia|MediaRecorder|<video|fetch\(|XMLHttpRequest|sendBeacon|localStorage|indexedDB|setItem\(|removeItem\(|FormData|signOwnPut|\$executeRaw|\.create\(|\.update\(|\.upsert\(/);
      // Cyber F2: the wider list (the client half is also run for real in tests/passion-3/mirror-intake-client.test.tsx).
      expect(src).not.toMatch(/navigator\.|new Image|window\.open|\blocation\b|document\.cookie|\bconsole\.|dangerouslySetInnerHTML|new WebSocket|EventSource|\bimport\(|\.submit\(|\bgtag\b|\banalytics\b/i);
    }
  });

  it('reads the device result only through the screen\'s own reader, and links only to the existing screen', () => {
    const client = files[1];
    expect(client).toContain("from '@/lib/screen/store'");
    expect(client).toMatch(/recall\(tabStorage\(\)\)/);
    expect(client).toContain('href={ASSESS_PATH}');
  });
});

describe('PASSION-3: copy rules', () => {
  const all = [...Object.values(INTAKE_COPY).flat()].join('\n');
  // The one place "medical" may appear is the Quick Screen's own line, reused word for word (Cyber F7). Everything else is checked without it.
  const rest = all.split(DISCLAIMER).join('');
  it('says postural assessment; no diagnosis, clinical, injury, treatment, pain or cure language', () => {
    expect(all).toMatch(/postural assessment/);
    expect(rest).not.toMatch(/diagnos|clinical|injur|treat|\bpain\b|\bcure|medical|therap/i);
  });
  it('carries the screen\'s own "not a medical exam" line, reused exactly, and nothing stronger', () => {
    expect(INTAKE_COPY.disclaimer).toBe(DISCLAIMER);
    expect(DISCLAIMER).toBe('This is a free movement check, not a medical exam.');
    expect(all).toContain(DISCLAIMER);
  });
  it('is honest about the link: the page opened is the only thing a click tells us; never "nothing is saved" (Cyber F3)', () => {
    expect(all).toContain('tells us which program page you opened, nothing more');
    expect(all).not.toMatch(/nothing is uploaded or saved|saved to your account/i);
    expect(all).toMatch(/never uploaded/);
  });
  it('names none of the barred outside brands, and makes no income promise', () => {
    for (const b of ['SMF', 'AMFS', 'MSAN', 'SOXE'].map((x) => [...x].reverse().join(''))) expect(all).not.toMatch(new RegExp(`\\b${b}\\b`, 'i'));
    expect(all).not.toMatch(/\bearn|income|coming soon|\bTBD\b/i);
  });
  it('the coach preview grants nothing', () => {
    expect(INTAKE_COPY.coachPreview).toMatch(/does not unlock selling or 1:1 booking/);
  });
});
