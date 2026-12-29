'use client';

// ModelViewer — one body on a lit stage. Spawns through CharacterLibrary so Gate 0, the clip registration, the rest-pose
// solve and the identity layer all run exactly as they do in a mode; publishes `window.__FEL_MODEL` for the sheet probe:
//   { ready, url, report: { conforms, notes, joints, height, clipCount }, play(clip), turn(deg), elbows() }
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArcRotateCamera, Color4, Engine, MeshBuilder, Scene, SceneLoader, Vector3, type AbstractMesh, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { CharacterLibrary, type SpawnedCharacter } from '@/lib/babylon/core/CharacterLibrary';
import { mountLightRig } from '@/lib/babylon/scene/LightRig';
import { VenueKit } from '@/lib/babylon/visual/VenueKit';

export function ModelViewer() {
  const params = useSearchParams();
  const url = params?.get('url') ?? '/models/fel-hero.glb'   // owner 2026-12-22: the retired athletes/ folder is off the deploy;
  const clip = params?.get('clip') ?? 'idle_stand';
  const yaw = Number(params?.get('yaw') ?? 0);
  const isStatic = params?.get('static') === '1';   // a prop / vehicle body: no rig, no Gate 0 — loaded as meshes, measured and framed
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [msg, setMsg] = useState('loading');
  const mountedRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || mountedRef.current) return;
    mountedRef.current = true;
    let disposed = false;
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });
    const scene = new Scene(engine);
    scene.clearColor = new Color4(0.06, 0.07, 0.09, 1);
    (scene.metadata ??= {}).felTier = 'desktop';
    scene.metadata.felModeId = 'model-viewer';
    // the bodies face −z (the first frames showed every back): the camera sits on −z looking at the face
    const camera = new ArcRotateCamera('cam', Math.PI / 2, Math.PI / 2.35, 4.2, new Vector3(0, 0.95, 0), scene);
    camera.attachControl(canvas, true);
    camera.lowerRadiusLimit = 1.5; camera.upperRadiusLimit = 12;
    mountLightRig(scene, 'goldenHour', 'desktop');
    const floor = MeshBuilder.CreateGround('stage', { width: 8, height: 8 }, scene);
    floor.material = VenueKit.paint(scene, 'stage_mat', '#2a2f3a', 0.1, 0.8);
    floor.receiveShadows = true;
    let body: SpawnedCharacter | null = null;
    const w = window as unknown as { __FEL_MODEL?: Record<string, unknown> };
    w.__FEL_MODEL = { ready: false, url };
    const elbows = () => {
      if (!body) return null;
      const under = body.root.getDescendants(false);
      const by = (b: string) => under.find((n) => n.name === b || new RegExp('(^|[:_])' + b + '(_c\\d+)?$').test(n.name)) as TransformNode | undefined;
      const ang = (a?: { getAbsolutePosition(): Vector3 }, b?: { getAbsolutePosition(): Vector3 }, c?: { getAbsolutePosition(): Vector3 }) => {
        if (!a || !b || !c) return null;
        const p1 = a.getAbsolutePosition(), p2 = b.getAbsolutePosition(), p3 = c.getAbsolutePosition();
        const u = p1.subtract(p2), v = p3.subtract(p2), d = u.length() * v.length();
        return d < 1e-6 ? null : Math.round((Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(u, v) / d))) * 180) / Math.PI);
      };
      return { eL: ang(by('LeftArm'), by('LeftForeArm'), by('LeftHand')), eR: ang(by('RightArm'), by('RightForeArm'), by('RightHand')) };
    };
    (async () => {
      try {
        if (isStatic) {
          const i = url.lastIndexOf('/');
          const res = await SceneLoader.ImportMeshAsync('', url.slice(0, i + 1), url.slice(i + 1), scene);
          const meshes = res.meshes as AbstractMesh[];
          const root = meshes.find((m) => !m.parent) ?? meshes[0];
          root.rotation.y = (yaw * Math.PI) / 180;
          let mn = new Vector3(1e9, 1e9, 1e9), mx = new Vector3(-1e9, -1e9, -1e9);
          for (const m of meshes) { const b = m.getHierarchyBoundingVectors(true); mn = Vector3.Minimize(mn, b.min); mx = Vector3.Maximize(mx, b.max); }
          const size = mx.subtract(mn);
          camera.setTarget(new Vector3(0, size.y / 2, 0)); camera.radius = Math.max(size.x, size.y, size.z) * 2.2;
          const report = { conforms: true, joints: 0, height: +size.y.toFixed(2), width: +size.x.toFixed(2), depth: +size.z.toFixed(2), clipCount: 0, meshes: meshes.length, verts: meshes.reduce((n, m) => n + m.getTotalVertices(), 0), minY: +mn.y.toFixed(2) };
          w.__FEL_MODEL = { ready: true, url, report, elbows: () => null, play: () => false, turn: (deg: number) => { root.rotation.y = (deg * Math.PI) / 180; }, clips: () => [] };
          setMsg(`ready · static · ${report.width} × ${report.height} × ${report.depth} m · ${report.verts} verts · ${report.meshes} meshes`);
          return;
        }
        body = await CharacterLibrary.spawn(scene, url, { position: new Vector3(0, 0, 0), yawRad: (yaw * Math.PI) / 180, startClip: clip, modeId: 'model-viewer', role: 'opponent' });
        if (disposed) { body.dispose(); return; }
        const sk = body.skeleton;
        const bounds = body.root.getHierarchyBoundingVectors(true);
        const report = {
          conforms: true, joints: sk.bones.length, boneNames: sk.bones.map((b) => b.name),
          height: +(bounds.max.y - bounds.min.y).toFixed(2), width: +(bounds.max.x - bounds.min.x).toFixed(2),
          clipCount: body.animator.clipNames.size, meshes: body.meshes.length,
          verts: body.meshes.reduce((s, m) => s + (m.getTotalVertices?.() ?? 0), 0),
        };
        w.__FEL_MODEL = {
          ready: true, url, report, elbows,
          scene: body.root.getScene(),   // style pass (2026-10-16): probes read the bones and the accessories' sizes off it
          play: (name: string) => { body?.animator.play(name, { loop: true }); return body?.animator.clipNames.has(name) ?? false; },
          turn: (deg: number) => { if (body) body.root.rotation.y = (deg * Math.PI) / 180; },
          clips: () => Array.from(body?.animator.clipNames ?? []),
          // TORN SKIN (asset-polish, 2026-10-05): a vertex weighted to the wrong bone is dragged away from its neighbours
          // when the body is posed, and every triangle it belongs to stretches. Compare each triangle edge in the posed,
          // skinned mesh (CPU skinning: getPositionData(true, true)) against the same edge at rest. The ratios are
          // normalised by their median, so a scaled import root cancels out. titan's shredded forearm, frost's hair spike
          // and amir's plank arm were visible to the eye and invisible to every bone/clip check before this.
          stretch: () => (body?.meshes ?? []).filter((m) => !!m.skeleton && (m.getTotalVertices?.() ?? 0) > 0).map((m) => {
            const rest = m.getVerticesData('position'), posed = m.getPositionData(true, true), idx = m.getIndices();
            if (!rest || !posed || !idx) return { name: m.name, edges: 0, maxGrowCm: 0, over8: 0, over20: 0, nanVerts: 0 };
            const len = (a: ArrayLike<number>, i: number, j: number) => Math.hypot(a[i * 3] - a[j * 3], a[i * 3 + 1] - a[j * 3 + 1], a[i * 3 + 2] - a[j * 3 + 2]);
            // Scale first (median posed/rest over long-enough edges), so a scaled import root cancels; then measure
            // ABSOLUTE growth. A ratio alone blew up on sub-millimetre edges at the joints (a clean body scored 29x).
            const rs: number[] = [];
            for (let t = 0; t < idx.length; t += 9) { const r0 = len(rest, idx[t], idx[t + 1]); if (r0 > 1e-3) rs.push(len(posed, idx[t], idx[t + 1]) / r0); }
            rs.sort((x, y) => x - y); const k = rs[Math.floor(rs.length / 2)] || 1;
            // A vertex whose skinned position is not a number (weights summing to zero, or a bad bone index) renders as a
            // spike to infinity or vanishes. Count them, and keep them out of the edge sums so one NaN cannot hide the rest.
            let nanVerts = 0;
            for (let v = 0; v < posed.length; v += 3) if (!Number.isFinite(posed[v]) || !Number.isFinite(posed[v + 1]) || !Number.isFinite(posed[v + 2])) nanVerts++;
            let edges = 0, maxGrow = 0, over8 = 0, over20 = 0;
            for (let t = 0; t < idx.length; t += 3) {
              for (const [a, b] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]], [idx[t + 2], idx[t]]]) {
                edges++;
                const grow = len(posed, a, b) - k * len(rest, a, b);
                if (!Number.isFinite(grow)) continue;
                if (grow > maxGrow) maxGrow = grow;
                if (grow > 0.08) over8++;
                if (grow > 0.20) over20++;
              }
            }
            return { name: m.name, edges, maxGrowCm: Math.round(maxGrow * 100), over8, over20, nanVerts };
          }),
          // Every mesh under the character, with where it actually sits in the world: the way to find a part that has
          // come loose (the asset-polish pass's white foot blocks were invisible to every bone/clip check).
          inspect: () => (body?.root.getChildMeshes(false) ?? []).map((m) => {
            const b = m.getBoundingInfo().boundingBox;
            const r = (v: Vector3) => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)];
            return { name: m.name, parent: m.parent?.name ?? null, visible: m.isVisible && m.isEnabled(), verts: m.getTotalVertices?.() ?? 0,
              skinned: !!m.skeleton, mat: m.material?.name ?? null, min: r(b.minimumWorld), max: r(b.maximumWorld) };
          }),
        };
        setMsg(`ready · ${report.joints} joints · ${report.height} m · ${report.clipCount} clips · ${report.verts} verts`);
      } catch (e) {
        const err = String((e as Error)?.message ?? e);
        w.__FEL_MODEL = { ready: true, url, error: err, report: { conforms: false, notes: [err] } };
        setMsg(`FAILED · ${err}`);
      }
    })();
    engine.runRenderLoop(() => scene.render());
    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);
    return () => { disposed = true; mountedRef.current = false; window.removeEventListener('resize', onResize); body?.dispose(); scene.dispose(); engine.dispose(); };
  }, [url, clip, yaw]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black font-mono text-xs text-white">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none outline-none" />
      <div className="pointer-events-none absolute left-3 top-3 z-20 max-w-[60%] rounded bg-fel-backdrop-70 p-2">
        <p className="text-fel-white-60">DEV · model · <span className="text-fel-cyan">{url}</span> · {clip}</p>
        <p className="mt-1 text-[10px] text-fel-white-50" id="fel-model-msg">{msg}</p>
      </div>
    </div>
  );
}
