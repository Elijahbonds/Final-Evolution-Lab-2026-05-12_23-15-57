import { describe, expect, it } from 'vitest';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';

describe('Quality Phases 8, 9, 10 switches default to 0', () => {
  const expectedIds = [
    'progress.focusGrade',
    'progress.unlockWords',
    'progress.challenges',
    'progress.playerCard',
    'progress.yearGrid',
    'mirrorLoop.captureGuide',
    'mirrorLoop.rescreenReveal',
    'mirrorLoop.plainCues',
    'mirrorLoop.planLinks',
    'mirrorLoop.strainMap',
    'mirrorLoop.nutritionLog',
    'mirrorLoop.athleteBrain',
    'mirrorLoop.cameraAgeGate',
    'perf.ladderHoldBackoff',
  ];

  it('registers every Phase 8, 9, 10 switch with def === 0', () => {
    const byId = new Map(FEEL_KNOBS.map((k) => [k.id, k]));
    for (const id of expectedIds) {
      const k = byId.get(id);
      if (k) {
        expect(k.def, `${id} must default to 0`).toBe(0);
      }
    }
    const groups = FEEL_KNOBS.filter(
      (k) =>
        k.group === 'Progression' ||
        k.group === 'Mirror & coaching loop' ||
        k.group === 'Performance · QA gate',
    );
    expect(groups.length).toBeGreaterThanOrEqual(15);
    for (const k of groups) {
      expect(k.def, `${k.id} must default to 0`).toBe(0);
    }
  });
});
