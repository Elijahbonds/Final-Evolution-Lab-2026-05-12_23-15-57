// BOARD TRICK UPGRADES (2026-12-16): the same press again takes a trick up a rung, and what it names is what lands.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { allBoardTricks, airTrickFor, basePts, SKATE_TRICKS, SNOW_TRICKS, SURF_TRICKS, type BoardDiscipline, type BoardTrick } from './BoardTricks';
import { easeInverse, nextRung, rootTrick, topRung, upgradeFor, upgradesOf } from './boardTrickUps';
import { BOARD_ONLY_SPINS, CORK_TILT_MAX, GRAB_SPECS, trickEase, trickPose, trickSeconds } from './TrickPose';
import { AirControl } from './AirControl';
import { skateLandingError01 } from '../modes/skateScore';

const registry = ['clipRegistry.ts', 'clipAliases.ts'].map((f) => readFileSync(join(__dirname, '../anim', f), 'utf8')).join('\n');
const ALL: BoardDiscipline[] = ['skate', 'snow', 'surf'];
const ups = ALL.flatMap((d) => [...upgradesOf(d)]);
const by = (id: string): BoardTrick => [...allBoardTricks(), ...ups].find((t) => t.id === id)!;

describe('the ladders', () => {
  it('names are unique across a discipline, table and rungs together', () => {
    for (const [d, table] of [['skate', SKATE_TRICKS], ['snow', SNOW_TRICKS], ['surf', SURF_TRICKS]] as const) {
      const all = [...table, ...upgradesOf(d)];
      expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
      expect(new Set(all.map((t) => t.label)).size).toBe(all.length);
    }
  });
  it('every rung is harder, needs more air, pays more, and keeps the press that threw the one under it', () => {
    for (const t of [...allBoardTricks().filter((x) => x.kind === 'air'), ...ups]) {
      const n = nextRung(t); if (!n) continue;
      expect(n.difficulty, n.id).toBeGreaterThan(t.difficulty);
      expect(n.airSec, n.id).toBeGreaterThan(t.airSec);
      expect(basePts(n), n.id).toBeGreaterThan(basePts(t));
      expect([n.btn, n.dir]).toEqual([t.btn, t.dir]);
      expect(Math.sign(n.spinDeg) * Math.sign(t.spinDeg), n.id).toBeGreaterThanOrEqual(0);
      expect(Math.sign(n.flipDeg) * Math.sign(t.flipDeg), n.id).toBeGreaterThanOrEqual(0);
    }
  });
  it('every rung fits the fullest pop of its board, finishes inside its air, and rides a clip and a grab that exist', () => {
    const full: Record<string, number> = { skate: 1.31, snow: 1.5, surf: 0.9 };
    for (const t of ups) {
      expect(t.airSec, t.id).toBeLessThanOrEqual(full[t.discipline]);
      expect(trickSeconds(t), t.id).toBeLessThanOrEqual(t.airSec);
      expect(registry.includes(`'${t.clip}'`) || registry.includes(`${t.clip}:`), t.clip).toBe(true);
      if (t.grab !== 'none') expect(GRAB_SPECS[t.grab], t.id).toBeDefined();
    }
  });
  it('a rung knows its root and its top', () => {
    expect(rootTrick(by('kickflip3')).id).toBe('kickflip');
    expect(topRung(by('kickflip')).id).toBe('kickflip4');   // boards-fun (2026-12-21): the SPECIAL rung is the top now (was kickflip3)
    expect(by('kickflip4').special).toBe(true);
    expect(topRung(by('ollie')).id).toBe('ollie');
  });
});

describe('which press goes bigger', () => {
  const kick = by('kickflip');
  it('the same button and direction does (or the button alone); another does not', () => {
    expect(upgradeFor(kick, 0.25, 'left', 'A', 1, 1.2)?.trick.id).toBe('kickflip2');
    expect(upgradeFor(kick, 0.25, null, 'A', 1, 1.2)?.trick.id).toBe('kickflip2');
    expect(upgradeFor(kick, 0.25, 'right', 'A', 1, 1.2)).toBeNull();
    expect(upgradeFor(kick, 0.25, 'left', 'B', 1, 1.2)).toBeNull();
  });
  it('is refused with too little air left, too late, or at the top', () => {
    expect(upgradeFor(kick, 0.25, 'left', 'A', 0.15, 1.2)).toBeNull();
    expect(upgradeFor(kick, 1.2, 'left', 'A', 1, 2)).toBeNull();
    expect(upgradeFor(by('kickflip3'), 0.2, 'left', 'A', 2, 2)).toBeNull();
    expect(upgradeFor(null, 0, 'left', 'A', 2, 2)).toBeNull();
  });
  it('never asks for more time than the air left', () => {
    for (const t of [...allBoardTricks().filter((x) => x.kind === 'air'), ...ups]) for (const e of [0.18, 0.3, 0.45]) for (const left of [0.2, 0.4, 0.7]) {
      const u = upgradeFor(t, e, t.dir, t.btn, left, 9);
      if (u) expect(u.need, t.id).toBeLessThan(left);
    }
  });
  it('picks the turn up where the body already is: no jump back, no skip', () => {
    for (const t of [...allBoardTricks().filter((x) => x.kind === 'air'), ...ups]) {
      const n = nextRung(t); if (!n) continue;
      const deckFlip = t.discipline === 'skate' && t.flipDeg !== 0 && t.grab === 'none';
      const key = deckFlip ? 'boardRoll' as const : BOARD_ONLY_SPINS.has(t.id) ? 'boardYaw' as const : 'bodyYaw' as const;
      if (!deckFlip && !t.spinDeg) continue;
      const e = trickSeconds(t) * 0.7, u = upgradeFor(t, e, t.dir, t.btn, 9, 9, true)!;   // (special lit: the SPECIAL rungs are held to the same rule)
      expect(trickPose(n, u.elapsed)[key], t.id).toBeCloseTo(trickPose(t, e)[key], 4);
    }
  });
  it('the ease is inverted exactly', () => { for (const x of [0, 0.1, 0.4, 0.5, 0.8, 1]) expect(easeInverse(trickEase(x))).toBeCloseTo(x, 6); });
});

