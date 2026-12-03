// PASS-1 (gameplay audit 2026-12-02): hoops/shotReport is a MOVE, not a change. Each `ref*` below is the release site's contest
// math copied verbatim from the mode file at 1c77a9be (file:line in the comment); shotReport must give the identical number
// (Object.is, not "close") for every site, with `hoops.oneContestOn` on and off, over thousands of seeded court states.
import { describe, expect, it } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import { shotReport, type ShotReport } from './shotReport';
import { contestFrom, contestOn, closingSpeed, ONE_CONTEST_ON, type ContestBody } from './contest';
import { contestLevel, handUpContest, proximityContest01, distXZ, HAND_UP_SEC, HAND_UP_CONTEST } from '../core/BasketballCore';
import { groundContest, facingCos, contestTier } from '../core/HoopsDefense';

// ── a seeded court ──────────────────────────────────────────────────────────────────────────────────────────────────────
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const N = 4000;
const R = rng(20261202);
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(R() * xs.length)];
/** Bodies from in his chest to well out of range; sometimes off the floor (a jump), sometimes exactly at a threshold. */
const pos = (): Vector3 => new Vector3((R() - 0.5) * 8, R() < 0.3 ? R() * 1.2 : 0, (R() - 0.5) * 8);
const near = (at: Vector3): Vector3 => {
  const d = pick([0, 0.5, 0.8, 1.1, 1.5, 2.2, 2.6, 3, 3.4, R() * 4]), a = R() * Math.PI * 2;
  return new Vector3(at.x + Math.sin(a) * d, R() < 0.3 ? R() * 1.2 : 0, at.z + Math.cos(a) * d);
};
const yaw = (): number => R() * Math.PI * 2;
const vel = (): Vector3 => new Vector3((R() - 0.5) * 8, 0, (R() - 0.5) * 8);
const jumpAge = (): number => pick([Infinity, Infinity, 0, HAND_UP_SEC, HAND_UP_SEC + 1e-9, 0.375, 0.75, R(), R() * 1.2]);
const bool = (p = 0.5): boolean => R() < p;

/** A 3v3 body as the mode holds one (the fields contestBody reads). */
interface Body { p: Vector3; yaw: number; v: Vector3; jumpAge: number; stunSec: number; floored: boolean; handUp: boolean }
const body = (at: Vector3): Body => ({ p: near(at), yaw: yaw(), v: vel(), jumpAge: jumpAge(), stunSec: bool(0.15) ? 0.4 : 0, floored: bool(0.1), handUp: bool() });
/** ThreeVThreeMode.ts:698 contestBody, verbatim in shape. */
const contestBody = (d: Body, at: Vector3): ContestBody => ({ dist: distXZ(d.p, at), facingCos: facingCos(d.yaw, d.p, at), handUp: d.handUp, jumpAge: d.jumpAge, closeMps: closingSpeed(d.p, d.v, at) });

