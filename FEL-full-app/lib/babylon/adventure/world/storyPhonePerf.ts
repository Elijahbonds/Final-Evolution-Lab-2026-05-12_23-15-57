/**
 * THE STORY ON A PHONE, INSIDE ITS ROW (lane/adv-phone, 2026-12-08; owner principle "Basketball smooth on phones", the standard for
 * every mode). Group "Perf · story phone" in the feel panel; every knob here is PHONE ONLY (the mobile tier) and 0 = today.
 *
 * WHY. lane/env-world1's whole-world sweep (scripts/probes/env-world1/w1-rig.mts: 8 s of play, then the party warped to the spots
 * that between them see all of World 1, upright and sideways) found the story's phone row (`adventure-story` in
 * lib/babylon/config/mobileBudget.json: 86 draws, 52 active meshes, 80 live particles) already over before its new look: 109 draws,
 * 56 active meshes, 102–162 live particles, every one of them a speed streak. The row had been measured at one spot in play.
 *
 *   streaks   perf.storyPhoneStreaks. The speed streaks (racing/speedFx SpeedLines, one system riding the camera) are sized for
 *             ~70 alive at 240 a second and a 0.18–0.3 s life (SPEED_LINE_RATE × the longest life). Their system holds 300, and a slow
 *             frame emits a whole frame's worth of streaks at once while the old ones are still alive, so on a phone that drops
 *             frames the live count ran to 162. On a phone the system now holds STORY_PHONE_CAPS.streaks and the grind sparks
 *             STORY_PHONE_CAPS.sparks (both fire on a rail at speed): a smooth frame never reaches the cap, so it changes nothing you
 *             see at speed; a dropped frame no longer doubles the streaks on the screen at the moment the phone is busiest.
 *
 *   scene     perf.storyPhoneScene, the same picture in fewer draws. The worst frame of the sweep was a shadow re-bake at the field (72
 *             draws of the picture, 32 into the phone's cached shadow map, 5 post), and the hub across the void was 21 of the 72 while you
 *             face north from World 1. (1) The hub's 17 props, ten thin-instance draws, fold into one static mesh (foldRecipe: the kit's
 *             materials differ only by colour, which goes into the vertices). (2) A stand-in body's parts of one material join into one
 *             mesh under its pose (joinBodyParts): one draw in the picture and one in the map instead of two or three. (3) What its
 *             builders keep out of a phone's map (phoneNeverCasts) is swept out again after the light rig's one-frame-late judgement.
 *   far hub   perf.storyPhoneFarHub: past STORY_PHONE_FAR_HUB m from the hub's floor its small dressing (hubDressing) is moved to a layer
 *             no camera draws; the floor, rim and upper level always draw.
 *
 * Measured (scripts/probes/adv-phone/phone-rig.mts, the whole-world sweep, 3 runs upright and sideways): draws 109 → 77–81, active meshes
 * 55 → 39, live particles 72–168 → 48, inside the row; docs/FEEL-PANEL.md "adv-phone". Desktop and TV never read any of this (the tier
 * gate); `scene.metadata.felStoryPhonePerf` is the probe's hook (report, and the same-frame on / off of what can be switched in a frame).
 */

