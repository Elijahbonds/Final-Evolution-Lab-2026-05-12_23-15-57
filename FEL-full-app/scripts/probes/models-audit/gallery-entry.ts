// MODELS-AUDIT gallery bundle (lane/models-audit, 2026-12-18): every body and creature the game draws, one at a time, on a plain lit
// stage, through the SAME builders the modes call (no React, no Next; bundled by ./gallery-rig.mts with esbuild, the Sanctuary rig's way).
//   ?tier=desktop|mobile     the quality tier the light rig and the body loader read (mobile = the phone files and the phone light rig)
// The page publishes window.__MA:
//   load(subject)      build one subject (disposing the last); resolves with what it is: meshes, vertices, bones, clips, height
//   pose(kind, t)      'idle' | 'move' at a fixed time t (s) for the procedural bodies; a clip for the skinned ones
//   view(yawDeg, dist) turn the subject (0 = its front to the camera) and place the camera: 'fit' | 'close' | 'play' | 'court'
//   stats()            this frame: real draws, active meshes, GPU texture MB (PerfMonitor's count), skinned people, the subject's
//                      height on screen in CSS px (its face's, for a person), elbows (the T-pose check)
//   frameMs(n)         the mean real frame time over n rendered frames (relative cost only: SwiftShader, not a phone)
// Subjects:
//   body:<url>[:player]         a skinned GLB through CharacterLibrary.spawn (as a rival unless :player)
//   dragon:<0|1|2>              the ride dragon's LOD file, its own clips (DragonRig's files; no mode mounts the rig today)
//   garden:<shape>:<stage>[:<branch>[:<accessory>[:<tint>]]]   the Sanctuary's body (lib/sanctuary/body.ts) and its walk cycle
//   ph:<element>:<stage>        the story / Coast / Battle Royale creature placeholder (adventure/world/view.ts buildCreatureBody)
//   mon:<archetype>:<r>:<h>[:<element>]   a story foe or boss placeholder (buildMonsterBody: brute, skitter, caster, flyer, swarm, boss)
//   line:<name>                 a row of many: rivals, meshy22, crowd, gardenstages, phstages, foes
import {
  ArcRotateCamera, Color4, Engine, MeshBuilder, Scene, SceneInstrumentation, SceneLoader, TransformNode, Vector3, Matrix, Viewport,
  type AbstractMesh, type AnimationGroup, type InternalTexture,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { CharacterLibrary, type SpawnedCharacter } from '@/lib/babylon/core/CharacterLibrary';
import { mountLightRig } from '@/lib/babylon/scene/LightRig';
import { VenueKit } from '@/lib/babylon/visual/VenueKit';
import { gpuTextureBytes } from '@/lib/babylon/core/textureBytes';
import { countSkinnedBodies } from '@/lib/babylon/core/skinnedBodies';
import { ATHLETE_ROSTER, REPLACED_MESHY } from '@/lib/babylon/core/athleteRoster';
import { buildGardenBody, animateBody, type Branch, type GardenBody } from '@/lib/sanctuary/body';
import { buildCreatureBody, buildMonsterBody, type PlaceholderBody } from '@/lib/babylon/adventure/world/view';
import type { AdventureActor, Element } from '@/lib/babylon/adventure/contracts';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
// lane/models-c (2026-12-21): ?feel=<json> sets feel-panel values (the creature knobs on or off for a before/after), and
//   road:<species>:<stage>[:<accessory>[:<tint id>]]   the partner as the road draws it (creatureBody.ts partnerCreatureBody)
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { partnerCreatureBody } from '@/lib/babylon/adventure/world/creatureBody';
// lane/models-k (2026-12-22, models pass phase 8): the Kaelor line, shot with the knob off (before) and on (after) on the same subject
//   kgarden:<shape>:<finish>    the garden body at stage 2, the care line that picks <finish> (ember war, sand swift, tide sage, court none),
//                               every finish open (a story at Chapter 7); `kaelorFor` is null at art.kaelorLine 0, so 0 is today's body
//   kroad:<species>:<finish>    the same on the road (creatureBody.ts buildRoadCreatureBody, baked; set art.creatureBodyV1 1)
//   line:kaelor                 3 species x 4 finishes, one row a species
import { kaelorFor } from '@/lib/sanctuary/kaelorLine';
import { buildRoadCreatureBody, partnerRoadSpec } from '@/lib/babylon/adventure/world/creatureBody';
// lane/models-k (models pass phase 9): the creature loader (art files through the creature Gate 0)
//   loader:<dragon|fixture>:<lod>          one creature through creatures/creatureLoader.ts (the dragon with its own rules)
//   line:loader7:<dragon|fixture>:<lod>    seven of them in a row (the fullest garden's count), against
//   line:garden7                           the fullest garden's seven procedural bodies (a stage-2 pup, two residents, four visitors)
import { DRAGON_FILES, DRAGON_RULES, loadCreature, type LoadedCreature } from '@/lib/babylon/creatures/creatureLoader';
import { partnerRules, PARTNER_CLIPS, PARTNER_MORPHS } from '@/lib/babylon/creatures/creatureGate';
import { fixtureDataUrl } from '@/lib/babylon/creatures/fixtures/creatureFixture';
const loaderOf = async (which: string, lod: number, n: number): Promise<LoadedCreature> => (which === 'dragon'
  ? loadCreature(scene, { ...DRAGON_FILES, id: `dragon${n}` }, { lod, rules: DRAGON_RULES })
  : loadCreature(scene, { id: `fx${n}`, lods: [fixtureDataUrl({ prefix: 'fx', bones: 24, height: 0.9, clips: PARTNER_CLIPS.map((c) => `fx_${c}`), morphs: [...PARTNER_MORPHS] })] }, { rules: partnerRules('fx') }));
const K_LINE: Record<string, Branch | null> = { ember: 'war', sand: 'swift', tide: 'sage', court: null };
const K_STORY = { chapterId: 'ch07', flags: {} };
const K_EL: Record<string, Element> = { quad: 'fire', strider: 'wind', round: 'earth' };
const K_SPECIES: Record<string, string> = { quad: 'cinderpup', strider: 'strideraptor', round: 'gardenite' };

setAgentRunHooksAllowed(true);
const q = new URLSearchParams(window.location.search);
if (q.get('feel')) { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(q.get('feel')!))) setFeelOverride(k, Number(v)); }   // lane/models-c
const tier = (q.get('tier') === 'mobile' ? 'mobile' : 'desktop') as 'mobile' | 'desktop';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, adaptToDeviceRatio: true });
// the game's own cap (canvasFit MAX_DEVICE_PIXEL_RATIO 2): a DPR-3 phone renders 780x1688, as the phone rows' profile says
engine.setHardwareScalingLevel(1 / Math.min(2, window.devicePixelRatio || 1));
const scene = new Scene(engine);
scene.clearColor = new Color4(0.42, 0.47, 0.55, 1);
(scene.metadata ??= {}).felTier = tier;
scene.metadata.felModeId = 'models-audit';
const cam = new ArcRotateCamera('cam', Math.PI / 2, 1.2, 4, new Vector3(0, 1, 0), scene);
cam.minZ = 0.05;
const rig = mountLightRig(scene, 'goldenHour', tier);
const floor = MeshBuilder.CreateGround('stage', { width: 60, height: 60 }, scene);
floor.material = VenueKit.paint(scene, 'stage_mat', '#5b6170', 0.1, 0.8);
floor.receiveShadows = true;
const inst = new SceneInstrumentation(scene);
inst.captureFrameTime = true;

