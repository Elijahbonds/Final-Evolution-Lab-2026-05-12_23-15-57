// lane/world-integrate: a townsperson stands up whole, and only then; and in the plane no spell is cast and no spell button is up.
// the view paints DynamicTextures, which reach for OffscreenCanvas — a no-op 2D surface lets it build under node.
if (typeof (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas === 'undefined') {
  const ctx2d = new Proxy({}, {
    get: (_t, k) => (k === 'measureText' ? () => ({ width: 0 })
      : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: () => undefined })
      : k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
      : () => undefined),
    set: () => true,
  });
  (globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = class {
    width: number; height: number;
    constructor(w: number, h: number) { this.width = w; this.height = h; }
    getContext(): unknown { return ctx2d; }
  };
}
import { describe, expect, it } from 'vitest';
import { FreeCamera, MeshBuilder, NullEngine, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { changeUi } from '@/lib/adventure/change/ui';
import { WAIT_BELOW_M, WAIT_MERGE_SEC, FOLK_FAR_M, comeUp, farFolk, inTurn, keepUnseen, type ComeUp } from './comeUp';
import { coastField, lentLoadout, mountCoastChange } from './zoneChangeOn';
import { dropGroundChange } from './zoneLayout';
import { buildCoastWorld } from './zoneWorld';

function town() {
  const s = { t: 0, joining: true, gone: false, drawn: 0, waits: [] as Array<() => void>, let: () => {} };
  const o: ComeUp = { joining: () => s.joining, gone: () => s.gone, now: () => s.t, next: (fn) => { s.waits.push(fn); }, ahead: () => { s.drawn++; return new Promise((r) => { s.let = r; }); } };
  const frame = async () => { s.t += 0.5; for (const w of s.waits.splice(0)) w(); for (let i = 0; i < 4; i++) await Promise.resolve(); };
  return { s, o, frame };
}
describe('a townsperson comes up', () => {
  it('waits under its spot while it is joined and drawn ahead, then stands where it belongs', async () => {
    const { s, o, frame } = town(), b = { position: { y: 2 } }; void comeUp(b, o);
    await frame(); expect([b.position.y, s.drawn]).toEqual([2 - WAIT_BELOW_M, 0]);
    s.joining = false; await frame(); expect([b.position.y, s.drawn]).toEqual([2 - WAIT_BELOW_M, 1]);
    s.let(); await frame(); expect(b.position.y).toBe(2);
  });
  it('asks for one part a frame while it waits, and stops when it is one body', async () => {
    const { s, o, frame } = town(); let asked = 0; void comeUp({ position: { y: 2 } }, { ...o, part: () => { asked++; } });
    expect(asked).toBe(1); await frame(); await frame(); expect(asked).toBe(3); s.joining = false; await frame(); await frame(); expect(asked).toBe(3);
  });
  it('one that is never joined comes up all the same', async () => {
    const { s, o, frame } = town(), b = { position: { y: 2 } }; void comeUp(b, o);
    for (let i = 0; i <= WAIT_MERGE_SEC * 2 + 1; i++) await frame(); s.let(); await frame(); expect([b.position.y, s.drawn]).toEqual([2, 1]);
  });
  it('is not in view while it waits, with the parts that come later, and is again once it stands (lane/world-on)', () => {
    const scene = new Scene(new NullEngine()), body = new TransformNode('b', scene), part = (n: string) => { const m = MeshBuilder.CreateBox(n, {}, scene); m.parent = body; return m; };
    const cam = new FreeCamera('c', new Vector3(0, 0, -10), scene), a = part('a'); scene.activeCamera = cam;
    const seen = (): string[] => { scene.render(); const l = scene.getActiveMeshes(); return Array.from({ length: l.length }, (_, i) => l.data[i].name).sort(); };
    expect(seen()).toEqual(['a']);
    const u = keepUnseen(body); part('late'); u.more(); expect(seen()).toEqual([]); expect(a.isEnabled() && a.isVisible).toBe(true);
    u.end(); expect(seen()).toEqual(['a', 'late']); expect(Object.prototype.hasOwnProperty.call(a, 'isInFrustum')).toBe(false); scene.dispose();
  });
  it('its parts are asked round and round, not once; one that has gone drops out (lane/world-on)', () => {
    const gone = new Set<string>(), n = inTurn(['a', 'b', 'c'], (x) => gone.has(x));
    expect([n(), n(), n(), n()]).toEqual(['a', 'b', 'c', 'a']); gone.add('b'); expect([n(), n(), n()]).toEqual(['c', 'a', 'c']);
    gone.add('a'); gone.add('c'); expect(n()).toBeNull();
  });
  it('on a phone one too far to make out is not in view, and is again when you come near (lane/world-on)', () => {
    const m: { isInFrustum?: () => boolean } = {}, b = { position: { x: 0, z: 0 }, isDisposed: () => false, getChildMeshes: () => [m] }, eye = { x: 0, z: 0 }, far = farFolk(() => [b], () => eye);
    far(1); expect(m.isInFrustum).toBeUndefined(); eye.z = FOLK_FAR_M + 1; far(0.1); expect(m.isInFrustum).toBeUndefined(); far(0.2); expect(m.isInFrustum!()).toBe(false);
    eye.z = FOLK_FAR_M - 2; far(1); expect(m.isInFrustum).toBeDefined(); eye.z = FOLK_FAR_M - 6; far(1); expect(m.isInFrustum).toBeUndefined();
  });
  it('a town that is gone is left alone', async () => { const { s, o, frame } = town(), b = { position: { y: 2 } }; void comeUp(b, o); s.gone = true; await frame(); expect(s.drawn).toBe(0); });
});

describe('your hands on the plane', () => {
  it('no spell from any button, the bar put away; out of it, the bar is back and spells work', () => {
    const scene = new Scene(new NullEngine()), field = coastField(false), world = buildCoastWorld(), host = new AdventureHost({ world: world.source, save: emptyAdventureSave(0), playerSpawn: world.spawn, loadout: lentLoadout() }); let busy = false;
    const quiet = new Proxy({}, { get: () => () => undefined }), ground = quiet, dressing = quiet;
    const ch = mountCoastChange(scene, host, { field, ground, dressing, juice: null, busy: () => busy } as unknown as Parameters<typeof mountCoastChange>[2]);
    const press = (tap: number | 'slam' | null, magic = false, heavy = false): MoveInput => { const i = { magic, magicSlot: magic ? 1 : null, attackHeavy: heavy } as MoveInput; ch.keep(i); if (tap !== null) changeUi.press(tap); ch.give(i); return i; };
    ch.frame(1 / 60); expect(changeUi.getSnapshot().spells.length).toBeGreaterThan(0); expect(press(3)).toMatchObject({ magic: true, magicSlot: 3 });
    busy = true; ch.frame(1 / 60); expect(changeUi.getSnapshot().spells).toHaveLength(0);
    expect(press(2)).toMatchObject({ magic: false, magicSlot: null }); expect(press(null, true)).toMatchObject({ magic: false }); expect(press('slam')).toMatchObject({ attackHeavy: false });
    expect(press(null, false, true), 'the plane\'s own button').toMatchObject({ attackHeavy: true });
    busy = false; ch.frame(1 / 60); expect(changeUi.getSnapshot().spells.length).toBeGreaterThan(0); expect(press(2)).toMatchObject({ magic: true, magicSlot: 2 });
    ch.dispose(); dropGroundChange(field); host.dispose();
  });
});
