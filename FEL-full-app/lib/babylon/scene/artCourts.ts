// ART COURTS (lane/art-courts, art plan phase 5, 2026-12-04; docs/PLAN-ART-10PHASE.md "Phase 5 — Courts in-engine: floor, glass,
// light and crowd life"). The owner: "The models should be console grade" — and the bar he named includes the light and the
// materials (shine, shadows, the wood floor, the glass backboard). No new art file: everything here is code on today's courts.
//
// Mounted once by the light rig after load (LightRig.captureVenue), on the four hoops courts only (1v1, 3v3, the Dunk and its duel,
// 3-Point), each part behind its own knob. Every knob reads 0 = the court exactly as before; 1 = desktop and TV; 2 = phones too.
//
//   art.courtLight — the venue's own light on the court's shiny things:
//     · the venue capture (VenueReflection: one picture of the place, taken once at load) on the hoops courts at desktop (256 px) —
//       until now the high tier only — and, at 2, on phones at 128 px: the ball, the rim, the glass and the sealed court reflect the
//       palms, the sky and the stands, not a gradient. One capture, six passes at the load→ready boundary, nothing per frame;
//     · a rim light on the BALL and the HOOP (desktop / TV): the players already have one (KickerLight); this one follows the same
//       aim (behind the subject, toward the lens) and lights only the ball and the hoop, in the venue's own key colour (the location's
//       sun: Venice's warm gold, the rooftop's sodium, Orbit's cold white), so the ball and the rim keep a bright edge against a busy
//       background. No shadow, no draw: one more light on those two materials.
//   art.courtVarnish — the clear coat: a sealed court's second, sharp reflection layer over the paint (PBR clear coat: intensity
//     VARNISH.intensity, roughness VARNISH.roughness). On desktop it sharpens the floor's planar mirror of the players (GlossyFloor) and
//     catches the sun and the lamps as hard highlights; a phone at 2 gets the layer over the venue capture (no mirror: no draws).
//     None of the five hoops courts is wood today (assumption: "the wood floor" is the indoor arena's, phase 6 / the owner's call):
//     the varnish goes on the court each place has, which is how a sealed outdoor acrylic court reads too.
//   art.glassBackboard — the scanned hoop's board turns to glass (visual/glassBackboard.ts): a see-through pane on desktop, a screen-door
//     on a phone (no new mesh).
//   art.crowdReactions (visual/crowd/crowdLife.ts) is the crowd half; it does not mount here.
//
// THE SAME-FRAME A/B. In a development build the hub publishes `window.__FEL_ART_COURTS__` (setAll / set / state / react): the court
// probe (scripts/probes/art-courts/court-shots.mjs) renders one frozen frame with every part on, then off, then on again. Off puts back
// exactly what was there (the materials' own reflection, the clear coat off, the plugin off, the panes hidden, the light off).