type Live = { root: TransformNode; dispose(): void; kind: 'body' | 'dragon' | 'garden' | 'ph' | 'mon' | 'line';
  bodies?: SpawnedCharacter[]; garden?: GardenBody[]; groups?: AnimationGroup[]; head?: () => AbstractMesh[] | null; info: Record<string, unknown> };
let live: Live | null = null;
let poseKind: 'idle' | 'move' = 'idle', poseT = 0.37;
let restH = 1, restW = 1, restMinY = 0, restMidY = 0.5;
let headY: number | null = null;

const actor = (id: string, r = 0.4, h = 1): AdventureActor => ({ id, radius: r, height: h } as unknown as AdventureActor);

scene.onBeforeRenderObservable.add(() => {
  if (!live?.garden) return;
  for (const [i, g] of live.garden.entries()) {
    const speed = poseKind === 'move' ? (g.shape === 'round' ? 0.9 : g.shape === 'strider' ? 1.5 : 1.3) : 0;
    animateBody(g, poseKind === 'move' ? 'wander' : 'idle', poseT, 0.3, speed, i * 0.7);
  }
});

function boundsOf(root: TransformNode): { min: Vector3; max: Vector3 } {
  const b = root.getHierarchyBoundingVectors(true, (m) => m.isEnabled() && m.isVisible && (m.getTotalVertices?.() ?? 0) > 0 && !m.doNotSyncBoundingInfo);
  // lane/models-c: a baked body (bodyBake.ts) keeps a fixed, padded box; frame it by its vertices as drawn, as every other subject is
  for (const m of root.getChildMeshes(false)) {
    if (!m.doNotSyncBoundingInfo || !m.isEnabled() || !m.isVisible) continue;
    const p = m.getVerticesData('position') ?? [], w = m.computeWorldMatrix(true);
    for (let i = 0; i < p.length; i += 3) { const v = Vector3.TransformCoordinates(new Vector3(p[i], p[i + 1], p[i + 2]), w); b.min.minimizeInPlace(v); b.max.maximizeInPlace(v); }
  }
  return { min: b.min, max: b.max };
}

