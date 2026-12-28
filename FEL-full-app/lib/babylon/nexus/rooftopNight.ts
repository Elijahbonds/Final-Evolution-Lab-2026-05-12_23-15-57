// THE NIGHT ROOFTOP, A REAL NIGHT (owner 2026-12-26: "should Night Rooftop get darker?" -> "Yes"; docs/OWNER-DECISIONS.md).
// `court.rooftopNight`, on since 2026-12-27 (owner, shown the pictures: "I like them. Turn it on"); 0 = the lilac floodlit evening it was.
//
// Earlier passes (courtHours.ts, the note over COURT_HOURS) darkened the LIGHT three ways and gave each up: one key lights the players, the
// ball, the floor and the walls, so a darker key took the ball and the lines down with the place. This leaves the players' light where it is
// (the key's strength, the fill, the exposure, the image light: a face reads exactly as bright as before) and takes the PLACE down instead:
//   · the sky's two colours and the air;
//   · each of the place's materials gives back a smaller share of the same light (PBR directIntensity / environmentIntensity: two uniforms,
//     no recompile). What shines by itself (windows, neon, bulbs) keeps its light, so the city stays lit;
//   · the court lies in a pool of lamplight: bright under the hoop, falling off to the edges, painted into the canvas the floor already has;
//   · four lamp heads on two masts stand behind the hoop, in the picture, on the side the light comes from.
// The numbers are new on 2026-12-26 and ship behind the knob until the owner has seen pictures.
import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, StandardMaterial, TransformNode, VertexBuffer, type AbstractMesh, type Material, type Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import type { CourtHour } from '../scene/courtHours';
import type { Environment } from './NexusWebScene';

/** `court.rooftopNight`'s shipped value. 1 = a real night (owner 2026-12-27). */
export const ROOFTOP_NIGHT = 1;
export function rooftopNightOn(): boolean { return feel('court.rooftopNight', ROOFTOP_NIGHT) >= 0.5; }

/** The light at night, on every hoops mode the rooftop is picked in (1v1, 3v3 and 3-Point had the rooftop's hour; the Dunk had the beach's
 *  golden hour under a night sky). Sun strength, fill strength, exposure and direction are COURT_HOURS.rooftop's own numbers. */
export const ROOFTOP_NIGHT_HOUR: CourtHour = {
  hour: 'late night, under the court lamps',
  light: {
    sun: '#fff0dc', sunIntensity: 2.7, sunDir: [-0.5, -0.82, -0.35], sky: '#a9b2dc', ground: '#1a1a2c', hemiIntensity: 0.3,
    exposure: 1.38, contrast: 1.38, clearColor: '#04060c', bloomThreshold: 0.7, bloomWeight: 0.18,
    vignetteColor: [0, 0, 0.03, 0], vignetteWeight: 2.2,
    curves: { globalSat: 6, highlightsHue: 40, highlightsDensity: 8, highlightsSat: 0, shadowsHue: 235, shadowsDensity: 18, shadowsSat: 4 },
  },
  kicker: { color: '#dfe6ff', intensity: 1.9 },
  sky: { disc: false, glow: 0, haze: '#121832', hazeAmt: 0.2, clouds: false },
  dusk: null,   // it is night from the first frame: nothing moves over a game
};

/** What replaces the rooftop's sky colours, air and fill (COURT_LOCATIONS.rooftop.environment). */
export const ROOFTOP_NIGHT_SKY: Pick<Environment, 'skyTop' | 'skyBottom' | 'fogColor' | 'ambient'> = { skyTop: '#02040c', skyBottom: '#10152e', fogColor: '#080b18', ambient: 0.3 };

/** The share of the light each part of the place gives back (1 = as before). */
export const NIGHT_SHARE = { set: 0.2, floor: 0.7 } as const;
/** The lamplight painted into the floor: full strength this near the hoop (share of the canvas), and how dark the far corners go. */
export const LAMP_POOL = { from: 0.28, to: 0.95, dark: 0.55, atV: 0.24 } as const;

/** Pure drawing: the court's paint falls off away from the lamps over the hoop. The lines dim with the floor, so their contrast stays. */
export function drawLampPool(g: CanvasRenderingContext2D, S: number, P: { from: number; to: number; dark: number; atV: number } = LAMP_POOL): void {
  const f = g.createRadialGradient(S / 2, S * P.atV, S * P.from, S / 2, S * P.atV, S * P.to);
  f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, `rgba(0,0,0,${P.dark})`);
  g.globalAlpha = 1; g.fillStyle = f; g.fillRect(0, 0, S, S);
}

/** Pure: is this one of the rooftop's own things (its deck, kerb, posts, gear, fences)? Never the court, the hoop, the ball or a body. */
export const isRooftopSet = (names: readonly string[]): boolean =>
  names.some((n) => /^(venue_surround|loc_rooftop|venue_structures|venue_props_)/.test(n)) && !names.some((n) => /hoop|loc_rooftop_lamp/.test(n));

export interface RooftopNightHandle { /** Take in what has been added under the root since (the kit's fences and the gear stream in). */ dim(): number }

