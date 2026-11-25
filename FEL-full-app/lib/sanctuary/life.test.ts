// The Sanctuary's garden life (slice 1, docs/SANCTUARY-PLAN.md §4's bar): deterministic, every creature on open ground in the
// garden, your partner meets you on arrival, a creature that likes you comes over and a shy one does not, tired creatures sleep and
// wake, a called partner keeps up, a thrown ball comes back.
import { describe, expect, it } from 'vitest';
import { createCreaturePartner, createCharacterPartner } from '@/lib/babylon/adventure/partner/defs';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { ARRIVAL, SLEEP_SPOTS, creatureCanStand, gardenGroundY, inPond, walkable } from './layout';
import { ENERGY_DRAIN, GardenLife, LINGER_SEC, NOTICE_AGAIN_SEC, PET_SEC, SANCTUARY_NOTICE_M, type PlayerSpot } from './life';
import { gardenRoster } from './roster';

const DT = 1 / 30;
const partner = createCreaturePartner({ id: 'partner', speciesId: 'cinderpup', name: 'Ember' })!;
const roster = () => gardenRoster(partner, emptyAdventureSave(0), { residents: true });
const atGate = (): PlayerSpot => ({ x: ARRIVAL.pos.x, z: ARRIVAL.pos.z, yaw: ARRIVAL.yaw });
function run(life: GardenLife, sec: number, p: PlayerSpot | (() => PlayerSpot), each?: () => void): void {
  for (let t = 0; t < sec; t += DT) { life.step(DT, typeof p === 'function' ? p() : p, { noticeM: SANCTUARY_NOTICE_M }); each?.(); }
}

describe('the garden', () => {
  it('you arrive on walkable ground; the pond, the trunks and the fence stop you', () => {
    expect(walkable(ARRIVAL.pos.x, ARRIVAL.pos.z)).toBe(true);
    expect(gardenGroundY(ARRIVAL.pos.x, ARRIVAL.pos.z)).toBe(0);
    expect(walkable(17, 17)).toBe(false);
    expect(gardenGroundY(29.5, 0)).toBeGreaterThan(2);
    expect(creatureCanStand(17, 17)).toBe(false);
  });
});

