// quality pass 30 (wave 8), item #62: the Athlete Brain's 3D layout, and the 3D view built on Babylon's NullEngine.
// NO SCREEN WAS SEEN: these check the layout's numbers, what the scene holds and how the files are loaded, not looks.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as B from '@babylonjs/core';
import { BRAIN3D_CAMERA, buildBrainScene } from '@/components/mirror-loop/athlete-brain-3d';
import { BRAIN_KINDS, buildBrain, type BrainRecord } from './athleteBrain';
import {
  BRAIN3D_LINK_LENGTH, BRAIN3D_MIN_DISTANCE, BRAIN3D_NODE_RADIUS, BRAIN3D_TAP_PX, cameraDistanceFor, layoutBrain3d, minPairDistance, nearestPoint,
} from './brainLayout3d';

const ROOT = join(__dirname, '../..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const code = (f: string) => src(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const RECORDS: BrainRecord[] = [
  { id: 's1', kind: 'session', title: 'Legs, 45 min', day: '2026-12-20' },
  { id: 's2', kind: 'session', title: 'Postural assessment', day: '2026-12-21' },
  { id: 'n1', kind: 'note', title: 'Knees felt strong', day: '2026-12-20', refs: ['s1'] },
  { id: 'f1', kind: 'finding', title: 'Hip drops', day: '2026-12-21', refs: ['s2'] },
  { id: 'c1', kind: 'cue', title: 'Keep your hips level.', day: '2026-12-21', refs: ['f1', 's2'] },
  { id: 'p1', kind: 'pr', title: 'Best jump: 24 in', day: '2026-12-21', refs: ['s2'] },
  { id: 'n2', kind: 'note', title: 'A note saved against nothing', day: '2026-12-19' },
];
/** A big graph: n records, each linked to the one before and to one further back. */
const big = (n: number): BrainRecord[] => Array.from({ length: n }, (_, i) => ({
  id: `r${String(i).padStart(3, '0')}`, kind: BRAIN_KINDS[i % BRAIN_KINDS.length], title: `Record ${i}`,
  refs: [...(i > 0 ? [`r${String(i - 1).padStart(3, '0')}`] : []), ...(i > 7 ? [`r${String(i - 7).padStart(3, '0')}`] : [])],
}));

