// THE GUARD (lane/open-fire, owner 2026-12-28: "Making sure we can fire everything in the open world"): a scripted player with a pad, a
// keyboard and a touch screen fires every move in every place through the real input, hosts, views and sound (host/fireKit, host/fireAll).
// The full table (every state too) is scripts/probes/open-fire/table.ts; here each move is tried in the first state it is meant for.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Scene } from '@babylonjs/core';
import { fire, FIRE_MOVES, type Answer, type Move } from './fireAll';
import { DEVICES, headlessScene, openPlace, Run, type DeviceId, type PlaceId } from './fireKit';
import { MOVE_SHEET, sheetFor, type SheetDevice } from './moveSheet';

const FIGHT: readonly PlaceId[] = ['yard', 'world1.bolt', 'world2', 'hub.after', 'royale'];
let scene: Scene;
beforeAll(() => { vi.spyOn(console, 'info').mockImplementation(() => {}); scene = headlessScene(); });
afterAll(() => { scene.dispose(); vi.restoreAllMocks(); });
const done = new Map<string, Answer>();   // each case is played once, however many tests read it
const run = (m: Move, p: PlaceId, d: DeviceId): Answer => {
  const k = `${m.id}|${p}|${d}`;
  let a = done.get(k);
  if (!a) done.set(k, a = fire(m, p, d, m.states?.[0] ?? 'standing', { scene: () => scene }));
  return a;
};

describe('every move fires, or says why not', () => {
  for (const place of FIGHT) {
    it(place, () => {
      const bad: string[] = [];
      for (const m of FIRE_MOVES) for (const d of place === 'yard' ? DEVICES : (['pad'] as const)) {
        const a = run(m, place, d);
        if (a.verdicts.some((v) => v === 'nothing' || v === 'shut, silent' || v === 'no button')) bad.push(`${m.id} | ${d} | ${a.verdicts.join(', ')} ${a.why ?? ''}`);
      }
      expect(bad).toEqual([]);
    }, 120_000);
  }
});

describe('every move is heard', () => {
  it('in the yard and in the royale', () => {
    const silent: string[] = [];
    for (const place of ['yard', 'royale'] as const) for (const m of FIRE_MOVES) { const a = run(m, place, 'pad'); if (a.verdicts.includes('no sound')) silent.push(`${place} ${m.id}`); }
    expect(silent).toEqual([]);
  }, 120_000);
});

describe('the move list on screen', () => {
  const PROOF: Record<SheetDevice, DeviceId> = { pad: 'pad', keys: 'keyboard', touch: 'touch' };
  it('has a row for every move the player can make', () => {
    const rows = new Set(MOVE_SHEET.flatMap((r) => r.proves));
    expect(FIRE_MOVES.filter((m) => !rows.has(m.id) && !(m.id.startsWith('spell ') && rows.has('spell *'))).map((m) => m.id)).toEqual([]);
  });
  it('every row names a real move, and shows on each device', () => {
    for (const r of MOVE_SHEET) {
      for (const id of r.proves) if (id !== 'spell *') expect(FIRE_MOVES.some((m) => m.id === id), id).toBe(true);
      for (const d of Object.keys(PROOF) as SheetDevice[]) expect(r[d], `${r.name} ${d}`).toBeTruthy();
    }
    expect(sheetFor('pad', false).some((r) => r.drive === true)).toBe(false);
    expect(sheetFor('pad', true).some((r) => r.drive === false)).toBe(false);
  });
});

describe('moves keep working', () => {
  const live = (id: PlaceId = 'yard', device: DeviceId = 'pad'): Run => { const r = new Run(openPlace(id), device, true, null); r.foe(); r.tick(4); r.mark(); return r; };
  const lights = (r: Run): number => { r.mark(); r.tap('light'); r.tick(20); return r.trace.moves.length; };

  it('after the window loses focus with keys held', () => {
    const r = live('yard', 'keyboard');
    r.hold('guard'); r.hold('cast'); r.tick(5); r.hand.blur(); r.tick(5);
    r.mark(); r.tick(10);
    expect(r.trace.seen.has('guard')).toBe(false);
    r.hand.set('guard', false); r.hand.set('cast', false);
    expect(lights(r)).toBeGreaterThan(0);
    r.dispose();
  });

  it('after a knock-down and a stand-up', () => {
    const r = live();
    r.me.stats.hp.cur = 0; r.tick(30);
    r.me.stats.hp.cur = r.me.stats.hp.max;
    r.place.bus.emit('revive', { actorId: r.me.id, byId: r.me.id, hpRatio: 1 }); r.tick(120);
    expect(lights(r)).toBeGreaterThan(0);
    r.dispose();
  });

  it('through a gate with the guard and the stick held: they are still held, and every kind of move answers on the other side', () => {
    const r = live('hub.after');
    r.stick(0, 1); r.hold('guard'); r.tick(5);
    r.place.warp!('w1', 'w1.start'); r.tick(30);
    r.mark(); r.tick(10);
    expect([r.trace.seen.has('guard'), r.trace.topSpeed > 1]).toEqual([true, true]);
    r.release('guard'); r.stick(0, 0); r.tick(40); r.foe(); r.tick(4);
    expect(lights(r)).toBeGreaterThan(0);
    r.tick(60); r.me.stats.energy.cur = r.me.stats.energy.max; r.mark();
    r.tap('cast', 4, 40); expect(r.has('spell:cast')).toBe(true);
    r.mark(); r.tap('jump', 8, 20); expect(r.trace.states.has('air')).toBe(true);
    r.dispose();
  });

  it('a second swing at nobody is heard too', () => {
    const r = new Run(openPlace('yard'), 'pad', true, null);
    r.tick(4); r.mark(); r.tap('light'); r.tick(40); r.tap('light'); r.tick(40);
    expect(r.trace.sounds['story.swing']).toBe(2);
    r.dispose();
  });
});
