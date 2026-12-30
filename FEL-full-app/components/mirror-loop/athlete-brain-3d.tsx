'use client';

// quality pass 30 (wave 8), item #62: THE ATHLETE BRAIN IN 3D. Behind mirrorLoop.athleteBrain (off by default), and then only
// after the athlete taps "See it in 3D" on the panel (components/mirror-loop/athlete-brain.tsx): nothing here loads before that.
//
// WHAT IT DRAWS: the same graph the list shows (lib/mirror-loop/athleteBrain.ts), each record one plain coloured ball, each saved
// link one line, laid out by lib/mirror-loop/brainLayout3d.ts (seeded, the same map every time). A STAND-IN LOOK: flat-coloured
// balls and thin lines, no art. Nothing new is read: it is handed the graph.
//
// HOW IT IS USED: drag sideways to turn it (a vertical swipe still scrolls the page: touch-action pan-y). Tap a point to open
// the SAME panel the list opens (onPick). The list under it stays the accessible way in: every point is a real button there, and
// this canvas is a picture to a screen reader.
//
// LOADING: this file is its own lazy chunk (next/dynamic, ssr: false, from athlete-brain.tsx) and Babylon is imported inside the
// effect, the way components/profile-v2/athlete-3d.tsx does it, so the Train page's first load carries neither. It imports the
// `@babylonjs/core` barrel like every other scene here: that is the chunk the games already share, and Babylon's engine pieces
// are side-effect imports that a hand-picked deep import list silently drops (FDB-2: "createUniformBuffer is not a function").
//
// PHONE CARE AND LEAKS: device pixel ratio capped at 2; the draw loop runs only while the canvas is on screen and the tab is
// visible; with reduced motion on (lib/a11y/reducedMotion) it never turns by itself and has no glide after a drag, and draws
// only while a finger is turning it. On unmount: listeners off, loop stopped, scene and engine disposed, the WebGL context given
// back (loseContextOnDispose), and Babylon's floating-origin scene handle cleared (OOM-HYGIENE 2026-09-07).
// IF WEBGL IS NOT THERE, or the context is lost, onFailed is called and the panel shows the flat map again.
import { useEffect, useMemo, useRef } from 'react';
import { quietCanvas } from '@/lib/babylon/core/canvasA11y';
import { reducedMotion } from '@/lib/a11y/reducedMotion';
import type { BrainGraph, BrainKind } from '@/lib/mirror-loop/athleteBrain';
import {
  BRAIN3D_NODE_RADIUS, BRAIN3D_TAP_PX, cameraDistanceFor, layoutBrain3d, nearestPoint, type Brain3dLayout, type ScreenPoint,
} from '@/lib/mirror-loop/brainLayout3d';

type Babylon = typeof import('@babylonjs/core');
type BScene = import('@babylonjs/core').Scene;
type BLines = import('@babylonjs/core').LinesMesh;

/** A point's colour by kind (the list's own colours, as 0..1 red, green, blue). */
export const KIND_RGB: Readonly<Record<BrainKind, readonly [number, number, number]>> = {
  pr: [1, 0.84, 0.04], finding: [1, 0.69, 0.13], session: [0, 0.9, 1], cue: [0, 1, 0.62], note: [0.78, 0.61, 1],
};
/** The camera's field of view (radians) and its start angles. assumption: (new) a plain three-quarter view. */
export const BRAIN3D_CAMERA = { fov: 0.8, alpha: -Math.PI / 2, beta: Math.PI / 2.4 } as const;
/** assumption: (new) the slow turn while nobody touches it, in radians a second (about one turn in 40 s). Off with reduced motion. */
export const BRAIN3D_TURN_RAD_S = 0.15;
/** assumption: (new) how long the draw loop keeps going after a finger lifts, when it is not turning by itself (ms). */
export const BRAIN3D_SETTLE_MS = 400;

export interface BrainSceneHandle {
  /** Mark one point (and its links) as the open one; null clears it. */
  setPicked(id: string | null): void;
  /** Every point where it lands on a canvas `cssWidth` by `cssHeight` pixels, for the tap test. */
  project(cssWidth: number, cssHeight: number): ScreenPoint[];
  /** How many point meshes and how many link lines were built (the tests count these against the graph). */
  counts: { points: number; links: number };
}

/** Module scope on purpose: an arrow made inside the effect would hold the scene it is meant to let go (OOM-HYGIENE). */
function noScene(): undefined { return undefined; }

/**
 * Build the map into a scene: one ball per point, one line per link, a halo for the open point. No engine, canvas or window is
 * touched here, so the tests build it on Babylon's NullEngine.
 */