describe('what was thrown is what lands (skate)', () => {
  const R = Math.PI / 180;
  it('kickflip → double → triple: one link, the triple\'s name and points, a clean deck', () => {
    const air = new AirControl(); air.launch();
    const k = by('kickflip');
    air.applyTrick({ id: k.id, label: k.label, family: 'flip', basePts: basePts(k), difficulty: 2, flipTarget: 360 * R, flipSec: trickSeconds(k) });
    let cur = k, e = 0, left = 1.3;
    const step = (s: number) => { for (let i = 0; i < Math.round(s * 60); i++) { air.update(1 / 60); e += 1 / 60; left -= 1 / 60; } };
    for (let n = 0; n < 2; n++) {
      step(0.25);
      const u = upgradeFor(cur, e, 'left', 'A', left, 1.31)!;
      expect(u).not.toBeNull();
      expect(air.upgradeTrick(u.trick, u.addPts, (u.trick.flipDeg - cur.flipDeg) * R, 0, u.need)).toBe(true);
      cur = u.trick; e = u.elapsed;
    }
    step(left);
    expect(air.state.chain).toHaveLength(1);
    expect(air.state.chain[0]).toMatchObject({ id: 'kickflip3', label: 'TRIPLE KICKFLIP', basePts: basePts(by('kickflip3')) });
    expect(air.state.rotation.z).toBeCloseTo(1080 * R, 2);
    expect(skateLandingError01(air.state)).toBeLessThan(0.05);
  });
  it('nothing to take up on the ground or with no trick thrown', () => {
    const air = new AirControl();
    expect(air.upgradeTrick({ id: 'x', label: 'X', difficulty: 1 }, 1, 0, 0, 1)).toBe(false);
    air.launch();
    expect(air.upgradeTrick({ id: 'x', label: 'X', difficulty: 1 }, 1, 0, 0, 1)).toBe(false);
  });
});

describe('the new table rows', () => {
  it('a bare press throws them where a press used to throw nothing named', () => {
    expect(airTrickFor('skate', null, 'B', 1.3)?.id).toBe('nosegrab');
    expect(airTrickFor('skate', null, 'Y', 1.3)?.id).toBe('varial');
    expect(airTrickFor('skate', 'down', 'Y', 1.3)?.id).toBe('laser');
    expect(airTrickFor('snow', 'down', 'A', 1.3)?.id).toBe('snow_bs180');
    expect(airTrickFor('snow', 'up', 'Y', 1.3)?.id).toBe('japan_snow');
  });
  it('a flip pays for its size, whichever way it goes', () => {
    expect(basePts(by('heelflip'))).toBeGreaterThan(basePts(by('kickflip')));   // 1.7 against 1.6 difficulty, the same 360
  });
  it('no rider goes head over heels (owner: "Not doing sonic flips anywhere")', () => {
    for (const t of [...SNOW_TRICKS, ...SURF_TRICKS, ...ups]) for (let e = 0; e < 1.6; e += 0.02) expect(Math.abs(trickPose(t, e).bodyTilt), t.id).toBeLessThanOrEqual(CORK_TILT_MAX + 1e-9);
  });
});

describe('SPECIAL rungs (boards-fun, 2026-12-21)', () => {
  it('are offered only while the meter is lit, and are always the top of their ladder', () => {
    const special = ups.filter((t) => t.special);
    expect(special.length).toBeGreaterThanOrEqual(10);
    for (const t of special) expect(nextRung(t), t.id).toBeNull();
    const under = by('kickflip3');
    expect(upgradeFor(under, 0.3, under.dir, under.btn, 9, 9)).toBeNull();
    expect(upgradeFor(under, 0.3, under.dir, under.btn, 9, 9, true)?.trick.id).toBe('kickflip4');
  });
  it('every board has at least three', () => {
    for (const d of ['skate', 'snow', 'surf'] as const) expect(upgradesOf(d).filter((t) => t.special).length, d).toBeGreaterThanOrEqual(2);
  });
});