describe('#62 the 3D layout', () => {
  const graph = buildBrain(RECORDS);
  const layout = layoutBrain3d(graph);

  it('every point of the graph once, every link of the graph once, nothing added', () => {
    expect(layout.nodes.map((p) => p.id).sort()).toEqual(graph.points.map((p) => p.id).sort());
    expect(layout.links).toHaveLength(graph.links.length);
    const pairs = layout.links.map((l) => [layout.nodes[l.a].id, layout.nodes[l.b].id].sort().join('-')).sort();
    expect(pairs).toEqual(graph.links.map((l) => [l.a, l.b].sort().join('-')).sort());
    for (const p of layout.nodes) expect(p.kind).toBe(graph.points.find((q) => q.id === p.id)!.kind);
  });

  it('NO OVERLAP: no two points closer than the minimum distance, for 1, 2, 7, 60 and 300 points', () => {
    expect(BRAIN3D_NODE_RADIUS * 2).toBeLessThan(BRAIN3D_MIN_DISTANCE);          // so two spheres never touch
    for (const n of [2, 7, 60, 300]) {
      const l = layoutBrain3d(buildBrain(big(n)));
      expect(l.nodes).toHaveLength(n);
      expect(minPairDistance(l.nodes), `${n} points`).toBeGreaterThanOrEqual(BRAIN3D_MIN_DISTANCE);
      for (const p of l.nodes) for (const v of [p.x, p.y, p.z]) expect(Number.isFinite(v)).toBe(true);
    }
    expect(minPairDistance(layout.nodes)).toBeGreaterThanOrEqual(BRAIN3D_MIN_DISTANCE);
    const one = layoutBrain3d(buildBrain([RECORDS[0]]));
    expect(one.nodes).toEqual([{ id: 's1', kind: 'session', x: 0, y: 0, z: 0 }]);
    expect(layoutBrain3d(buildBrain([]))).toEqual({ nodes: [], links: [], radius: 0 });
  });

  it('even records that share everything but an id are kept apart (no link, no day, the same kind)', () => {
    const same = Array.from({ length: 40 }, (_, i) => ({ id: `n${i}`, kind: 'note' as const, title: 'the same words' }));
    expect(minPairDistance(layoutBrain3d(buildBrain(same)).nodes)).toBeGreaterThanOrEqual(BRAIN3D_MIN_DISTANCE);
  });

  it('STABLE: the same records give the same map, run after run and in any input order; another seed gives another', () => {
    expect(layoutBrain3d(buildBrain(RECORDS))).toEqual(layout);
    expect(layoutBrain3d(buildBrain([...RECORDS].reverse()))).toEqual(layout);
    expect(JSON.stringify(layoutBrain3d(buildBrain(big(60))))).toBe(JSON.stringify(layoutBrain3d(buildBrain(big(60).reverse()))));
    expect(layoutBrain3d(graph, 12345)).not.toEqual(layout);
    const c = code('lib/mirror-loop/brainLayout3d.ts');
    expect(c).not.toMatch(/Math\.random|Date\.now|new Date|performance\./);
  });

  it('linked points end up nearer each other than unlinked ones do, on average; the lone note is still on the map', () => {
    const l = layoutBrain3d(buildBrain(big(60)));
    const d = (a: number, b: number) => Math.hypot(l.nodes[a].x - l.nodes[b].x, l.nodes[a].y - l.nodes[b].y, l.nodes[a].z - l.nodes[b].z);
    const linked = l.links.map((k) => d(k.a, k.b));
    const all: number[] = [];
    for (let i = 0; i < l.nodes.length; i++) for (let j = i + 1; j < l.nodes.length; j++) all.push(d(i, j));
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean(linked)).toBeLessThan(mean(all));
    expect(mean(linked)).toBeLessThan(BRAIN3D_LINK_LENGTH * 2);
    expect(layout.nodes.some((p) => p.id === 'n2')).toBe(true);
  });

  it('the radius holds every point, and the camera sits outside it', () => {
    for (const p of layout.nodes) expect(Math.hypot(p.x, p.y, p.z) + BRAIN3D_NODE_RADIUS).toBeLessThanOrEqual(layout.radius + 1e-3);
    expect(cameraDistanceFor(layout.radius, BRAIN3D_CAMERA.fov)).toBeGreaterThan(layout.radius);
    expect(cameraDistanceFor(0, BRAIN3D_CAMERA.fov)).toBeGreaterThan(BRAIN3D_NODE_RADIUS);
  });

  it('a tap opens the nearest point within half a touch target, the front one of two, and nothing when it is near none', () => {
    const pts = [{ id: 'a', x: 100, y: 100, depth: 0.5 }, { id: 'b', x: 101, y: 100, depth: 0.2 }, { id: 'c', x: 200, y: 200, depth: 0.1 }];
    expect(nearestPoint(pts, 100, 100)).toBe('b');                             // as near as a, and in front
    expect(nearestPoint(pts, 205, 195)).toBe('c');
    expect(nearestPoint(pts, 150, 150)).toBeNull();
    expect(nearestPoint(pts, 200 + BRAIN3D_TAP_PX + 1, 200)).toBeNull();
    expect(nearestPoint([], 0, 0)).toBeNull();
    expect(nearestPoint([{ id: 'x', x: NaN, y: 0, depth: 0 }], 0, 0)).toBeNull();
  });
});