export function buildBrainScene(B: Babylon, scene: BScene, layout: Brain3dLayout): BrainSceneHandle {
  const mats = new Map<BrainKind, InstanceType<Babylon['StandardMaterial']>>();
  const matFor = (kind: BrainKind) => {
    let m = mats.get(kind);
    if (!m) {
      m = new B.StandardMaterial(`brain:mat:${kind}`, scene);
      m.disableLighting = true;                                   // flat colour: no light in the scene, nothing to shade
      m.emissiveColor = new B.Color3(...KIND_RGB[kind]);
      mats.set(kind, m);
    }
    return m;
  };
  const at = layout.nodes.map((p) => new B.Vector3(p.x, p.y, p.z));
  layout.nodes.forEach((p, i) => {
    const ball = B.MeshBuilder.CreateSphere(`brain:point:${p.id}`, { diameter: BRAIN3D_NODE_RADIUS * 2, segments: 10 }, scene);
    ball.position.copyFrom(at[i]);
    ball.material = matFor(p.kind);
    ball.isPickable = false;                                      // taps are matched in plain code (nearestPoint), not by a ray
    ball.metadata = { brainId: p.id };
  });
  if (layout.links.length) {
    const lines = B.MeshBuilder.CreateLineSystem('brain:links', { lines: layout.links.map((l) => [at[l.a], at[l.b]]) }, scene);
    lines.color = new B.Color3(0.5, 0.5, 0.56);
    lines.isPickable = false;
  }
  const haloMat = new B.StandardMaterial('brain:mat:halo', scene);
  haloMat.disableLighting = true;
  haloMat.emissiveColor = new B.Color3(1, 1, 1);
  haloMat.alpha = 0.35;
  const halo = B.MeshBuilder.CreateSphere('brain:halo', { diameter: BRAIN3D_NODE_RADIUS * 3, segments: 10 }, scene);
  halo.material = haloMat;
  halo.isPickable = false;
  halo.setEnabled(false);
  let lit: BLines | null = null;
  const idAt = new Map(layout.nodes.map((p, i) => [p.id, i]));
  return {
    counts: { points: layout.nodes.length, links: layout.links.length },
    setPicked(id) {
      lit?.dispose();
      lit = null;
      const i = id === null ? undefined : idAt.get(id);
      if (i === undefined) { halo.setEnabled(false); return; }
      halo.position.copyFrom(at[i]);
      halo.setEnabled(true);
      const mine = layout.links.filter((l) => l.a === i || l.b === i);
      if (mine.length) {
        lit = B.MeshBuilder.CreateLineSystem('brain:links:open', { lines: mine.map((l) => [at[l.a], at[l.b]]) }, scene);
        lit.color = new B.Color3(1, 1, 1);
        lit.isPickable = false;
      }
    },
    project(cssWidth, cssHeight) {
      const cam = scene.activeCamera;
      if (!cam || !(cssWidth > 0) || !(cssHeight > 0)) return [];
      const view = cam.viewport.toGlobal(cssWidth, cssHeight);
      const world = B.Matrix.Identity(), transform = scene.getTransformMatrix();
      return layout.nodes.map((p, i) => {
        const s = B.Vector3.Project(at[i], world, transform, view);
        return { id: p.id, x: s.x, y: s.y, depth: s.z };
      });
    },
  };
}

export interface AthleteBrain3DProps {
  graph: BrainGraph;
  picked: string | null;
  onPick: (id: string | null) => void;
  /** No WebGL, a failed start, or a lost context: the panel goes back to the flat map. */
  onFailed: () => void;
  /** The canvas's accessible name. */
  label: string;
}