import { Color3, Mesh, PBRMaterial, VertexData, type AbstractMesh, type Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { THIN_HIDE_MASK } from '../../scene/thinLodBatch';

/** perf.storyPhoneStreaks: 1 = the streak and spark caps on a phone; 0 = the systems' own sizes (300 and 140), as before. */
export const STORY_PHONE_STREAKS = 1;
/** The phone caps (most alive at once). Streaks: the 240 / s × 0.3 s design (72) less room for the sparks and a hit's burst under the
 *  row's 80; sparks: a top-tier grind (100 / s × 0.34 s = 34) trimmed to what reads at the feet. [new numbers, this lane] */
export const STORY_PHONE_CAPS = { streaks: 48, sparks: 24 } as const;

/** True on the phone tier (the harness records it on the scene). */
export function phoneTierOf(scene: Scene | { metadata?: unknown }): boolean {
  return (scene.metadata as { felTier?: string } | null | undefined)?.felTier === 'mobile';
}

/** The caps the story's streak and spark views take on this scene (null = their own sizes: a desktop, or the knob at 0). Pure. */
export function storyStreakCaps(phone: boolean, knob: number): { streakCap: number; sparkCap: number } | null {
  return phone && knob >= 0.5 ? { streakCap: STORY_PHONE_CAPS.streaks, sparkCap: STORY_PHONE_CAPS.sparks } : null;
}

/** The caps for this scene, reading the knob. */
export function readStoryStreakCaps(scene: Scene): { streakCap: number; sparkCap: number } | null {
  return storyStreakCaps(phoneTierOf(scene), feel('perf.storyPhoneStreaks', STORY_PHONE_STREAKS));
}

// ── the scene (perf.storyPhoneScene) ────────────────────────────────────────────────────────────────────────────────────────

/** perf.storyPhoneScene: 1 = the phone's scene measures below; 0 = the scene as before. */
export const STORY_PHONE_SCENE = 1;

/** The hub's props fold into ONE static mesh: every material of the kit is the same PBR recipe but its colour (measured on the GLBs:
 *  metallic and roughness the same once dress.ts's normaliseKit has run, no maps), so each part's albedo goes into its vertices' colour
 *  and one material with a white albedo draws them all (albedo × vertex colour = the part's own albedo). A part whose recipe differs
 *  gets a mesh of its own. Pure: the recipe key of a material. */
export function foldRecipe(m: { getClassName(): string; metallic?: number | null; roughness?: number | null; alpha?: number; albedoTexture?: unknown; unlit?: boolean }): string {
  return [m.getClassName(), m.metallic ?? 'x', m.roughness ?? 'x', m.alpha ?? 1, m.albedoTexture ? 'tex' : 'flat', m.unlit ? 'unlit' : 'lit'].join('|');
}

export interface StoryPhonePerf {
  /** The dressing's props landed: fold the hub's. Call BEFORE the Stonerise art's own propsLanded (its sway is not the hub's). */
  propsLanded(): void;
  /** A placeholder body just built (a monster, the boss, the creature partner): its parts joined (joinBodyParts). */
  joinBody(body: { meshes: AbstractMesh[] }): void;
  /** Once a frame: the casters' sweep after the props land; the far hub by the camera's place. */
  update(camera: { globalPosition: { x: number; z: number } } | null): void;
  /** Probe: the measures on or off in the same frame (off = the scene exactly as with the knob at 0). */
  setOn(on: boolean): void;
  isOn(): boolean;
  report(): Record<string, unknown>;
  dispose(): void;
}

export interface StoryPhonePerfOpts {
  /** The hub's props are the ones north of this z (World 1's area ends here). */
  hubSouthZ: number;
  /** The hub's area (its floor), and the far-hub distance (perf.storyPhoneFarHub; 0 = never hidden). */
  hubArea: { minX: number; maxX: number; minZ: number; maxZ: number };
  farHubM: number;
  /** The mode's hooks into its shadow generator: take a mesh out, put one back, the casters now. */
  uncast?: (m: AbstractMesh) => void;
  recast?: (m: AbstractMesh) => void;
  casters?: () => readonly AbstractMesh[] | null | undefined;
  /** The shadow cache's re-bake (ShadowCache.invalidate), after the caster set changed. */
  rebake?: (reason: string) => void;
}

/** perf.storyPhoneFarHub: past this many metres from the hub's floor, a phone stops drawing the hub's small dressing (its props, trims,
 *  decor boxes and gate rings): at that range they are a few pixels inside the haze. The floor, the rim and the upper level (the hub's
 *  shape) are always drawn. 0 = always drawn, as before. [new number, this lane: chosen by the same-frame A/B, docs/FEEL-PANEL.md] */
export const STORY_PHONE_FAR_HUB = 250;
/** Metres of hysteresis: shown again this much nearer than hidden (no flicker on the line). */
export const FAR_HUB_HYSTERESIS = 10;
/** Frames between re-assertions of the far state on the hub's dressing. */
export const FAR_HUB_REASSERT = 15;
/** The hub's small dressing, by name (world/story/view.ts, dress.ts, this module). Pure. */
export function hubDressing(name: string): boolean {
  return /^(spp_hub_props_|dress_hub_(lip|cap|post)$|story_hub_decor$|story_gate_)/.test(name);
}
/** Distance (m, on the ground plane) from a point to a box. Pure. */
export function distToArea(x: number, z: number, a: { minX: number; maxX: number; minZ: number; maxZ: number }): number {
  return Math.hypot(Math.max(a.minX - x, 0, x - a.maxX), Math.max(a.minZ - z, 0, z - a.maxZ));
}
/** Whether the hub's dressing is hidden now, given whether it was (hysteresis). farM 0 = never. Pure. */
export function farHubHidden(dist: number, farM: number, wasHidden: boolean): boolean {
  if (!(farM > 0)) return false;
  return wasHidden ? dist > farM - FAR_HUB_HYSTERESIS : dist > farM;
}

/** The placeholder bodies' parts (world/view.ts buildMonsterBody / buildCreatureBody: a body and its head or wings, each a mesh of the
 *  archetype's one material, children of the body's pose node) joined into one mesh per material: the same triangles in the same place
 *  under the same pose, one draw instead of two or three in the picture and again in the shadow map (the partner always; a flyer, a
 *  wisp; the boss's two weak points). Returns how many meshes it saved. Pure of the scene but for the meshes it is handed. */
export function joinBodyParts(meshes: AbstractMesh[]): number {
  const groups = new Map<unknown, Mesh[]>();
  for (const m of meshes) {
    if (!(m instanceof Mesh) || !m.material || !m.parent || m.skeleton) continue;
    const k = `${m.parent.uniqueId}|${m.material.uniqueId}`;
    const g = groups.get(k) ?? []; g.push(m); groups.set(k, g);
  }
  let saved = 0;
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const pose = g[0].parent!, mat = g[0].material!, name = g[0].name;
    const flags = { pickable: g[0].isPickable, receive: g[0].receiveShadows, enabled: g[0].isEnabled(false), visible: g[0].isVisible };
    // each part's own transform (relative to the pose) into its vertices, off the pose, merged at identity, back under the pose
    const inv = pose.computeWorldMatrix(true).clone().invert();
    for (const m of g) {
      const local = m.computeWorldMatrix(true).multiply(inv);   // the part's world matrix less the pose's: its place on the pose
      m.position.setAll(0); m.rotation.setAll(0); m.rotationQuaternion = null; m.scaling.setAll(1); m.parent = null;
      m.bakeTransformIntoVertices(local);
      m.computeWorldMatrix(true);
    }
    const one = Mesh.MergeMeshes(g, true, true);
    if (!one) { for (const m of g) if (!m.isDisposed()) m.parent = pose; continue; }
    one.name = name; one.parent = pose; one.material = mat;
    one.isPickable = flags.pickable; one.receiveShadows = flags.receive; one.isVisible = flags.visible; one.setEnabled(flags.enabled);
    for (const m of g) { const i = meshes.indexOf(m); if (i >= 0) meshes.splice(i, 1); }
    meshes.push(one);
    saved += g.length - 1;
  }
  return saved;
}

