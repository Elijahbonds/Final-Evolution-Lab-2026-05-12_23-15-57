/**
 * WAVE 8 (docs/PASS-LEDGER.md, loose ends of pass 15) — KIT PROPS: a few of the dressing kit's pieces stood at points of the
 * map by something that changes while you play (a World Event's steps, a venue's hype), where the kit itself (cityDressKit.ts)
 * dresses whole districts once.
 *
 *   a PROP RULE   one kit piece (any DressPiece: a lantern, a bollard, a sign, a pole, a bench, paint) and the map point its
 *                 coordinates are measured from. Built by the kit's own builder (`kitPiece`), so a prop is the same boxes and
 *                 quads as the dressing: vertex colour, no texture, no file, no model, no collider.
 *   a LAYER       a palette and its rules in the order they matter (the first is kept longest). Two layers: `events`, `hype`.
 *   the VIEW      ONE per scene, shared by both layers: at most TWO meshes (`city_kit_props_near`, lit; `city_kit_props_glow`,
 *                 unlit lamps) and two materials, rebuilt only when a layer, the player's piece or the room left changes.
 *
 * NEAR ONLY. A rule is drawn only when its piece is near by the kit's own rule (cityDressKit.kitNearAt: a phone its 3 × 3
 * ring, a desktop every piece that is not far).
 * THE CAPS. Props share the kit's triangle cap: the room is KIT_MAX_TRIS less what the mounted kit draws now
 * (cityKitHost.kitTrisLive), and never more than KIT_PROPS_MAX_TRIS. A rule that does not fit is left out WHOLE, with every
 * rule after it (so a row of countdown lamps is never drawn short), and `stats().cut` says how many.
 *
 * NOT FINAL ART: these are vertex-colour stand-ins, as all of the kit's scenery is. Nobody has seen them.
 * Nothing here reads a switch: whoever sets a layer is behind its own (`city.worldEvents`; `rep.hype` with a dressing switch).
 */
import { Color3, StandardMaterial, type Mesh, type Scene, type TransformNode } from '@babylonjs/core';
import { cellKey, cityDistrictAt, cityTiersAround, pieceAt, ringsFor, type CityCell } from './cityLayout';
import { DOORS_OFF, type DoorsOn } from './cityDoors';
import { KIT_GLOW, KIT_MAX_TRIS, kitPiece, newKitGeometry, type DistrictDressSpec, type DressPiece, type KitGeometry } from './cityDressKit';
import { kitTrisLive } from './cityKitHost';

export interface PropRule {
  /** The map point (x, z) the piece's coordinates are measured from (`['mid', n]` = n metres from it). */
  at: readonly [number, number];
  piece: DressPiece;
  /** The phone's cut, as a kit rule's: false = not on a phone; an object = fields of the piece replaced on a phone. */
  lite?: false | Readonly<Record<string, unknown>>;
  /** Rules next to each other with the same group are one thing (two rows of one countdown): all of them fit, or none is drawn. */
  group?: string;
}
export interface PropLayer { palette: Readonly<Record<string, string>>; rules: readonly PropRule[] }
export type PropLayerName = 'events' | 'hype';
/** The order the layers are fitted in: an event you are in the middle of comes before a poster. */
export const PROP_LAYERS: readonly PropLayerName[] = ['events', 'hype'];

/** What the props add to a frame at most, whatever is set: draws, active meshes, materials, textures. */
export const KIT_PROPS_ADDS = { draws: 2, meshes: 2, materials: 2, textures: 0 } as const;
/** assumption: the most triangles the props may draw near the player (both meshes), per tier. Unseen, unmeasured. */
export const KIT_PROPS_MAX_TRIS = { mobile: 480, desktop: 700 } as const;

const tierKey = (tier: string): 'mobile' | 'desktop' => (tier === 'mobile' ? 'mobile' : 'desktop');
export const propTris = (g: Pick<KitGeometry, 'near' | 'glow'>): number => (g.near.idx.length + g.glow.idx.length) / 3;

