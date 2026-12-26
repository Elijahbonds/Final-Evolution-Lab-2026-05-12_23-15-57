// VISUAL-PASS (2026-12-25, audit only): one body on a checked floor playing any authored clip, frozen where the driver asks.
// The player's own body through the door every mode uses (CharacterLibrary.spawn, role 'player'; this static page has no
// API, so it is the guest's male kit), in an UNSCOPED scene (every core and sport clip registered at spawn); an exercise
// loop (ex_*, opt-in) is built the first time it is asked for, as the library stage does (buildAuthoredClip), and the
// stage's own prop boxes (demo.ts DEMO_PROPS / PROP_SHAPES) are shown with it. Bundled by ./clips.mts with esbuild.
// The floor's squares are 0.5 m, so a sliding foot is visible in a filmstrip.
// window.__VP:
//   names()             every clip registered on the body now
//   demos()             the loops the library shows a person: { clip, hold, n entries, an example entry's name }, plus the
//                       drill / warm-up / lesson / screen / catalogue loops (surfaceDemo.ts)
//   clip(name)          build + play it (loop), let the blend finish; -> { ok, from, to } (frames, 30 a second)
//   at(frac)            freeze the playing clip at frac of its length and draw; -> the joints' world positions (m)
//   keys(name)          from the clip's own keys, no drawing: the loop seam (first key vs last, degrees, worst bone) and
//                       the largest step between two neighbouring keys (degrees per 1/30 s, worst bone, its frame)
//   view(yaw, r, y, follow)   camera: yaw 0 = the body's front, 90 = its side; follow keeps the hips centred
import {
  ArcRotateCamera, Color3, Color4, DirectionalLight, DynamicTexture, Engine, HemisphericLight, MeshBuilder, Quaternion, Scene, StandardMaterial, Vector3,
  type AnimationGroup, type Mesh,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { CharacterLibrary } from '@/lib/babylon/core/CharacterLibrary';
import { DEFAULT_HERO_URL } from '@/lib/babylon/core/athleteRoster';
import { buildAuthoredClip } from '@/lib/babylon/anim/authored';
import { DEMO_PROPS, PROP_SHAPES, demoFor, type DemoProp } from '@/lib/library/demo';
import { CATALOGUE_DEMO_LOOPS, DRILL_DEMO_LOOPS, LESSON_DEMO_LOOPS, SCREEN_DEMO_LOOPS, WARMUP_DEMO_LOOPS } from '@/lib/library/surfaceDemo';
import { loadLibraryFiles } from '@/lib/library/files';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';

setAgentRunHooksAllowed(true);
const W = window as unknown as { __VP?: unknown; __err?: string };
const q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: false, adaptToDeviceRatio: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0.09, 0.1, 0.13, 1);
(scene.metadata ??= {}).felModeId = 'visual-pass';
scene.metadata.felTier = q.get('tier') === 'mobile' ? 'mobile' : 'desktop';
const cam = new ArcRotateCamera('cam', Math.PI / 2, 1.38, 3.4, new Vector3(0, 0.9, 0), scene);
cam.minZ = 0.05; cam.fov = 0.7;
const fill = new HemisphericLight('fill', new Vector3(0, 1, 0), scene); fill.intensity = 0.9; fill.groundColor = new Color3(0.25, 0.25, 0.3);
const key = new DirectionalLight('key', new Vector3(-0.4, -0.8, -0.5), scene); key.intensity = 1.0; key.diffuse = new Color3(1, 0.96, 0.9);
const floor = MeshBuilder.CreateGround('vpFloor', { width: 16, height: 16 }, scene);
const tex = new DynamicTexture('vpChecks', { width: 512, height: 512 }, scene, false);
{ const c = tex.getContext(); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.fillStyle = (i + j) % 2 ? '#3a3f4b' : '#2a2e38'; c.fillRect(i * 64, j * 64, 64, 64); } tex.update(); }
tex.uScale = 4; tex.vScale = 4;   // 8 squares a tile, 4 tiles over 16 m: 0.5 m squares
const fm = new StandardMaterial('vpFloorMat', scene); fm.diffuseTexture = tex; fm.specularColor = Color3.Black(); floor.material = fm;
const propMat = new StandardMaterial('vpPropMat', scene); propMat.diffuseColor = new Color3(0.45, 0.47, 0.55); propMat.specularColor = new Color3(0.05, 0.05, 0.05);
const props = new Map<string, Mesh[]>();
function showProp(clip: string | null): string | null {
  const want = clip ? DEMO_PROPS[clip] : undefined;
  if (want && !props.has(want)) props.set(want, PROP_SHAPES[want as DemoProp].map((b, i) => {
    const m = b.cyl ? MeshBuilder.CreateCylinder(`vpProp_${want}_${i}`, { height: b.w, diameter: b.h, tessellation: 20 }, scene) : MeshBuilder.CreateBox(`vpProp_${want}_${i}`, { width: b.w, height: b.h, depth: b.d }, scene);
    m.position.set(-(b.x ?? 0), b.y, b.z); m.rotation.x = b.rx ?? 0; if (b.cyl) m.rotation.z = Math.PI / 2; m.material = propMat; return m;   // as exercise-stage.tsx places them
  }));
  for (const [k, ms] of props) for (const m of ms) m.setEnabled(k === want);
  return want ?? null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const JOINTS = ['Hips', 'Spine', 'Head', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand'];

(async () => {
  const hero = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { role: 'player', startClip: 'idle_stand', modeId: 'visual-pass', name: 'vp_hero' } as never);
  hero.installHeroCapture?.();
  const bone = (n: string) => hero.skeleton.bones.find((b) => b.name === n) ?? hero.skeleton.bones.find((b) => b.name.endsWith(n));
  const pos = (n: string): [number, number, number] | null => { const b = bone(n); const p = b?.getTransformNode()?.getAbsolutePosition() ?? b?.getAbsolutePosition(hero.meshes[0]); return p ? [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)] : null; };
  let cur: AnimationGroup | null = null;
  let follow = false;
  scene.onBeforeRenderObservable.add(() => { if (!follow) return; const h = pos('Hips'); if (h) { cam.target.x = h[0]; cam.target.z = h[2]; } });
  const draw = async (n: number) => { for (let i = 0; i < n; i++) { scene.render(); await sleep(0); } };

  const api = {
    bones: () => hero.skeleton.bones.map((b) => b.name),
    names: () => [...hero.animator.clipNames].sort(),
    demos() {
      const by = new Map<string, { clip: string; hold: number | null; n: number; eg: string; src: string }>();
      for (const e of loadLibraryFiles()) { const d = demoFor(e as never); if (!d?.clip) continue; const k = by.get(d.clip); if (k) k.n++; else by.set(d.clip, { clip: d.clip, hold: d.hold ?? null, n: 1, eg: (e as { name?: string }).name ?? (e as { id: string }).id, src: 'library' }); }
      for (const [src, m] of [['drill', DRILL_DEMO_LOOPS], ['warmup', WARMUP_DEMO_LOOPS], ['lesson', LESSON_DEMO_LOOPS], ['screen', SCREEN_DEMO_LOOPS], ['catalogue', CATALOGUE_DEMO_LOOPS]] as const)
        for (const [id, clip] of Object.entries(m as Record<string, string | null>)) if (clip && !by.has(clip)) by.set(clip, { clip, hold: null, n: 1, eg: id, src });
      return [...by.values()];
    },
    async clip(name: string) {
      const ok = buildAuthoredClip(hero.animator, scene, hero.skeleton, name, null as never) || hero.animator.clipNames.has(name);
      if (!ok) return { ok: false };
      const g = hero.animator.play(name, { loop: true, fadeSec: 0, restart: true } as never);
      hero.secondary?.setActivity(() => (name === 'idle_stand' ? 0 : 1));
      cur = g;
      const prop = showProp(name);
      for (let i = 0; i < 14; i++) { scene.render(); await sleep(35); }   // the blend in finishes on the wall clock
      return { ok: !!g, group: g?.name, from: g?.from, to: g?.to, prop };
    },
    async at(frac: number, settle = 3) {
      if (!cur) return null;
      cur.goToFrame(cur.from + (cur.to - cur.from) * frac); cur.pause();
      await draw(settle);
      const out: Record<string, [number, number, number] | null> = {};
      for (const j of JOINTS) out[j] = pos(j);
      return out;
    },
    keys(name: string) {
      const g = hero.animator.groupFor?.(name) ?? null;
      if (!g) return null;
      let seam = 0, seamBone = '', step = 0, stepBone = '', stepAt = 0, posSeam = 0, posStep = 0, tracks = 0, minKeys = 1e9;
      for (const ta of g.targetedAnimations) {
        const ks = ta.animation.getKeys(); const prop = ta.animation.targetProperty; const who = (ta.target as { name?: string })?.name ?? '?';
        if (ks.length < 2) continue; tracks++; minKeys = Math.min(minKeys, ks.length);
        if (prop === 'rotationQuaternion') {
          const ang = (a: Quaternion, b: Quaternion) => { const d = Math.min(1, Math.abs(Quaternion.Dot(a, b))); return (2 * Math.acos(d) * 180) / Math.PI; };
          const s = ang(ks[0].value, ks[ks.length - 1].value); if (s > seam) { seam = s; seamBone = who; }
          for (let i = 1; i < ks.length; i++) { const df = Math.max(1e-3, ks[i].frame - ks[i - 1].frame); const a = ang(ks[i - 1].value, ks[i].value) / df; if (a > step) { step = a; stepBone = who; stepAt = ks[i].frame; } }
        } else if (prop === 'position') {
          posSeam = Math.max(posSeam, Vector3.Distance(ks[0].value, ks[ks.length - 1].value));
          for (let i = 1; i < ks.length; i++) { const df = Math.max(1e-3, ks[i].frame - ks[i - 1].frame); posStep = Math.max(posStep, Vector3.Distance(ks[i - 1].value, ks[i].value) / df); }
        }
      }
      return { from: g.from, to: g.to, tracks, minKeys, seamDeg: +seam.toFixed(1), seamBone, stepDeg: +step.toFixed(1), stepBone, stepAt: +stepAt.toFixed(1), posSeam: +posSeam.toFixed(3), posStep: +posStep.toFixed(3) };
    },
    view(yawDeg: number, radius: number, y: number, f = false, tx = 0, tz = 0) { cam.alpha = Math.PI / 2 - (yawDeg * Math.PI) / 180; cam.radius = radius; cam.beta = 1.42; cam.target.y = y; follow = f; if (!f) { cam.target.x = tx; cam.target.z = tz; } },
    size(wPx: number, hPx: number) { engine.setSize(wPx, hPx); },
    resize() { engine.resize(); },
  };
  await draw(6);
  W.__VP = api;
})().catch((e) => { W.__err = String((e && (e as Error).stack) || e); });