// ── the seven sites, verbatim from 1c77a9be ─────────────────────────────────────────────────────────────────────────────
/** OneVOneMode.ts:3620-3627 (releaseJumper). */
function refOneMyJumper(me: Vector3, foe: Vector3, foeYaw: number, foeVel: Vector3, foeHandUp: boolean, foeBlockJumpAge: number, foeStunSec: number, foeFloored: boolean, on: boolean) {
  const foeDist = distXZ(me, foe);
  const foeFacing = facingCos(foeYaw, foe, me);
  const ground = foeStunSec > 0 || foeFloored ? 0 : groundContest(foeDist, foeFacing, foeHandUp);
  let shotContest = Math.min(1, handUpContest(contestLevel(me, foeStunSec > 0 ? null : foe), foeBlockJumpAge) + ground);
  const oldContest = shotContest;
  if (on) shotContest = foeStunSec > 0 || foeFloored ? 0 : contestFrom({ dist: foeDist, facingCos: foeFacing, handUp: foeHandUp, jumpAge: foeBlockJumpAge, closeMps: closingSpeed(foe, foeVel, me) }).contest;
  return { contest: shotContest, oldContest, foeDist, foeFacing };
}
/** OneVOneMode.ts:2775-2784 (releaseRival). */
function refOneRivalRelease(me: Vector3, meYaw: number, meVelEst: Vector3, meHandUp: boolean, myJumpAge: number, foe: Vector3, gather: boolean, on: boolean) {
  const ground = groundContest(distXZ(me, foe), facingCos(meYaw, me, foe), meHandUp);
  const distDef = distXZ(foe, me);
  const baseContest = proximityContest01(distDef);
  const jumpContest = myJumpAge <= HAND_UP_SEC ? Math.min(1, baseContest + HAND_UP_CONTEST) : baseContest;
  const gatherBoost = gather && myJumpAge <= HAND_UP_SEC ? 0.12 : 0;
  const one = on ? contestFrom({ dist: distDef, facingCos: facingCos(meYaw, me, foe), handUp: meHandUp, jumpAge: myJumpAge, closeMps: closingSpeed(me, meVelEst, foe) }) : null;
  const contest = one ? one.contest : Math.min(1, jumpContest + ground + gatherBoost);
  const handShown = one ? one.hand > 0 : ground > 0;
  return { contest, handShown, one, old: Math.min(1, jumpContest + ground + gatherBoost), distDef };
}
/** OneVOneMode.ts:4253-4254 and ThreeVThreeMode.ts:4080-4081 (the rival's drive dunk), the same two lines in both. */
function refRivalDunk(shooter: Vector3, me: Vector3, meYaw: number, meHandUp: boolean, myJumpAge: number) {
  const ground = groundContest(distXZ(me, shooter), facingCos(meYaw, me, shooter), meHandUp);
  return Math.min(1, contestLevel(shooter, me) * 0.5 + ground + (myJumpAge <= HAND_UP_SEC ? 0.3 : 0));
}
/** ThreeVThreeMode.ts:2780-2786 (resolveMyShot's release). */
function refThreeMyJumper(me: Vector3, foes: Body[], nearB: Body | null, foeHandUp: Body | null, on: boolean) {
  const nearDist = nearB ? distXZ(nearB.p, me) : Infinity;
  const nearFacing = nearB ? facingCos(nearB.yaw, nearB.p, me) : -1;
  let shotContest = Math.min(1, handUpContest(contestLevel(me, nearB ? nearB.p : null), nearB ? nearB.jumpAge : Infinity) + groundContest(nearDist, nearFacing, foeHandUp === nearB && !!nearB));
  const oldContest = shotContest;
  if (on) shotContest = contestOn(foes.filter((f) => f.stunSec === 0 && !f.floored).map((f) => contestBody(f, me))).contest;
  return { contest: shotContest, oldContest, nearDist, nearFacing };
}
/** ThreeVThreeMode.ts:2699-2703 (teammateShoots) at 1c77a9be — moved into the report in the site-5 follow-up. */
function refThreeMate(mate: Vector3, foes: Body[], on: boolean) {
  const mateContestOld = proximityContest01(Math.min(...foes.map((f) => distXZ(f.p, mate))));
  const mateContest = on ? contestOn(foes.filter((f) => f.stunSec === 0 && !f.floored).map((f) => contestBody(f, mate))).contest : mateContestOld;
  return { contest: mateContest, oldContest: mateContestOld };
}
/** ThreeVThreeMode.ts:4736-4744 (the rival's release, my team defending). */
function refThreeRivalRelease(shooter: Vector3, me: Body, mates: Body[], meStunSec: number, meFloored: boolean, meHandUp: boolean, on: boolean) {
  const nearestD = Math.min(...[me, ...mates].map((b) => distXZ(b.p, shooter)));
  const ground = groundContest(distXZ(me.p, shooter), facingCos(me.yaw, me.p, shooter), meHandUp);
  const defenseFactorOld = Math.min(1, proximityContest01(nearestD) + ground);
  const oneRead = on ? contestOn([me, ...mates].filter((b) => b.stunSec === 0 && !b.floored && (b !== me || (meStunSec === 0 && !meFloored))).map((b) => contestBody(b, shooter))) : null;
  const defenseFactor = oneRead ? oneRead.contest : defenseFactorOld;
  return { defenseFactor, defenseFactorOld, oneRead, ground, nearestD };
}

const tierOk = (r: ShotReport) => expect(r.tier).toEqual(contestTier(r.contest));

