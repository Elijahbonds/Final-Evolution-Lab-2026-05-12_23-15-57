// OPEN-WORLD PASS, phase 9 (lane/open-world-2): the things that happen on the Coast make a sound, and the palms have birds.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ISLANDS, mainlandShoreX, terrainY, zoneProps } from './zoneLayout';
import { BIRDS, COAST_RICH_SOUND, CoastSoundscape, EVENT_CUE, birdsAt, type CoastCue, type CoastCueOpts, type CoastEvent } from './zoneSound';

const lcg = (seed: number) => { let v = seed >>> 0; return () => ((v = (v * 1664525 + 1013904223) >>> 0) / 4294967296); };
const record = () => { const log: Array<{ name: CoastCue } & CoastCueOpts> = []; return { log, play: (name: CoastCue, o: CoastCueOpts) => { log.push({ name, ...o }); } }; };
const EVENTS: CoastEvent[] = ['seen', 'met', 'quest', 'glass', 'glassAll', 'spot', 'mount', 'dismount'];
const palm = zoneProps().find((p) => p.model.startsWith('palm') && p.y > 1)!;

describe('coast.richSound', () => {
  it('ships ON (the owner\'s pick, 2026-12-30)', () => { expect(COAST_RICH_SOUND).toBe(1); });

  it('CONTROL: off, the soundscape is the shipped one, cue for cue, and an event is silent', () => {
    const a = record(), b = record();
    const shipped = new CoastSoundscape(a.play, lcg(7)), off = new CoastSoundscape(b.play, lcg(7), false);
    const p = { x: palm.x + 2, z: palm.z, speed: 2.4, grounded: true };
    for (let k = 0; k < 60 * 90; k++) { shipped.update(1 / 60, p, 0.3); off.update(1 / 60, p, 0.3); if (k % 600 === 0) off.event('quest'); }
    expect(JSON.stringify(b.log)).toBe(JSON.stringify(a.log));
    expect(a.log.length).toBeGreaterThan(50);
    expect(b.log.some((c) => c.tag.startsWith('coast.event') || c.tag === 'coast.birds')).toBe(false);
  });
});

describe('the events', () => {
  it('each has its own cue, at a volume you can hear and no louder than a wave', () => {
    for (const e of EVENTS) {
      const r = record(), s = new CoastSoundscape(r.play, lcg(1), true);
      s.event(e);
      expect(r.log.length, e).toBe(1);
      expect(r.log[0]).toMatchObject({ name: EVENT_CUE[e].cue, volume: EVENT_CUE[e].volume, pitch: EVENT_CUE[e].pitch, pan: 0, tag: `coast.event.${e}` });
      expect(EVENT_CUE[e].volume).toBeGreaterThanOrEqual(0.2); expect(EVENT_CUE[e].volume).toBeLessThanOrEqual(0.6);
      expect(s.counts[`coast.event.${e}`]).toBe(1);
    }
    expect(Object.keys(EVENT_CUE).sort()).toEqual([...EVENTS].sort());
    // the two that matter most do not sound like the small ones
    expect(EVENT_CUE.quest.cue).not.toBe(EVENT_CUE.spot.cue);
    expect(`${EVENT_CUE.glass.cue}${EVENT_CUE.glass.pitch}`).not.toBe(`${EVENT_CUE.met.cue}${EVENT_CUE.met.pitch}`);
    expect(`${EVENT_CUE.mount.cue}${EVENT_CUE.mount.pitch}`).not.toBe(`${EVENT_CUE.dismount.cue}${EVENT_CUE.dismount.pitch}`);
  });

  it('the mode fires every one of them, where the thing happens', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../babylon/modes/CoastZoneMode.ts'), 'utf8');
    for (const pat of [/S\.sound\?\.event\('quest'\)/, /S\.sound\?\.event\(riding \? 'mount' : 'dismount'\)/, /S\.sound\?\.event\(n >= S\.finds\.all\.length \? 'glassAll' : 'glass'\)/,
      /S\.sound\?\.event\('spot'\)/, /S\.sound\?\.event\(note\.level === 2 \? 'met' : 'seen'\)/]) expect(src).toMatch(pat);
    expect(src).toMatch(/name === 'wave' \|\| name === 'gull' \|\| name === 'chirp'\) playNature/);
    expect(src).toMatch(/feel\('coast\.richSound', COAST_RICH_SOUND\) >= 0\.5/);
  });
});

describe('birdsong under the palms', () => {
  it('full beside a palm, fading with distance, none past the far range, none on the wet sand or the water', () => {
    expect(birdsAt(palm.x + 1, palm.z).gain).toBe(1);
    const reef = ISLANDS[1];
    const farInland = birdsAt(190, palm.z);
    expect(farInland.gain).toBeLessThan(birdsAt(palm.x + 12, palm.z).gain);
    expect(birdsAt(mainlandShoreX(100) + 1, 100).gain).toBe(0);          // the wet sand at the water's edge
    expect(terrainY(mainlandShoreX(100) + 1, 100)).toBeLessThan(BIRDS.minY);
    expect(birdsAt(-10, 120).gain).toBe(0);                              // out on the water
    expect(birdsAt(reef.at[0] + 60, reef.at[1] + 60).gain).toBe(0);
    // every gain is a share
    for (let z = -180; z <= 180; z += 30) for (let x = -300; x <= 190; x += 35) { const g = birdsAt(x, z).gain; expect(g).toBeGreaterThanOrEqual(0); expect(g).toBeLessThanOrEqual(1); }
  });

  it('standing under a palm you hear them every few seconds, from the palm\'s side; CONTROL: out on the water, never', () => {
    const r = record(), s = new CoastSoundscape(r.play, lcg(3), true);
    // face +z (yaw 0) with the palm 3 m to your +x: on your right
    const p = { x: palm.x - 3, z: palm.z, speed: 0, grounded: true };
    for (let k = 0; k < 60 * 60; k++) s.update(1 / 60, p, 0);
    const birds = r.log.filter((c) => c.tag === 'coast.birds');
    expect(birds.length).toBeGreaterThanOrEqual(60 / (BIRDS.min + BIRDS.span));
    expect(birds.length).toBeLessThanOrEqual(60 / BIRDS.min + 1);
    for (const b of birds) { expect(b.name).toBe('chirp'); expect(b.pan).toBeGreaterThan(0.5); expect(b.volume).toBeGreaterThan(0.2); expect(b.volume).toBeLessThanOrEqual(0.45); }
    const r2 = record(), s2 = new CoastSoundscape(r2.play, lcg(3), true);
    for (let k = 0; k < 60 * 60; k++) s2.update(1 / 60, { x: -10, z: 120, speed: 0, grounded: true }, 0);
    expect(r2.log.some((c) => c.tag === 'coast.birds')).toBe(false);
    expect(r2.log.some((c) => c.tag === 'coast.gull')).toBe(true);       // the sea still has its gulls
  });
});
