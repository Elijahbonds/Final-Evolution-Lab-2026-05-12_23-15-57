// QUALITY WAVE 18: the grapple against the REAL city. Wave 14 said: "It opens the rooftops ... the city's own data was not checked
// for roofs the player should not reach or cannot leave." This is that check, the way pass 12 made it for the climb and the
// super-jump (traverseHost.test.ts "nowhere to be stuck"), with the grapple's rise added: the city on a 2 m grid; from the
// square, flood everything reachable going up at most `up` a cell (any drop); flood backwards for everything that can reach the
// square again. A cell in the first and not in the second is a trap. Then the real kit, with the grapple, driven at random in
// three districts. Headless: nothing here is seen.
import { describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { wrapCityWorld, type CityWorld } from '@/lib/adventure/city/cityWorld';
import { createTraverseKit } from './traverseHook';
import { baseApexOf } from './traverseModel';
import { defaultTraverseTune } from './traverseTune';
import { traverseWorldOf } from './traverseWorld';
import { defaultWallRunTune } from './traverseWallRun';
import { GRAPPLE_MAX_RISE_M, defaultGrappleTune } from './traverseGrapple';

/** The city as the mode builds it: Venice's world with its solids, the city round it (traverseHost.test.ts's own construction). */
function city(): CityWorld {
  const venice = buildHubWorld();
  venice.pieces.push(...hubSolids(v1Spots(), true));
  return wrapCityWorld(venice);
}
const CITY = city();
const SIM = { stepUp: 0.45, gravity: 28, jumpSpeed: 11.1 };

describe('the grapple in the real city: nowhere to be stuck', () => {
  it('every place the kit WITH the grapple can reach can reach the square again; and how much roof it opens', () => {
    const tw = traverseWorldOf(CITY), b = CITY.source.bounds!, S = 2;
    const W = Math.floor((b.maxX - b.minX) / S), H = Math.floor((b.maxZ - b.minZ) / S);
    const g = new Float32Array(W * H), shut = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = b.minX + (i + 0.5) * S, z = b.minZ + (j + 0.5) * S, y = CITY.source.groundY(x, z);
      g[j * W + i] = y ?? 0; shut[j * W + i] = y === null || tw.edge(x, z) ? 1 : 0;
    }
    const start = Math.floor((30 - b.minZ) / S) * W + Math.floor((608 - b.minX) / S);
    const flood = (ok: (from: number, to: number) => boolean): Uint8Array => {
      const s = new Uint8Array(W * H), q = [start];
      s[start] = 1;
      while (q.length) {
        const c = q.pop()!, ci = c % W, cj = (c - ci) / W;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = ci + di, nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
          const n = nj * W + ni;
          if (!s[n] && !shut[n] && ok(c, n)) { s[n] = 1; q.push(n); }
        }
      }
      return s;
    };
    const t = defaultTraverseTune(SIM, { climb: true, vault: true, superJump: true, hoverBoard: true });
    const count = (up: number) => {
      const out = flood((from, to) => g[to] - g[from] <= up), back = flood((from, to) => g[from] - g[to] <= up);
      let reach = 0, roofs = 0, traps = 0, highest = 0;
      for (let n = 0; n < W * H; n++) if (out[n]) { reach++; if (g[n] > 2) roofs++; if (g[n] > highest) highest = g[n]; if (!back[n]) traps++; }
      return { reach, roofs, traps, highest };
    };
    // pass 12's own cap (a full charge and a catch), for the comparison; then the grapple from the ground; then from the top of a
    // jump, and of a full super-jump (the rise is measured from the feet, wherever they are)
    const before = count(t.superApexM + t.grabReachM);
    const cases: Array<[string, number]> = [
      ['the grapple from the ground', GRAPPLE_MAX_RISE_M],
      ['from the top of a plain jump', baseApexOf(t) + GRAPPLE_MAX_RISE_M],
      ['from the top of a full super-jump', t.superApexM + GRAPPLE_MAX_RISE_M],
    ];
    for (const [what, up] of cases) {
      const r = count(up);
      console.log(`[grapple, the city] ${what} (up to ${up.toFixed(1)} m a step): ${r.roofs} roof cells of 4 m² within reach (pass 12's kit: ${before.roofs}), the highest ${r.highest.toFixed(1)} m (pass 12: ${before.highest.toFixed(1)} m), traps ${r.traps}`);
      expect(r.reach, what).toBeGreaterThanOrEqual(before.reach);
      expect(r.traps, `${what}: cells that cannot get back to the square`).toBe(0);
    }
    expect(before.traps).toBe(0);
  }, 120_000);

  it('the real kit with the grapple, a restless thumb in three districts for a minute each: never under the ground, out of the world or on its edge', () => {
    const tw = traverseWorldOf(CITY);
    const starts: ReadonlyArray<readonly [number, number]> = [[608, 30], [225, 460], [548, 435]];
    let grapples = 0, highest = 0;
    for (const [i, at] of starts.entries()) {
      const y = CITY.source.groundY(at[0], at[1]) ?? 0;
      const host = new AdventureHost({ world: CITY.source, save: emptyAdventureSave(0), playerSpawn: { pos: { x: at[0], y, z: at[1] }, yaw: 0 } });
      const p = host.movement.params;
      const tune = defaultTraverseTune({ stepUp: p.ground.stepUp, gravity: p.air.gravity, jumpSpeed: p.air.jumpSpeed }, { climb: true, vault: true, superJump: true, hoverBoard: true });
      const kit = createTraverseKit({ world: tw, tune, grapple: defaultGrappleTune({ stepUp: p.ground.stepUp }), wallRun: defaultWallRunTune({ gravity: p.air.gravity, airStepM: tune.airStepM }) });
      host.movement.setTraverse(kit);
      let a = (0x9e3779b9 * (i + 1)) >>> 0;
      const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      let hold = 0, mx = 0, my = 0;
      host.setInputSource(host.playerId, (inp: MoveInput) => {
        if (--hold <= 0) { hold = 10 + Math.floor(rnd() * 60); const an = rnd() * 6.283, m = rnd() < 0.1 ? 0 : 1; mx = Math.cos(an) * m; my = Math.sin(an) * m; }
        inp.camYaw = 0; inp.move.x = mx; inp.move.y = my;
        inp.lock = rnd() < 0.1; inp.jump = rnd() < 0.06; inp.jumpHeld = inp.jump || rnd() < 0.5; inp.dash = rnd() < 0.03; inp.dashHeld = inp.dash || rnd() < 0.2;
      });
      const b = CITY.source.bounds!;
      for (let t = 0; t < 60 * 60; t++) {
        host.tick();
        const me = host.player, q = me.pos, what = `start ${i}, tick ${t}`;
        if (!(Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z))) throw new Error(`${what}: not a number`);
        if (q.x < b.minX || q.x > b.maxX || q.z < b.minZ || q.z > b.maxZ) throw new Error(`${what}: out of the world at ${q.x.toFixed(2)}, ${q.z.toFixed(2)}`);
        const gy = CITY.source.groundY(q.x, q.z);
        if (gy === null) throw new Error(`${what}: over a void at ${q.x.toFixed(2)}, ${q.z.toFixed(2)}`);
        if (gy - q.y > tune.stepUp + 1e-6) throw new Error(`${what}: ${(gy - q.y).toFixed(2)} m under the ground at ${q.x.toFixed(2)}, ${q.y.toFixed(2)}, ${q.z.toFixed(2)} (grapple ${kit.grapple.on}, move ${kit.state.move}, wall ${kit.wallRun.on})`);
        if (tw.edge(q.x, q.z)) throw new Error(`${what}: on the world's edge at ${q.x.toFixed(2)}, ${q.z.toFixed(2)} (grapple ${kit.grapple.on})`);
        if (me.grounded && me.state === 'ground') highest = Math.max(highest, q.y);
      }
      grapples += kit.grapple.grapples;
    }
    console.log(`[grapple, the city] three minutes of random input: ${grapples} grapples; the highest it stood was ${highest.toFixed(1)} m`);
    expect(grapples).toBeGreaterThan(0);
  }, 120_000);
});
