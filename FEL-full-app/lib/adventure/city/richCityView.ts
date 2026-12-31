/**
 * THE RICH CITY: what is drawn (richCity.ts says what this is). Everything the rich look adds, the ground, the street furniture, the
 * plants and the sky, is ONE mesh with one material (richCityShade), so it is one draw, and it takes the slot of the backdrop's dome:
 * there is never more to draw than before, from anywhere in the city. At Crossroads Court it also takes the place of the dressing
 * kit's meshes. The sky is worked out in the shader, so the backdrop's pictures give their memory back.
 *
 * Near and far shapes of the street and nature sets sit in the same mesh: the far shapes are laid once, a pool at the end holds the
 * few near ones, refilled when you have moved a step.
 */
import { Color3, Mesh, PBRMaterial, StandardMaterial, Vector3, VertexBuffer, type Scene, type TransformNode } from '@babylonjs/core';
import { natureGeo, KIND_CLASS, type GeoData } from '@/lib/babylon/visual/nature/natureGeo';
import { atlasOf, rawTexture } from '@/lib/babylon/visual/nature/natureMaterial';
import { NATURE_BUDGET } from '@/lib/babylon/visual/nature/natureOne';
import { paintSurface } from '@/lib/babylon/visual/nature/naturePixels';
import { streetGeo } from '@/lib/babylon/visual/street/streetGeo';
import { streetAtlasOf } from '@/lib/babylon/visual/street/streetMaterial';
import { STREET_BUDGET } from '@/lib/babylon/visual/street/streetOne';
import { motionPolicy } from '@/lib/a11y/reducedMotion';
import { FOUNTAIN } from './cityLayout';
import { cityDoorsOn } from './cityUi';
import { cityDoorsLive } from './cityLife';
import { richLightAt, type RichCityOpts, type RichHour } from './richCity';
import { RICH_RECT, inRichRect, isRichPiece, naturePlan, paintCityShade, shadeBuildings, streetPlan } from './richCityPlan';
import { MAP_STONE_AT, mapStoneGeo } from './richCityStone';
import { RichGroundPlugin, RichWallPlugin, newUniforms } from './richCityShade';

/** With the clock off it is mid afternoon. */
const NO_CLOCK_HOUR = 15;
/** The ground lies this high: over the flat patches of the pieces next door that reach in (0.03 at most), under the rings (0.08). */
export const RICH_GROUND_Y = 0.05;
/** The street set's sheet on a phone: half its own size, to stay inside the city's picture memory (88 MB). */
const PHONE_STREET_PX = 256;
/** The city's plain walls are lit in screen space: this is the sun's and the sky's share of a wall in full light. [TUNE] */
const WALL_SUN = 0.72;

const lin = (hex: string): Color3 => Color3.FromHexString(hex).toLinearSpace();

// ── one mesh for a whole set ──────────────────────────────────────────────────────────────────────────────────────────

const PLANT = 1, STREET = 2, HEAVEN = 3;
interface Stand { near: GeoData; far: GeoData | null; what: number; x: number; z: number; yaw: number; scale: number; tall: number; nearM: number; cullM: number }
interface Pack { pos: Float32Array; nor: Float32Array; at: Float32Array; tone: Float32Array; mv: Float32Array; what: Float32Array }
const KINDS = [['pos', VertexBuffer.PositionKind, 3], ['nor', VertexBuffer.NormalKind, 3], ['at', 'rcUv', 2], ['tone', 'rcTone', 3], ['mv', 'rcMove', 2], ['what', 'rcWhat', 1]] as const;
const newPack = (n: number): Pack => ({ pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), at: new Float32Array(n * 2), tone: new Float32Array(n * 3), mv: new Float32Array(n * 2), what: new Float32Array(n) });

