// lane/finish-p6 (phase 6: "every care action answers within 3 frames on the rig"): the care answer, headless. The life sim and the
// answer's head look are stepped at the rig's 1/60 s; each care action is pressed with the creature facing every way, and the frames
// until it turns to you, shows its clip and sounds are read with the same reader the browser rig uses (careAnswer.readAnswer).
import { describe, expect, it } from 'vitest';
import { GardenLife, TURN_RATE } from './life';
import { gardenRoster, PARTNER_DWELLER_ID } from './roster';
import { createCreaturePartner } from '@/lib/babylon/adventure/partner/defs';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import {
  ANSWER_FRAMES, CARE_TURN_RATE, FACING, actFor, cueFor, faceError, popAt, readAnswer, stepHeadYaw, wrapPi, yawTo, type AnswerFrame, type PressOutcome,
} from './careAnswer';
import { creatureCanStand } from './layout';

const DT = 1 / 60;
type Verb = 'pet' | 'feed' | 'play' | 'train';

function garden() {
  const partner = createCreaturePartner({ id: PARTNER_DWELLER_ID, speciesId: 'cinderpup' });
  const roster = gardenRoster(partner, emptyAdventureSave(0), { residents: true });
  return new GardenLife(roster, () => true);
}

/** Settle the partner next to the player at (px, pz), facing `face` (rad from facing you), then press `verb` and read the answer. */
function press(verb: Verb, face: number, o: { answerOn: boolean; outcome?: PressOutcome }) {
  const life = garden();
  const player = { x: 0, z: -6, yaw: 0 };
  const opt = { noticeM: 7, careTurn: o.answerOn ? CARE_TURN_RATE : null };
  for (let i = 0; i < 60 * 12; i++) life.step(DT, player, opt);   // the arrival's greet and linger play out
  const s = life.state(PARTNER_DWELLER_ID)!;
  // stand it 1.2 m in front of the player on open ground, facing `face` away from the player
  s.x = player.x + 0.6; s.z = player.z + 1.0;
  expect(creatureCanStand(s.x, s.z)).toBe(true);
  s.yaw = wrapPi(yawTo(s.x, s.z, player.x, player.z) + face);
  s.act = 'idle'; s.actSec = 0; s.speed = 0;
  const outcome = o.outcome ?? 'ok';
  let head = 0, popSec = Infinity;
  const want = () => yawTo(s.x, s.z, player.x, player.z);
  const atPress = { err: faceError(s.yaw, head, want()), head, sounded: true };
  // the press (what SanctuaryMode.doCare + answer do, on the press, before the next frame)
  const act = actFor(verb, outcome);
  if (outcome === 'ok') {
    if (verb === 'pet') life.pet(PARTNER_DWELLER_ID);
    else if (verb === 'feed') life.eat(PARTNER_DWELLER_ID);
    else if (verb === 'train') life.train(PARTNER_DWELLER_ID);
    else expect(life.play(PARTNER_DWELLER_ID, player)).toBe(true);
  } else if (outcome === 'full') life.refuse(PARTNER_DWELLER_ID);
  if (o.answerOn) { if (act) popSec = 0; else life.attend(PARTNER_DWELLER_ID, 1.6); }
  const frames: AnswerFrame[] = [];
  for (let f = 0; f < 30; f++) {
    life.step(DT, player, opt);
    if (o.answerOn) {
      head = stepHeadYaw(head, s.yaw, want(), DT, { attend: life.isAttending(PARTNER_DWELLER_ID) });
      if (popSec !== Infinity) popSec += DT;
    }
    frames.push({ act: s.act, err: faceError(s.yaw, head, want()), head, pop: o.answerOn && popSec !== Infinity ? popAt(popSec) : 1, sounded: o.answerOn });
  }
  return { reading: readAnswer({ ...atPress, sounded: o.answerOn }, frames, act), frames, cue: cueFor(verb, outcome) };
}

describe('the care answer (lane/finish-p6)', () => {
  for (const verb of ['pet', 'feed', 'play', 'train'] as const) {
    it(`${verb}: turns to you, shows its clip and sounds within ${ANSWER_FRAMES} frames, from any facing`, () => {
      for (const face of [0, 0.8, -1.6, 2.4, Math.PI]) {
        const { reading } = press(verb, face, { answerOn: true });
        expect(reading.sound, `${verb} face ${face}`).toBe(0);
        expect(reading.clip, `${verb} face ${face}`).not.toBeNull();
        expect(reading.clip!, `${verb} face ${face}`).toBeLessThanOrEqual(ANSWER_FRAMES);
        expect(reading.turn, `${verb} face ${face}`).not.toBeNull();
        expect(reading.turn!, `${verb} face ${face}`).toBeLessThanOrEqual(ANSWER_FRAMES);
        // and it actually faces you soon after (play faces the ball, thrown from where you stand)
        if (verb !== 'play') expect(reading.facedBy!, `${verb} face ${face}`).toBeLessThanOrEqual(20);
      }
    });
  }
  it('a press it cannot take (a cooldown, no fruit, no room) still answers: it looks at you and a soft cue plays', () => {
    for (const outcome of ['cooldown', 'noFruit', 'noRoom'] as const) {
      const { reading, cue } = press('pet', 2.4, { answerOn: true, outcome });
      expect(cue).toBe('nope');
      expect(reading.clip!).toBeLessThanOrEqual(ANSWER_FRAMES);   // the head moved
      expect(reading.turn!).toBeLessThanOrEqual(ANSWER_FRAMES);
    }
    const full = press('feed', 2.4, { answerOn: true, outcome: 'full' });
    expect(full.cue).toBe('refuse');
    expect(full.reading.clip!).toBeLessThanOrEqual(ANSWER_FRAMES);
  });
  it('off (sanctuary.careAnswerOn 0): the press sets the act only, and a creature facing away turns at the old rate (the control)', () => {
    const { reading } = press('pet', Math.PI, { answerOn: false });
    // the walking turn (TURN_RATE) from behind: well past the bar; the bar can see the regression it was built for
    expect(reading.turn === null || reading.turn > ANSWER_FRAMES).toBe(true);
    expect(TURN_RATE).toBe(6);   // the garden's tuned walking turn is untouched
  });
  it('the head turns at once and never past HEAD_MAX; it eases back when attention ends', () => {
    let h = 0;
    for (let i = 0; i < 3; i++) h = stepHeadYaw(h, 0, Math.PI * 0.9, DT, { attend: true });
    expect(h).toBeGreaterThan(1);
    for (let i = 0; i < 60; i++) h = stepHeadYaw(h, 0, Math.PI * 0.9, DT, { attend: true });
    expect(h).toBeLessThanOrEqual(1.1 + 1e-9);
    for (let i = 0; i < 60; i++) h = stepHeadYaw(h, 0, Math.PI * 0.9, DT, { attend: false });
    expect(Math.abs(h)).toBeLessThan(1e-9);
    expect(faceError(0, 0, 0)).toBe(0);
    expect(FACING).toBeGreaterThan(0);
  });
  it('the pop is visible on the first frame and gone after it', () => {
    expect(Math.abs(popAt(DT) - 1)).toBeGreaterThan(1e-3);
    expect(popAt(0.5)).toBe(1);
    expect(popAt(-1)).toBe(1);
  });
});