async function spawnBody(url: string, asPlayer: boolean, x = 0): Promise<SpawnedCharacter> {
  return CharacterLibrary.spawn(scene, url, { position: new Vector3(x, 0, 0), yawRad: 0, startClip: 'idle_stand', modeId: 'models-audit', role: asPlayer ? 'player' : 'opponent', name: `ma_${url}` } as never);
}

async function load(subject: string): Promise<Record<string, unknown>> {
  live?.dispose(); live = null;
  await new Promise((r) => setTimeout(r, 50));
  const [kind, ...a] = subject.split(':');
  const root = new TransformNode(`ma_root`, scene);
  const disposeRoot = () => root.dispose();
  if (kind === 'body') {
    const asPlayer = a[a.length - 1] === 'player';
    const url = (asPlayer ? a.slice(0, -1) : a).join(':');
    const b = await spawnBody(url, asPlayer);
    b.root.parent = root;
    const head = () => b.meshes.filter((m) => /head|eye|face|hair|brow/i.test(m.name));
    const sk = b.skeleton;
    live = { kind: 'body', root, bodies: [b], head, dispose() { b.root.parent = null; b.dispose(); disposeRoot(); },   // the modes' own way: SpawnedCharacter.dispose() alone
      info: { url, joints: sk?.bones.length ?? 0, clips: b.animator.clipNames.size, meshes: b.meshes.length,
        verts: b.meshes.reduce((s, m) => s + (m.getTotalVertices?.() ?? 0), 0), morphMeshes: b.meshes.filter((m) => !!(m as { morphTargetManager?: unknown }).morphTargetManager).length } };
  } else if (kind === 'dragon') {
    const f = ['fel-dragon-p4s5-lod0.glb', 'fel-dragon-p4s5-lod1.glb', 'fel-dragon-p4s5-lod2.glb'][Number(a[0] ?? 0)];
    const c = await SceneLoader.LoadAssetContainerAsync('/models/dragon/', f, scene);
    c.addAllToScene();
    for (const m of c.meshes) if (!m.parent) m.parent = root;
    for (const t of c.transformNodes) if (!t.parent) t.parent = root;
    for (const g of c.animationGroups) g.stop();
    live = { kind: 'dragon', root, groups: c.animationGroups, dispose() { c.dispose(); disposeRoot(); },
      info: { file: f, clips: c.animationGroups.map((g) => g.name), joints: c.skeletons[0]?.bones.length ?? 0, meshes: c.meshes.length,
        verts: c.meshes.reduce((s, m) => s + (m.getTotalVertices?.() ?? 0), 0), morphs: c.morphTargetManagers.reduce((s, m) => s + m.numTargets, 0) } };
  } else if (kind === 'garden') {
    const [shape, stage, branch, acc, tint] = a;
    const g = buildGardenBody(scene, { id: `ma_${Date.now()}`, shape: shape as 'quad', element: shape === 'quad' ? 'fire' : shape === 'strider' ? 'wind' : 'earth', stage: Number(stage), branch: branch && branch !== 'none' ? branch as Branch : null, accessory: acc && acc !== 'none' ? acc : null, tint: tint && tint !== 'none' ? `#${tint}` : null, trim: tier === 'mobile' });
    g.root.parent = root;
    live = { kind: 'garden', root, garden: [g], dispose() { g.dispose(); disposeRoot(); }, info: { meshes: g.meshes.length, verts: g.meshes.reduce((s, m) => s + (m.getTotalVertices?.() ?? 0), 0) } };
  } else if (kind === 'loader') {   // lane/models-k (phase 9)
    const c = await loaderOf(a[0], Number(a[1] ?? 0), 0);
    c.root.parent = root;
    c.play(a[0] === 'dragon' ? 'idle_coil' : 'idle');
    live = { kind: 'dragon', root, groups: [...c.clips.values()], dispose() { c.dispose(); disposeRoot(); },
      info: { lod: c.lod, gate: c.gate, clips: [...c.clips.keys()], joints: c.skeleton?.bones.length ?? 0, meshes: c.meshes.length, verts: c.meshes.reduce((s, m) => s + (m.getTotalVertices?.() ?? 0), 0) } };
  } else if (kind === 'kgarden') {   // lane/models-k
    const [shape, fin] = a;
    const g = buildGardenBody(scene, { id: `mk_${Date.now()}`, shape: shape as 'quad', element: K_EL[shape], stage: 2, branch: K_LINE[fin] ?? null, trim: tier === 'mobile', kaelor: kaelorFor(K_STORY) });
    g.root.parent = root;
    live = { kind: 'garden', root, garden: [g], dispose() { g.dispose(); disposeRoot(); }, info: { meshes: g.meshes.length, verts: g.meshes.reduce((s, m) => s + (m.getTotalVertices?.() ?? 0), 0) } };
  } else if (kind === 'kroad') {   // lane/models-k
    const [shape, fin] = a;
    const def = { id: K_SPECIES[shape], kind: 'creature', element: K_EL[shape], creature: { speciesId: K_SPECIES[shape], stage: 2 } } as never;
    const spec = { ...partnerRoadSpec(def, null), branch: K_LINE[fin] ?? null };
    const k = kaelorFor(K_STORY);
    const p = buildRoadCreatureBody(scene, actor(`kr_${Date.now()}`, 0.45, 1.8), k ? { ...spec, kaelor: k } : { ...spec, kaelor: undefined }, 2);
    p.root.parent = root;
    live = { kind: 'ph', root, dispose() { p.dispose(); disposeRoot(); }, info: { meshes: p.meshes.length, verts: p.meshes.reduce((s, m) => s + (m.getTotalVertices?.() ?? 0), 0) } };
  } else if (kind === 'ph') {
    const p = buildCreatureBody(scene, actor(`ph_${Date.now()}`), a[0] as Element, Number(a[1]));
    p.root.parent = root;
    live = { kind: 'ph', root, dispose() { p.dispose(); disposeRoot(); }, info: { meshes: p.meshes.length, verts: p.meshes.reduce((s, m) => s + (m.getTotalVertices?.() ?? 0), 0), animated: false } };
  } else if (kind === 'road') {   // lane/models-c
    const [species, stage, acc, tint] = a;
    const look = acc || tint ? { story: { flags: { 'sanctuary.look': `${tint ?? ''}|${acc && acc !== 'none' ? acc : ''}` } } } : null;
    const def = { id: species, kind: 'creature', element: species === 'strideraptor' ? 'wind' : species === 'gardenite' ? 'earth' : 'fire', creature: { speciesId: species, stage: Number(stage) } } as never;
    const p = partnerCreatureBody(scene, actor(`road_${Date.now()}`, 0.45, 1.8), def, Number(stage), look as never);
    p.root.parent = root;
    live = { kind: 'ph', root, dispose() { p.dispose(); disposeRoot(); }, info: { meshes: p.meshes.length, verts: p.meshes.reduce((s, m) => s + (m.getTotalVertices?.() ?? 0), 0) } };
  } else if (kind === 'mon') {
    const who = actor(`mon_${Date.now()}`, Number(a[1] ?? 0.5), Number(a[2] ?? 1.6));
    if (a[3]) (who as unknown as { stats: { element: string } }).stats = { element: a[3] };   // lane/models-c: mon:<archetype>:<r>:<h>:<element> (a Glint is a light flyer)
    const p = buildMonsterBody(scene, who, a[0] as never);
    p.root.parent = root;
    live = { kind: 'mon', root, dispose() { p.dispose(); disposeRoot(); }, info: { meshes: p.meshes.length, verts: p.meshes.reduce((s, m) => s + (m.getTotalVertices?.() ?? 0), 0), animated: false } };
  } else if (kind === 'line') {
    const name = a[0];
    const parts: { dispose(): void }[] = [];
    const bodies: SpawnedCharacter[] = [], garden: GardenBody[] = [];
    const place = (n: TransformNode, x: number, z = 0) => { n.parent = root; n.position.x = x; n.position.z = z; };
    if (name === 'rivals' || name === 'meshy22' || name === 'crowd') {
      const urls = name === 'rivals' ? ATHLETE_ROSTER.map((r) => r.url)
        : name === 'meshy22' ? REPLACED_MESHY.filter((k) => k.startsWith('m22-')).map((k) => `/models/athletes/${k}.glb`)
          : ['bramble', 'dodge', 'marlow', 'pike', 'scout'].map((k) => `/models/crowd/${k}.glb`);
      const n = urls.length, cols = n > 12 ? 12 : n;
      for (let i = 0; i < n; i++) {
        const b = await spawnBody(urls[i], false);
        const row = Math.floor(i / cols), col = i % cols;
        place(b.root, (col - (cols - 1) / 2) * 0.95, -row * 2.4);
        bodies.push(b); parts.push(b);
      }
    } else if (name === 'gardenstages') {
      // three shapes × three stages, plain; then the three lines at the last stage (War, Swift, Sage) and the four accessories
      const shapes = ['quad', 'strider', 'round'] as const;
      let i = 0;
      for (const s of shapes) for (const st of [0, 1, 2]) { const g = buildGardenBody(scene, { id: `gs${i}`, shape: s, element: s === 'quad' ? 'fire' : s === 'strider' ? 'wind' : 'earth', stage: st }); place(g.root, (i - 4) * 1.25, 0); garden.push(g); parts.push(g); i++; }
      i = 0;
      for (const s of shapes) for (const br of ['war', 'swift', 'sage'] as const) { const g = buildGardenBody(scene, { id: `gb${i}`, shape: s, element: s === 'quad' ? 'fire' : s === 'strider' ? 'wind' : 'earth', stage: 2, branch: br }); place(g.root, (i - 4) * 1.25, -2.2); garden.push(g); parts.push(g); i++; }
    } else if (name === 'loader7') {   // lane/models-k (phase 9)
      for (let i = 0; i < 7; i++) { const c = await loaderOf(a[1], Number(a[2] ?? 2), i); c.play(a[1] === 'dragon' ? 'idle_coil' : 'idle'); place(c.root, (i - 3) * 2.4, 0); parts.push(c); }
    } else if (name === 'garden7') {   // lane/models-k (phase 9): the fullest garden's seven, procedural
      const seven: [string, number, Element, Branch | null][] = [['quad', 2, 'fire', 'war'], ['strider', 0, 'wind', null], ['round', 0, 'earth', null], ['round', 0, 'water', null], ['strider', 2, 'fire', null], ['strider', 2, 'wind', null], ['quad', 1, 'earth', null]];
      seven.forEach(([sh, st, el, br], i) => { const g = buildGardenBody(scene, { id: `g7_${i}`, shape: sh as 'quad', element: el, stage: st, branch: br, trim: tier === 'mobile' }); place(g.root, (i - 3) * 1.6, 0); garden.push(g); parts.push(g); });
    } else if (name === 'kaelor') {   // lane/models-k: 3 species x 4 finishes (rows: pup, strider, sprout; columns: Ember, Sand, Tide, Court)
      let i = 0;
      (['quad', 'strider', 'round'] as const).forEach((sh, row) => ['ember', 'sand', 'tide', 'court'].forEach((fin, col) => {
        const g = buildGardenBody(scene, { id: `kl${i++}`, shape: sh, element: K_EL[sh], stage: 2, branch: K_LINE[fin] ?? null, trim: tier === 'mobile', kaelor: kaelorFor(K_STORY) });
        place(g.root, (col - 1.5) * 2.1, -row * 2.2); garden.push(g); parts.push(g);
      }));
    } else if (name === 'phstages') {
      const els: Element[] = ['fire', 'wind', 'earth', 'water'];
      let i = 0;
      for (const el of els) for (const st of [0, 1, 2]) { const p = buildCreatureBody(scene, actor(`ps${i}`), el, st); place(p.root, (i - 5.5) * 1.9, 0); parts.push(p); i++; }
    } else if (name === 'foes') {
      // A2's five archetypes at their defs' sizes (combat/monsters/defs.ts: radius / height), then Chapter 1's Glint (flyer 0.5 / 0.8),
      // Stonebanner (brute 1.1 / 3.1) and the Stillwarden. (A first run had the skitter at 0.45 / 0.9: a capsule whose height is its
      // diameter draws as a black square. That was this probe's number, not the game's.)
      const row: [string, number, number][] = [['skitter', 0.45, 1.2], ['caster', 0.5, 1.8], ['flyer', 0.6, 1.0], ['swarm', 0.35, 0.9], ['brute', 0.9, 2.6], ['flyer', 0.5, 0.8], ['brute', 1.1, 3.1], ['boss', 1.6, 4.2]];
      row.forEach(([ar, r, h], i) => { const p: PlaceholderBody = buildMonsterBody(scene, actor(`f${i}`, r, h), ar as never); place(p.root, (i - 3.5) * 2.6, 0); parts.push(p); });
    }
    live = { kind: 'line', root, bodies, garden, dispose() { for (const p of parts) p.dispose(); disposeRoot(); }, info: { count: parts.length } };
  } else throw new Error(`unknown subject ${subject}`);
  // let the clip and the bounds settle, then measure the subject at rest
  for (let i = 0; i < 8; i++) { scene.render(); await new Promise((r) => setTimeout(r, 30)); }
  const b = boundsOf(live.root);
  restH = Math.max(0.2, b.max.y - Math.min(0, b.min.y)); restW = Math.max(0.2, b.max.x - b.min.x, b.max.z - b.min.z);
  restMinY = Math.min(0, b.min.y); restMidY = (b.max.y + restMinY) / 2;
  headY = null;
  if (live.kind === 'body' && live.bodies?.[0]) {
    // a skinned body's mesh bounds are its bind-pose box (and the contact disc): measure a person by the head bone instead
    const sb = live.bodies[0];
    const hb = sb.skeleton.bones.find((x) => /(^|[:_])Head$/.test(x.name) || x.name === 'Head');
    const hp = hb?.getTransformNode()?.getAbsolutePosition() ?? hb?.getAbsolutePosition(sb.meshes[0]);
    if (hp) { headY = hp.y; restH = hp.y + 0.14; restW = 0.7; restMidY = restH / 2; }
    // every visible part as drawn (world box from its skinned pose), so a stray piece or a garment left on can be named
    const parts = scene.meshes.filter((m) => m.isEnabled() && m.isVisible && m.getTotalVertices() > 0 && m !== floor)
      .map((m) => { m.refreshBoundingInfo({ applySkeleton: true, applyMorph: true }); const bb = m.getBoundingInfo().boundingBox;
        return { name: m.name, mat: m.material?.name ?? null, verts: m.getTotalVertices(), minY: +bb.minimumWorld.y.toFixed(2), maxY: +bb.maximumWorld.y.toFixed(2) }; });
    live.info.parts = parts;
  }
  if (live.kind === 'line' && live.bodies?.length) { restH = 2.0; restMidY = 1.0; }
  return { ...live.info, height: +restH.toFixed(2), width: +restW.toFixed(2), headY: headY == null ? null : +headY.toFixed(2) };
}