const specOf = (layer: PropLayer, rules: readonly PropRule[], district: string): DistrictDressSpec => ({
  district, knob: 'kit props', identity: { palette: 'props', motif: 'props' }, palette: layer.palette,
  // clear: false = every piece exactly where its rule says. The keep-out is held by the DATA's tests (cityKitProps.test.ts), not
  // by dropping a prop at run time: a lantern you are told to light must be there.
  clear: false, maxTris: { ...KIT_PROPS_MAX_TRIS },
  rules: rules.map((r) => ({ on: 'all' as const, frame: { at: r.at }, piece: r.piece, ...(r.lite !== undefined ? { lite: r.lite } : {}) })),
});
const cellOf = (r: PropRule): CityCell | null => pieceAt(r.at[0], r.at[1]);

/** The geometry of some rules of one layer (near and glow; a prop casts no foot shadow: a foot would be a third mesh). */
export function propGeometry(layer: PropLayer, rules: readonly PropRule[] = layer.rules, lite = false, doors: DoorsOn = DOORS_OFF, out: KitGeometry = newKitGeometry()): KitGeometry {
  const byCell = new Map<string, { cell: CityCell; rules: PropRule[] }>();
  for (const r of rules) {
    const c = cellOf(r);
    if (!c) continue;
    const k = cellKey(c[0], c[1]);
    let e = byCell.get(k);
    if (!e) { e = { cell: c, rules: [] }; byCell.set(k, e); }
    e.rules.push(r);
  }
  for (const e of byCell.values()) {
    const mid = e.rules[0].at;
    kitPiece(out, specOf(layer, e.rules, cityDistrictAt(mid[0], mid[1])?.id ?? ''), e.cell[0], e.cell[1], doors, lite);
  }
  out.feet.length = 0;
  return out;
}

export interface PropsFit { geo: KitGeometry; tris: number; kept: number; cut: number; far: number }
/**
 * Pure: the layers fitted to a player at (x, z) on a tier with `room` triangles left. Far rules are left out (`far`); near
 * rules are taken in order, layer by layer, until one does not fit; that one and every rule after it are `cut`.
 */
export function fitProps(layers: ReadonlyArray<PropLayer | null | undefined>, x: number, z: number, tier: string, room: number, doors: DoorsOn = DOORS_OFF): PropsFit {
  const lite = tier === 'mobile', tiers = cityTiersAround(x, z, ringsFor(tier));
  const near = (r: PropRule): boolean => { const c = cellOf(r); if (!c) return false; const t = tiers.get(cellKey(c[0], c[1])) ?? 'far'; return lite ? t === 'full' : t !== 'far'; };
  const geo = newKitGeometry();
  let tris = 0, kept = 0, cut = 0, far = 0, full = false;
  for (const layer of layers) {
    if (!layer) continue;
    const keep: PropRule[] = [];
    for (let i = 0; i < layer.rules.length;) {
      // one unit: a rule, or the run of rules that share its group
      const unit: PropRule[] = [layer.rules[i++]];
      while (unit[0].group && i < layer.rules.length && layer.rules[i].group === unit[0].group) unit.push(layer.rules[i++]);
      const live = unit.filter((r) => !(lite && r.lite === false));   // the phone's cut is not a budget cut
      if (!live.length) continue;
      if (!live.every(near)) { far += live.length; continue; }
      if (full) { cut += live.length; continue; }
      const t = propTris(propGeometry(layer, live, lite, doors));
      if (tris + t > room) { full = true; cut += live.length; continue; }
      tris += t; kept += live.length; keep.push(...live);
    }
    if (keep.length) propGeometry(layer, keep, lite, doors, geo);
  }
  return { geo, tris, kept, cut, far };
}

/** The triangles left for props now: the kit's cap less what the mounted kit draws, and never more than the props' own cap. */
export function propRoom(tier: string, kitTris: number = kitTrisLive()): number {
  const k = tierKey(tier);
  return Math.max(0, Math.min(KIT_PROPS_MAX_TRIS[k], KIT_MAX_TRIS[k] - Math.max(0, kitTris)));
}

