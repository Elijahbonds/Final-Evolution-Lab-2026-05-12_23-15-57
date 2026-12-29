// lane/br-online: one page's match on another page. A match is run here with bots, written as frames and patches, and read into a second
// match that steps nothing: the two must read the same.
import { describe, expect, it } from 'vitest';
import { BRMatch } from './match';
import { applyNow, applyPatch, applySlow, bodyId, bodyIndex, drawBetween, frameMemory, readFrame, slowOf, SlowClocks, SlowDiffer, writeFrame, WHOLE_EVERY } from './mirror';

const make = (mode: 'solo' | 'duo' = 'solo') => { const m = new BRMatch({ seed: 5, mode, me: null, people: [0, 1, 2, 3, 4, 5].map((i) => ({ id: `person.${i}` })) }); m.settleStats(); return m; };
const round = (m: BRMatch) => m.fighters.map((f) => ({ id: f.id, status: f.status, place: f.place, kos: f.kos, kit: JSON.stringify(f.kit), shards: f.shardsUsed, summon: f.summonId, out: f.outAtSec === null ? null : f.outAtSec.toFixed(2) }));

describe('a match mirrored', () => {
  it('frame by frame: bodies, health, kits, loot, chests, the zone and the result', () => {
    const a = make(), b = make(), clocks = new SlowClocks(), mem = frameMemory(), diff = new SlowDiffer(a);
    for (let i = 0; i < 6; i++) a.seatBot(`person.${i}`, true);
    b.drawOnly(new Set());
    let bytes = 0, frames = 0, far = 0;
    for (let i = 0; i < 60 * 240 && b.phase !== 'over'; i++) {   // (30 frames a second: the step it ends on may be the one between two)
      a.step();
      if (i % 2) continue;
      const buf = writeFrame(a, mem, new Map()), p = diff.next(a);
      bytes += buf.length; frames++;
      const fr = readFrame(buf)!;
      expect(fr).not.toBeNull();
      if (p) applyPatch(b, JSON.parse(JSON.stringify(p)), clocks);
      applyNow(b, fr); drawBetween(b, fr, fr, 0, 0, new Set(), fr.step / 60); clocks.tick(b, a.tSec);
      if (frames % 30) continue;
      expect([...b.world.actors.keys()].sort(), `${a.tSec}`).toEqual([...a.world.actors.keys()].sort());
      for (const x of a.world.actors.values()) {
        const y = b.world.actors.get(x.id)!;
        far = Math.max(far, x.pos.y > -300 ? Math.hypot(x.pos.x - y.pos.x, x.pos.y - y.pos.y, x.pos.z - y.pos.z) : 0);
        expect(y.state, `${x.id} at ${a.tSec}`).toBe(x.state);
      }
      expect(round(b), `${a.tSec}`).toEqual(round(a));
      expect(b.loot.items.map((q) => q.uid).sort()).toEqual(a.loot.items.map((q) => q.uid).sort());
      expect([b.zone.index, b.zone.stage]).toEqual([a.zone.index, a.zone.stage]);
      expect(b.zone.cur.r).toBeCloseTo(a.zone.cur.r, 0);
    }
    expect(a.phase).toBe('over'); expect(b.phase).toBe('over'); expect(b.winnerTeam).toBe(a.winnerTeam);
    expect(far).toBeLessThan(0.03);
    expect(bytes / frames).toBeLessThan(420);
  });

  it('health is said again on its own: a page that missed a frame is right within half a second', () => {
    const a = make(), b = make(), mem = frameMemory();
    a.world.actors.get('person.0')!.stats.hp.cur = 40;
    writeFrame(a, mem, new Map());   // lost
    for (let i = 0; i < WHOLE_EVERY; i++) applyNow(b, readFrame(writeFrame(a, mem, new Map()))!);
    expect(b.world.actors.get('person.0')!.stats.hp.cur).toBeCloseTo(40, 0);
  });

  it('the whole slow state brings a page that has only just come up to date', () => {
    const a = make('duo'), late = make('duo'), clocks = new SlowClocks();
    for (let i = 0; i < 6; i++) a.seatBot(`person.${i}`, true);
    for (let i = 0; i < 60 * 70; i++) a.step();
    late.drawOnly(new Set());
    const fr = readFrame(writeFrame(a, frameMemory(), new Map()))!;
    applySlow(late, JSON.parse(JSON.stringify(slowOf(a))), clocks); applyNow(late, fr); drawBetween(late, fr, fr, 0, 0, new Set(), fr.step / 60);
    late.clock.tSec = a.tSec; clocks.tick(late, a.tSec);   // (as a page that plays does each frame)
    expect(round(late)).toEqual(round(a));
    expect(JSON.stringify(slowOf(late))).toBe(JSON.stringify(slowOf(a)));
  });

  it('body numbers go both ways; a cut or empty frame is refused', () => {
    const m = make();
    for (const f of m.fighters) expect(bodyId(m, bodyIndex(m, f.id))).toBe(f.id);
    expect(bodyIndex(m, null)).toBe(-1); expect(bodyId(m, 99)).toBeNull();
    const b = writeFrame(m, frameMemory(), new Map());
    expect(readFrame(b.slice(0, 40))).toBeNull(); expect(readFrame(new Uint8Array())).toBeNull();
  });
});