function pose(kind: 'idle' | 'move', t: number): string {
  poseKind = kind; poseT = t;
  if (!live) return 'none';
  if (live.bodies) {
    const want = kind === 'idle' ? ['idle_stand', 'idle'] : ['run', 'jog', 'walk'];
    for (const b of live.bodies) { const c = want.find((n) => b.animator.clipNames.has(n)); if (c) b.animator.play(c, { loop: true }); }
    return live.bodies[0] ? (want.find((n) => live!.bodies![0].animator.clipNames.has(n)) ?? 'none') : 'none';
  }
  if (live.groups) {
    const name = kind === 'idle' ? 'DR_Idle_Coil' : 'DR_Glide_Loop';
    for (const g of live.groups) g.stop();
    const g = live.groups.find((x) => x.name === name) ?? live.groups[0];
    if (g) { g.start(true); g.goToFrame(g.from + (g.to - g.from) * ((t % 1) || 0.37)); g.pause(); }
    return g?.name ?? 'none';
  }
  return kind === 'idle' ? 'idle' : 'wander';
}

function view(yawDeg: number, dist: 'fit' | 'close' | 'play' | 'court'): void {
  if (!live) return;
  live.root.rotation.y = (yawDeg * Math.PI) / 180;
  const aspect = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight());
  const fitR = (h: number, w: number) => Math.max(h / 0.72, w / 0.8 / Math.min(1, aspect)) / (2 * Math.tan(cam.fov / 2));
  // the bodies face +z: the camera on +z (alpha π/2) sees the front
  cam.alpha = Math.PI / 2;
  if (dist === 'fit') { cam.beta = 1.42; cam.radius = fitR(restH, restW); cam.target.set(0, restMidY, 0); }
  else if (dist === 'close') {
    if (live.kind === 'body') { cam.beta = 1.5; cam.radius = 0.85; cam.target.set(0, (headY ?? restH * 0.93) + 0.04, 0); }
    else { cam.beta = 1.35; cam.radius = fitR(restH, restW) * 0.6; cam.target.set(0, restMidY, 0); }
  }
  else if (dist === 'play') { cam.beta = 1.17; cam.radius = 8.2; cam.target.set(0, Math.min(1.2, restMidY), 0); }   // the story's follow camera: 7.5 m back, 3.2 m up
  else { cam.beta = 1.2; cam.radius = 22; cam.target.set(0, 1, 0); }   // a court camera: a 1.8 m player at ~9 % of the screen's height
}