describe('garden life', () => {
  it('replays exactly: the same garden and the same walk give the same creatures', () => {
    const a = new GardenLife(roster(), () => false), b = new GardenLife(roster(), () => false);
    run(a, 60, atGate()); run(b, 60, atGate());
    expect(a.states).toEqual(b.states);
  });

  it('ten minutes on their own: every creature stays on open ground in the garden, out of the pond, and moves about', () => {
    const life = new GardenLife(roster(), () => false);
    const start = life.states.map((s) => [s.x, s.z]);
    let bad = 0;
    run(life, 600, { x: -25, z: -25, yaw: 0 }, () => { for (const s of life.states) if (!creatureCanStand(s.x, s.z) || inPond(s.x, s.z)) bad++; });
    expect(bad).toBe(0);
    life.states.forEach((s, i) => expect(Math.hypot(s.x - start[i][0], s.z - start[i][1]) + (s.act === 'sleep' ? 1 : 0)).toBeGreaterThan(0.5));
  });

  it('your partner runs to meet you at the gate, and shows a heart', () => {
    const life = new GardenLife(roster(), (id) => id === 'partner');
    const p = atGate();
    let met = -1, heart = false;
    for (let t = 0; t < 12 && met < 0; t += DT) {
      life.step(DT, p, { noticeM: SANCTUARY_NOTICE_M });
      const s = life.state('partner')!;
      if (Math.hypot(s.x - p.x, s.z - p.z) < 1.7) { met = t; heart = s.emote === 'heart' || s.act === 'happy'; }
    }
    expect(met).toBeGreaterThan(0);
    expect(met).toBeLessThan(10);
    expect(heart || life.state('partner')!.act === 'greet').toBe(true);
  });

  it('a creature that likes you comes over; a shy one looks and stays where it is', () => {
    const r = roster();
    const res = r.find((d) => d.kind === 'resident')!;
    for (const liked of [true, false]) {
      const life = new GardenLife(r, (id) => liked && id === res.id);
      run(life, 1, { x: -25, z: -25, yaw: 0 });
      const s0 = { ...life.state(res.id)! };
      // stand 5 m from it (within the notice distance)
      const p: PlayerSpot = { x: s0.x + 5, z: s0.z, yaw: 0 };
      if (!walkable(p.x, p.z)) p.x = s0.x - 5;
      let closest = 99, sawNotice = false;
      run(life, 5, p, () => { const s = life.state(res.id)!; closest = Math.min(closest, Math.hypot(s.x - p.x, s.z - p.z)); sawNotice ||= s.emote === 'notice' || s.act === 'notice'; });
      expect(sawNotice, `liked=${liked}`).toBe(true);
      if (liked) expect(closest).toBeLessThan(1.8);
      else expect(closest).toBeGreaterThan(3.5);
    }
    expect(NOTICE_AGAIN_SEC).toBeGreaterThan(10);
  });

  it('a tired creature walks to the shelter and sleeps, then wakes rested', () => {
    const life = new GardenLife(roster(), () => false);
    const m = life.minds[1];
    m.s.energy = 0.05;
    let slept = false, woke = false;
    run(life, 120, { x: 25, z: 25, yaw: 0 }, () => {
      if (m.s.act === 'sleep') {
        slept = true;
        expect(SLEEP_SPOTS.some(([x, z]) => Math.hypot(x - m.s.x, z - m.s.z) < 0.9)).toBe(true);
      } else if (slept) woke = true;
    });
    expect(slept).toBe(true);
    expect(woke).toBe(true);
    expect(ENERGY_DRAIN).toBeGreaterThan(0);
  });

  it('a pet wakes a sleeper, happy', () => {
    const life = new GardenLife(roster(), () => false);
    const m = life.minds[1];
    m.s.act = 'sleep'; m.s.energy = 0.2;
    life.pet(m.d.id);
    expect(m.s.act).toBe('pet');
    expect(m.s.emote).toBe('heart');
    run(life, 2, { x: 25, z: 25, yaw: 0 });
    expect(m.s.act).not.toBe('sleep');
  });

  it('called, your partner keeps up while you walk round the plaza', () => {
    const life = new GardenLife(roster(), () => true);
    let t = 0;
    const path = (): PlayerSpot => { const a = t * 0.12; return { x: Math.sin(a) * 9, z: Math.cos(a) * 9 - 0.5, yaw: a + Math.PI / 2 }; };
    run(life, 6, path());
    life.setFollow('partner', true);
    let worst = 0;
    run(life, 40, () => { t += DT; return path(); }, () => {
      if (t > 4) { const s = life.state('partner')!, p = path(); worst = Math.max(worst, Math.hypot(s.x - p.x, s.z - p.z)); }
    });
    expect(worst).toBeLessThan(5);
    life.setFollow('partner', false);
    expect(life.state('partner')!.following).toBe(false);
  });

  it('play: the ball flies, your partner fetches it and brings it back to you', () => {
    const life = new GardenLife(roster(), () => true);
    const p: PlayerSpot = { x: 0, z: -12, yaw: 0 };
    run(life, 8, p);
    expect(life.play('partner', p)).toBe(true);
    expect(life.ball.active).toBe(true);
    let carried = false, droppedAt = -1;
    run(life, 15, p, () => {
      const s = life.state('partner')!;
      if (s.carrying) carried = true;
      else if (carried && droppedAt < 0) droppedAt = Math.hypot(s.x - p.x, s.z - p.z);
    });
    expect(carried).toBe(true);
    expect(life.ball.active).toBe(false);
    // it drops the ball at your feet (then hops, and goes back to its day)
    expect(droppedAt).toBeGreaterThan(0);
    expect(droppedAt).toBeLessThan(2);
  });

  it('after a pet it stays by you a while, facing you, before it goes back to its day', () => {
    const life = new GardenLife(roster(), () => true);
    const p: PlayerSpot = { x: 0, z: -12, yaw: 0 };
    run(life, 8, p);
    life.pet('partner');
    let far = 0;
    run(life, PET_SEC + LINGER_SEC - 0.5, p, () => { const s = life.state('partner')!; far = Math.max(far, Math.hypot(s.x - p.x, s.z - p.z)); });
    expect(far).toBeLessThan(2.2);
    run(life, 30, p);
    expect(life.state('partner')!.act).not.toBe('pet');
  });

  it('a character partner lives here too', () => {
    const c = createCharacterPartner({ id: 'partner', creatorSlotId: 'slot-0', element: 'light', name: 'Pal' });
    const r = gardenRoster(c, emptyAdventureSave(0), { residents: true });
    expect(r[0]).toMatchObject({ kind: 'partner', shape: 'person', name: 'PAL' });
    const life = new GardenLife(r, () => true);
    run(life, 30, atGate());
    expect(creatureCanStand(life.state('partner')!.x, life.state('partner')!.z)).toBe(true);
  });
});
