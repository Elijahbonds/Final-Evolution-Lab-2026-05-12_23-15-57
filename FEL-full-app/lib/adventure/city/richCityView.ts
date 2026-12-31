/**
 * THE RICH CITY: what is drawn (richCity.ts says what this is). At Crossroads Court, on a phone: the ground is one draw, all the
 * street furniture one, all the plants one. They take the place of the dressing kit's three meshes there and of today's lamp
 * posts. The sky takes the place of the backdrop's dome, and its picture's memory.
 *
 * Near and far shapes of the street and nature sets sit in one mesh a set: the far shapes are laid once, a pool at the end holds
 * the few near ones, refilled when you have moved a step; so a set is one draw whatever stands in it.
 */
import { Color3, Mesh, PBRMaterial, StandardMaterial, Texture, Vector3, VertexBuffer, VertexData, type Material, type Scene, type TransformNode } from '@babylonjs/core';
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
import { RichGroundPlugin, RichPropPlugin, RichSkyPlugin, RichWallPlugin, newUniforms } from './richCityShade';

/** With the clock off it is mid afternoon. */
const NO_CLOCK_HOUR = 15;
/** The ground lies this high: over the flat patches of the pieces next door that reach in (0.03 at most), under the rings (0.08). */
export const RICH_GROUND_Y = 0.05;
/** Where the sky's photograph has its sun, a share of the way round (read off the picture), and its height there (degrees). */
const SKY_SUN_U = 1245 / 1536, SKY_SUN_E = 24.6;
/** The street set's sheet on a phone: half its own size, to stay inside the city's picture memory (88 MB). */
const PHONE_STREET_PX = 256;
/** The city's plain walls are lit in screen space: this is the sun's and the sky's share of a wall in full light. [TUNE] */
const WALL_SUN = 0.72;

const lin = (hex: string): Color3 => Color3.FromHexString(hex).toLinearSpace();

// ── one mesh for a whole set ──────────────────────────────────────────────────────────────────────────────────────────

interface Stand { near: GeoData; far: GeoData | null; x: number; z: number; yaw: number; scale: number; tall: number; nearM: number; cullM: number }
interface Pack { pos: Float32Array; nor: Float32Array; uv: Float32Array; col: Float32Array; mv: Float32Array }
const KINDS = [['pos', VertexBuffer.PositionKind, 3], ['nor', VertexBuffer.NormalKind, 3], ['uv', VertexBuffer.UVKind, 2], ['col', VertexBuffer.ColorKind, 4], ['mv', 'rcMove', 2]] as const;
const newPack = (n: number): Pack => ({ pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), col: new Float32Array(n * 4), mv: new Float32Array(n * 2) });

/** A shape stood in its place, written at vertex `at`. `glow`: the set's second uv is a shine and a glow (street), else a leaf's flutter. */
function lay(p: Pack, at: number, g: GeoData, s: Stand, glow: boolean): void {
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw), v = g.positions.length / 3, sy = s.scale * s.tall;
  for (let i = 0; i < v; i++) {
    const x = g.positions[i * 3], y = g.positions[i * 3 + 1], z = g.positions[i * 3 + 2], nx = g.normals[i * 3], nz = g.normals[i * 3 + 2], o = at + i;
    p.pos[o * 3] = s.x + (x * c + z * n) * s.scale; p.pos[o * 3 + 1] = y * sy + RICH_GROUND_Y - 0.02; p.pos[o * 3 + 2] = s.z + (z * c - x * n) * s.scale;
    p.nor[o * 3] = nx * c + nz * n; p.nor[o * 3 + 1] = g.normals[i * 3 + 1]; p.nor[o * 3 + 2] = nz * c - nx * n;
    p.uv[o * 2] = g.uvs[i * 2]; p.uv[o * 2 + 1] = g.uvs[i * 2 + 1];
    p.col.set([g.colors[i * 4], g.colors[i * 4 + 1], g.colors[i * 4 + 2], 1], o * 4);
    p.mv[o * 2] = glow ? 0 : g.colors[i * 4 + 3] * 0.8; p.mv[o * 2 + 1] = glow ? g.uvs2[i * 2 + 1] : g.uvs2[i * 2] > 0 ? -1 : 0;   // a leaf: light comes through it
  }
}

