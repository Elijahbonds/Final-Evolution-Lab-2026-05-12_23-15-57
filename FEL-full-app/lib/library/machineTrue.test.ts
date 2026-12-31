// The machine's own movement and the long band (lane/workout-moves, 2026-12-31).
import { describe, expect, it } from 'vitest';
import { demoClipFor, DEMO_CLIPS, PROP_SHAPES } from './demo';
import { bandClip, bandHolds, PULLEY, rigFor, RIG_CLIPS } from './rigs';
import { BAND_CHECK, BAND_WAYS, LONG_BAND_KIT, longBandFor, PARTNER_FOR_ANCHOR, takesLongBand, withBandKit } from './longBand';
import { loadLibraryFiles } from './files';
import { handGear } from './heldGearKnob';
import { EXERCISE_CLIPS } from '../babylon/anim/authored/exercise';
import { OWNER_ENTRIES } from '../../scripts/library/ownerEntries';
import { EQUIPMENT_IDS } from './vocab';

const all = loadLibraryFiles(), shown = all.filter((e) => e.review.status === 'approved'), byId = (id: string) => all.find((e) => e.id === id)!;
const KIT = ['machine', 'cable', 'sled', 'strongman', 'treadmill', 'bike'];

describe('what the owner said the two are', () => {
  it("Conan's Wheel is a loaded carry", () => {
    const e = byId('conans-wheel'); expect([e.family, e.pattern, e.equipment]).toEqual(['carry', 'carry', ['strongman']]); expect(demoClipFor(e)).toBe('ex_carry_zercher'); expect(rigFor(e, 'ex_carry_zercher')?.key).toBe('wheel');
    expect(`${e.setup} ${e.cues.join(' ')}`).toMatch(/elbows/); expect(`${e.setup} ${e.cues.join(' ')}`).not.toMatch(/ab wheel|roll/i);
  });
  it('the Barbell Hack Squat is the machine', () => { const e = byId('barbell-hack-squat'); expect(e.equipment).toEqual(['machine', 'plate']); expect(demoClipFor(e)).toBe('ex_hack_squat'); expect(rigFor(e, 'ex_hack_squat')?.key).toBe('hack'); expect(e.demo.imageRef).toBeNull(); });
  it('the files on disk say what the owner entries say', () => { for (const [id, own] of Object.entries(OWNER_ENTRIES)) expect(byId(id), id).toMatchObject(own); });
});

describe('a machine exercise is shown on its machine', () => {
  // THIS LIST ONLY SHRINKS: five cable exercises no loop shows yet
  const NO_LOOP = ['Bosu Ball Cable Crunch With Side Bends', 'Cable Incline Pushdown', 'Cable Judo Flip', 'Cable Russian Twists', 'One-Arm High-Pulley Cable Side Bends'];
  // the prop drawn under the loop is the whole machine
  const PROP_IS_IT = new Set(['ex_bike', 'ex_bike_recumbent', 'ex_row_machine', 'ex_glute_ham_raise', 'ex_reverse_hyper', 'ex_chest_row']);
  const kit = shown.filter((e) => KIT.some((k) => e.equipment.includes(k as never)));
  it('every one has a loop but the five named', () => { expect(kit.length).toBeGreaterThan(150); expect(kit.filter((e) => !demoClipFor(e)).map((e) => e.name).sort()).toEqual(NO_LOOP); });
  it('and is joined to something', () => { expect(kit.filter((e) => { const c = demoClipFor(e); return c && !PROP_IS_IT.has(c) && !rigFor(e, c); }).map((e) => e.name)).toEqual([]); });
  it('a guided bar is drawn on its rails, held, and never with a free-bar loop that swings', () => {
    const smith = kit.filter((e) => /smith/i.test(e.name)); expect(smith.length).toBe(19);
    for (const e of smith) { const c = demoClipFor(e)!; expect(rigFor(e, c)?.key, e.name).toMatch(/^smith/); if (!/hip raise|leg press/i.test(e.name)) expect(handGear(e), e.name).toContain('barbell'); expect(['ex_bench_press', 'ex_incline_press', 'ex_decline_press', 'ex_seated_press', 'ex_squat_bar', 'ex_row', 'ex_hinge', 'ex_pistol_bar', 'ex_bb_hang_power_clean']).not.toContain(c); }
  });
  it('the seated machines are sat in, and the cardio machines have their own loops', () => {
    for (const [id, c] of [['machine-bench-press', 'ex_chest_press_seat'], ['machine-bicep-curl', 'ex_preacher_curl'], ['ab-crunch-machine', 'ex_ab_machine'], ['standing-calf-raises', 'ex_machine_calf'], ['elliptical-trainer', 'ex_elliptical'], ['stairmaster', 'ex_stair_climber'], ['step-mill', 'ex_step_mill'], ['air-bike', 'ex_air_bike'],
      ['tire-flip', 'ex_tire_flip'], ['circus-bell', 'ex_circus_bell'], ['sled-drag-harness', 'ex_sled_harness'], ['forward-drag-with-press', 'ex_sled_press_walk'], ['lunge-sprint', 'ex_smith_lunge_jump']] as const) expect(demoClipFor(byId(id)), id).toBe(c);
  });
  it('a pulldown comes from above, a low row from the floor, a pushdown from above', () => {
    for (const c of ['ex_pulldown', 'ex_pulldown_close', 'ex_pushdown', 'ex_rope_crunch_kneel', 'ex_crossover']) for (const p of PULLEY[c]) expect(p.at[1], c).toBeGreaterThan(1.9);
    for (const c of ['ex_seated_row', 'ex_curl', 'ex_pull_through', 'ex_upright_row', 'ex_deadlift']) for (const p of PULLEY[c]) expect(p.at[1], c).toBeLessThan(0.5);
  });
  it('every loop a rig is written for is one the library can play', () => { for (const c of [...RIG_CLIPS.smith, ...RIG_CLIPS.pulley].filter((x) => x !== 'ex_band_pull_apart')) expect(EXERCISE_CLIPS, c).toContain(c); for (const c of DEMO_CLIPS.filter((x) => /smith|machine_calf|elliptical|step_mill/.test(x))) expect(EXERCISE_CLIPS).toContain(c); expect(PROP_SHAPES.seat).toBeTruthy(); });
});