export interface KitPropsView {
  /** Set a layer. `key` names what it shows: the layer is rebuilt (`make` is called) only when the key changes. Null key = none. */
  set(name: PropLayerName, key: string | null, make?: () => PropLayer | null): void;
  /** Where the player is, and whether everything is hidden (inside a room; left out = as it was). Rebuilds the meshes only
   *  when something changed. */
  sync(x: number, z: number, hidden?: boolean): void;
  stats(): { meshes: number; tris: number; kept: number; cut: number; far: number; builds: number; room: number; layers: PropLayerName[] };
  /** Let go: the last holder's release disposes the meshes and the materials. */
  release(): void;
}

interface Shared { view: KitPropsView; refs: number }
const shared = new WeakMap<Scene, Shared>();

/** The scene's one props view (made on the first ask, shared after). Every `acquireKitProps` needs one `release()`. */
export function acquireKitProps(scene: Scene, parent: TransformNode | null, o: { tier: string; doors?: DoorsOn }): KitPropsView {
  const had = shared.get(scene);
  if (had) { had.refs++; return had.view; }
  const doors = o.doors ?? DOORS_OFF;
  const keys = new Map<PropLayerName, string>(), layers = new Map<PropLayerName, PropLayer>();
  let lit: StandardMaterial | null = null, glow: StandardMaterial | null = null;
  let meshes: Mesh[] = [], built = '', version = 0, builds = 0, gone = false, hiddenNow = false;
  let fit: Pick<PropsFit, 'tris' | 'kept' | 'cut' | 'far'> = { tris: 0, kept: 0, cut: 0, far: 0 }, room = 0;
  const clear = (): void => { for (const m of meshes) m.dispose(); meshes = []; };
  const add = (m: Mesh, mat: StandardMaterial, shadows: boolean): void => {
    m.parent = parent; m.isPickable = false; m.material = mat; m.receiveShadows = shadows; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true;
    m.setEnabled(!hiddenNow); meshes.push(m);
  };
  const me: Shared = {
    refs: 1,
    view: {
      set(name, key, make) {
        if (gone || (keys.get(name) ?? null) === key) return;
        let layer: PropLayer | null = null;
        if (key !== null) { try { layer = make?.() ?? null; } catch { layer = null; } }
        if (key === null) keys.delete(name); else keys.set(name, key);
        if (layer && layer.rules.length) layers.set(name, layer); else layers.delete(name);
        version++;
      },
      sync(x, z, hidden) {
        if (gone || !Number.isFinite(x) || !Number.isFinite(z)) return;
        if (hidden !== undefined && hidden !== hiddenNow) { hiddenNow = hidden; for (const m of meshes) m.setEnabled(!hidden); }
        if (!layers.size && !meshes.length) { built = ''; fit = { tris: 0, kept: 0, cut: 0, far: 0 }; return; }
        const here = pieceAt(x, z);
        room = propRoom(o.tier);
        const key = `${version}|${here ? cellKey(here[0], here[1]) : 'off'}|${room}`;
        if (key === built) return;
        built = key;
        clear();
        const f = fitProps(PROP_LAYERS.map((n) => layers.get(n)), x, z, o.tier, room, doors);
        fit = { tris: f.tris, kept: f.kept, cut: f.cut, far: f.far };
        if (!f.kept) return;
        builds++;
        if (!lit) { lit = new StandardMaterial('city_kit_props_mat', scene); lit.specularColor = new Color3(0.05, 0.05, 0.05); }
        if (!f.geo.near.empty) add(f.geo.near.mesh('city_kit_props_near', scene), lit, true);
        if (!f.geo.glow.empty) {
          if (!glow) { glow = new StandardMaterial('city_kit_props_glow_mat', scene); glow.disableLighting = true; glow.backFaceCulling = false; glow.emissiveColor = Color3.FromHexString(KIT_GLOW); glow.diffuseColor = Color3.Black(); glow.specularColor = Color3.Black(); }
          add(f.geo.glow.mesh('city_kit_props_glow', scene), glow, false);
        }
      },
      stats: () => ({ meshes: meshes.length, ...fit, builds, room, layers: PROP_LAYERS.filter((n) => layers.has(n)) }),
      release() {
        if (gone || --me.refs > 0) return;
        gone = true;
        clear(); lit?.dispose(); glow?.dispose(); lit = null; glow = null;
        layers.clear(); keys.clear();
        if (shared.get(scene) === me) shared.delete(scene);
      },
    },
  };
  shared.set(scene, me);
  return me.view;
}
