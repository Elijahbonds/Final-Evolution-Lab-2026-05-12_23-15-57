// PASSION-1: the five-step coach setup's pure rules (lib/onboarding/coachSetup.ts) and the switch (lib/flags.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { isCoachSetupEnabled } from '../flags';
import { COACH_STEPS } from './coachFirstRun';
import {
  COACH_SETUP_COPY, COACH_SETUP_STEPS, OFFER_TEMPLATES, coachSetupAccess, coachSetupSteps, draftPackageBody,
  offerTemplateById, offerTemplatesFor, parsePriceDisplay,
} from './coachSetup';
import { parsePackageInput } from '../coach-business/packages';

const ORIGINAL = process.env.COACH_SETUP_ENABLED;
afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.COACH_SETUP_ENABLED;
  else process.env.COACH_SETUP_ENABLED = ORIGINAL;
});

const NOW = new Date(2026, 11, 2);
const Y = NOW.getFullYear();

describe('PASSION-1: COACH_SETUP_ENABLED', () => {
  it('is off unset and for every falsy spelling; on only for 1/true/on/yes (lib/flags.ts envOn)', () => {
    delete process.env.COACH_SETUP_ENABLED;
    expect(isCoachSetupEnabled()).toBe(false);
    for (const v of ['', '0', 'false', 'off', 'no', ' ']) {
      process.env.COACH_SETUP_ENABLED = v;
      expect(isCoachSetupEnabled(), v).toBe(false);
    }
    for (const v of ['1', 'true', 'TRUE', ' on ', 'yes']) {
      process.env.COACH_SETUP_ENABLED = v;
      expect(isCoachSetupEnabled(), v).toBe(true);
    }
  });

  it('leaves the three-step first run exactly as it was', () => {
    expect(COACH_STEPS.map((s) => s.id)).toEqual(['invite', 'template', 'session']);
  });
});

describe('PASSION-1: the five steps', () => {
  it('are brand, offer, price, invite, program, in that order, for a verified adult', () => {
    expect(COACH_SETUP_STEPS.map((s) => s.id)).toEqual(['brand', 'offer', 'price', 'invite', 'program']);
    expect(coachSetupSteps({ adult: true }).map((s) => s.id)).toEqual(['brand', 'offer', 'price', 'invite', 'program']);
  });

  it('a coach who is not an adult gets no price step and no 18+ 1:1 template', () => {
    expect(coachSetupSteps({ adult: false }).map((s) => s.id)).toEqual(['brand', 'offer', 'invite', 'program']);
    expect(offerTemplatesFor({ adult: false }).map((t) => t.id)).toEqual(['membership', 'challenge', 'team']);
    expect(offerTemplatesFor({ adult: true }).map((t) => t.id)).toEqual(['membership', 'challenge', 'one_on_one', 'team']);
    expect(draftPackageBody(offerTemplateById('membership')!, 4900, { adult: false })).toBeNull();
  });

  it('who may open it: verified adults; no year asks for it; teens and under 13 may not', () => {
    expect(coachSetupAccess(Y - 30, NOW)).toBe('open');
    expect(coachSetupAccess(null, NOW)).toBe('age_required');
    expect(coachSetupAccess(undefined, NOW)).toBe('age_required');
    expect(coachSetupAccess(Y - 18, NOW)).toBe('not_adult'); // exactly 18 by year may still be 17 (verifiedAdult)
    expect(coachSetupAccess(Y - 16, NOW)).toBe('not_adult');
    expect(coachSetupAccess(Y - 10, NOW)).toBe('not_adult');
  });
});

describe('PASSION-1: price display, no checkout', () => {
  it('reads a typed price as cents; empty is "coming later"; junk and out-of-range are refused', () => {
    expect(parsePriceDisplay('49')).toBe(4900);
    expect(parsePriceDisplay('$1,250.50')).toBe(125050);
    expect(parsePriceDisplay('')).toBeNull();
    expect(parsePriceDisplay(null)).toBeNull();
    for (const bad of ['abc', '0', '0.50', '-5', '49.999', '10000000']) expect(parsePriceDisplay(bad), bad).toBe('bad');
  });

  it('every template becomes a package the existing rules accept, and it is ALWAYS inactive (not listed, no checkout)', () => {
    for (const t of OFFER_TEMPLATES) {
      const body = draftPackageBody(t, 4900, { adult: true })!;
      expect(body.active).toBe(false);
      const parsed = parsePackageInput(body);
      expect(parsed.ok, t.id).toBe(true);
      if (parsed.ok) expect(parsed.value.active).toBe(false);
      expect(t.kind).not.toBe('team_fee');
    }
  });
});

describe('PASSION-1: copy rules', () => {
  const all = [
    ...Object.values(COACH_SETUP_COPY),
    ...COACH_SETUP_STEPS.flatMap((s) => [s.title, s.line]),
    ...OFFER_TEMPLATES.flatMap((t) => [t.label, t.line, t.title, t.summary, ...t.includes]),
  ].join('\n');

  it('names none of the barred outside brands and makes no diagnosis or clinical claim', () => {
    // The four outside brands the copy rule bars, spelled backwards so the names themselves never enter the repo.
    for (const b of ['SMF', 'AMFS', 'MSAN', 'SOXE'].map((x) => [...x].reverse().join(''))) {
      expect(all, 'barred brand').not.toMatch(new RegExp(`\\b${b}\\b`, 'i'));
    }
    expect(all).not.toMatch(/diagnos|clinical/i);
  });

  it('makes no income promise', () => {
    expect(all).not.toMatch(/\$\s?\d[\d,]*k?\s*(in|per|a)\s*\d*\s*(days?|weeks?|months?)|\bearn|income|six.figure|passive/i);
  });

  it('marks the 1:1 template 18+ in its own words', () => {
    const one = offerTemplateById('one_on_one')!;
    expect(one.adultOnly).toBe(true);
    expect(one.label).toContain('18+');
    expect(one.summary).toMatch(/18 and over/);
  });
});
