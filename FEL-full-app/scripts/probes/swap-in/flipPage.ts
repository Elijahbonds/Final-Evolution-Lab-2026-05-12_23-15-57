// flip.sh's page side (its header says how it is used). A build made with it can take one thing away in every other block of frames, while the game plays on.
import { setFeelOverride } from '@/lib/feel-panel/feel';

const q = new URLSearchParams(location.search), W = window as unknown as Record<string, any>, whats = (q.get('flip') ?? 'none').split('+').map((w) => w.split(':')), kind = whats[0][0];   // several things turned as one: 'layer:…+knobs:…+plugin:…'
const layersOf = whats.filter((w) => w[0] === 'layer').flatMap((w) => w[1].split(',').map((x) => x.split('#')[1]));
/** What the sweep writes beside each frame: on or off, how many frames since it was turned, the layer's own milliseconds, how many of them are mounted. */
export const FLIP = W.__flip = { on: true, since: 0, ms: 0, n: 0, whole: q.get('whole') === '1', kind };
const first = Number(q.get('first') ?? 1) >= 0.5, block = Math.max(1, Number(q.get('block') ?? 1)), now = (): number => (W.__realNow ? W.__realNow() : performance.now());
const hooked = new WeakSet<object>(); let f = -1;

/** The turn itself, before anything else of the frame. */
export function flipScene(scene: any): void {
  if (hooked.has(scene)) return; hooked.add(scene);
  scene.getEngine().onBeginFrameObservable.add(() => {
    f++; const on = (Math.floor(f / block) % 2 === 0) === first; FLIP.ms = 0; if (on === FLIP.on) { FLIP.since++; return; }
    FLIP.on = on; FLIP.since = 0;
    for (const [kind, ...arg] of whats) {
    if (kind === 'knob') setFeelOverride(arg[0], Number(arg[on ? 1 : 2] ?? (on ? 1 : 0)));
    if (kind === 'knobs') for (const id of arg[0].split(',')) setFeelOverride(id, on ? 1 : 0);   // lane/motion-3v3-3: knobs:<id>,<id>: several switches as one
    if (kind === 'light') { FLIP.n = 0; for (const m of scene.materials) { const p = m.pluginManager?.getPlugin('FELStylizedShading'); if (p) { p.isEnabled = on; FLIP.n++; } } }
    if (kind === 'plugin') { if (kind === whats[0][0]) FLIP.n = 0; for (const m of scene.materials) { const p = m.pluginManager?.getPlugin(arg[0]); if (p && (p.isEnabled || p.__flipped)) { p.__flipped = true; p.isEnabled = on; FLIP.n++; } } }
    if (kind === 'mesh') { FLIP.n = 0; const re = new RegExp(arg[0]); for (const m of scene.meshes) if (re.test(m.name) && (m.isVisible || m.__flipped)) { m.__flipped = true; m.isVisible = on; FLIP.n++; } }
    }
  }, undefined, true);
}

/** A layer that hangs its work on the scene's or the engine's observers: what `mount` adds there is clocked, and left out in the off frames. */
export function flipLayer<A extends any[], R>(mount: (...a: A) => R, name?: string): (...a: A) => R {
  W.__mount = mount; return (...a: A): R => {
    (W.__calls ??= []).push(a);   // (../art-on/tone.mts puts a layer on by hand in a frozen frame)
    const s: any = a.find((x: any) => x?.onBeforeRenderObservable && x?.getEngine); if (!s || !layersOf.length || (name && !layersOf.includes(name))) return mount(...a);   // (the same page serves the other kinds)
    const e = s.getEngine(), at = [s.onBeforeAnimationsObservable, s.onBeforeActiveMeshesEvaluationObservable, s.onAfterAnimationsObservable, s.onBeforeRenderObservable, s.onAfterRenderObservable, s.onBeforeCameraRenderObservable, e.onBeginFrameObservable, e.onEndFrameObservable];
    const had = at.map((l) => new Set(l.observers)), out = mount(...a); let any = 0;
    at.forEach((l, i) => { for (const o of l.observers) if (!had[i].has(o)) { any = 1; const was = o.callback; o.callback = function (this: unknown, ...x: any[]) { if (!FLIP.on) return; const t = now(); was.apply(this, x); FLIP.ms += now() - t; }; } });
    FLIP.n += any; return out;
  };
}
