// lane/travel (2026-12-28): the open places with solid buildings (movement's `solidAir`). Jumping into a wall used to put you on the roof,
// which was also the only way out of a walled-in spot, so: is there now anywhere a run and a jump can get into and not out of?
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { DEFAULT_MOVEMENT } from '@/lib/babylon/adventure/movement';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { wrapCityWorld } from '@/lib/adventure/city/cityWorld';
import { CITY_STOPS } from '@/lib/adventure/city/cityLayout';
import { buildCoastWorld } from '@/lib/adventure/coast/zoneWorld';

const venice = () => { const w = buildHubWorld(); w.pieces.push(...hubSolids(v1Spots(), true)); return w; };
const CITY = wrapCityWorld(venice());

interface Place { groundY(x: number, z: number): number | null; bounds?: { minX: number; maxX: number; minZ: number; maxZ: number } | null }
/** From `at`, everywhere a rise of `up` per cell can reach (any drop), and how much of that cannot get back. */
function traps(p: Place, at: readonly [number, number], cell: number, up: number): { reach: number; stuck: number } {
  const b = p.bounds!, W = Math.floor((b.maxX - b.minX) / cell), H = Math.floor((b.maxZ - b.minZ) / cell);
  const g = new Float32Array(W * H), out = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const y = p.groundY(b.minX + (i + 0.5) * cell, b.minZ + (j + 0.5) * cell);
    g[j * W + i] = y ?? 0; out[j * W + i] = y === null ? 1 : 0;
  }
  const start = Math.floor((at[1] - b.minZ) / cell) * W + Math.floor((at[0] - b.minX) / cell);
  /** Flood from the start: `ok(here, there)` says the step between two heights can be made in the direction asked. */
  const flood = (ok: (here: number, there: number) => boolean): Uint8Array => {
    const s = new Uint8Array(W * H), q = [start];
    s[start] = 1;
    while (q.length) {
      const c = q.pop()!, ci = c % W, cj = (c - ci) / W;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = ci + di, nj = cj + dj, n = nj * W + ni;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H || s[n] || out[n] || !ok(g[c], g[n])) continue;
        s[n] = 1; q.push(n);
      }
    }
    return s;
  };
  const to = flood((here, there) => there - here <= up), s = flood((here, there) => here - there <= up);   // there and back
  let reach = 0, stuck = 0;
  for (let n = 0; n < W * H; n++) if (to[n]) { reach++; if (!s[n]) stuck++; }
  return { reach, stuck };
}

describe('solid buildings in the open places', () => {
  const air = DEFAULT_MOVEMENT.air, jump = (air.jumpSpeed * air.jumpSpeed) / (2 * air.gravity);

  it('nowhere a run and a jump can reach is a trap: the city, Venice, the coast', () => {
    const v = venice(), c = buildCoastWorld();
    const places: Array<[string, Place, readonly [number, number], number, number]> = [
      ['city', CITY.source, CITY_STOPS.find((s) => s.id !== 'venice')!.at, 2, 100_000],
      ['venice', { groundY: v.source.groundY, bounds: v.source.bounds ?? { minX: -120, maxX: 120, minZ: -120, maxZ: 120 } }, [v.spawn.pos.x, v.spawn.pos.z], 0.5, 10_000],
      ['coast', c.source, [c.spawn.pos.x, c.spawn.pos.z], 1, 50_000],
    ];
    for (const [name, p, at, cell, least] of places) {
      const t = traps(p, at, cell, jump);
      expect(t.reach, `${name} reached`).toBeGreaterThan(least);
      expect(t.stuck, `${name} traps`).toBe(0);
    }
  });

  it('at a real wall of the city: a jump into the 5.2 m container stack stays on the street, and the old air still ends on its roof', () => {
    const end = (solidAir: boolean) => {
      const h = new AdventureHost({ world: CITY.source, save: emptyAdventureSave(0), playerSpawn: { pos: { x: 25, y: 0, z: 492 }, yaw: Math.PI / 2 }, solidAir });
      let pressed = false;
      h.setInputSource(h.playerId, (inp) => { inp.camYaw = 0; inp.move.x = 1; inp.move.y = 0; inp.jumpHeld = true; if (!pressed && h.player.pos.x > 36) { inp.jump = true; pressed = true; } });
      for (let i = 0; i < 150; i++) h.tick();
      const y = h.player.pos.y;
      h.dispose();
      return y;
    };
    expect(end(true)).toBe(0);
    expect(end(false)).toBe(5.2);
  });

  it('every open place asks for it, and the story and the royale do not (Chapter 1\'s chasm leans on the old air)', () => {
    const src = (f: string) => readFileSync(f, 'utf8');
    for (const m of ['VeniceHubMode', 'CoastZoneMode', 'SanctuaryMode']) expect(src(`lib/babylon/modes/${m}.ts`), m).toMatch(/solidAir: true/);
    for (const f of ['lib/babylon/adventure/story/session.ts', 'lib/babylon/adventure/br/match.ts']) { expect(src(f), f).not.toMatch(/solidAir/); expect(src(f), f).not.toMatch(/\bflow:|travelFlowOn|setCarrier/); }
  });
});