describe('#62 the 3D scene (Babylon NullEngine: no WebGL here)', () => {
  const graph = buildBrain(RECORDS);
  const layout = layoutBrain3d(graph);
  const make = () => {
    const engine = new B.NullEngine({ renderWidth: 360, renderHeight: 360, textureSize: 64, deterministicLockstep: false, lockstepMaxSteps: 1 });
    const scene = new B.Scene(engine);
    const cam = new B.ArcRotateCamera('cam', BRAIN3D_CAMERA.alpha, BRAIN3D_CAMERA.beta, cameraDistanceFor(layout.radius, BRAIN3D_CAMERA.fov), B.Vector3.Zero(), scene);
    cam.fov = BRAIN3D_CAMERA.fov;
    const built = buildBrainScene(B, scene, layout);
    return { engine, scene, built };
  };

  it('one ball per record at its place, one line system for the links, nothing a ray can pick, no light', () => {
    const { engine, scene, built } = make();
    const balls = scene.meshes.filter((m) => m.name.startsWith('brain:point:'));
    expect(balls).toHaveLength(graph.points.length);
    expect(built.counts).toEqual({ points: graph.points.length, links: graph.links.length });
    for (const p of layout.nodes) {
      const m = scene.getMeshByName(`brain:point:${p.id}`)!;
      expect([m.position.x, m.position.y, m.position.z]).toEqual([p.x, p.y, p.z]);
      expect(m.metadata).toEqual({ brainId: p.id });
      expect(m.material!.name).toBe(`brain:mat:${p.kind}`);
    }
    expect(scene.getMeshByName('brain:links')).toBeTruthy();
    expect(scene.meshes.every((m) => !m.isPickable)).toBe(true);
    expect(scene.lights).toHaveLength(0);
    expect(scene.materials.filter((m) => m.name.startsWith('brain:mat:')).length).toBeLessThanOrEqual(BRAIN_KINDS.length + 1);     // shared, not one per ball
    scene.dispose(); engine.dispose();
  });

  it('the open point: a halo on it and its links lit; another point moves both; none clears both', () => {
    const { engine, scene, built } = make();
    const halo = scene.getMeshByName('brain:halo')!;
    expect(halo.isEnabled()).toBe(false);
    built.setPicked('s2');
    const s2 = layout.nodes.find((p) => p.id === 's2')!;
    expect(halo.isEnabled()).toBe(true);
    expect([halo.position.x, halo.position.y, halo.position.z]).toEqual([s2.x, s2.y, s2.z]);
    expect(scene.meshes.filter((m) => m.name === 'brain:links:open')).toHaveLength(1);
    built.setPicked('n2');                                                     // linked to nothing
    expect(scene.meshes.filter((m) => m.name === 'brain:links:open')).toHaveLength(0);
    expect(halo.isEnabled()).toBe(true);
    built.setPicked('nobody');
    expect(halo.isEnabled()).toBe(false);
    built.setPicked('f1'); built.setPicked('c1'); built.setPicked(null);
    expect(scene.meshes.filter((m) => m.name === 'brain:links:open')).toHaveLength(0);                 // never piles up
    scene.dispose(); engine.dispose();
  });

  it('every point lands inside the canvas, and a tap on where a point lands opens that point', () => {
    const { engine, scene, built } = make();
    scene.render();
    const on = built.project(360, 360);
    expect(on.map((p) => p.id).sort()).toEqual(graph.points.map((p) => p.id).sort());
    for (const p of on) { expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(360); expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(360); }
    const front = [...on].sort((a, b) => a.depth - b.depth)[0];
    expect(nearestPoint(on, front.x, front.y)).toBe(front.id);
    expect(built.project(0, 360)).toEqual([]);
    scene.dispose(); engine.dispose();
  });

  it('disposing the scene leaves no mesh and no material behind', () => {
    const { engine, scene, built } = make();
    built.setPicked('s2');
    scene.dispose();
    expect(scene.meshes).toHaveLength(0);
    expect(scene.materials).toHaveLength(0);
    engine.dispose();
  });
});