import { Color3, DirectionalLight, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, BaseTexture, Light, Observer, PBRMaterial, Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { urlLook, type QualityTier } from './QualityTier';
import { sceneModeId } from './lookPolicy';
import { KICKER, kickerDirection } from './KickerLight';
import { glossyFloorMeshes, isMatteFloor } from './GlossyFloor';
import { PROBE_SIZE, PHONE_PROBE_SIZE, type VenueReflectionHandle } from './VenueReflection';
import type { VenueMood } from './moods';
import { mountGlassBackboard, type GlassBackboardHandle } from '../visual/glassBackboard';
import { crowdReact, crowdLifeState } from '../visual/crowd/crowdLife';
import type { ReactionKind } from '../visual/crowd/crowdReact';
import { COURT_LOCATIONS, readCourtLocation } from '../nexus/courtLocations';

/** The hoops courts this lane dresses (scene.metadata.felModeId). */
export const ART_COURT_MODES: ReadonlySet<string> = new Set(['onevone', 'threevthree', 'dunk', 'dunkduel', 'threepoint']);

/** Shipped values (0 = as before; 1 = desktop and TV; 2 = phones too). Set from the phone rows' measurement: docs/FEEL-PANEL.md. */
export const COURT_LIGHT = 1;
export const COURT_VARNISH = 1;
export const GLASS_BACKBOARD = 1;

/** The clear coat (new look numbers: a sealed court's lacquer, judged on the before/after frames). */
export const VARNISH = Object.freeze({ intensity: 0.5, roughness: 0.08 });
/** The ball-and-hoop rim light's strength against the players' kicker for the same mood (new look number). */
export const COURT_RIM_GAIN = 0.85;

/** Pure: does a knob value reach this tier? 1 = desktop and TV ('desktop', 'high'); 2 = every tier. */
export function tierReaches(v: number, tier: QualityTier): boolean { return v >= 1.5 || (v >= 0.5 && tier !== 'mobile'); }

/** The knobs for this load: `?art.x=` first (one load, as the look knobs), then the feel panel, then the shipped value. */
export const readCourtLight = (): number => urlLook('art.courtLight') ?? feel('art.courtLight', COURT_LIGHT);
export const readCourtVarnish = (): number => urlLook('art.courtVarnish') ?? feel('art.courtVarnish', COURT_VARNISH);
export const readGlassBackboard = (): number => urlLook('art.glassBackboard') ?? feel('art.glassBackboard', GLASS_BACKBOARD);

/** Pure: the venue capture's size art.courtLight asks for on this mode and tier (0 = none asked; the rig takes the larger ask). */
export function artCourtProbeSize(modeId: string | null, tier: QualityTier, courtLight: number): number {
  if (!modeId || !ART_COURT_MODES.has(modeId) || !tierReaches(courtLight, tier)) return 0;
  return tier === 'mobile' ? PHONE_PROBE_SIZE : PROBE_SIZE;
}

/** Pure: the rim light's colour — the picked location's own sun (keeps each place's identity), Venice and unknown: the mood's kicker. */
export function courtRimColor(locationSun: string | undefined, mood: VenueMood): string {
  return locationSun ?? (KICKER[mood] ?? KICKER.goldenHour).color;
}

/** The ball's meshes (meshyProps: `meshy_ball-basketball_…` on each ball): what the court's rim light lights. The hoop was in the
 *  first cut and came out: measured on the 3v3's play camera, the warm edge took orange out of the rim (rimOrange 181 → 171) and the
 *  rim's colour contrast fell (docs/FEEL-PANEL.md, art-courts). */
export function isCourtActorMesh(name: string): boolean { return /^meshy_ball-basketball_/.test(name); }
/** The hoop scan's meshes (they keep the mood's gradient, not the capture: the same measurement — the venue's pink sky in the
 *  paint took the rim's orange down). */
export function isHoopScan(name: string): boolean { return /^meshy_hoop_\d+_/.test(name); }

export type ArtCourtPart = 'light' | 'varnish' | 'glass';

export interface ArtCourtsHandle {
  /** What mounted (a part not reaching this tier is absent). */
  readonly parts: readonly ArtCourtPart[];
  set(part: ArtCourtPart, on: boolean): void;
  setAll(on: boolean): void;
  state(): Record<string, unknown>;
  dispose(): void;
}

export interface ArtCourtsRig {
  /** The rig's venue capture, once taken. */
  probe(): VenueReflectionHandle | null;
  /** True when the capture exists only because art.courtLight asked for it (the A/B's off then takes its reflections back). */
  probeIsOurs: boolean;
}

/** Mount the parts the knobs and the tier allow. Null on any other mode (a hoops court with nothing to mount still returns a handle
 *  with no parts, so a development build keeps the probe's hook for the crowd strip). */
export function mountArtCourts(scene: Scene, tier: QualityTier, mood: VenueMood, rig: ArtCourtsRig): ArtCourtsHandle | null {
  const modeId = sceneModeId(scene);
  if (!modeId || !ART_COURT_MODES.has(modeId)) return null;
  const vLight = readCourtLight(), vVarnish = readCourtVarnish(), vGlass = readGlassBackboard();
  const parts: ArtCourtPart[] = [];
  const on: Record<ArtCourtPart, boolean> = { light: true, varnish: true, glass: true };
  const cleanups: (() => void)[] = [];

  // ── light: the rim on the ball and the hoop (desktop / TV), and the capture's reflections (the rig takes the capture) ──────────
  let rim: DirectionalLight | null = null;
  const raised = new Map<PBRMaterial, number>(), raisedTo = new Map<PBRMaterial, number>();
  if (tierReaches(vLight, tier)) {
    parts.push('light');
    if (tier !== 'mobile') {
      let sun: string | undefined;
      try { const id = readCourtLocation(); sun = id !== 'venice' ? COURT_LOCATIONS[id]?.environment?.sunColor : undefined; } catch { sun = undefined; }
      const K = KICKER[mood] ?? KICKER.goldenHour;
      const col = Color3.FromHexString(courtRimColor(sun, mood));
      const light = new DirectionalLight('art_court_rim', new Vector3(0, -0.5, -1), scene);
      light.diffuse = col; light.specular = col; light.intensity = K.intensity * COURT_RIM_GAIN;
      light.setEnabled(false);   // an EMPTY include list lights everything: off until the first ball or hoop is in
      rim = light;
      const meshes: AbstractMesh[] = [];
      const others = (m: AbstractMesh): number => scene.lights.filter((l: Light) => l !== light && l.isEnabled() && (!l.includedOnlyMeshes.length || l.includedOnlyMeshes.includes(m)) && !l.excludedMeshes.includes(m)).length;
      const take = (m: AbstractMesh): void => {
        if (!isCourtActorMesh(m.name) || meshes.includes(m)) return;
        meshes.push(m);
        light.includedOnlyMeshes = meshes.slice();
        // the material must have room for one more light, or Babylon drops the last one it finds (a rooftop's spot)
        const mat = m.material as PBRMaterial | null;
        if (mat && typeof mat.maxSimultaneousLights === 'number') {
          const need = others(m) + 1;
          if (need > mat.maxSimultaneousLights) { if (!raised.has(mat)) raised.set(mat, mat.maxSimultaneousLights); mat.maxSimultaneousLights = need; raisedTo.set(mat, need); }
        }
        light.setEnabled(on.light);
      };
      for (const m of scene.meshes) take(m);
      const added = scene.onNewMeshAddedObservable.add((m) => { scene.onBeforeRenderObservable.addOnce(() => { if (!m.isDisposed()) take(m); }); });
      const aim: Observer<Scene> = scene.onBeforeRenderObservable.add(() => {
        const cam = scene.activeCamera;
        if (!cam || !light.isEnabled()) return;
        const d = kickerDirection(cam.getDirection(Vector3.Forward()));
        light.direction.set(d.x, d.y, d.z);
      });
      cleanups.push(() => { scene.onNewMeshAddedObservable.remove(added); scene.onBeforeRenderObservable.remove(aim); light.dispose(); for (const [mat, n] of raised) mat.maxSimultaneousLights = n; });
    }
  }
  // the capture's materials, for the A/B (only when the capture is this knob's: the high tier's own capture is not ours to take back)
  const hoopMats = (): Set<unknown> => new Set(scene.meshes.filter((m) => isHoopScan(m.name) && m.material).map((m) => m.material));
  const probeMats = (): PBRMaterial[] => (rig.probeIsOurs ? ((rig.probe()?.materials ?? []) as PBRMaterial[]).filter((m) => !hoopMats().has(m)) : []);
  // the capture this knob asked for leaves the hoop scan on the gradient (above); the high tier's own capture is not ours to change
  if (rig.probeIsOurs) {
    let frames = 0;
    const keepHoop = scene.onBeforeRenderObservable.add(() => {
      const p = rig.probe();
      if (++frames > 1800) { scene.onBeforeRenderObservable.remove(keepHoop); return; }
      if (!p || !p.materials.length) return;
      const hm = hoopMats();
      for (const m of p.materials as PBRMaterial[]) if (hm.has(m)) m.reflectionTexture = null;
      scene.onBeforeRenderObservable.remove(keepHoop);
    });
    cleanups.push(() => scene.onBeforeRenderObservable.remove(keepHoop));
  }
  const probeCube = (): BaseTexture | null => rig.probe()?.probe.cubeTexture ?? null;

  // ── varnish: the clear coat on the court ────────────────────────────────────────────────────────────────────────────────────────
  let floorMat: PBRMaterial | null = null;
  let floorPrev: { isEnabled: boolean; intensity: number; roughness: number } | null = null;
  if (tierReaches(vVarnish, tier)) {
    for (const n of glossyFloorMeshes(modeId, 1)) { const m = scene.getMeshByName(n); const mat = m?.material as PBRMaterial | null | undefined; if (mat?.getClassName?.() === 'PBRMaterial') { if (!isMatteFloor(m)) floorMat = mat; break; } }   // a rough floor (the car park's blacktop, MATTE_FLOOR_KEY) takes no clear coat
    if (floorMat) {
      parts.push('varnish');
      const cc = floorMat.clearCoat;
      floorPrev = { isEnabled: cc.isEnabled, intensity: cc.intensity, roughness: cc.roughness };
      cc.isEnabled = true; cc.intensity = VARNISH.intensity; cc.roughness = VARNISH.roughness;
    }
  }

  // ── glass: the board ────────────────────────────────────────────────────────────────────────────────────────────────────────────
  let glass: GlassBackboardHandle | null = null;
  if (tierReaches(vGlass, tier)) {
    parts.push('glass');
    glass = mountGlassBackboard(scene, { pane: tier !== 'mobile' });
    // the panes reflect the capture once it exists (it is taken when the scene is ready; the scan may land before or after)
    if (tier !== 'mobile') {
      let frames = 0;
      const watch = scene.onBeforeRenderObservable.add(() => {
        const cube = probeCube();
        if (++frames > 1800) { scene.onBeforeRenderObservable.remove(watch); return; }   // no capture on this tier / load: stop asking
        if (!cube || !glass) return;
        glass.setReflection(cube);
        scene.onBeforeRenderObservable.remove(watch);
      });
      cleanups.push(() => scene.onBeforeRenderObservable.remove(watch));
    }
  }
  console.info(`[FEL-ART] courts ${modeId} (${tier}): ${parts.join(', ')} — courtLight ${vLight}, varnish ${vVarnish}, glass ${vGlass}`);

  const apply = (part: ArtCourtPart, v: boolean): void => {
    on[part] = v;
    if (part === 'light') {
      if (rim) rim.setEnabled(v && rim.includedOnlyMeshes.length > 0);
      for (const [mat, n] of raised) mat.maxSimultaneousLights = v ? Math.max(n, raisedTo.get(mat) ?? n) : n;
      const cube = probeCube();
      for (const m of probeMats()) m.reflectionTexture = v ? cube : null;   // the capture only swapped materials that had none
    } else if (part === 'varnish' && floorMat && floorPrev) {
      floorMat.clearCoat.isEnabled = v ? true : floorPrev.isEnabled;
      floorMat.clearCoat.intensity = v ? VARNISH.intensity : floorPrev.intensity;
      floorMat.clearCoat.roughness = v ? VARNISH.roughness : floorPrev.roughness;
    } else if (part === 'glass') glass?.setEnabled(v);
  };
  const handle: ArtCourtsHandle = {
    parts,
    set: apply,
    setAll(v: boolean) { for (const p of parts) apply(p, v); },
    state() {
      return { modeId, tier, parts, on: { ...on }, knobs: { courtLight: vLight, courtVarnish: vVarnish, glassBackboard: vGlass }, rimMeshes: rim?.includedOnlyMeshes.length ?? 0, hoopsGlazed: glass?.hoops ?? 0, probe: !!rig.probe(), probeIsOurs: rig.probeIsOurs, probeMaterials: rig.probe()?.materials.length ?? 0, crowd: crowdLifeState(scene) };
    },
    dispose() {
      handle.setAll(false);
      for (const c of cleanups) c();
      glass?.dispose();
      if (devHook() === handle) delete (window as unknown as { __FEL_ART_COURTS__?: unknown }).__FEL_ART_COURTS__;
    },
  };
  if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
    (window as unknown as { __FEL_ART_COURTS__?: unknown }).__FEL_ART_COURTS__ = Object.assign(handle, {
      /** The probe's crowd strip: stage one reaction on every crowd of the scene. */
      react: (kind: ReactionKind, strength = 1) => crowdReact(scene, { kind, strength }),
      /** The probe's glass-density sweep (desktop panes). */
      glassAlpha: (a: number) => glass?.setPaneAlpha(a),
    });
  }
  return handle;
}

function devHook(): unknown { return typeof window === 'undefined' ? null : (window as unknown as { __FEL_ART_COURTS__?: unknown }).__FEL_ART_COURTS__; }