describe('a long band with an anchor or a partner', () => {
  it('does most of the library: over half of what is shown, and of the whole', () => { expect(shown.filter(takesLongBand).length / shown.length).toBeGreaterThan(0.55); expect(all.filter(takesLongBand).length / all.length).toBeGreaterThan(0.65); });
  it('is not offered where it does not belong', () => {
    for (const e of all) { const w = longBandFor(e); if (!w) continue;
      expect(['mobility', 'recovery'], e.name).not.toContain(e.category); expect(e.equipment.some((q) => ['hurdle', 'treadmill', 'bike', 'jump-rope'].includes(q)), e.name).toBe(false); expect(e.name).not.toMatch(/box jump|depth jump|free throw/i); expect(e.equipment).not.toContain('band'); }
    for (const id of ['clean', 'snatch', 'leg-press', 'front-box-jump']) { const e = all.find((x) => x.id === id); if (e) expect(longBandFor(e), id).toBeNull(); }
  });
  it('the band is drawn from the anchor, or from a partner, to the body', () => {
    let n = 0; for (const e of shown) { const clip = demoClipFor(e); for (const h of bandHolds(e, clip)) { const c = longBandFor(e) ? bandClip(e, clip) : clip; if (!c) continue; n++; expect(EXERCISE_CLIPS.includes(c) || ['run', 'walk', 'sprint'].includes(c) || !c.startsWith('ex_'), c).toBe(true); const r = rigFor(e, c, h)!; expect(r.lines.some((l) => l.of === 'band'), e.name).toBe(true); expect(r.lines.some((l) => l.of === 'person'), `${e.name} ${h}`).toBe(h === 'partner'); } }
    expect(n).toBeGreaterThan(600);
  });
  it('a loaded exercise puts its weight down for it', () => { const e = byId('barbell-squat'); expect(longBandFor(e)?.load).toBe('instead'); expect(withBandKit(e)).toContain('band'); expect(withBandKit(e)).not.toContain('barbell'); });
  it('its words are plain, name nobody, and always say to check the band', () => {
    const words = [BAND_CHECK, PARTNER_FOR_ANCHOR, LONG_BAND_KIT.label, ...all.flatMap((e) => { const w = longBandFor(e); return w ? [w.anchor, w.partner ?? '', w.cue] : []; })].join(' ');
    for (const e of all) { const w = longBandFor(e); for (const t of w ? [w.anchor, w.partner ?? ''] : []) expect(t.split(/\s+/).length, t).toBeLessThanOrEqual(24); }
    expect(words).not.toMatch(/pjf|fabritz|injur|pain|heal|treat/i); expect(BAND_CHECK).toMatch(/cannot move/); expect(BAND_WAYS.length).toBe(new Set(all.map((e) => longBandFor(e)?.id).filter(Boolean)).size); expect(EQUIPMENT_IDS).not.toContain(LONG_BAND_KIT.id);
  });
});
