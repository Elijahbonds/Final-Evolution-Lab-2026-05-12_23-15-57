// Rebirth (slice 10's first half; owner 2026-12-01, "Rebirth": "Yes, build it", which includes the story). Only a well-cared-for
// partner at its last stage may start over, only by the player's press; it keeps its name, bond, hearts, moves and the plan's share
// of its gains; an old save reads as never reborn; the record survives the real sanitiser; and THE STORY STILL PLAYS with a reborn
// baby partner (Chapter 1, start to finish, its flight home included).
import { describe, expect, it } from 'vitest';
import { emptyAdventureSave, type AdventureSave } from '@/lib/babylon/adventure/contracts';
import { createCharacterPartner, createCreaturePartner } from '@/lib/babylon/adventure/partner/defs';
import { sanitizeAdventureSave } from '@/lib/babylon/adventure/save/save';
import { runPlaythrough } from '@/lib/babylon/adventure/story/playthrough';
import { chapterDoneFlag, FLAG_FLIGHT_UNLOCKED } from '@/lib/babylon/adventure/story/flags';
import { PRQ_ATTRS } from '@/lib/prq';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { REBIRTH_AFTER_DAYS, REBIRTH_KEEP } from './alignment';
import { freshCare, type CareState } from './care';
import { careEvent, careTrain, gains, type TrainDay } from './growth';
import { withCare } from './save';
import {
  CARE_DAYS_FLAG, LAST_FLAG, REBIRTH_FLAG, SANCTUARY_REBIRTH_ON, careDays14, readLastSince, readRebirth, rebirth, rebirthView, syncLastSince,
  withCareDay,
} from './rebirth';

const DAY0 = 20_000;
const happy: CareState = { ...freshCare(DAY0 * 86_400_000, true), mood: 80, aff: 85 };

/** A strideraptor raised to its last stage by care, the way the garden trains it, the stage reached on a known day. */
function grown(): AdventureSave {
  let def = createCreaturePartner({ id: 'partner', speciesId: 'strideraptor', name: 'Zephyr' })!;
  let today: TrainDay = { day: 0, xp: 0 };
  for (let d = 0; d < 30 && def.creature!.stage < 2; d++) for (let i = 0; i < 8; i++) { const r = careTrain(def, careEvent('feed', 'blue', 1), d, today); def = r.def; today = r.day; }
  def.bond = 42;
  const s: AdventureSave = { ...emptyAdventureSave(0), partner: def };
  s.story.flags['coast.log.reefstone'] = 2;
  s.story.flags[chapterDoneFlag('ch01')] = true;
  return withCare(syncLastSince(s, DAY0)!, 'partner', happy);
}
/** Care on `n` days of the last two weeks. */
function caredOn(save: AdventureSave, days: number[]): AdventureSave {
  let s = save;
  for (const d of days) s = withCareDay(s, d) ?? s;
  return s;
}
const READY = DAY0 + REBIRTH_AFTER_DAYS;
const ready = () => caredOn(grown(), [READY - 10, READY - 7, READY - 3, READY]);

