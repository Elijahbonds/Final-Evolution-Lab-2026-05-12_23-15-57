import { afterEach, describe, expect, it } from 'vitest';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { phase6AudioAllowed } from './phase6Guard';
import { P6_PLANT_WEIGHT, plantWeightOn } from './plantWeightSfx';
import { P6_CUT_SQUEAKS, cutSqueaksOn } from './cutSqueakSfx';
import { P6_RIM_NET_SFX, rimNetSfxOn } from './rimNetSfx';
import { P6_COMBAT_LAYERS, combatLayersOn } from './combatImpactSfx';
import { P6_CROWD_MUSIC_DYN, crowdMusicDynOn } from './crowdMusicDyn';
import { P6_MIX_PHONE_ORDER, mixPhoneOrderOn } from './mixPhoneOrder';

const setFeel = (id: string, v: number) => {
  setFeelUser(true);
  setFeelSession(null);
  setFeelOverride(id, v);
};

const PHASE6_KNOBS = [
  ['audio.p6PlantWeight', P6_PLANT_WEIGHT, plantWeightOn],
  ['audio.p6CutSqueaks', P6_CUT_SQUEAKS, cutSqueaksOn],
  ['audio.p6RimNetSfx', P6_RIM_NET_SFX, rimNetSfxOn],
  ['audio.p6CombatLayers', P6_COMBAT_LAYERS, combatLayersOn],
  ['audio.p6CrowdMusicDyn', P6_CROWD_MUSIC_DYN, crowdMusicDynOn],
  ['audio.p6MixPhoneOrder', P6_MIX_PHONE_ORDER, mixPhoneOrderOn],
] as const;

describe('FEL Quality Phase 6 Audio switches & guard (#31–#36)', () => {
  afterEach(() => {
    resetFeelForTests();
  });

  it('registers all 6 net-new Phase 6 Audio knobs with clean labels: five ship 1 (owner, 2026-12-30), the rim sounds 0 (hoops.rimNetFeelOn is the one that is on)', () => {
    for (const [id, defVal, reader] of PHASE6_KNOBS) {
      const k = FEEL_KNOB_BY_ID.get(id);
      expect(k, id).toBeDefined();
      const ships = id === 'audio.p6RimNetSfx' ? 0 : 1;
      expect(k!.def, id).toBe(ships);
      expect(defVal, id).toBe(ships);
      expect(reader(), id).toBe(ships === 1);
      expect(k!.label).not.toMatch(/['<>&]/);
    }
  });

  it('turns ON at 1 and OFF at 0', () => {
    for (const [id, , reader] of PHASE6_KNOBS) {
      setFeel(id, 1);
      expect(reader(), id).toBe(true);
      setFeel(id, 0);
      expect(reader(), id).toBe(false);
    }
  });

  it('blocks Venice dunk, dunkduel, Karate Endless, physics arenas, and empty ids (case-insensitive)', () => {
    for (const blocked of [
      'dunk',
      'DUNK',
      ' dunk ',
      'dunkduel',
      'karate',
      'karate_endless',
      'karate-endless',
      'karateendless',
      'karateendlessmode',
      'physics_arena_01',
      '',
      '   ',
      null,
      undefined,
    ]) {
      expect(phase6AudioAllowed(blocked), String(blocked)).toBe(false);
    }
  });

  it('allows non-dunk, non-Karate-Endless modes', () => {
    for (const allowed of ['onevone', 'threevthree', 'threepoint', 'karate-vs', 'adventure', 'volleyball', 'skateboard']) {
      expect(phase6AudioAllowed(allowed), allowed).toBe(true);
    }
  });
});