/** A shape stood in its place, written at vertex `to`. Its second uv is a shine and a glow (street), or a leaf's flutter (plants). */
function lay(p: Pack, to: number, g: GeoData, s: Stand): void {
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw), v = g.positions.length / 3, sy = s.scale * s.tall, plant = s.what === PLANT;
  for (let i = 0; i < v; i++) {
    const x = g.positions[i * 3], y = g.positions[i * 3 + 1], z = g.positions[i * 3 + 2], nx = g.normals[i * 3], nz = g.normals[i * 3 + 2], o = to + i;
    p.pos[o * 3] = s.x + (x * c + z * n) * s.scale; p.pos[o * 3 + 1] = y * sy + RICH_GROUND_Y - 0.02; p.pos[o * 3 + 2] = s.z + (z * c - x * n) * s.scale;
    p.nor[o * 3] = nx * c + nz * n; p.nor[o * 3 + 1] = g.normals[i * 3 + 1]; p.nor[o * 3 + 2] = nz * c - nx * n;
    p.at[o * 2] = g.uvs[i * 2]; p.at[o * 2 + 1] = g.uvs[i * 2 + 1]; for (let k = 0; k < 3; k++) p.tone[o * 3 + k] = g.colors[i * 4 + k];
    p.mv[o * 2] = plant ? g.colors[i * 4 + 3] * 0.8 : 0; p.mv[o * 2 + 1] = plant ? (g.uvs2[i * 2] > 0 ? -1 : 0) : g.uvs2[i * 2 + 1];   // -1: a leaf, light comes through it
    p.what[o] = s.what;
  }
}

interface Base { pos: number[]; nor: number[]; what: number[]; idx: number[] }
/** The ground's two flat quads round the fountain, and the fountain. */
function groundBase(): Base {
  const P: number[] = [], N: number[] = [], I: number[] = [], R = RICH_RECT, F = FOUNTAIN;
  const quad = (a: number[][], n: [number, number, number]): void => { const b = P.length / 3; for (const v of a) { P.push(...v); N.push(...n); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const flat = (x0: number, x1: number, z0: number, z1: number, y: number): void => quad([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, 1, 0]);
  const y = RICH_GROUND_Y, a = F.r, b = F.r - 0.95, h = 0.7, w = 0.5;
  flat(R.minX, R.maxX, R.minZ, F.z - a, y); flat(R.minX, F.x - a, F.z - a, F.z + a, y); flat(F.x + a, R.maxX, F.z - a, F.z + a, y); flat(R.minX, R.maxX, F.z + a, R.maxZ, y);
  // the fountain: today's rim to the centimetre (it is solid), a lip to sit on, the water a hand lower
  for (const [x0, x1, z0, z1] of [[-a, a, -a, -b], [-a, a, b, a], [-a, -b, -b, b], [b, a, -b, b]]) flat(F.x + x0, F.x + x1, F.z + z0, F.z + z1, h);
  flat(F.x - b, F.x + b, F.z - b, F.z + b, w);
  const wall = (r: number, lo: number, hi: number, out: 1 | -1): void => {
    const c = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([x, z]) => [F.x + x, F.z + z]), n: Array<[number, number, number]> = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
    for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4], [s, t] = out > 0 ? [p, q] : [q, p]; quad([[s[0], lo, s[1]], [t[0], lo, t[1]], [t[0], hi, t[1]], [s[0], hi, s[1]]], [n[i][0] * out, 0, n[i][2] * out]); }
  };
  wall(a, 0, h, 1); wall(b, w, h, -1);
  return { pos: P, nor: N, what: new Array<number>(P.length / 3).fill(0), idx: I };
}
/** The sky: every point sits in one spot under the ground (so nothing that draws the plain shape sees it); the shader hangs it round the eye by its normal. */
function skyBase(b: Base): void {
  const nu = 24, nv = 10, from = b.pos.length / 3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = i / nu * Math.PI * 2, e = (-12 + 102 * (j / nv) ** 1.3) * Math.PI / 180; b.pos.push(FOUNTAIN.x, -2, FOUNTAIN.z); b.nor.push(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); b.what.push(HEAVEN);
    if (i < nu && j < nv) { const k = from + j * (nu + 1) + i; b.idx.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
  }
}