describe('rebirth (owner 2026-12-01: ON)', () => {
  it('ships ON: the code constant and the feel knob agree', () => {
    expect(SANCTUARY_REBIRTH_ON).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('sanctuary.rebirthOn')!.def).toBe(1);
  });

  it('an old save (no rebirth flags) reads as never reborn, and its partner is untouched by reading', () => {
    const s = { ...emptyAdventureSave(0), partner: createCreaturePartner({ id: 'partner', speciesId: 'gardenite' }) };
    expect(readRebirth(s)).toEqual({ count: 0, keep: 0, fromStage: null, day: null });
    for (const junk of ['', 'x', '2|1|0.35|2|5', '1|-1|0.35|2|5', '1|1|7|2|5', 42, true]) {
      expect(readRebirth({ story: { ...s.story, flags: { [REBIRTH_FLAG]: junk as never } } }).count).toBe(0);
    }
    expect(readLastSince(s)).toBeNull();
    expect(careDays14(s, DAY0)).toBe(0);
  });

  it('is offered only to a well-cared-for partner at its last stage, for long enough; never to a neglected one', () => {
    expect(rebirthView(ready(), happy, READY)!.ok).toBe(true);
    expect(rebirthView(ready(), happy, READY - 1)!.ok).toBe(false);                                     // not two weeks at its last stage yet
    expect(rebirthView(ready(), { ...happy, aff: 70 }, READY)!.ok).toBe(false);                          // three hearts
    expect(rebirthView(ready(), { ...happy, mood: 60 }, READY)!.ok).toBe(false);                         // not happy
    const neglected = caredOn(grown(), [READY - 40, READY]);                                             // a visit a month
    expect(rebirthView(neglected, happy, READY)!.ok).toBe(false);
    expect(rebirthView(neglected, happy, READY)!.needs.find((n) => n.id === 'care')).toMatchObject({ done: false, have: 1, need: 4 });
    const baby = { ...ready(), partner: createCreaturePartner({ id: 'partner', speciesId: 'strideraptor' }) };
    expect(rebirthView(baby, happy, READY)!.ok).toBe(false);
    const ch = { ...ready(), partner: createCharacterPartner({ id: 'partner', creatorSlotId: 'slot-0', element: 'fire' }) };
    expect(rebirthView(ch, happy, READY)).toBeNull();
    expect(rebirth(ch, happy, READY)).toBeNull();
    expect(rebirth(neglected, happy, READY)).toBeNull();
  });

  it('starts it over as a baby keeping its name, bond, hearts, moves and the plan\'s share of its gains; records it; nothing else changes', () => {
    const before = ready();
    const after = rebirth(before, happy, READY)!;
    const old = before.partner!, p = after.partner!;
    expect(p.creature!.stage).toBe(0);
    expect((p.creature as { xp?: number }).xp ?? 0).toBe(0);
    expect(p.name).toBe(old.name);
    expect(p.bond).toBe(old.bond);
    expect(p.id).toBe(old.id);
    for (const m of old.moves) expect(p.moves).toContain(m);
    const g0 = gains(old), g1 = gains(p);
    for (const k of PRQ_ATTRS) expect(g1[k]).toBeCloseTo(Math.round(g0[k] * REBIRTH_KEEP * 100) / 100, 2);
    expect(g0.agility).toBeGreaterThan(0);
    expect(readRebirth(after)).toEqual({ count: 1, keep: REBIRTH_KEEP, fromStage: 2, day: READY });
    expect(after.story.flags[LAST_FLAG]).toBeUndefined();
    expect(after.story.flags['sanctuary.c.partner']).toBe(before.story.flags['sanctuary.c.partner']);   // hearts kept
    const strip = (s: AdventureSave) => ({ ...s, partner: null, story: { ...s.story, flags: Object.fromEntries(Object.entries(s.story.flags).filter(([k]) => !k.startsWith('sanctuary.'))) } });
    expect(strip(after)).toEqual(strip(before));
    // it is a baby: not again until it has grown back and lived at its last stage
    expect(rebirth(after, happy, READY + 1)).toBeNull();
  });

  it('the record and the reborn partner survive the real sanitiser (no schema, no save version)', () => {
    const after = rebirth(ready(), happy, READY)!;
    const clean = sanitizeAdventureSave(JSON.parse(JSON.stringify(after)), 0);
    expect(clean.version).toBe(after.version);
    expect(readRebirth(clean).count).toBe(1);
    expect(clean.partner).toEqual(after.partner);
    expect(careDays14(clean, READY)).toBe(4);
  });

  it('the care-day record counts the last 14 days only, and a clock that went back changes nothing', () => {
    let s = { ...emptyAdventureSave(0), partner: null } as AdventureSave;
    s = withCareDay(s, 100)!;
    expect(withCareDay(s, 100)).toBeNull();
    expect(withCareDay(s, 99)).toBeNull();
    s = withCareDay(s, 105)!; s = withCareDay(s, 110)!;
    expect(careDays14(s, 110)).toBe(3);
    expect(careDays14(s, 113)).toBe(3);
    expect(careDays14(s, 114)).toBe(2);   // day 100 is out of the window
    expect(careDays14(s, 200)).toBe(0);
    expect(String(s.story.flags[CARE_DAYS_FLAG]).length).toBeLessThan(16);
  });

  it('THE STORY STILL PLAYS: Chapter 1, start to finish, with a reborn baby partner (its flight home included)', () => {
    const reborn = rebirth(ready(), happy, READY)!;
    const save = { ...emptyAdventureSave(0), partner: reborn.partner, story: { ...emptyAdventureSave(0).story, flags: { [REBIRTH_FLAG]: reborn.story.flags[REBIRTH_FLAG] } } };
    expect(save.partner!.creature!.stage).toBe(0);
    let flewHome = false, babyInFlight = true;
    const run = runPlaythrough({
      seed: 7, save, now: () => performance.now(),
      afterTick: (ss) => {
        if (ss.runner.beat?.id === 'b15-fly-home' && ss.host.player.state === 'flight') {
          flewHome = true;
          if ((ss.save.partner?.creature?.stage ?? 0) !== 0) babyInFlight = false;
        }
      },
    });
    const s = run.session.save;
    expect(run.beats['b15-fly-home']).toBeDefined();
    expect(flewHome).toBe(true);        // the party really flew home (the fusion's flight), not a skipped beat
    expect(babyInFlight).toBe(true);    // with the partner still a baby
    expect(run.session.runner.done).toBe(true);
    expect(s.story.flags[chapterDoneFlag('ch01')]).toBe(true);
    expect(s.story.flags[FLAG_FLIGHT_UNLOCKED]).toBe(true);
    expect(s.story.checkpoint).toEqual({ worldId: 'hub', spawnId: 'hub.landing' });
    expect(readRebirth(s).count).toBe(1);   // the story kept the record
  });
});