export default function AthleteBrain3D(props: AthleteBrain3DProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cb = useRef(props);
  cb.current = props;
  const handle = useRef<{ scene: BrainSceneHandle; draw: () => void } | null>(null);
  const layout = useMemo(() => layoutBrain3d(props.graph), [props.graph]);
  useEffect(() => {
    let gone = false;
    let cleanup: (() => void) | null = null;
    void (async () => {
      try {
        const B = await import('@babylonjs/core');
        const { FloatingOriginCurrentScene } = await import('@babylonjs/core/Materials/floatingOriginMatrixOverrides');
        const canvas = ref.current;
        if (gone || !canvas) return;
        const engine = new B.Engine(canvas, true, { alpha: true, adaptToDeviceRatio: false, powerPreference: 'low-power', stencil: false, doNotHandleTouchAction: true, loseContextOnDispose: true });
        // named, and out of the Tab order (Babylon makes it 1): lib/babylon/core/canvasA11y.ts
        quietCanvas(engine, canvas);
        engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
        const scene = new B.Scene(engine);
        scene.clearColor = new B.Color4(0, 0, 0, 0);
        scene.skipPointerMovePicking = true;
        const distance = cameraDistanceFor(layout.radius, BRAIN3D_CAMERA.fov);
        const cam = new B.ArcRotateCamera('brainCam', BRAIN3D_CAMERA.alpha, BRAIN3D_CAMERA.beta, distance, B.Vector3.Zero(), scene);
        cam.fov = BRAIN3D_CAMERA.fov;
        cam.minZ = 0.05;
        cam.lowerRadiusLimit = distance; cam.upperRadiusLimit = distance;   // it turns; it does not zoom (the page keeps its own pinch)
        cam.panningSensibility = 0;
        cam.attachControl(canvas, true);
        const still = reducedMotion();
        if (still) cam.inertia = 0;                                // no glide after the finger lifts
        else {
          cam.useAutoRotationBehavior = true;
          const turn = cam.autoRotationBehavior;
          if (turn) { turn.idleRotationSpeed = BRAIN3D_TURN_RAD_S; turn.idleRotationWaitTime = 2500; turn.idleRotationSpinupTime = 1200; turn.zoomStopsAnimation = false; }
        }
        const built = buildBrainScene(B, scene, layout);
        built.setPicked(cb.current.picked);

        // the draw loop: only on screen, only in a visible tab; with reduced motion, only while a finger is turning it
        let visible = !document.hidden, onScreen = true, turning = false, running = false;
        let settle: ReturnType<typeof setTimeout> | null = null;
        const sync = () => {
          const want = visible && onScreen && (!still || turning);
          if (want && !running) { engine.runRenderLoop(() => scene.render()); running = true; }
          else if (!want && running) { engine.stopRenderLoop(); running = false; }
        };
        const drawOnce = () => { if (!running && !gone) scene.render(); };
        let downAt: { x: number; y: number } | null = null;
        const onDown = (e: PointerEvent) => {
          downAt = { x: e.clientX, y: e.clientY };
          if (settle) clearTimeout(settle);
          turning = true; sync();
        };
        const onUp = (e: PointerEvent) => {
          const from = downAt;
          downAt = null;
          if (settle) clearTimeout(settle);
          settle = setTimeout(() => { turning = false; sync(); drawOnce(); }, BRAIN3D_SETTLE_MS);
          // a tap (the finger barely moved) opens the nearest point; a drag only turns the map
          if (!from || e.type !== 'pointerup' || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 8) return;
          const box = canvas.getBoundingClientRect();
          const id = nearestPoint(built.project(box.width, box.height), e.clientX - box.left, e.clientY - box.top, BRAIN3D_TAP_PX);
          if (id) cb.current.onPick(cb.current.picked === id ? null : id);
        };
        const onVis = () => { visible = !document.hidden; sync(); };
        const onResize = () => { engine.resize(); drawOnce(); };
        const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((es) => { onScreen = es.some((x) => x.isIntersecting); sync(); }) : null;
        io?.observe(canvas);
        canvas.addEventListener('pointerdown', onDown);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        document.addEventListener('visibilitychange', onVis);
        window.addEventListener('resize', onResize);
        const lost = engine.onContextLostObservable.add(() => { if (!gone) cb.current.onFailed(); });
        handle.current = { scene: built, draw: drawOnce };
        sync();
        drawOnce();
        cleanup = () => {
          handle.current = null;
          if (settle) clearTimeout(settle);
          io?.disconnect();
          canvas.removeEventListener('pointerdown', onDown);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          document.removeEventListener('visibilitychange', onVis);
          window.removeEventListener('resize', onResize);
          engine.onContextLostObservable.remove(lost);
          engine.stopRenderLoop();
          scene.dispose();
          engine.dispose();
          FloatingOriginCurrentScene.getScene = noScene as unknown as typeof FloatingOriginCurrentScene.getScene;
        };
        if (gone) { cleanup(); cleanup = null; }
      } catch {
        if (!gone) cb.current.onFailed();
      }
    })();
    return () => { gone = true; cleanup?.(); cleanup = null; };
  }, [layout]);
  // the open point changed (from the list, the panel or a tap): move the halo and draw it, even while the loop is stopped
  useEffect(() => {
    const h = handle.current;
    if (!h) return;
    h.scene.setPicked(props.picked);
    h.draw();
  }, [props.picked]);
  return <canvas ref={ref} role="img" aria-label={props.label} data-testid="athlete-brain-3d" className="absolute inset-0 h-full w-full outline-none" style={{ touchAction: 'pan-y' }} />;
}