interface RichMesh { mesh: Mesh; update(x: number, z: number, force?: boolean): void; stats(): { near: number; far: number; tris: number }; dispose(): void }
function richMesh(scene: Scene, base: Base, stands: readonly Stand[], pool: number): RichMesh {
  const nBase = base.pos.length / 3, fars = stands.map((s) => s.far), nFar = nBase + fars.reduce((a, g) => a + (g ? g.positions.length / 3 : 0), 0), total = nFar + pool, p = newPack(total), first: number[] = [];
  p.pos.set(base.pos); p.nor.set(base.nor); p.what.set(base.what); for (let i = nFar; i < total; i++) p.pos[i * 3 + 1] = -2;
  let at = nBase; stands.forEach((s, i) => { first.push(at); const g = fars[i]; if (g) { lay(p, at, g, s); at += g.positions.length / 3; } });
  // venue_props_*: on the light rig's never-cast list, as today's lamps are (its shade is in the ground's picture)
  const mesh = new Mesh('venue_props_city_rich_ground', scene); for (const [k, kind, size] of KINDS) mesh.setVerticesData(kind, p[k], true, size);
  const idx = new Uint32Array(base.idx.length + fars.reduce((a, g) => a + (g ? g.indices.length : 0), 0) + pool * 6);
  mesh.setIndices(idx, total, true); mesh.isPickable = false; mesh.receiveShadows = true; mesh.freezeWorldMatrix(); mesh.doNotSyncBoundingInfo = true; mesh.alwaysSelectAsActiveMesh = true;   // the sky is always in sight
  const near = new Array<boolean>(stands.length).fill(false), tail = newPack(pool);
  let last: { x: number; z: number } | null = null, key = '', nNear = 0, nFarNow = 0, count = 0;
  return {
    mesh,
    update(x, z, force = false) {
      if (!force && last && Math.hypot(x - last.x, z - last.z) < 1.5) return;
      last = { x, z };
      const order = stands.map((s, i) => ({ i, d: Math.hypot(s.x - x, s.z - z) })).sort((a, b) => a.d - b.d), pick: number[] = [], show: number[] = []; let room = pool;
      for (const { i, d } of order) {
        const s = stands[i], n = s.near.positions.length / 3; near[i] = d < s.nearM * (near[i] ? 1.12 : 1) && n <= room;
        if (near[i]) { room -= n; pick.push(i); } else if (s.far && d < s.cullM) show.push(i);
      }
      pick.sort((a, b) => a - b); show.sort((a, b) => a - b); const k = `${pick.join()}|${show.join()}`; if (k === key && !force) return; key = k;
      // things first, then the ground, the sky last: what is behind is not worked out
      let v = 0, w = 0; const put = (g: GeoData, b: number): void => { for (let j = 0; j < g.indices.length; j++) idx[w++] = g.indices[j] + b; };
      for (const i of pick) { lay(tail, v, stands[i].near, stands[i]); put(stands[i].near, nFar + v); v += stands[i].near.positions.length / 3; }
      for (const i of show) put(stands[i].far!, first[i]);
      for (const j of base.idx) idx[w++] = j;
      if (v) for (const [kk, kind, size] of KINDS) mesh.getVertexBuffer(kind)?.updateDirectly(tail[kk].subarray(0, v * size), nFar * size);
      mesh.updateIndices(idx, 0, true); const sm = mesh.subMeshes[0]; sm.indexStart = 0; sm.indexCount = w; sm.verticesStart = 0; sm.verticesCount = total;
      nNear = pick.length; nFarNow = show.length; count = w / 3;
    },
    stats: () => ({ near: nNear, far: nFarNow, tris: count }),
    dispose() { mesh.dispose(); },
  };
}