interface SetMesh { mesh: Mesh; update(x: number, z: number, force?: boolean): void; stats(): { near: number; far: number; tris: number }; dispose(): void }
function setMesh(scene: Scene, name: string, stands: readonly Stand[], material: Material, glow: boolean, pool: number): SetMesh {
  const fars = stands.map((s) => s.far), nFar = fars.reduce((a, g) => a + (g ? g.positions.length / 3 : 0), 0), total = nFar + pool, p = newPack(total), base: number[] = [];
  let at = 0; stands.forEach((s, i) => { base.push(at); const g = fars[i]; if (g) { lay(p, at, g, s, glow); at += g.positions.length / 3; } });
  const mesh = new Mesh(name, scene);
  for (const [k, kind, size] of KINDS) mesh.setVerticesData(kind, p[k], true, size);
  const maxIdx = fars.reduce((a, g) => a + (g ? g.indices.length : 0), 0) + pool * 6, idx = new Uint32Array(maxIdx);
  mesh.setIndices(idx, total, true); mesh.material = material; mesh.isPickable = false; mesh.freezeWorldMatrix(); mesh.refreshBoundingInfo(); mesh.doNotSyncBoundingInfo = true;
  // the box is the far shapes' and the pool's zeroes: set it from where things stand
  const xs = stands.map((s) => s.x), zs = stands.map((s) => s.z); mesh.setBoundingInfo(new (mesh.getBoundingInfo().constructor as new (a: Vector3, b: Vector3) => ReturnType<Mesh['getBoundingInfo']>)(new Vector3(Math.min(...xs) - 5, 0, Math.min(...zs) - 5), new Vector3(Math.max(...xs) + 5, 15, Math.max(...zs) + 5)));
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
      pick.sort((a, b) => a - b); show.sort((a, b) => a - b); const k = `${pick.join()}|${show.length}|${show[0] ?? ''}`; if (k === key && !force) return; key = k;
      let v = 0, w = 0; const put = (g: GeoData, b: number): void => { for (let j = 0; j < g.indices.length; j++) idx[w++] = g.indices[j] + b; };
      for (const i of show) put(stands[i].far!, base[i]);
      for (const i of pick) { lay(tail, v, stands[i].near, stands[i], glow); put(stands[i].near, nFar + v); v += stands[i].near.positions.length / 3; }
      if (v) for (const [kk, kind, size] of KINDS) mesh.getVertexBuffer(kind)?.updateDirectly(tail[kk].subarray(0, v * size), nFar * size);
      mesh.updateIndices(idx, 0, true); const sm = mesh.subMeshes[0]; sm.indexStart = 0; sm.indexCount = w; sm.verticesStart = 0; sm.verticesCount = total;
      nNear = pick.length; nFarNow = show.length; count = w / 3; mesh.setEnabled(w > 0);
    },
    stats: () => ({ near: nNear, far: nFarNow, tris: count }),
    dispose() { mesh.dispose(); },
  };
}

// ── the ground's shape, and the far mesh without what it replaces ─────────────────────────────────────────────────────

