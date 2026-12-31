/** lane/travel, world.seams step 2: the Coast held in the city's own scene, reached by air and by boat. */
import { afterEach, describe, expect, it } from 'vitest';
import { NullEngine, Scene, TargetCamera, Vector3 } from '@babylonjs/core';
import { inTurns, throughSteps } from '@/lib/adventure/coast/steps';
import { twoGrounds } from './twoGrounds';
import { Seam, setStagePort, type StagePort, type Within } from './seam';
import { CROSS, PLACES, type PlaceId } from './crossings';
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';

const ground = (y: number, x: number): WorldSource => ({ rails: [], walls: [], groundY: () => y, clear: () => y > 0, bounds: { minX: -x, maxX: x, minZ: -x, maxZ: x } }) as unknown as WorldSource;

describe('a build that stops between its steps', () => {
  function* five(): Generator<void, string> { for (let i = 0; i < 5; i++) yield; return 'built'; }
  it('straight through it is one call', () => { expect(throughSteps(five())).toBe('built'); });
  it('in turns it lets the page have a frame each time a turn has held it for its share', async () => {
    let t = 0, waits = 0;
    const slow = five(), it4 = { next: () => { t += 4; return slow.next(); } } as unknown as Generator<void, string>;
    expect(await inTurns(it4, async () => { waits++; }, 6, () => t)).toBe('built');
    expect(waits).toBe(2);   // six steps of 4 ms, a turn after every second one, none after the last
  });
});

describe('one host, two grounds', () => {
  it('the source the host was made with answers for the place you are in, bounds too', () => {
    const city = ground(3, 100), coast = ground(-1, 50), g = twoGrounds(city);
    expect(g.source.groundY(0, 0)).toBe(3); expect(g.source.bounds).toEqual(city.bounds); expect(g.source.edge?.(0, 0)).toBe(false);
    g.use(coast);
    expect(g.source.groundY(0, 0)).toBe(-1); expect(g.source.bounds).toEqual(coast.bounds); expect(g.source.clear({} as never, {} as never)).toBe(false);
    g.use(null);
    expect(g.source.groundY(0, 0)).toBe(3);
  });
});

const rig = (o: { ready?: boolean; broken?: boolean } = {}) => {
  const engine = new NullEngine();
  // no canvas here: the cloud's picture is painted on nothing
  const pen = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
  engine.createCanvas = ((width: number, height: number) => ({ width, height, getContext: () => pen })) as never;
  const scene = new Scene(engine), cam = new TargetCamera('c', new Vector3(0, 0, 0), scene);
  const me = { pos: { x: 0, y: 20, z: 0 }, vel: { x: 0, y: 0, z: 0 }, facingYaw: 0, state: 'ground', warp: null as unknown };
  const host = { player: me, playerId: 'p', movement: { inspect: () => undefined } };
  let at: PlaceId = 'city'; const log: string[] = [], st = { ready: o.ready ?? true, broken: o.broken ?? false };
  const within: Within = { at: () => at, want: (to) => { log.push(`want ${to}`); }, ready: () => st.ready, broken: () => st.broken, change: (to) => { at = to; log.push(`change ${to}`); }, landing: () => ({ pos: { x: 5, y: 1, z: 7 }, yaw: 0.5 }) };
  const port: StagePort = { want: () => log.push('page want'), ready: () => null, cross: () => log.push('page cross'), moved: (to, from) => log.push(`moved ${from} ${to}`), plain: (to) => log.push(`plain ${to}`) };
  setStagePort(port);
  const seam = new Seam('city', host as never, scene, cam, { snapTo: () => { log.push('camera'); } } as never, null, within);
  return { seam, me, cam, scene, log, st, run: (sec: number) => { for (let t = 0; t < sec; t += 1 / 60) seam.frame(1 / 60); }, end: () => { seam.dispose(); engine.dispose(); } };
};
const cloud = (s: Scene): number => { const m = s.getMeshByName('seam_cloud'); return m?.isVisible ? m.material!.alpha : 0; };

describe('the city and the Coast in one scene', () => {
  let r: ReturnType<typeof rig>;
  afterEach(() => { r.end(); setStagePort(null); });

  it('the boat: the haze closes, you are set down on the dock, it opens; the page is told once', () => {
    r = rig();
    expect(r.seam.ferry('coast')).toBe(true); expect(r.seam.ferry('coast')).toBe(false);   // one boat at a time
    r.run(0.5); expect(r.seam.id).toBe('city'); expect(cloud(r.scene)).toBeGreaterThan(0.2);
    r.run(0.8); expect(r.seam.id).toBe('coast'); expect(r.me.pos).toEqual({ x: 5, y: 1, z: 7 }); expect(r.me.warp).toEqual({ x: 5, y: 1, z: 7 }); expect(r.me.facingYaw).toBe(0.5);
    r.run(1.5); expect(cloud(r.scene)).toBe(0);
    expect(r.log.filter((l) => l.startsWith('moved'))).toEqual(['moved city coast']);
    expect(r.seam.ferry('coast')).toBe(false); expect(r.seam.ferry('city')).toBe(true);
  });
  it('the boat waits in the haze while the far shore is still being built', () => {
    r = rig({ ready: false }); r.seam.ferry('coast'); r.run(4);
    expect(r.seam.id).toBe('city'); expect(cloud(r.scene)).toBeGreaterThan(0.99);
    r.st.ready = true; r.run(0.1); expect(r.seam.id).toBe('coast');
  });
  it('a far shore that cannot be built is reached the plain way, not waited for in the haze for ever', () => {
    r = rig({ ready: false, broken: true }); r.seam.ferry('coast'); r.run(3);
    expect(r.log.filter((l) => l.startsWith('plain'))).toEqual(['plain coast']);
  });
  it('by air: your pace, heading and the camera\'s place beside you go along', () => {
    r = rig();
    const side = PLACES.city.rect.minX, exit = PLACES.city.exits.find((e) => e.to === 'coast')!;
    const z = ((exit as unknown as { from?: number }).from ?? -60);
    Object.assign(r.me.pos, { x: side + 60, y: Math.max(40, CROSS.floorY + 1), z }); r.me.state = 'flight'; r.me.vel = { x: -40, y: 0, z: 0 };
    r.cam.position.set(r.me.pos.x + 6, r.me.pos.y + 2, z);
    for (let i = 0; i < 300 && r.seam.id === 'city'; i++) { r.me.pos.x -= 40 / 60; r.cam.position.x -= 40 / 60; r.seam.frame(1 / 60); }
    expect(r.seam.id).toBe('coast');
    expect(r.me.vel).toEqual({ x: -40, y: 0, z: 0 });
    expect(r.cam.position.x - r.me.pos.x).toBeCloseTo(6, 6); expect(r.cam.position.y - r.me.pos.y).toBeCloseTo(2, 6);
    expect(cloud(r.scene)).toBeGreaterThan(0.99);
    expect(r.log.filter((l) => !l.startsWith('want'))).toEqual(['change coast', 'moved city coast']);
  });
});