/** The far mesh's triangles without the flat patches and the fountain the rich ground stands for. Pure. */
export function withoutFlat(pos: ArrayLike<number>, idx: ArrayLike<number>): number[] {
  const out: number[] = [], F = FOUNTAIN;
  for (let i = 0; i < idx.length; i += 3) {
    const v = [idx[i], idx[i + 1], idx[i + 2]], ys = v.map((k) => pos[k * 3 + 1]), flat = ys.every((y) => y >= 0 && y < 0.07) && Math.max(...ys) - Math.min(...ys) < 1e-6;
    const inside = v.every((k) => inRichRect(pos[k * 3], pos[k * 3 + 2], 0.01)), basin = ys.every((y) => y < 0.73) && v.every((k) => Math.abs(pos[k * 3] - F.x) < F.r + 0.01 && Math.abs(pos[k * 3 + 2] - F.z) < F.r + 0.01);
    if (!(inside && flat) && !basin) out.push(...v);
  }
  return out;
}

// ── the view ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The city's own plain materials, by name: they take the hour's light (walls, landmarks, props, the kits' meshes). */
const CITY_MAT = /^city_(?!rich_|sign)\w*mat$/;

export function mountRichCity(scene: Scene, parent: TransformNode, o: RichCityOpts): { stats(): Record<string, number>; dispose(): void } {
  const phone = o.tier === 'mobile', undo: Array<() => void> = [], U = newUniforms(), L = o.lights ?? null, doors = cityDoorsLive(cityDoorsOn());
  const sun = L?.sun ?? null, toward = sun ? sun.direction.clone().normalize().scale(-1) : new Vector3(-0.78, 0.53, 0.34).normalize();
  const own = <T extends { dispose(): void }>(x: T): T => { undo.push(() => x.dispose()); return x; };

  // the pictures: three grounds, painted once, and the light that reaches the ground
  const px = phone ? 256 : 512, aniso = phone ? 2 : 8, plants = naturePlan();
  const pave = own(rawTexture(scene, paintSurface('paving', px, phone ? 0.75 : 0.35).pixels, true, aniso)), grass = own(rawTexture(scene, paintSurface('grass', px / 2, 0.5).pixels, true, aniso)), grit = own(rawTexture(scene, paintSurface('dirt', phone ? 128 : 256, 0.3).pixels, true, aniso));
  const light = own(rawTexture(scene, paintCityShade([toward.x, toward.y, toward.z], shadeBuildings(doors), plants), false, 1));
  const sb = STREET_BUDGET[phone ? 'mobile' : 'desktop'], nb = NATURE_BUDGET[phone ? 'mobile' : 'desktop'];
  const leaves = own(rawTexture(scene, atlasOf(nb.atlasPx), false, phone ? 1 : 4)), wares = own(rawTexture(scene, streetAtlasOf(phone ? PHONE_STREET_PX : sb.atlasPx), false, phone ? 1 : 4));
  const gm = own(new PBRMaterial('city_rich_ground_mat', scene)); gm.metallic = 0; gm.roughness = 0.92; gm.albedoColor = Color3.White(); gm.environmentIntensity = 0.35; gm.backFaceCulling = false;
  new RichGroundPlugin(gm, U, { pave, grass, grit, light, plants: leaves, street: wares }, !phone);
  const stands: Stand[] = [
    ...streetPlan(doors).map((p): Stand => ({ near: streetGeo(p.kind, 'near'), far: streetGeo(p.kind, 'far'), what: STREET, x: p.x, z: p.z, yaw: p.yaw ?? 0, scale: p.scale ?? 1, tall: p.tall ?? 1, nearM: sb.nearM, cullM: p.kind === 'lamp' ? 190 : sb.smallCullM })),
    ...plants.map((p): Stand => { const c = KIND_CLASS[p.kind]; return { near: natureGeo(p.kind, 'near'), far: c === 'grass' ? null : natureGeo(p.kind, 'far'), what: PLANT, x: p.x, z: p.z, yaw: p.yaw ?? 0, scale: p.scale ?? 1, tall: p.tall ?? 1, nearM: c === 'tree' ? nb.treeNearM * (phone ? 0.8 : 1) : c === 'small' ? nb.smallNearM : nb.grassM, cullM: c === 'tree' ? 280 : 130 }; }),
    { near: mapStoneGeo(true), far: mapStoneGeo(false), what: STREET, ...MAP_STONE_AT, yaw: 0, scale: 1, tall: 1, nearM: 18, cullM: 160 },
  ];
  const base = groundBase(); skyBase(base);
  const rich = own(richMesh(scene, base, stands, phone ? 14000 : 56000)); rich.mesh.parent = parent; rich.mesh.material = gm;
  o.view.dropLamps(isRichPiece); undo.push(() => o.view.dropLamps(null));

  // the far mesh without the patches the rich ground stands for
  const far = scene.getMeshByName('city_far_ground') as Mesh | null, fp = far?.getVerticesData(VertexBuffer.PositionKind), fi = far?.getIndices();
  if (far && fp && fi) { const was = Array.from(fi); far.setIndices(withoutFlat(fp, fi)); undo.push(() => { if (!far.isDisposed()) far.setIndices(was); }); }

  // the walls keep their shapes and their tile; the shader draws over it
  const wall = new StandardMaterial('city_rich_wall_mat', scene); undo.push(() => { o.view.skinWalls(null); wall.diffuseTexture = null; wall.dispose(); }); wall.specularColor = new Color3(0.04, 0.04, 0.04); new RichWallPlugin(wall, U); o.view.skinWalls(wall);

  // the sky is in the rich mesh: the backdrop's goes, and its pictures give their memory back
  for (const n of ['bk_dome', 'bk_ring']) { const m = scene.getMeshByName(n); if (!m) continue; m.setEnabled(false); const mm = m.material as StandardMaterial | null, t = mm?.emissiveTexture; if (mm && t) { mm.emissiveTexture = null; mm.opacityTexture = null; t.dispose(); } }

  // ── the light: set for the hour, only when the hour has moved; the weather and the story's grey then lay their own share over it ──
  const cc = L?.pipeline?.imageProcessing?.colorCurves ?? null, ip = L?.pipeline?.imageProcessing ?? null;
  if (L && ip) { L.rest.exposure = ip.exposure = 1.12; ip.contrast = 1.26; L.rest.vignette = ip.vignetteWeight = 1.3; if (cc) { cc.globalSaturation = 6; cc.highlightsHue = 32; cc.highlightsDensity = 8; cc.shadowsHue = 222; cc.shadowsDensity = 10; } }
  const walls = new Map<StandardMaterial, Color3>(); let mats = -1, set = -99, cover = -1; const fill = new Color3(), k3 = new Color3();
  const scan = (): void => { mats = scene.materials.length; for (const m of scene.materials) if (m instanceof StandardMaterial && !walls.has(m) && !m.disableLighting && (CITY_MAT.test(m.name) || m === wall)) { if (m.isFrozen) m.unfreeze(); walls.set(m, m.emissiveColor.clone()); set = -99; } };
  const shine = (K: RichHour, c: number): void => {
    if (L) {
      L.sun.intensity = K.sunI; L.sun.diffuse = lin(K.sun); L.sun.specular = L.sun.diffuse; L.hemi.intensity = K.hemi; L.hemi.diffuse = lin(K.sky).scale(1.6); L.hemi.groundColor = lin(K.ground).scale(1.6);
      const body = scene.getLightByName('fel_body_hemi') as { diffuse: Color3; groundColor: Color3 } | null; if (body) { body.diffuse = Color3.Lerp(Color3.White(), L.hemi.diffuse, 0.5); body.groundColor = Color3.Lerp(Color3.White(), L.hemi.groundColor, 0.5); }
    }
    scene.fogMode = 2; scene.fogDensity = K.fog; scene.fogColor = Color3.FromHexString(K.haze); scene.clearColor.set(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b, 1);
    // plain walls: the sun's share scaled so that full light is just white, the rest from the sky
    Color3.FromHexString(K.fill).toLinearSpace().toGammaSpaceToRef(fill); const s = WALL_SUN / 5.6 * (K.sunI > 1 ? Math.sqrt(5.6 / K.sunI) : 1);
    k3.set(s, s, s); for (const [m, was] of walls) { m.diffuseColor = k3.clone(); m.emissiveColor = fill.add(was.scale(0.4)); }
    // where the sun does not reach, the ground keeps the sky's share of the light
    const up = Math.max(0.2, toward.y), sunL = K.sunI / Math.PI * up * lin(K.sun).toLuminance() * (1 - 0.8 * c), skyL = K.hemi * 1.6 * lin(K.sky).toLuminance() + 0.06 * K.env, share = skyL / (skyL + sunL);
    U.shade = [0.94, 0.98, 1.1, Math.min(1, share + 0.06)];
    U.lamp = [1, 0.62, 0.28, K.lamps]; const hz = lin(K.haze), sk = lin(K.sky), g = Color3.Lerp(hz, sk, 0.5); U.sky = [g.r, g.g, g.b, c];
    const t = Color3.FromHexString(K.tint), w = Color3.FromHexString(K.low); U.tint = [t.r, t.g, t.b, 1]; U.low = [w.r, w.g, w.b, 0]; U.stars = K.stars; U.day = Math.min(1, Math.max(0, (K.sunI - 1) / 4)) * (1 - 0.7 * c);
  };
  { const l = Math.hypot(toward.x, toward.z) || 1; U.sunDir = [-toward.x / l, -toward.z / l, 1.7 * l / Math.max(0.2, toward.y), 0]; U.to = [toward.x, toward.y, toward.z, 0]; }
  let beat = 0;   // said again now and then: Venice's own haze (zoneHaze) writes the air once, late, and with the clock off nothing else would put it right
  const calm = motionPolicy().reduced; let held: number | null = null;
  const md = (scene.metadata ??= {}) as { felRichCity?: { hold(h: number | null): void } }; md.felRichCity = { hold(h) { held = h; } }; undo.push(() => { delete md.felRichCity; });   // the picture rig holds an hour
  const step = (): void => {
    if (scene.materials.length !== mats) scan();
    const h = held ?? o.hour() ?? NO_CLOCK_HOUR, S = o.sky(), c = Math.round((S?.cover ?? 0) * 50) / 50;
    if (Math.abs(h - set) > 0.004 || c !== cover || ++beat > 90) { beat = 0; set = h; cover = c; shine(richLightAt(h), c); }
    U.time += calm ? 0 : Math.min(0.1, scene.getEngine().getDeltaTime() / 1000); U.wet = Math.min(1, (S?.rain ?? 0) * 1.4);
    const me = o.at(); U.who = [me.x, me.z, Math.max(0, 1 - me.y / 1.5), U.day * Math.max(0, 1 - me.y / 6)];
    
    // things and sky take the lights as they are this frame, so what the weather does to them it does here too
    if (L) { const s = L.sun.diffuse, k = L.sun.intensity, a = L.hemi.diffuse, g = L.hemi.groundColor, j = L.hemi.intensity; U.sunC = [s.r * k, s.g * k, s.b * k, 0]; U.ambS = [a.r * j, a.g * j, a.b * j, 0]; U.ambG = [g.r * j, g.g * j, g.b * j, 0]; }
    const hz = scene.fogColor; U.haze = [hz.r, hz.g, hz.b, 0];
    const cam = scene.activeCamera; if (!cam || !parent.isEnabled()) return; const e = cam.globalPosition; rich.update(e.x, e.z);
  };
  const obs = scene.onBeforeRenderObservable.add(step); if (obs) (obs as unknown as { felRich: boolean }).felRich = true;   /* the picture rig lets only these run on a frozen frame */ undo.push(() => scene.onBeforeRenderObservable.remove(obs)); step();
  console.info('[FEL-RICH] the rich city stands: Crossroads Court and the street to the market');
  return {
    stats: () => { const a = rich.stats(); return { near: a.near, far: a.far, tris: a.tris, hour: set, cover }; },
    dispose() { for (const u of undo.splice(0).reverse()) { try { u(); } catch { /* the scene went first */ } } },
  };
}