function texMb(): number {
  const cache = (engine as unknown as { _internalTexturesCache?: InternalTexture[] })._internalTexturesCache ?? [];
  let bytes = 0;
  for (const t of cache) { if (new Set([5, 6, 12, 14]).has(t.source)) continue; bytes += gpuTextureBytes(t); }
  return +(bytes / 1048576).toFixed(1);
}

function screenPx(meshes: AbstractMesh[]): number {
  let mn = Infinity, mx = -Infinity;
  const vp = new Viewport(0, 0, engine.getRenderWidth(), engine.getRenderHeight());
  const tm = scene.getTransformMatrix();
  for (const m of meshes) {
    if (!m.isEnabled() || (m.getTotalVertices?.() ?? 0) === 0) continue;
    if (m.doNotSyncBoundingInfo) {   // lane/models-c: a baked body's box is padded; measure its vertices as drawn
      const pv = m.getVerticesData('position') ?? [], w = m.getWorldMatrix();
      for (let i = 0; i < pv.length; i += 3) { const p = Vector3.Project(new Vector3(pv[i], pv[i + 1], pv[i + 2]), w, tm, vp); mn = Math.min(mn, p.y); mx = Math.max(mx, p.y); }
      continue;
    }
    const bb = m.getBoundingInfo().boundingBox;
    for (const c of bb.vectorsWorld) { const p = Vector3.Project(c, Matrix.Identity(), tm, vp); mn = Math.min(mn, p.y); mx = Math.max(mx, p.y); }
  }
  return Number.isFinite(mn) ? +((mx - mn) * engine.getHardwareScalingLevel()).toFixed(1) : 0;   // backing px -> CSS px
}

