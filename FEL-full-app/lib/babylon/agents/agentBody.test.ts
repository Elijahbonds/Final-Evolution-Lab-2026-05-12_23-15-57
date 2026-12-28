import { describe, expect, it } from 'vitest';
import { installStubCanvas } from '@/lib/testing/stubCanvas';
import { NullEngine, Scene } from '@babylonjs/core';
import { buildAgentBody } from './agentBody';
import { STATE_LAMP } from '@/lib/agents/agentState';

/**
 * THE STATION'S COLOUR, MEASURED OFF THE BAKED VERTICES.
 *
 * A station carries its state as baked vertex colours — the lamp bulb and the mat it stands on. Baked colours cannot
 * be re-tinted after the fact, so the first version of the mat re-tinted the mesh's emissive instead and left the mat
 * showing the state the agent USED TO be in: the yard's clearest signal would have gone stale on exactly the agents
 * that had just moved. The desk is rebuilt on a state change now, and these read the vertices to prove it.
 *
 * They check colour the way an eye does — which channel dominates — rather than against an exact triple, because the
 * bake scales colours by each part's glow and an exact match would pin the glow, not the state.
 */
installStubCanvas();

type Rgb = readonly [number, number, number];

/** Every distinct colour baked into the station's desk mesh. */
function deskColours(body: { meshes: { getVerticesData(k: string): Float32Array | number[] | null }[] }): Rgb[] {
  const data = body.meshes[1].getVerticesData('color');
  const seen = new Map<string, Rgb>();
  if (data) {
    for (let i = 0; i < data.length; i += 4) {
      const c: Rgb = [data[i], data[i + 1], data[i + 2]];
      seen.set(c.map((n) => n.toFixed(3)).join(','), c);
    }
  }
  return [...seen.values()];
}

const greenish = (c: Rgb) => c[1] > c[0] * 1.5 && c[1] > c[2] * 1.5;
const reddish = (c: Rgb) => c[0] > c[1] * 1.5 && c[0] > c[2] * 1.5;
const brightest = (cs: Rgb[]) => Math.max(...cs.map((c) => Math.max(...c)));

const build = (state: Parameters<typeof buildAgentBody>[1]['state']) =>
  buildAgentBody(new Scene(new NullEngine()), { id: 'a', hue: 200, post: 'hub', at: [0, 0, 0], yaw: 0, state });

describe('a station shows the state it is actually in', () => {
  it('a working station is green, and the wood of the desk is not', () => {
    const b = build('working');
    const cs = deskColours(b);
    expect(cs.some(greenish)).toBe(true);
    expect(cs.some(reddish)).toBe(false);
    b.dispose();
  });

  it('moving to blocked turns the station red and leaves NO green behind', () => {
    const b = build('working');
    expect(deskColours(b).some(greenish)).toBe(true);
    b.state = 'blocked';
    const cs = deskColours(b);
    expect(cs.some(reddish)).toBe(true);
    expect(cs.some(greenish)).toBe(false);     // the stale-mat bug, caught here
    b.dispose();
  });

  it('a station with nothing landed is unlit, so it does not outshine the ones that are working', () => {
    expect(STATE_LAMP.offline).toBe(0);
    const off = brightest(deskColours(build('offline')));
    const on = brightest(deskColours(build('working')));
    expect(off).toBeLessThan(0.6);
    expect(on).toBeGreaterThan(off * 1.5);
  });

  it('every state round-trips, and going back shows the first colour again', () => {
    const b = build('working');
    const first = deskColours(b).map((c) => c.join());
    b.state = 'offline';
    expect(deskColours(b).map((c) => c.join())).not.toEqual(first);
    b.state = 'working';
    expect(deskColours(b).map((c) => c.join())).toEqual(first);
    b.dispose();
  });

  it('a rebuilt desk is still ONE mesh — a state change must not leak a yard', () => {
    const scene = new Scene(new NullEngine());
    const b = buildAgentBody(scene, { id: 'a', hue: 200, post: 'hub', at: [0, 0, 0], yaw: 0, state: 'working' });
    const before = scene.meshes.length;
    for (const s of ['blocked', 'idle', 'offline', 'review', 'working'] as const) b.state = s;
    expect(scene.meshes.length).toBe(before);
    expect(b.draws).toBe(2);
    b.dispose();
  });
});
