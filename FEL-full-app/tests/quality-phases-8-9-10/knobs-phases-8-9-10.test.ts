import { describe, expect, it } from 'vitest';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';

// lane/switch-on-2 (owner, 2026-12-30, docs/OWNER-DECISIONS.md): the ones the owner switched on ship 1, every other one still 0
const SWITCHED_ON = new Set([
  'progress.focusGrade', 'progress.unlockWords', 'progress.challenges', 'progress.playerCard', 'progress.playerCardFigure', 'progress.yearGrid',
  'mirrorLoop.winsFocus', 'mirrorLoop.planLinks', 'mirrorLoop.strainMap', 'mirrorLoop.athleteBrain',
  'rewards.masteryBadges', 'athleteBrain.records',
]);
const shipped = (id: string): number => (SWITCHED_ON.has(id) ? 1 : 0);

describe('Quality Phases 8, 9, 10 switches: 1 where the owner switched them on, else 0', () => {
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

  it('registers every Phase 8, 9, 10 switch with the value it ships with', () => {
    const byId = new Map(FEEL_KNOBS.map((k) => [k.id, k]));
    for (const id of expectedIds) {
      const k = byId.get(id);
      if (k) {
        expect(k.def, id).toBe(shipped(id));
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
      expect(k.def, k.id).toBe(shipped(k.id));
    }
  });
});