async function stats(): Promise<Record<string, unknown>> {
  const draws = await new Promise<number>((r) => { scene.onAfterRenderObservable.addOnce(() => r(inst.drawCallsCounter.current)); });
  const sub = live ? (live.root.getChildMeshes(false) as AbstractMesh[]) : [];
  const heads = live?.head?.() ?? null;
  let elbows: unknown = null;
  const b = live?.bodies?.[0];
  if (b) {
    const by = (n: string) => b.skeleton.bones.find((x) => x.name === n || x.name.endsWith(n));
    const ang = (n1: string, n2: string, n3: string) => {
      const A = by(n1)?.getAbsolutePosition(b.meshes[0]), B = by(n2)?.getAbsolutePosition(b.meshes[0]), C = by(n3)?.getAbsolutePosition(b.meshes[0]);
      if (!A || !B || !C) return null;
      const u = A.subtract(B), v = C.subtract(B), d = u.length() * v.length();
      return d < 1e-6 ? null : Math.round((Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(u, v) / d))) * 180) / Math.PI);
    };
    elbows = { L: ang('LeftArm', 'LeftForeArm', 'LeftHand'), R: ang('RightArm', 'RightForeArm', 'RightHand') };
  }
  return {
    draws, active: scene.getActiveMeshes().length, meshes: scene.meshes.length, texMb: texMb(), people: countSkinnedBodies(scene as never),
    subjectPx: screenPx(sub), facePx: heads && heads.length ? screenPx(heads) : null, elbows,
    render: { w: engine.getRenderWidth(), h: engine.getRenderHeight() },
  };
}

async function frameMs(n: number): Promise<number> {
  const t0 = performance.now();
  for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(() => r(null)));
  return +((performance.now() - t0) / n).toFixed(1);
}

engine.runRenderLoop(() => scene.render());
(window as unknown as { __MA: unknown }).__MA = { ready: true, tier, load, pose, view, stats, frameMs, shadows: !!rig.shadows };