/** What never casts on a phone, by its builder's own rule: the dressing (dress.ts: "nothing the dressing adds throws a shadow on a phone"),
 *  the Stonerise art (stonerise.ts: on a phone its cast hook is a no-op) and this module's meshes. The light rig judges a mesh added after
 *  the play area is known one frame late, so a mesh its builder took out at once was put back in the frame after (measured: the hub's
 *  rock and oak parts and World 1's birds in the phone map). Pure. */
export function phoneNeverCasts(name: string): boolean { return /^(dress_|w1art_|spp_)/.test(name); }
/** Frames after the props land at which the casters are swept (the light rig's one-frame-late judgement has run by then). */
export const UNCAST_SWEEP_FRAMES: readonly number[] = [3, 30, 120];

export function mountStoryPhonePerf(scene: Scene, o: StoryPhonePerfOpts): StoryPhonePerf {
  let on = true, disposed = false;
  const owned: { dispose(): void }[] = [];
  const mine: AbstractMesh[] = [];
  const folded: AbstractMesh[] = [];
  const uncast = (m: AbstractMesh) => { try { o.uncast?.(m); } catch { /* no generator */ } };
  const stats = { hubPropParts: 0, hubFolded: 0, hubProps: 0, bodyPartsSaved: 0, uncast: [] as string[] };
  const outOfMap: AbstractMesh[] = [];   // taken out of the shadow map by the sweep (put back when off)
  let landedAt = -1, frame = 0, farHidden = false, lastCamZ = NaN;
  /** Draw the hub's dressing or not (the logical state, farHidden, is the update's; the probe's off shows it whatever that is). By the
   *  camera's layer mask, not by hiding: a hidden caster (a gate ring, a decor box) re-bakes the phone's cached shadow map each time it
   *  is shown or hidden (ShadowCache's watch: measured, a full bake on the warp back into range, the worst frame of the sweep), and
   *  the shadows of something 250 m from the play area are not in the play area's map. The layer is the thin-LOD batches' hidden one
   *  (outside every camera's mask, and not 0: bodyMerge puts a mesh at 0 back on the default layer: measured, the first hide undone). */
  const masks = new Map<AbstractMesh, number>();
  const farLog: string[] = [];
  const showFar = (hide: boolean) => {
    let n = 0;
    for (const m of scene.meshes) {
      if (!hubDressing(m.name) || m.isDisposed()) continue;
      if (hide) { if (m.layerMask !== THIN_HIDE_MASK) { masks.set(m, m.layerMask); m.layerMask = THIN_HIDE_MASK; n++; } }
      else if (masks.has(m)) { m.layerMask = masks.get(m)!; masks.delete(m); n++; }
    }
    if (n && farLog.length < 40) farLog.push(`${frame}:${hide ? 'hide' : 'show'}${n}`);
  };
  const sweep = () => {
    const list = o.casters?.();
    if (!list) return;
    let n = 0;
    for (const m of [...list]) {
      if (!phoneNeverCasts(m.name) || outOfMap.includes(m)) continue;
      uncast(m); outOfMap.push(m); stats.uncast.push(m.name); n++;
    }
    if (n) o.rebake?.('adv-phone: never-cast');
  };

  const foldHub = () => {
    const groups = new Map<string, { mat: PBRMaterial; parts: Mesh[] }>();
    for (const am of [...scene.meshes]) {
      const m = am as Mesh;
      if (!/^dress_prop_/.test(m.name) || !(m.thinInstanceCount > 0) || !(m.material instanceof PBRMaterial) || !m.isEnabled()) continue;
      const mats = m.thinInstanceGetWorldMatrices();
      if (!mats.length || mats[0].m[14] <= o.hubSouthZ + 1) continue;   // World 1's set (south of its north edge)
      const mat = m.material;
      const key = foldRecipe(mat);
      const g = groups.get(key) ?? { mat, parts: [] };
      const src = VertexData.ExtractFromMesh(m, true, true);
      const a = mat.albedoColor;
      for (const wm of mats) {
        const c = new Mesh(`spp_part`, scene);
        const vd = new VertexData();
        vd.positions = Array.from(src.positions ?? []); vd.normals = Array.from(src.normals ?? []); vd.indices = Array.from(src.indices ?? []);
        const n = vd.positions.length / 3, col = new Array<number>(n * 4);
        for (let i = 0; i < n; i++) { col[i * 4] = a.r; col[i * 4 + 1] = a.g; col[i * 4 + 2] = a.b; col[i * 4 + 3] = 1; }
        vd.colors = col;
        vd.applyToMesh(c);
        c.bakeTransformIntoVertices(wm);   // the instance's matrix into the copy's own vertices (world space)
        g.parts.push(c);
        stats.hubProps++;
      }
      groups.set(key, g);
      folded.push(m);
      stats.hubPropParts++;
    }
    let i = 0;
    for (const g of groups.values()) {
      const merged = Mesh.MergeMeshes(g.parts, true, true);
      if (!merged) continue;
      merged.name = `spp_hub_props_${i++}`;
      // its own copy of the recipe, white, the colour in the vertices (made before the Stonerise art fits its sway to the kit's materials)
      const mat = g.mat.clone(`spp_hub_props_m${i}`) as PBRMaterial;
      mat.unfreeze(); mat.albedoColor = Color3.White();
      owned.push(mat); mat.freeze();
      merged.material = mat; merged.useVertexColors = true; merged.hasVertexAlpha = false;
      merged.receiveShadows = false; merged.isPickable = false; merged.freezeWorldMatrix();
      uncast(merged);
      owned.push(merged); mine.push(merged);
      stats.hubFolded++;
    }
    apply();
  };
  const apply = () => {
    for (const m of folded) m.setEnabled(!on);
    for (const m of mine) m.setEnabled(on);
    showFar(on && farHidden);
    if (outOfMap.length) {
      for (const m of outOfMap) { try { if (on) uncast(m); else o.recast?.(m); } catch { /* gone */ } }
      o.rebake?.(on ? 'adv-phone: on' : 'adv-phone: off');
    }
  };

  const h: StoryPhonePerf = {
    propsLanded() { if (disposed) return; landedAt = frame; try { foldHub(); } catch (e) { console.warn('[FEL-SPP] fold', e); } },
    update(camera) {
      frame++;
      if (disposed || !on) return;
      if (camera && o.farHubM > 0) {
        lastCamZ = camera.globalPosition.z;
        const hide = farHubHidden(distToArea(camera.globalPosition.x, camera.globalPosition.z, o.hubArea), o.farHubM, farHidden);
        // on a change, and every FAR_HUB_REASSERT frames (a mesh made or re-layered since, by anything, takes the state too)
        if (hide !== farHidden || frame % FAR_HUB_REASSERT === 0) { farHidden = hide; showFar(hide); }
      }
      if (landedAt >= 0 && UNCAST_SWEEP_FRAMES.includes(frame - landedAt)) { try { sweep(); } catch (e) { console.warn('[FEL-SPP] sweep', e); } }
    },
    joinBody(body) { if (disposed || !on) return; try { stats.bodyPartsSaved += joinBodyParts(body.meshes); } catch (e) { console.warn('[FEL-SPP] body', e); } },
    setOn(v) { on = v; apply(); },
    isOn: () => on,
    report: () => ({ on, farHidden, farHubM: o.farHubM, frames: frame, camZ: Math.round(lastCamZ), farLog, ...stats }),
    dispose() {
      try { showFar(false); } catch { /* gone */ }
      disposed = true;
      for (const m of folded) { try { m.setEnabled(true); } catch { /* gone */ } }
      for (let i = owned.length - 1; i >= 0; i--) { try { owned[i].dispose(); } catch { /* gone */ } }
    },
  };
  return h;
}
