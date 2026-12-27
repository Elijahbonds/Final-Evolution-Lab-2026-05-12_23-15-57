import { describe, expect, it } from 'vitest';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import {
  CLEAN_COMBAT_RULES,
  COMBAT_FEEL_RELEASE_CUE,
  COMBAT_FEEL_TELL_COLORS,
} from './barsTuning';

// Patterns matching content.test.ts:27-29
const GUNS = /\b(gun|guns|rifle|pistol|shotgun|sniper|bullet|ammo|firearm|revolver|smg|reload|grenade|rocket launcher)\b/i;
const FEEL = /(kamehameha|rasengan|chidori|hadou?ken|shoryuken|keyblade|heartless|chakra|bankai|spirit bomb|bullet time|the one|agent smith|sephiroth|sonic|tails|knuckles|eragon|saphira|brisingr|tarnished|malenia)/i;

describe('FEL Quality Phase 3 Slice 1 — #66 Clean-combat rules (CC-1..CC-5)', () => {
  it('all new feel ids, tags, labels, and hints pass no-gun and no-borrowed-name patterns', () => {
    const knob = FEEL_KNOBS.find((k) => k.id === 'combat.feel')!;
    const texts = [
      knob.id,
      knob.label,
      knob.hint,
      COMBAT_FEEL_RELEASE_CUE.cue,
      COMBAT_FEEL_RELEASE_CUE.tag,
      ...Object.values(COMBAT_FEEL_TELL_COLORS),
      ...CLEAN_COMBAT_RULES.allowedEffects,
      ...CLEAN_COMBAT_RULES.geometricShapes,
    ];
    for (const s of texts) {
      expect(s, s).not.toMatch(GUNS);
      expect(s, s).not.toMatch(FEEL);
    }
  });

  it('"now" and rim colours differ from lock reticle colours (#e6fbff, #ffb347)', () => {
    const reticleColors = new Set(['#e6fbff', '#ffb347']);
    expect(reticleColors.has(COMBAT_FEEL_TELL_COLORS.preRim.toLowerCase())).toBe(false);
    expect(reticleColors.has(COMBAT_FEEL_TELL_COLORS.now.toLowerCase())).toBe(false);
    expect(COMBAT_FEEL_TELL_COLORS.now.toLowerCase()).not.toBe(COMBAT_FEEL_TELL_COLORS.preFill.toLowerCase());
  });

  it('normative clean-combat rules declare geometric shapes only and reduced-motion no-flash', () => {
    expect(CLEAN_COMBAT_RULES.geometricShapes).toEqual(['sector', 'rectangle', 'disc', 'ring']);
    expect(CLEAN_COMBAT_RULES.reducedMotionNoFlash).toBe(true);
    expect(CLEAN_COMBAT_RULES.forbidden).toContain('blood');
    expect(CLEAN_COMBAT_RULES.forbidden).toContain('gore');
    expect(CLEAN_COMBAT_RULES.forbidden).toContain('lingering-body');
    expect(CLEAN_COMBAT_RULES.forbidden).toContain('firearm');
  });
});