/** The pool of lamplight on the floor's own canvas. After the wear pass: it chips the lines back to the plain floor colour. */
function paintLampPool(root: TransformNode): void {
  const mat = root.getChildMeshes(false).find((m) => m.name === 'venue_ground')?.material, tex = mat instanceof PBRMaterial ? mat.albedoTexture : null;
  const g = tex instanceof DynamicTexture ? tex.getContext() as CanvasRenderingContext2D | null : null;
  if (!g || typeof g.createRadialGradient !== 'function') return;
  drawLampPool(g, (tex as DynamicTexture).getSize().width); (tex as DynamicTexture).update(false);
}
/** Take the place down to a night: the set's materials now and again at `dim()`, the floor's share, and the lamps behind the hoop. */
export function mountRooftopNight(scene: Scene, root: TransformNode, court: { minX: number; maxX: number; minZ: number }): RooftopNightHandle {
  const seen = new WeakSet<Material>();
  const share = (m: Material | null, k: number): void => {
    if (!m || seen.has(m)) return;
    seen.add(m);
    if (m.isFrozen) { m.unfreeze(); scene.executeWhenReady(() => { if (!root.isDisposed()) m.freeze(); }); }   // a frozen material takes a new number only once it is thawed
    if (m instanceof PBRMaterial) { m.directIntensity *= k; m.environmentIntensity *= k; }
    else if (m instanceof StandardMaterial && !m.disableLighting && Math.max(m.diffuseColor.r, m.diffuseColor.g, m.diffuseColor.b) > 0.1) m.diffuseColor = m.diffuseColor.scale(k);   // (the towers are near black already; darker, the rig's black-material rescue would paint them grey)
  };
  const names = (m: AbstractMesh): string[] => { const out: string[] = []; let n: { name: string; parent: unknown } | null = m; while (n && n !== (root as unknown)) { out.push(n.name); n = n.parent as typeof n; } return out; };
  const dim = (): number => {
    let n = 0;
    for (const m of root.getChildMeshes(false)) {
      if (m.name === 'venue_ground') share(m.material, NIGHT_SHARE.floor);
      else if (isRooftopSet(names(m))) { share(m.material, NIGHT_SHARE.set); n++; }
    }
    return n;
  };
  buildLamps(scene, root, court);
  paintLampPool(root);
  dim();
  return { dim };
}

/** Two masts behind the baseline with two lamp heads each, and the glow round each head (drawn on phones too, which mount no glow layer).
 *  Three draws: the masts, the heads, the glow. */
function buildLamps(scene: Scene, root: TransformNode, court: { minX: number; maxX: number; minZ: number }): void {
  const holder = new TransformNode('loc_rooftop_lamps', scene); holder.parent = root;
  const z = Math.max(court.minZ - 6, -17.5), y = 6, masts: Mesh[] = [], heads: Mesh[] = [], glows: Mesh[] = [];
  for (const side of [-1, 1]) {
    const x = side * (court.maxX - court.minX) * 0.5 * 1.02;
    const mast = MeshBuilder.CreateCylinder('m', { height: y, diameterTop: 0.14, diameterBottom: 0.22, tessellation: 8 }, scene); mast.position.set(x, y / 2, z); masts.push(mast);
    const arm = MeshBuilder.CreateBox('m', { width: 2.5, height: 0.12, depth: 0.12 }, scene); arm.position.set(x, y, z); masts.push(arm);
    for (const dx of [-0.75, 0.75]) {
      const back = MeshBuilder.CreateBox('m', { width: 1.2, height: 0.62, depth: 0.24 }, scene); back.position.set(x + dx, y - 0.1, z); back.rotation.x = 0.35; masts.push(back);
      const head = MeshBuilder.CreateBox('h', { width: 1.06, height: 0.48, depth: 0.05 }, scene); head.position.set(x + dx, y - 0.16, z + 0.14); head.rotation.x = 0.35; heads.push(head);
    }
    const glow = MeshBuilder.CreateDisc('g', { radius: 2.3, tessellation: 24, sideOrientation: Mesh.DOUBLESIDE }, scene);
    const pos = glow.getVerticesData(VertexBuffer.PositionKind)!, col: number[] = [];
    for (let i = 0; i < pos.length; i += 3) { const r = Math.hypot(pos[i], pos[i + 1]) / 2.3; col.push(1, 1, 1, r < 0.5 ? 0.55 : 0); }
    glow.setVerticesData(VertexBuffer.ColorKind, col); glow.position.set(x, y - 0.12, z + 0.3); glows.push(glow);
  }
  const put = (list: Mesh[], name: string, mat: Material): Mesh | null => {
    const one = Mesh.MergeMeshes(list, true, true);
    if (!one) return null;
    one.name = name; one.material = mat; one.parent = holder; one.isPickable = false; one.freezeWorldMatrix();
    return one;
  };
  const steel = new PBRMaterial('loc_rooftop_lamp_steel', scene); steel.albedoColor = Color3.FromHexString('#3a3e48'); steel.metallic = 0.2; steel.roughness = 0.7; steel.directIntensity = 0.3; steel.environmentIntensity = 0.3;
  const lit = new StandardMaterial('loc_rooftop_lamp_lit', scene); lit.disableLighting = true; lit.emissiveColor = Color3.FromHexString('#fff3dc'); lit.specularColor = Color3.Black();
  const halo = new StandardMaterial('loc_rooftop_lamp_halo', scene); halo.disableLighting = true; halo.emissiveColor = Color3.FromHexString('#ffe2b4').scale(0.8); halo.specularColor = Color3.Black(); halo.alphaMode = 1; halo.disableDepthWrite = true; halo.alpha = 0.99;
  put(masts, 'loc_rooftop_lamp_masts', steel); put(heads, 'loc_rooftop_lamp_heads', lit);
  const g = put(glows, 'loc_rooftop_lamp_glow', halo); if (g) { g.hasVertexAlpha = true; g.receiveShadows = false; }
  holder.onDisposeObservable.add(() => { steel.dispose(); lit.dispose(); halo.dispose(); });
}