describe('#62 how the 3D view is loaded and let go', () => {
  /** Every file reached from `entry` by a STATIC import (import x from, export from), following '@/…' and relative paths. */
  function staticGraph(entry: string): Map<string, string> {
    const seen = new Map<string, string>();
    const resolve = (from: string, spec: string): string | null => {
      const base = spec.startsWith('@/') ? join(ROOT, spec.slice(2)) : spec.startsWith('.') ? join(dirname(from), spec) : null;
      if (!base) return null;
      for (const ext of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) { try { if (readFileSync(base + ext)) return base + ext; } catch { /* next */ } }
      return null;
    };
    const walk = (file: string) => {
      if (seen.has(file)) return;
      const text = readFileSync(file, 'utf8');
      seen.set(file, text);
      for (const m of text.matchAll(/^\s*(?:import|export)\s+(?!type\b)[^'"]*?from\s+['"]([^'"]+)['"]/gm)) { const next = resolve(file, m[1]); if (next) walk(next); }
      for (const m of text.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm)) { const next = resolve(file, m[1]); if (next) walk(next); }
    };
    walk(join(ROOT, entry));
    return seen;
  }

  it('THE TRAIN PAGE\'S FIRST LOAD CARRIES NO BABYLON FROM THE BRAIN: nothing the panel imports statically imports it or the 3D file', () => {
    const graph = staticGraph('components/mirror-loop/athlete-brain.tsx');
    expect(graph.size).toBeGreaterThan(5);
    // the control: the same walk over a scene that does import Babylon at the top finds it (so a clean walk means something)
    const BABYLON = /^\s*import\s+(?!type\b)[^'"]*from\s+['"]@babylonjs/m;
    expect([...staticGraph('components/create/art-preview-3d.tsx').values()].some((text) => BABYLON.test(text))).toBe(true);
    for (const [file, text] of graph) {
      expect(text, file).not.toMatch(/^\s*import\s+(?!type\b)[^'"]*from\s+['"]@babylonjs/m);
      expect(file.endsWith('athlete-brain-3d.tsx'), file).toBe(false);
      expect(file.endsWith('brainLayout3d.ts'), file).toBe(false);
    }
  });
  it('the panel reaches the 3D file only through next/dynamic with ssr off, and only after a tap', () => {
    const panel = src('components/mirror-loop/athlete-brain.tsx');
    expect(panel).toMatch(/dynamic\(\(\) => import\('\.\/athlete-brain-3d'\), \{ ssr: false/);
    expect(panel).toMatch(/const \[want3d, setWant3d\] = useState\(false\);/);
    expect(panel).toMatch(/map=\{want3d && !failed3d \? <AthleteBrain3D /);
    expect(panel).toMatch(/onFailed=\{\(\) => setFailed3d\(true\)\}/);          // no WebGL: the flat map comes back
  });
  it('the 3D file imports Babylon only inside its effect (the barrel, as every other scene here does), types aside', () => {
    const s = src('components/mirror-loop/athlete-brain-3d.tsx');
    expect(s).not.toMatch(/^\s*import\s+(?!type\b)[^'"]*from\s+['"]@babylonjs/m);
    expect(s).toMatch(/await import\('@babylonjs\/core'\)/);
    expect(code('lib/mirror-loop/brainLayout3d.ts')).not.toMatch(/@babylonjs|window|document/);
  });
  it('phone care and no leak: DPR capped at 2, the loop stops off screen and hidden, reduced motion respected, everything let go', () => {
    const s = src('components/mirror-loop/athlete-brain-3d.tsx');
    expect(s).toMatch(/Math\.min\(2, window\.devicePixelRatio/);
    expect(s).toMatch(/IntersectionObserver/);
    expect(s).toMatch(/visibilitychange/);
    expect(s).toMatch(/reducedMotion\(\)/);
    expect(s).toMatch(/if \(still\) cam\.inertia = 0;/);
    expect(s).toMatch(/const want = visible && onScreen && \(!still \|\| turning\);/);
    expect(s).toMatch(/loseContextOnDispose: true/);
    expect(s).toMatch(/quietCanvas\(engine, canvas\)/);
    expect(s).toMatch(/touchAction: 'pan-y'/);
    const cleanup = /cleanup = \(\) => \{([\s\S]*?)\n        \};/.exec(s)![1];
    for (const want of ['io?.disconnect()', "removeEventListener('pointerdown'", "removeEventListener('pointerup'", "removeEventListener('pointercancel'", "removeEventListener('visibilitychange'",
      "removeEventListener('resize'", 'engine.stopRenderLoop()', 'scene.dispose()', 'engine.dispose()', 'FloatingOriginCurrentScene.getScene = noScene', 'clearTimeout(settle)']) expect(cleanup, want).toContain(want);
    expect(s).toMatch(/return \(\) => \{ gone = true; cleanup\?\.\(\); cleanup = null; \};/);
    expect(s).toMatch(/onContextLostObservable\.add\(\(\) => \{ if \(!gone\) cb\.current\.onFailed\(\); \}\)/);
    expect(s).toMatch(/\} catch \{\s*if \(!gone\) cb\.current\.onFailed\(\);/);
  });
  it('NO NEW DATA: the 3D view is handed the list\'s own graph and reads no storage and no network', () => {
    for (const f of ['components/mirror-loop/athlete-brain-3d.tsx', 'lib/mirror-loop/brainLayout3d.ts']) {
      expect(code(f), f).not.toMatch(/localStorage|sessionStorage|indexedDB|fetch\(|sendBeacon|XMLHttpRequest|WebSocket|readDeviceEntries|readStrainState|readResult/);
    }
    expect(src('components/mirror-loop/athlete-brain.tsx')).toMatch(/<AthleteBrain3D graph=\{graph\} picked=\{picked\} onPick=\{setPicked\}/);
  });
});