function groundMesh(scene: Scene): Mesh {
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
  const m = new Mesh('city_rich_ground', scene), d = new VertexData(); d.positions = P; d.normals = N; d.indices = I; d.applyToMesh(m);
  m.isPickable = false; m.receiveShadows = true; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; return m;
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

function skyDome(scene: Scene, phone: boolean, toward: Vector3): { mesh: Mesh; tex: Texture; mat: StandardMaterial } {
  const P: number[] = [], U: number[] = [], I: number[] = [], nu = 48, nv = 20, r = 900, E0 = -6, E1 = 90, sun = Math.asin(toward.y) * 180 / Math.PI, turn = Math.atan2(toward.x, toward.z) - SKY_SUN_U * Math.PI * 2;
  // the picture's sun stands at 24.6 degrees, the city's where it stands: heights are eased so that the two meet
  const inPicture = (e: number): number => (e <= 0 ? e : e < sun ? e * SKY_SUN_E / sun : SKY_SUN_E + (e - sun) * (90 - SKY_SUN_E) / (90 - sun));
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = i / nu * Math.PI * 2 + turn, d = E0 + (E1 - E0) * (j / nv) ** 1.5, e = d * Math.PI / 180;
    P.push(Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, Math.cos(a) * Math.cos(e) * r); U.push(i / nu, (inPicture(d) - E0) / (E1 - E0));
    if (i < nu && j < nv) { const k = j * (nu + 1) + i; I.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
  }
  const m = new Mesh('city_rich_dome', scene), v = new VertexData(); v.positions = P; v.uvs = U; v.indices = I; v.applyToMesh(m);
  const mat = new StandardMaterial('city_rich_dome_m', scene), t = new Texture(`/art/showcase/${phone ? 'phone' : 'desk'}/sky.webp`, scene, phone, true, phone ? Texture.BILINEAR_SAMPLINGMODE : Texture.TRILINEAR_SAMPLINGMODE); t.wrapV = Texture.CLAMP_ADDRESSMODE;
  mat.disableLighting = true; mat.emissiveTexture = t; mat.diffuseColor = Color3.Black(); mat.specularColor = Color3.Black(); mat.backFaceCulling = false; mat.fogEnabled = false; mat.disableDepthWrite = true;
  m.material = mat; m.infiniteDistance = true; m.isPickable = false; m.applyFog = false; m.alwaysSelectAsActiveMesh = true; m.receiveShadows = false; return { mesh: m, tex: t, mat };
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
  const gm = own(new PBRMaterial('city_rich_ground_mat', scene)); gm.metallic = 0; gm.roughness = 0.92; gm.albedoColor = Color3.White(); gm.environmentIntensity = 0.35;
  new RichGroundPlugin(gm, U, { pave, grass, grit, light }, !phone);
  const ground = own(groundMesh(scene)); ground.parent = parent; ground.material = gm;

  // the far mesh without the patches the rich ground stands for
  const far = scene.getMeshByName('city_far_ground') as Mesh | null, fp = far?.getVerticesData(VertexBuffer.PositionKind), fi = far?.getIndices();
  if (far && fp && fi) { const was = Array.from(fi); far.setIndices(withoutFlat(fp, fi)); undo.push(() => { if (!far.isDisposed()) far.setIndices(was); }); }

  // what stands on it
  const prop = (name: string, tex: Texture | ReturnType<typeof rawTexture>): StandardMaterial => { const m = own(new StandardMaterial(name, scene)); m.diffuseTexture = tex; m.specularColor = new Color3(0.06, 0.06, 0.06); m.backFaceCulling = false; m.twoSidedLighting = true; tex.hasAlpha = true; m.transparencyMode = 1; m.alphaCutOff = 0.4; new RichPropPlugin(m, U); return m; };
  const sb = STREET_BUDGET[phone ? 'mobile' : 'desktop'], nb = NATURE_BUDGET[phone ? 'mobile' : 'desktop'];
  const streetMat = prop('city_rich_street_mat', own(rawTexture(scene, streetAtlasOf(phone ? PHONE_STREET_PX : sb.atlasPx), false, phone ? 1 : 4))), plantMat = prop('city_rich_plant_mat', own(rawTexture(scene, atlasOf(nb.atlasPx), false, phone ? 1 : 4)));
  // venue_props_*: on the light rig's never-cast list, as today's lamps are (their shade is in the ground's picture)
  const street = own(setMesh(scene, 'venue_props_city_rich_street', streetPlan(doors).map((p) => ({ near: streetGeo(p.kind, 'near'), far: streetGeo(p.kind, 'far'), x: p.x, z: p.z, yaw: p.yaw ?? 0, scale: p.scale ?? 1, tall: p.tall ?? 1, nearM: sb.nearM, cullM: p.kind === 'lamp' ? 190 : sb.smallCullM })), streetMat, true, phone ? 5000 : 16000));
  const nature = own(setMesh(scene, 'venue_props_city_rich_plants', plants.map((p) => { const c = KIND_CLASS[p.kind]; return { near: natureGeo(p.kind, 'near'), far: c === 'grass' ? null : natureGeo(p.kind, 'far'), x: p.x, z: p.z, yaw: p.yaw ?? 0, scale: p.scale ?? 1, tall: p.tall ?? 1, nearM: c === 'tree' ? nb.treeNearM * (phone ? 0.8 : 1) : c === 'small' ? nb.smallNearM : nb.grassM, cullM: Infinity }; }), plantMat, false, phone ? 9000 : 40000));
  for (const m of [street.mesh, nature.mesh]) m.parent = parent;
  o.view.dropLamps(isRichPiece); undo.push(() => o.view.dropLamps(null));

  // the walls keep their shapes and their tile; the shader draws over it
  const wall = new StandardMaterial('city_rich_wall_mat', scene); undo.push(() => { o.view.skinWalls(null); wall.diffuseTexture = null; wall.dispose(); }); wall.specularColor = new Color3(0.04, 0.04, 0.04); new RichWallPlugin(wall, U); o.view.skinWalls(wall);

  // the sky: ours for the backdrop's, whose pictures give their memory back
  const sky = skyDome(scene, phone, toward); own(sky.tex); own(sky.mat); own(sky.mesh); new RichSkyPlugin(sky.mat, U);
  sky.tex.onLoadObservable.addOnce(() => { for (const n of ['bk_dome', 'bk_ring']) { const m = scene.getMeshByName(n); if (!m) continue; m.setEnabled(false); const mm = m.material as StandardMaterial | null, t = mm?.emissiveTexture; if (mm && t) { mm.emissiveTexture = null; mm.opacityTexture = null; t.dispose(); } } });

  // ── the light: set for the hour, only when the hour has moved; the weather and the story's grey then lay their own share over it ──
  const cc = L?.pipeline?.imageProcessing?.colorCurves ?? null, ip = L?.pipeline?.imageProcessing ?? null;
  if (L && ip) { L.rest.exposure = ip.exposure = 1.12; ip.contrast = 1.26; L.rest.vignette = ip.vignetteWeight = 1.3; if (cc) { cc.globalSaturation = 6; cc.highlightsHue = 32; cc.highlightsDensity = 8; cc.shadowsHue = 222; cc.shadowsDensity = 10; } }
  const walls = new Map<StandardMaterial, Color3>(); let mats = -1, set = -99, cover = -1; const fill = new Color3(), k3 = new Color3();
  const scan = (): void => { mats = scene.materials.length; for (const m of scene.materials) if (m instanceof StandardMaterial && !walls.has(m) && !m.disableLighting && (CITY_MAT.test(m.name) || m === streetMat || m === plantMat || m === wall)) { if (m.isFrozen) m.unfreeze(); walls.set(m, m === streetMat || m === plantMat ? Color3.Black() : m.emissiveColor.clone()); set = -99; } };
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
    const t = Color3.FromHexString(K.tint), w = Color3.FromHexString(K.low); U.tint = [t.r, t.g, t.b, 1]; U.low = [w.r, w.g, w.b, K.lowK]; U.stars = K.stars; U.day = Math.min(1, Math.max(0, (K.sunI - 1) / 4)) * (1 - 0.7 * c);
  };
  { const l = Math.hypot(toward.x, toward.z) || 1; U.sunDir = [-toward.x / l, -toward.z / l, 1.7 * l / Math.max(0.2, toward.y), 0]; }
  const calm = motionPolicy().reduced; let held: number | null = null;
  const md = (scene.metadata ??= {}) as { felRichCity?: { hold(h: number | null): void } }; md.felRichCity = { hold(h) { held = h; } }; undo.push(() => { delete md.felRichCity; });   // the picture rig holds an hour
  const step = (): void => {
    if (scene.materials.length !== mats) scan();
    const h = held ?? o.hour() ?? NO_CLOCK_HOUR, S = o.sky(), c = Math.round((S?.cover ?? 0) * 50) / 50;
    if (Math.abs(h - set) > 0.004 || c !== cover) { set = h; cover = c; shine(richLightAt(h), c); }
    U.time += calm ? 0 : Math.min(0.1, scene.getEngine().getDeltaTime() / 1000); U.wet = Math.min(1, (S?.rain ?? 0) * 1.4);
    const me = o.at(); U.who = [me.x, me.z, Math.max(0, 1 - me.y / 1.5), U.day * Math.max(0, 1 - me.y / 6)];
    const cam = scene.activeCamera; if (!cam || !parent.isEnabled()) return; const e = cam.globalPosition; street.update(e.x, e.z); nature.update(e.x, e.z);
  };
  const obs = scene.onBeforeRenderObservable.add(step); if (obs) (obs as unknown as { felRich: boolean }).felRich = true;   /* the picture rig lets only these run on a frozen frame */ undo.push(() => scene.onBeforeRenderObservable.remove(obs)); step();
  console.info('[FEL-RICH] the rich city stands: Crossroads Court and the street to the market');
  return {
    stats: () => { const a = street.stats(), b = nature.stats(); return { streetNear: a.near, streetFar: a.far, streetTris: a.tris, plantsNear: b.near, plantsFar: b.far, plantTris: b.tris, hour: set, cover }; },
    dispose() { for (const u of undo.splice(0).reverse()) { try { u(); } catch { /* the scene went first */ } } },
  };
}