describe('hoops/shotReport — the same numbers as the seven release sites at 1c77a9be', () => {
  for (const on of [true, false]) {
    describe(`hoops.oneContestOn ${on ? 1 : 0}`, () => {
      it('1v1 · my jumper (OneVOneMode releaseJumper)', () => {
        for (let i = 0; i < N; i++) {
          const me = pos(), foe = near(me), fy = yaw(), fv = vel(), hu = bool(), ja = jumpAge(), stun = bool(0.15) ? 0.3 : 0, fl = bool(0.1);
          const ref = refOneMyJumper(me, foe, fy, fv, hu, ja, stun, fl, on);
          const r = shotReport({ site: 'oneMyJumper', shooter: me, defender: stun > 0 ? null : foe, out: stun > 0 || fl,
            body: { dist: ref.foeDist, facingCos: ref.foeFacing, handUp: hu, jumpAge: ja, closeMps: closingSpeed(foe, fv, me) } }, on);
          expect(r.contest).toBe(ref.contest);
          expect(r.oldContest).toBe(ref.oldContest);
          tierOk(r);
        }
      });
      it('1v1 · the rival\'s release (OneVOneMode releaseRival): contest, handShown, parts and the logged old sum', () => {
        for (let i = 0; i < N; i++) {
          const me = pos(), foe = near(me), my = yaw(), mv = vel(), hu = bool(), ja = jumpAge(), g = bool();
          const ref = refOneRivalRelease(me, my, mv, hu, ja, foe, g, on);
          const r = shotReport({ site: 'oneRivalRelease', body: { dist: ref.distDef, facingCos: facingCos(my, me, foe), handUp: hu, jumpAge: ja, closeMps: closingSpeed(me, mv, foe) },
            ground: { dist: distXZ(me, foe), facingCos: facingCos(my, me, foe), handUp: hu }, gather: g }, on);
          expect(r.contest).toBe(ref.contest);
          expect(r.handShown).toBe(ref.handShown);
          expect(r.oldContest).toBe(ref.old);
          expect(r.parts).toEqual(ref.one);
          tierOk(r);
        }
      });
      it('1v1 and 3v3 · the rival\'s drive dunk (no one-model path: the knob changes nothing)', () => {
        for (let i = 0; i < N; i++) {
          const me = pos(), shooter = near(me), my = yaw(), hu = bool(), ja = jumpAge();
          const want = refRivalDunk(shooter, me, my, hu, ja);
          for (const site of ['oneRivalDunk', 'threeRivalDunk'] as const) {
            const r = shotReport({ site, shooter, defender: me, ground: { dist: distXZ(me, shooter), facingCos: facingCos(my, me, shooter), handUp: hu }, jumpAge: ja }, on);
            expect(r.contest).toBe(want);
            expect(r.oldContest).toBe(want);
            expect(r.parts).toBeNull();
          }
        }
      });
      it('3v3 · my jumper (ThreeVThreeMode resolveMyShot)', () => {
        for (let i = 0; i < N; i++) {
          const me = pos(), foes = [body(me), body(me), body(me)];
          const nearB = bool(0.9) ? pick(foes) : null, handB = bool() ? nearB : bool() ? pick(foes) : null;
          const ref = refThreeMyJumper(me, foes, nearB, handB, on);
          const r = shotReport({ site: 'threeMyJumper', shooter: me, near: nearB ? { pos: nearB.p, jumpAge: nearB.jumpAge } : null,
            ground: { dist: ref.nearDist, facingCos: ref.nearFacing, handUp: handB === nearB && !!nearB }, bodies: foes.filter((f) => f.stunSec === 0 && !f.floored).map((f) => contestBody(f, me)) }, on);
          expect(r.contest).toBe(ref.contest);
          expect(r.oldContest).toBe(ref.oldContest);
          tierOk(r);
        }
      });
      it('3v3 · my teammate\'s shot (ThreeVThreeMode teammateShoots)', () => {
        for (let i = 0; i < N; i++) {
          const mate = pos(), foes = bool(0.05) ? [] : [body(mate), body(mate), body(mate)];
          const ref = refThreeMate(mate, foes, on);
          const r = shotReport({ site: 'threeMateShot', nearestDist: Math.min(...foes.map((f) => distXZ(f.p, mate))), bodies: foes.filter((f) => f.stunSec === 0 && !f.floored).map((f) => contestBody(f, mate)) }, on);
          expect(r.contest).toBe(ref.contest);
          expect(r.oldContest).toBe(ref.oldContest);
        }
      });
      it('3v3 · the rival\'s release (ThreeVThreeMode, my team defending): defenseFactor, old, the parts and the hand', () => {
        for (let i = 0; i < N; i++) {
          const shooter = pos(), me = body(shooter), mates = [body(shooter), body(shooter)], ms = bool(0.15) ? 0.3 : 0, mf = bool(0.1), hu = bool();
          const ref = refThreeRivalRelease(shooter, me, mates, ms, mf, hu, on);
          const r = shotReport({ site: 'threeRivalRelease', nearestDist: ref.nearestD,
            ground: { dist: distXZ(me.p, shooter), facingCos: facingCos(me.yaw, me.p, shooter), handUp: hu },
            bodies: [me, ...mates].filter((b) => b.stunSec === 0 && !b.floored && (b !== me || (ms === 0 && !mf))).map((b) => contestBody(b, shooter)) }, on);
          expect(r.contest).toBe(ref.defenseFactor);
          expect(r.oldContest).toBe(ref.defenseFactorOld);
          expect(r.ground).toBe(ref.ground);
          expect(r.parts).toEqual(ref.oneRead);
          tierOk(r);
        }
      });
    });
  }

  it('3v3 · my teammate\'s shot: nobody on him reads wide open on both paths; stunned / floored rivals count for the old read only', () => {
    const mate = new Vector3(0, 0, 0);
    for (const on of [true, false]) {
      const r = shotReport({ site: 'threeMateShot', nearestDist: Math.min(...([] as number[])), bodies: [] }, on);
      expect(r.contest).toBe(0); expect(r.oldContest).toBe(0); expect(r.handShown).toBe(false);
    }
    const down: Body = { p: new Vector3(0.5, 0, 0), yaw: Math.PI * 1.5, v: new Vector3(0, 0, 0), jumpAge: Infinity, stunSec: 0.4, floored: false, handUp: true };
    const ref = refThreeMate(mate, [down], true);
    const r = shotReport({ site: 'threeMateShot', nearestDist: distXZ(down.p, mate), bodies: [] }, true);
    expect(r.contest).toBe(ref.contest); expect(r.contest).toBe(0);
    expect(r.oldContest).toBe(ref.oldContest); expect(r.oldContest).toBe(proximityContest01(0.5));
    expect(r.parts).toEqual(contestOn([]));
    expect(shotReport({ site: 'threeMateShot', nearestDist: 0.5, bodies: [] }, false).parts).toBeNull();
  });

  it('with no override it reads hoops.oneContestOn exactly as the sites did (ships on: the one model)', () => {
    expect(ONE_CONTEST_ON).toBe(true);
    for (let i = 0; i < 500; i++) {
      const me = pos(), foe = near(me), my = yaw(), mv = vel(), hu = bool(), ja = jumpAge(), g = bool();
      const ref = refOneRivalRelease(me, my, mv, hu, ja, foe, g, ONE_CONTEST_ON);
      const r = shotReport({ site: 'oneRivalRelease', body: { dist: ref.distDef, facingCos: facingCos(my, me, foe), handUp: hu, jumpAge: ja, closeMps: closingSpeed(me, mv, foe) },
        ground: { dist: distXZ(me, foe), facingCos: facingCos(my, me, foe), handUp: hu }, gather: g });
      expect(r.contest).toBe(ref.contest);
    }
  });

  it('a stunned / floored defender zeroes my 1v1 jumper on the one model, as it did; the old sum still reads the floored body', () => {
    const me = new Vector3(0, 0, 0), foe = new Vector3(0.6, 0, 0);
    const b = { dist: 0.6, facingCos: 1, handUp: true, jumpAge: 0.3, closeMps: 1 };
    expect(shotReport({ site: 'oneMyJumper', shooter: me, defender: foe, out: true, body: b }, true).contest).toBe(0);
    expect(shotReport({ site: 'oneMyJumper', shooter: me, defender: foe, out: true, body: b }, false).contest).toBe(Math.min(1, handUpContest(contestLevel(me, foe), 0.3)));
    expect(shotReport({ site: 'oneMyJumper', shooter: me, defender: null, out: true, body: b }, false).contest).toBe(handUpContest(0, 0.3));
  });
});
