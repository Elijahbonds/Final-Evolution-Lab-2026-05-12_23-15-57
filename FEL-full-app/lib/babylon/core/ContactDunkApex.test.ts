// BS-11 — the contact dunk is read again at the apex.
//
// The kind was read once, at the takeoff. A defender who got under the rim AFTER the feet left was never in the
// read, so the slam went down clean beside him. These tests pin the re-read: a body that arrives after takeoff
// turns clean into a poster, and nothing else about the dunk moves.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Vector3 } from '@babylonjs/core';
import { dunkKindFor, apexRead, APEX_RECHECK_K, POSTER_RELEASE_K, type ContactRead } from './ContactDunk';
import { contestDrive } from './HoopsMoves';
import { driveDunkY, DRIVE_DUNK } from './Biomech';

const read = (c: ReturnType<typeof contestDrive>): ContactRead => ({ strength01: c.strength01, set: c.set, present: c.contested });

describe('BS-11: the in-air re-read', () => {
  // a straight drive down -z: takeoff at z 5, landing at z 0
  const from = new Vector3(0, 0, 5);
  const landing = new Vector3(0, 0, 0);

  it('a defender arriving after takeoff changes clean -> poster', () => {
    // at the takeoff he is 2.5 m off the line: nobody in the drive, a clean slam
    const atTakeoff = contestDrive(from, landing, new Vector3(2.5, 0, 1), new Vector3(0, 0, 0), 'poster');
    expect(atTakeoff.contested).toBe(false);
    expect(dunkKindFor(read(atTakeoff))).toBe('clean');
    // at the apex (the dunker half way) he has slid in and SET 0.6 m off the line, in front of the ring
    const apexPos = Vector3.Lerp(from, landing, 0.5);
    const atApex = contestDrive(apexPos, landing, new Vector3(0.6, 0, 1), new Vector3(0, 0, 0), 'poster');
    const r = apexRead(read(atTakeoff), read(atApex));
    expect(r).not.toBeNull();
    expect(dunkKindFor(r!)).toBe('poster');
  });

  it('a body still sliding when he gets there is gone through, not posterized', () => {
    const atTakeoff = contestDrive(from, landing, new Vector3(2.5, 0, 1), new Vector3(0, 0, 0), 'poster');
    const atApex = contestDrive(Vector3.Lerp(from, landing, 0.5), landing, new Vector3(0.6, 0, 1), new Vector3(-3, 0, 0), 'poster');
    expect(dunkKindFor(apexRead(read(atTakeoff), read(atApex))!)).toBe('through');
  });

  it('nobody there at the apex either: the clean slam stands', () => {
    const clean: ContactRead = { strength01: 0, set: false, present: false };
    expect(apexRead(clean, clean)).toBeNull();
  });

  it('a body already in the drive at takeoff is the bump\'s to settle — the apex never re-reads it', () => {
    const takeoff: ContactRead = { strength01: 0.3, set: true, present: true };
    expect(apexRead(takeoff, { strength01: 0, set: false, present: false })).toBeNull();
    expect(apexRead(takeoff, { strength01: 0.9, set: true, present: true })).toBeNull();
  });

  it('the re-read is at the top of the flight, before the iron and before the victim is released', () => {
    for (let k = 0; k <= 1; k += 0.01) expect(driveDunkY(k)).toBeLessThanOrEqual(driveDunkY(APEX_RECHECK_K) + 1e-9);
    expect(APEX_RECHECK_K).toBeLessThan(DRIVE_DUNK.resolveK);
    expect(APEX_RECHECK_K).toBeLessThan(POSTER_RELEASE_K);
  });
});

describe('BS-11: wired into the 1v1 flight, the dunk flow unchanged', () => {
  const one = readFileSync('lib/babylon/modes/OneVOneMode.ts', 'utf8');
  const at = one.indexOf('// BS-11: THE APEX RE-READ');
  const block = one.slice(at, one.indexOf('// M2: the bodies meet — the bump', at));

  it('the flight re-reads once at the apex with the defender where he is then', () => {
    expect(at).toBeGreaterThan(0);
    expect(block).toMatch(/!apexDone && k >= APEX_RECHECK_K/);
    expect(block).toMatch(/apexDone = true/);
    expect(block).toMatch(/contestDrive\(me\.root\.position, landing, nowPos/);
    expect(block).toMatch(/apexRead\(/);
    // only a takeoff with no bump is re-read, and the existing bump takes it from the apex on
    expect(block).toMatch(/c\.bumpK === null && !bumped && !swatted/);
    expect(block).toMatch(/c\.bumpK = k/);
  });

  it('it decides the contact, never the make, the input or the hang', () => {
    expect(block).not.toMatch(/\bmade\s*=/);
    expect(block).not.toMatch(/c\.pct\s*=/);
    expect(block).not.toMatch(/intent|lookX|lookY|showtimePress|hangLeft|QTE/i);
  });
});
