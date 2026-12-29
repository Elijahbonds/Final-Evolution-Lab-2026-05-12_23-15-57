// THE EDITOR VIEWPORT (docs/NEXUS-STUDIO.md §4.2): the stage (stage.ts: the mode's own look stack and venue path) plus
// what only an editor has — cameras to fly round it, a pick proxy per object, Babylon's GizmoManager (in @babylonjs/core,
// no new dependency), a grid, snapping, the intro and replay previews, and the budget sample.
//
// THE EDIT LOOP. A drag moves the object's proxy (the gizmo's handle) and ONE command is committed on release; the venue
// then re-realises through the runtime path, so the frame after the release is the frame the mode will draw.
//
// MULTI-SELECT (§11). The selection is a list. With more than one object the gizmo grabs a pivot at the group's centre; the
// members' proxies follow it rigidly while it drags (group.ts applyDelta) and the release commits the group's snapped delta
// as ONE command (the shell builds it with groupTransformCommand). A box drawn on the canvas selects what it frames
// (`idsInRect`: each proxy's centre projected the way Babylon's own pick un-projects). Every mesh
// the editor makes is `__studio_*`: LightRig never makes a `__` mesh a shadow caster, the glow and the mirror skip it, and
// the export never sees it.

import {
  Color3, GizmoManager, LinesMesh, Matrix, Mesh, MeshBuilder, PointerEventTypes, StandardMaterial, TransformNode, Vector3,
  type AbstractEngine, type AbstractMesh, type Observer, type PointerInfo, type Scene,
} from '@babylonjs/core';
import type { ExportCast } from './cast';
import { exportVenue, type StudioVenueExport } from './exportVenue';
import { mountStage, type Stage, type StageLayer } from './stage';
import { proxyBox } from './catalog';
import { snapTransform, yawOfQuaternion, DEFAULT_SNAP, type SnapSettings } from './snap';
import { textureMb, type BudgetSample } from './budget';
import { applyDelta, groupCentre, snapDelta, type GroupDelta } from './group';
import { replayShot } from '../babylon/scene/broadcastShots';
import { countSkinnedBodies } from '../babylon/core/skinnedBodies';
import type { StudioObject, StudioTransform, StudioVenue, V3 } from './doc';
import type { QualityTier } from '../babylon/scene/QualityTier';
import { gizmoSize, type GizmoSize } from './playHere';

export type Tool = 'select' | 'move' | 'rotate' | 'scale';
export type CameraMode = 'orbit' | 'pan' | 'fly';

export interface ViewportCallbacks {
  onSelect(id: string | null): void;
  /** §11: a click with its modifier (Ctrl / ⌘ toggles). When given, it is called INSTEAD of onSelect. */
  onPick?(id: string | null, mods: { toggle: boolean }): void;
  /** §11: a group drag ended: the group's snapped change about `pivot` (the selection's centre when the drag began). */
  onGroupTransform?(ids: string[], d: GroupDelta, pivot: V3): void;
  /** A gizmo drag ended: the object's new transform (snapped). */
  onTransform(id: string, t: StudioTransform): void;
  onStats?(s: BudgetSample): void;
  onPreviewEnd?(): void;
  onError?(message: string): void;
}

/** Which stage layers an export change touches (pure; viewport.diff.test.ts). Null = the whole stage (mood, spec, target). */
export function changedLayers(prev: StudioVenueExport | null, next: StudioVenueExport): Set<StageLayer> | null {
  if (!prev || prev.mood !== next.mood || prev.spec !== next.spec || prev.target !== next.target) return null;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const out = new Set<StageLayer>();
  if (!same([prev.look, prev.baseDressing, prev.kit], [next.look, next.baseDressing, next.kit])) out.add('venue');
  if (!same(prev.meshy, next.meshy)) out.add('meshy');
  if (!same(prev.fixtures, next.fixtures)) out.add('fixtures');
  if (!same(prev.decals, next.decals)) out.add('decals');
  if (!same(prev.crowd, next.crowd)) out.add('crowd');
  if (!same(prev.buildings ?? [], next.buildings ?? [])) out.add('buildings');   // lane/homes-cities
  if (!same(prev.cast, next.cast)) out.add('cast');
  if (!same([prev.weather, !!prev.look.sky], [next.weather, !!next.look.sky])) out.add('weather');
  // the subject mark moves the previews' frame and the capture's centre: a cheap venue-free re-run of captureVenue
  if (!same(prev.subject, next.subject) || prev.glossyFloor !== next.glossyFloor) out.add('fixtures');
  return out;
}

const PICK = '__studio_pick_';
const GHOST: Color3 = Color3.FromHexString('#00e5ff');

interface Proxy { holder: TransformNode; box: Mesh; obj: StudioObject }

export class StudioViewport {
  private stage: Stage | null = null;
  private exp: StudioVenueExport | null = null;
  private venue: StudioVenue | null = null;
  private proxies = new Map<string, Proxy>();
  /** §11: the selection, in order (the last is the primary). */
  private selectedIds: string[] = [];
  private get selected(): string | null { return this.selectedIds[this.selectedIds.length - 1] ?? null; }
  /** §11: the group gizmo's handle, and the group as the drag found it. */
  private pivot: TransformNode | null = null;
  private groupDrag: { pivot: V3; members: Array<{ px: Proxy; t: StudioTransform; type: StudioObject['type'] }> } | null = null;
  private gizmos: GizmoManager | null = null;
  private tool: Tool = 'move';
  private camMode: CameraMode = 'orbit';
  private snap: SnapSettings = DEFAULT_SNAP;
  private grid: LinesMesh | null = null;
  private gridOn = true;
  private proxyMat: StandardMaterial | null = null;
  private markMat: StandardMaterial | null = null;
  private observers: Array<{ remove(): void }> = [];
  private preview: Observer<Scene> | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private tier: QualityTier | undefined;
  private building: Promise<void> | null = null;
  private disposed = false;
  private dragging = false;
  private lastDraws = 0;

  /** finish-p9: the editor's frames stop while "Play here" runs the mode over it (one engine drawing at a time on a phone). */
  private paused = false;
  /** finish-p9 (knob studio.touchGizmo): thumb-sized gizmo handles on a touch screen (playHere.ts gizmoSize). */
  private touchGizmo = false;
  private touchScreen = false;

  private venueTimer: ReturnType<typeof setTimeout> | null = null;
  private engine: AbstractEngine | null = null;
  private detectedTier: QualityTier | undefined;
  private venueDebounceMs: number;

  constructor(private canvas: HTMLCanvasElement | null, private cb: ViewportCallbacks, private engineOverride?: AbstractEngine, opts: { venueDebounceMs?: number } = {}) {
    this.venueDebounceMs = opts.venueDebounceMs ?? (engineOverride ? 0 : 90);
  }

  private cast: ExportCast | null = null;

  /** Track 3: the venue's cast, decoded (cast.ts resolveCast — share codes decode asynchronously). Re-mounts the cast layer. */
  setCast(cast: ExportCast | null): void {
    if (JSON.stringify(cast) === JSON.stringify(this.cast)) return;
    this.cast = cast;
    if (!this.stage || !this.exp || !this.venue) return;
    const exp = exportVenue(this.venue, cast);
    this.exp = exp;
    this.stage.realise(exp, ['cast']);
  }

  get scene(): Scene | null { return this.stage?.scene ?? null; }
  get currentStage(): Stage | null { return this.stage; }
  get selection(): string | null { return this.selected; }
  /** §11: every selected id, in order. */
  get selectionIds(): readonly string[] { return this.selectedIds; }

  /** Mount (or re-mount) the stage for a venue. `tier` forces the meter's Phone/Desktop switch. */
  async load(venue: StudioVenue, tier?: QualityTier): Promise<void> {
    this.tier = tier;
    const run = async () => {
      const exp = exportVenue(venue, this.cast);
      // the engine outlives a re-mount (a mood change, the meter's tier switch): a canvas whose engine was disposed has
      // lost its WebGL context, and a second engine on it never draws
      const engine = this.stage?.engine ?? this.engine ?? this.engineOverride;
      this.teardownScene();
      const stage = await mountStage({ canvas: this.canvas, engine, exp, tier: tier ?? this.detectedTier });
      if (this.disposed) { stage.dispose(); return; }
      this.engine = stage.engine;
      if (!tier) this.detectedTier = stage.tier;   // the device's own tier, kept for the re-mounts that reuse the engine
      this.stage = stage; this.exp = exp; this.venue = venue;
      this.setupEditor(stage);
      this.syncProxies(venue);
      this.setSelection(this.selectedIds);
      if (!this.engineOverride) {
        stage.engine.stopRenderLoop();
        if (!this.paused) this.runLoop(stage);
      }
    };
    this.building = (this.building ?? Promise.resolve()).then(run, run).catch((e) => { this.cb.onError?.(e instanceof Error ? e.message : String(e)); });
    return this.building;
  }

  private runLoop(stage: Stage): void {
    stage.engine.runRenderLoop(() => { if (this.stage?.scene.activeCamera) this.stage.scene.render(); });
  }

  /** finish-p9: stop (or start again) the editor's own frames — "Play here" runs the mode over the 3D view meanwhile. */
  setPaused(on: boolean): void {
    if (this.paused === on) return;
    this.paused = on;
    const s = this.stage; if (!s || this.engineOverride) return;
    s.engine.stopRenderLoop();
    if (!on) this.runLoop(s);
  }
  get isPaused(): boolean { return this.paused; }

  /** finish-p9 (knob studio.touchGizmo): thumb-sized handles when on AND the screen is a touch screen. Rebuilds the gizmo. */
  setTouchGizmo(on: boolean, touchScreen: boolean): void {
    if (this.touchGizmo === on && this.touchScreen === touchScreen) return;
    this.touchGizmo = on; this.touchScreen = touchScreen;
    const scene = this.stage?.scene; if (!scene || !this.gizmos) return;
    this.gizmos.dispose();
    this.gizmos = this.makeGizmos(scene);
    this.applyTool();
    this.attachGizmo();
  }
  /** The gizmo's size now (the rig and the tests read it). */
  get gizmoSize(): GizmoSize { return gizmoSize({ touchGizmo: this.touchGizmo, touch: this.touchScreen }); }

  private makeGizmos(scene: Scene): GizmoManager {
    const gm = new GizmoManager(scene, this.gizmoSize.thickness);
    gm.usePointerToAttachGizmos = false;
    gm.clearGizmoOnEmptyPointerEvent = false;
    return gm;
  }

  /** A new document state: re-realise what changed (the whole stage for a mood, spec or target change). */
  async update(venue: StudioVenue): Promise<void> {
    if (!this.stage) return this.load(venue, this.tier);
    const exp = exportVenue(venue, this.cast);
    const layers = changedLayers(this.exp, exp);
    if (layers === null) return this.load(venue, this.tier);
    this.venue = venue;
    if (layers.size) {
      // the venue layer is a whole mountVenue (sky, ground, surround, the dressing set): typing a number re-mounts it once
      // the typing pauses, not on every key; the other layers are cheap and follow at once
      const now = new Set(layers);
      if (now.has('venue') && this.venueDebounceMs > 0) {
        now.delete('venue');
        if (this.venueTimer) clearTimeout(this.venueTimer);
        this.venueTimer = setTimeout(() => { this.venueTimer = null; if (this.stage && this.exp) this.stage.realise(this.exp, ['venue']); }, this.venueDebounceMs);
      }
      if (now.size) this.stage.realise(exp, now);
    }
    this.exp = exp;
    this.syncProxies(venue);
    if (this.selectedIds.some((id) => !this.proxies.has(id))) this.setSelection(this.selectedIds);
    else if (this.selectedIds.length) { for (const px of this.proxies.values()) this.styleProxy(px); this.attachGizmo(); }
  }

  // ── editor furniture ──────────────────────────────────────────────────────────────────────────────────────────────

  private setupEditor(stage: Stage): void {
    const { scene } = stage;
    this.proxyMat = new StandardMaterial('__studio_proxy_m', scene);
    this.proxyMat.emissiveColor = GHOST; this.proxyMat.diffuseColor = Color3.Black(); this.proxyMat.disableLighting = true;
    this.proxyMat.alpha = 0.16; this.proxyMat.wireframe = false; this.proxyMat.backFaceCulling = false;
    this.markMat = new StandardMaterial('__studio_mark_m', scene);
    this.markMat.emissiveColor = Color3.FromHexString('#ffd700'); this.markMat.diffuseColor = Color3.Black(); this.markMat.disableLighting = true; this.markMat.alpha = 0.7;
    this.grid = buildGrid(scene); this.grid.setEnabled(this.gridOn);
    this.pivot = new TransformNode('__studio_group_pivot', scene);
    this.gizmos = this.makeGizmos(scene);   // thickness 2 as before unless the touch knob asks (playHere.ts gizmoSize)
    this.applyTool();
    this.applyCamera();
    const pointer = scene.onPointerObservable.add((pi) => this.onPointer(pi));
    this.observers.push({ remove: () => scene.onPointerObservable.remove(pointer) });
    // The engine's draw counter is per frame only when something starts each frame on it (SceneInstrumentation does, at
    // onBeforeAnimations; a mode's dev PerfMonitor reads it the same way). Without this it counts forever.
    const counter = (stage.engine as unknown as { _drawCalls?: { fetchNewFrame(): void; current: number } })._drawCalls;
    const startFrame = scene.onBeforeAnimationsObservable.add(() => counter?.fetchNewFrame());
    const endFrame = scene.onAfterRenderObservable.add(() => { this.lastDraws = counter?.current ?? 0; });
    this.observers.push({ remove: () => { scene.onBeforeAnimationsObservable.remove(startFrame); scene.onAfterRenderObservable.remove(endFrame); } });
    if (this.statsTimer) clearInterval(this.statsTimer);
    if (this.cb.onStats && typeof setInterval === 'function') this.statsTimer = setInterval(() => { const s = this.sample(); if (s) this.cb.onStats?.(s); }, 500);
  }

  private downAt: { x: number; y: number } | null = null;
  private onPointer(pi: PointerInfo): void {
    const scene = this.stage?.scene; if (!scene) return;
    if (pi.type === PointerEventTypes.POINTERDOWN) { this.downAt = { x: scene.pointerX, y: scene.pointerY }; return; }
    if (pi.type !== PointerEventTypes.POINTERUP || !this.downAt || this.dragging) return;
    const moved = Math.hypot(scene.pointerX - this.downAt.x, scene.pointerY - this.downAt.y);
    this.downAt = null;
    if (moved > 5 || (pi.event as PointerEvent).button !== 0) return;
    if (this.gizmos?.isHovered) return;
    const id = this.pickAt(scene.pointerX, scene.pointerY);
    const ev = pi.event as PointerEvent;
    if (this.cb.onPick) { this.cb.onPick(id, { toggle: !!(ev.ctrlKey || ev.metaKey) }); return; }
    this.select(id);
    this.cb.onSelect(id);
  }

  /** §11: the objects whose proxy centre falls inside a canvas rectangle (CSS pixels, any two corners), front of the camera only. */
  idsInRect(a: { x: number; y: number }, b: { x: number; y: number }): string[] {
    const scene = this.stage?.scene, cam = scene?.activeCamera; if (!scene || !cam) return [];
    const engine = scene.getEngine();
    const w = engine.getRenderWidth(), h = engine.getRenderHeight(), hw = engine.getHardwareScalingLevel();
    const vp = cam.viewport.toGlobal(w, h);
    const view = cam.getViewMatrix();
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    const out: string[] = [];
    for (const [id, px] of this.proxies) {
      if (!px.holder.isEnabled()) continue;
      const c = px.box.getBoundingInfo().boundingBox.centerWorld;
      if (Vector3.TransformCoordinates(c, view).z <= 0) continue;   // behind the camera
      const sp = Vector3.Project(c, Matrix.Identity(), scene.getTransformMatrix(), vp);
      const x = sp.x * hw, y = sp.y * hw;   // render pixels → the CSS pixels a pointer reports (Babylon's own pick scales the other way)
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) out.push(id);
    }
    return out;
  }

  /** The object under a canvas point (its pick proxy), or null. */
  pickAt(x: number, y: number): string | null {
    const scene = this.stage?.scene; if (!scene) return null;
    const hit = scene.pick(x, y, (m) => m.name.startsWith(PICK) && m.isEnabled());
    const id = hit?.hit ? (hit.pickedMesh?.metadata as { studioId?: string } | null)?.studioId ?? null : null;
    return id;
  }

  /** Where a canvas point meets the ground (the venue's pickable surfaces, else the y = 0 plane): a drop target. */
  groundAt(x: number, y: number): V3 | null {
    const scene = this.stage?.scene; if (!scene || !scene.activeCamera) return null;
    const hit = scene.pick(x, y, (m) => m.isPickable && m.isEnabled() && !m.name.startsWith('__'));
    if (hit?.hit && hit.pickedPoint) return [hit.pickedPoint.x, Math.max(0, hit.pickedPoint.y), hit.pickedPoint.z];
    const ray = scene.createPickingRay(x, y, null, scene.activeCamera);
    if (Math.abs(ray.direction.y) < 1e-4) return null;
    const t = -ray.origin.y / ray.direction.y;
    if (t <= 0) return null;
    const p = ray.origin.add(ray.direction.scale(t));
    return [p.x, 0, p.z];
  }

  /** The point the orbit camera looks at, on the ground: where a click-to-add places a thing. */
  focusPoint(): V3 {
    const t = this.stage?.orbit.target ?? Vector3.Zero();
    return [t.x, 0, t.z];
  }

  // ── proxies ───────────────────────────────────────────────────────────────────────────────────────────────────────

  private syncProxies(venue: StudioVenue): void {
    const scene = this.stage?.scene; if (!scene) return;
    const live = new Set<string>();
    for (const o of venue.objects) {
      if (o.hidden) continue;
      live.add(o.id);
      let px = this.proxies.get(o.id);
      const box = proxyBox(o);
      const sizeKey = box.size.join(',');
      if (px && (px.box.metadata as { sizeKey?: string }).sizeKey !== sizeKey) { px.holder.dispose(); this.proxies.delete(o.id); px = undefined; }
      if (!px) {
        const holder = new TransformNode(`__studio_obj_${o.id}`, scene);
        const mesh = MeshBuilder.CreateBox(`${PICK}${o.id}`, { width: box.size[0], height: box.size[1], depth: box.size[2] }, scene);
        mesh.parent = holder; mesh.position.set(box.centre[0], box.centre[1], box.centre[2]);
        mesh.metadata = { studioId: o.id, sizeKey };
        mesh.isPickable = true; mesh.receiveShadows = false; mesh.material = o.type === 'cameraMark' ? this.markMat : this.proxyMat;
        mesh.renderingGroupId = 1;
        px = { holder, box: mesh, obj: o };
        this.proxies.set(o.id, px);
      }
      px.obj = o;
      if (!this.dragging || !this.selectedIds.includes(o.id)) {
        px.holder.position.set(o.t.p[0], o.t.p[1], o.t.p[2]);
        px.holder.rotationQuaternion = null; px.holder.rotation.set(0, o.t.ry, 0);
        px.holder.scaling.setAll(o.type === 'crowdStand' ? 1 : o.t.s);
      }
      this.styleProxy(px);
    }
    for (const [id, px] of this.proxies) if (!live.has(id)) { px.holder.dispose(); this.proxies.delete(id); }
  }

  private styleProxy(px: Proxy): void {
    const sel = this.selectedIds.includes(px.obj.id);
    // the camera mark has no drawn body of its own: it always shows; everything else shows its box when selected
    px.box.isVisible = sel || px.obj.type === 'cameraMark';
    px.box.showBoundingBox = sel;
  }

  // ── selection and gizmos ──────────────────────────────────────────────────────────────────────────────────────────

  select(id: string | null): void { this.setSelection(id ? [id] : []); }

  /** §11: select a list of objects (ids with no proxy — hidden, gone — are left out). */
  setSelection(ids: readonly string[]): void {
    const next = ids.filter((id, i) => this.proxies.has(id) && ids.indexOf(id) === i);
    this.selectedIds = next;
    for (const px of this.proxies.values()) this.styleProxy(px);
    this.attachGizmo();
  }

  /** The unlocked selected proxies (what a group drag moves). */
  private movers(): Proxy[] {
    return this.selectedIds.map((id) => this.proxies.get(id)).filter((px): px is Proxy => !!px && !px.obj.locked);
  }

  private attachGizmo(): void {
    const gm = this.gizmos; if (!gm || this.dragging) return;
    if (this.tool === 'select' || !this.selectedIds.length) { gm.attachToNode(null); return; }
    if (this.selectedIds.length === 1) {
      const px = this.proxies.get(this.selectedIds[0]);
      gm.attachToNode(px && !px.obj.locked ? px.holder : null);
      return;
    }
    // a group: the gizmo grabs a pivot at the movable members' centre, unturned and unscaled (the drag's zero)
    const movers = this.movers();
    const pv = this.pivot;
    if (!movers.length || !pv) { gm.attachToNode(null); return; }
    const c = groupCentre(movers.map((px) => px.obj));
    pv.position.set(c[0], c[1], c[2]); pv.rotationQuaternion = null; pv.rotation.set(0, 0, 0); pv.scaling.setAll(1);
    gm.attachToNode(pv);
  }

  /** The pivot's change since the drag began, unsnapped. */
  private pivotDelta(start: V3): GroupDelta {
    const pv = this.pivot!;
    const q = pv.rotationQuaternion;
    return {
      move: [pv.position.x - start[0], pv.position.y - start[1], pv.position.z - start[2]],
      turn: q ? yawOfQuaternion(q.x, q.y, q.z, q.w) : pv.rotation.y,
      scale: pv.scaling.x > 0 ? pv.scaling.x : 1,
    };
  }

  private placeProxy(px: Proxy, t: StudioTransform): void {
    const h = px.holder;
    h.position.set(t.p[0], t.p[1], t.p[2]); h.rotationQuaternion = null; h.rotation.set(0, t.ry, 0);
    h.scaling.setAll(px.obj.type === 'crowdStand' ? 1 : t.s);
  }

  private beginDrag(): void {
    this.groupDrag = null;
    if (this.selectedIds.length < 2 || !this.pivot) return;
    const p = this.pivot.position;
    this.groupDrag = { pivot: [p.x, p.y, p.z], members: this.movers().map((px) => ({ px, t: structuredClone(px.obj.t), type: px.obj.type })) };
  }

  /** While a group drags, its members' proxies follow the pivot rigidly (the frame the release will commit, before the snap). */
  private followDrag(): void {
    const g = this.groupDrag; if (!g) return;
    const d = this.pivotDelta(g.pivot);
    for (const m of g.members) this.placeProxy(m.px, applyDelta({ t: m.t, type: m.type }, g.pivot, d));
  }

  setTool(tool: Tool): void { this.tool = tool; this.applyTool(); this.attachGizmo(); }

  private applyTool(): void {
    const gm = this.gizmos; if (!gm) return;
    gm.positionGizmoEnabled = this.tool === 'move';
    gm.rotationGizmoEnabled = this.tool === 'rotate';
    gm.scaleGizmoEnabled = this.tool === 'scale';
    const g = gm.gizmos;
    if (g.rotationGizmo) { g.rotationGizmo.xGizmo.isEnabled = false; g.rotationGizmo.zGizmo.isEnabled = false; g.rotationGizmo.updateGizmoRotationToMatchAttachedMesh = false; }
    if (g.scaleGizmo) { g.scaleGizmo.xGizmo.isEnabled = false; g.scaleGizmo.yGizmo.isEnabled = false; g.scaleGizmo.zGizmo.isEnabled = false; g.scaleGizmo.incrementalSnap = true; }
    if (g.positionGizmo) g.positionGizmo.updateGizmoRotationToMatchAttachedMesh = false;
    // finish-p9: on a touch screen with the knob on, every handle at TOUCH_GIZMO_SCALE and the position gizmo's plane handles
    // (drag along the ground with one thumb); otherwise scaleRatio 1 and no plane handles, as before
    const size = this.gizmoSize;
    for (const giz of [g.positionGizmo, g.rotationGizmo, g.scaleGizmo]) if (giz && giz.scaleRatio !== size.scaleRatio) giz.scaleRatio = size.scaleRatio;
    if (g.positionGizmo && g.positionGizmo.planarGizmoEnabled !== size.planar) g.positionGizmo.planarGizmoEnabled = size.planar;
    // the ground plane (y) only; on touch the ground pad moves along x and z together, so the x and z arrows (a thumb could
    // not pick one out at the centre, measured) step aside — an exact step along one axis is the phone bar's nudge buttons
    if (g.positionGizmo && size.planar) { const pg = g.positionGizmo; pg.xPlaneGizmo.isEnabled = false; pg.zPlaneGizmo.isEnabled = false; pg.xGizmo.isEnabled = false; pg.zGizmo.isEnabled = false; }
    if (size.planar) this.thumbPads(size);
    this.applySnap();
    for (const giz of [g.positionGizmo, g.rotationGizmo, g.scaleGizmo]) {
      if (!giz || (giz as unknown as { __studioWired?: boolean }).__studioWired) continue;
      (giz as unknown as { __studioWired?: boolean }).__studioWired = true;
      giz.onDragStartObservable.add(() => { this.dragging = true; this.detachCameraInput(); this.beginDrag(); });
      giz.onDragObservable.add(() => this.followDrag());
      giz.onDragEndObservable.add(() => { this.dragging = false; this.attachCameraInput(); if (this.groupDrag) this.commitGroupDrag(); else this.commitDrag(); });
    }
  }

  /**
   * finish-p9 (touch knob only): invisible thumb pads, each under the handle it grabs for (a gizmo's drag behaviour takes any mesh
   * under its root), apart from one another (playHere.ts TOUCH_PAD_R / TOUCH_TIP_AT): a ball at the centre on the ground handle,
   * one past the up arrow's tip, a ball on the uniform-scale handle, a thicker ring under the rotate ring. Made once per gizmo;
   * they go with the gizmo manager.
   */
  private thumbPads(size: GizmoSize): void {
    const g = this.gizmos?.gizmos; if (!g) return;
    type Tagged = { __studioPads?: boolean };
    const tagged = (x: object) => { const t = x as Tagged; if (t.__studioPads) return true; t.__studioPads = true; return false; };
    const ball = (name: string, r: number, parent: Mesh, at: Vector3 | null, us: Scene) => {
      const m = MeshBuilder.CreateSphere(name, { diameter: r * 2, segments: 8 }, us);
      m.visibility = 0;
      m.parent = parent;
      if (at) m.position.copyFrom(at);
      return m;
    };
    const pg = g.positionGizmo;
    if (pg && !tagged(pg)) {
      const us = pg.gizmoLayer.utilityLayerScene;
      ball('studio_thumbGround', size.padR, pg.yPlaneGizmo._rootMesh, null, us);   // the centre: drag along the ground
      ball('studio_thumbY', size.padR, pg.yGizmo._rootMesh, new Vector3(0, size.tipAt, 0), us);   // up and down
    }
    const sg = g.scaleGizmo;
    if (sg && !tagged(sg)) ball('studio_thumbUniform', size.uniformPad, sg.uniformScaleGizmo._rootMesh, null, sg.gizmoLayer.utilityLayerScene);
    const rg = g.rotationGizmo;
    if (rg && !tagged(rg)) {
      for (const giz of [rg.xGizmo, rg.yGizmo, rg.zGizmo]) {
        const col = giz._rootMesh.getChildMeshes().find((m) => m.name === 'ignore');   // Babylon's invisible ring collider
        if (!col || !col.parent) continue;
        const ring = MeshBuilder.CreateTorus('studio_thumbRing', { diameter: 0.6, thickness: 0.03 * size.thickness * size.ringWiden, tessellation: 48 }, giz.gizmoLayer.utilityLayerScene);
        ring.visibility = 0;
        ring.parent = col.parent;
        ring.position.copyFrom(col.position); ring.rotation.copyFrom(col.rotation); ring.scaling.copyFrom(col.scaling);
      }
    }
  }

  setSnap(s: SnapSettings): void { this.snap = s; this.applySnap(); }
  private applySnap(): void {
    const g = this.gizmos?.gizmos; if (!g) return;
    if (g.positionGizmo) g.positionGizmo.snapDistance = this.snap.on ? this.snap.move : 0;
    if (g.rotationGizmo) g.rotationGizmo.snapDistance = this.snap.on ? (this.snap.turn * Math.PI) / 180 : 0;
    if (g.scaleGizmo) g.scaleGizmo.snapDistance = this.snap.on ? this.snap.scale : 0;
  }

  /** §11: a group drag's release — the group's delta snapped (so the members keep their spacing), handed up as one change. */
  private commitGroupDrag(): void {
    const g = this.groupDrag; this.groupDrag = null;
    if (!g) return;
    const d = snapDelta(this.pivotDelta(g.pivot), this.snap);
    for (const m of g.members) this.placeProxy(m.px, applyDelta({ t: m.t, type: m.type }, g.pivot, d));
    this.cb.onGroupTransform?.(g.members.map((m) => m.px.obj.id), d, g.pivot);
    this.attachGizmo();
  }

  /** The proxy's transform after a drag, snapped and clamped, as the document's transform. */
  private commitDrag(): void {
    const px = this.selected ? this.proxies.get(this.selected) : null; if (!px) return;
    const h = px.holder;
    const q = h.rotationQuaternion;
    const ry = q ? yawOfQuaternion(q.x, q.y, q.z, q.w) : h.rotation.y;
    const raw: StudioTransform = { p: [h.position.x, h.position.y, h.position.z], ry, s: px.obj.type === 'crowdStand' ? px.obj.t.s : h.scaling.x };
    const t = snapTransform(raw, this.snap);
    h.rotationQuaternion = null; h.rotation.set(0, t.ry, 0); h.position.set(t.p[0], t.p[1], t.p[2]);
    this.cb.onTransform(px.obj.id, t);
  }

  // ── cameras ───────────────────────────────────────────────────────────────────────────────────────────────────────

  setCamera(mode: CameraMode): void { this.stopPreview(); this.camMode = mode; this.applyCamera(); }

  private applyCamera(): void {
    const s = this.stage; if (!s) return;
    s.orbit.detachControl(); s.fly.detachControl();
    if (this.camMode === 'fly') {
      if (s.scene.activeCamera === s.orbit) { s.fly.position.copyFrom(s.orbit.position); s.fly.setTarget(s.orbit.target.clone()); }
      s.scene.activeCamera = s.fly;
    } else {
      if (s.scene.activeCamera === s.fly) { s.orbit.setTarget(s.fly.getTarget().clone()); s.orbit.setPosition(s.fly.position.clone()); }
      s.scene.activeCamera = s.orbit;
    }
    this.attachCameraInput();
  }

  private detachCameraInput(): void { const s = this.stage; if (!s) return; s.orbit.detachControl(); s.fly.detachControl(); }
  private attachCameraInput(): void {
    const s = this.stage; if (!s || !this.canvas) return;
    if (this.camMode === 'fly') s.fly.attachControl(true);
    // orbit: left orbits, right (or ctrl+left) pans; pan: left pans
    else (s.orbit.attachControl as (a: boolean, b: boolean, c: number) => void)(true, this.camMode === 'orbit', this.camMode === 'pan' ? 0 : 2);
  }

  /** Frame the selection (or the play area). */
  frame(): void {
    const s = this.stage; if (!s) return;
    this.setCamera(this.camMode === 'fly' ? 'orbit' : this.camMode);
    const px = this.selected ? this.proxies.get(this.selected) : null;
    if (this.selectedIds.length > 1) {
      // §11: frame the whole group: its centre, far enough back to hold its widest spread
      const objs = this.selectedIds.map((id) => this.proxies.get(id)?.obj).filter((o): o is StudioObject => !!o);
      const c = groupCentre(objs);
      const spread = Math.max(...objs.map((o) => Math.hypot(o.t.p[0] - c[0], o.t.p[2] - c[2]) + Math.max(...proxyBox(o).size) * (o.type === 'crowdStand' ? 1 : o.t.s) / 2));
      s.orbit.setTarget(new Vector3(c[0], c[1] + 1, c[2]));
      s.orbit.radius = Math.max(6, spread * 2.4);
    } else if (px) {
      const b = proxyBox(px.obj), k = px.obj.type === 'crowdStand' ? 1 : px.obj.t.s;
      const c = px.box.getAbsolutePosition();
      s.orbit.setTarget(c.clone());
      s.orbit.radius = Math.max(4, Math.max(...b.size) * k * 2.2);
    } else {
      s.orbit.setTarget(s.subject().add(new Vector3(0, 1, -12)));
      s.orbit.alpha = Math.PI / 2; s.orbit.beta = 1.0; s.orbit.radius = 38;
    }
  }

  setGrid(on: boolean): void { this.gridOn = on; this.grid?.setEnabled(on); }

  // ── previews: the real intro director and the real replay angles ──────────────────────────────────────────────────

  /** Run the mode's broadcast intro (CameraDirector.establish) from the subject mark. False under reduced motion. */
  previewIntro(kind: 'establish' | 'walkIn'): boolean {
    const s = this.stage; if (!s) return false;
    this.stopPreview(false);
    this.detachCameraInput();
    const subject = s.subject(), objective = s.objective();
    s.camDirector.endIntro();
    s.camDirector.snapTo(subject, objective);
    if (!s.camDirector.establish(kind)) { this.attachCameraInput(); return false; }
    s.scene.activeCamera = s.shot;
    this.overlays(false);
    const zero = Vector3.Zero();
    this.preview = s.scene.onBeforeRenderObservable.add(() => {
      if (!s.camDirector.inIntro) { this.stopPreview(); return; }
      s.camDirector.update(subject, zero, objective);
    });
    return true;
  }

  /** Hold one replay angle (broadcastShots.replayShot) on the subject, facing the objective. */
  previewReplay(angle: Parameters<typeof replayShot>[0]): void {
    const s = this.stage; if (!s) return;
    this.stopPreview(false);
    this.detachCameraInput();
    const f = s.subject(), o = s.objective();
    const heading = { x: o.x - f.x, y: 0, z: o.z - f.z };
    const pose = replayShot(angle, { x: f.x, y: f.y, z: f.z }, heading, { x: o.x, y: o.y + 1, z: o.z });
    s.shot.position.set(pose.pos.x, pose.pos.y, pose.pos.z);
    s.shot.setTarget(new Vector3(pose.target.x, pose.target.y, pose.target.z));
    if (pose.fov) s.shot.fov = pose.fov;
    s.shot.minZ = pose.minZ ?? 0.1;
    s.scene.activeCamera = s.shot;
    this.overlays(false);
    // held until the next camera choice; a frame observer would only redraw the same pose
    this.preview = s.scene.onBeforeRenderObservable.add(() => undefined);
  }

  /** The editor's own furniture (proxies, the grid, the gizmo) is not in a broadcast shot. */
  private overlays(on: boolean): void {
    this.grid?.setEnabled(on && this.gridOn);
    for (const px of this.proxies.values()) px.holder.setEnabled(on);
    if (!on) this.gizmos?.attachToNode(null); else this.attachGizmo();
  }

  stopPreview(notify = true): void {
    const s = this.stage;
    this.overlays(true);
    if (this.preview && s) { s.scene.onBeforeRenderObservable.remove(this.preview); s.camDirector.endIntro(); }
    const was = !!this.preview;
    this.preview = null;
    if (s && s.scene.activeCamera === s.shot) { s.scene.activeCamera = this.camMode === 'fly' ? s.fly : s.orbit; this.attachCameraInput(); }
    if (was && notify) this.cb.onPreviewEnd?.();
  }

  get previewing(): boolean { return !!this.preview; }

  // ── the budget sample ─────────────────────────────────────────────────────────────────────────────────────────────

  /** The last frame's cost, read off the engine (the capture rigs' measure), less the editor's own overlays. */
  sample(): BudgetSample | null {
    const s = this.stage; if (!s) return null;
    const e = s.engine as AbstractEngine & { getLoadedTexturesCache?: () => unknown[] };
    const active = s.scene.getActiveMeshes();
    let mine = 0;
    for (let i = 0; i < active.length; i++) if ((active.data[i] as AbstractMesh).name.startsWith('__studio_')) mine++;
    // people, not skeleton objects (lane/skinned-count, owner 2026-12-03): a dressed body's garments each carry a copy of its rig
    const bodies = countSkinnedBodies(s.scene);
    const cache = (e.getLoadedTexturesCache?.() ?? []) as Parameters<typeof textureMb>[0];
    return {
      drawCalls: Math.max(0, this.lastDraws - mine),
      activeMeshes: Math.max(0, active.length - mine),
      textureMb: textureMb(cache),
      skinnedBodies: bodies,
      tier: s.tier,
    };
  }

  // ── teardown ──────────────────────────────────────────────────────────────────────────────────────────────────────

  private teardownScene(): void {
    if (this.venueTimer) { clearTimeout(this.venueTimer); this.venueTimer = null; }
    this.stopPreview(false);
    for (const o of this.observers.splice(0)) o.remove();
    if (this.statsTimer) { clearInterval(this.statsTimer); this.statsTimer = null; }
    this.gizmos?.dispose(); this.gizmos = null;
    this.groupDrag = null; this.pivot = null;   // the pivot is the scene's: disposed with it
    for (const px of this.proxies.values()) px.holder.dispose();
    this.proxies.clear();
    this.grid = null;
    this.stage?.dispose({ keepEngine: true });
    this.stage = null;
  }

  dispose(): void {
    this.disposed = true;
    const engine = this.stage?.engine ?? this.engine;
    this.teardownScene();
    if (engine && !this.engineOverride) { engine.stopRenderLoop(); engine.dispose(); }
  }

  /** For the shell's keyboard: nudge the selection by a grid step (arrow keys). */
  nudge(id: string, dx: number, dz: number): StudioTransform | null {
    const px = this.proxies.get(id); if (!px || px.obj.locked) return null;
    const step = this.snap.on ? this.snap.move : 0.1;
    return snapTransform({ ...px.obj.t, p: [px.obj.t.p[0] + dx * step, px.obj.t.p[1], px.obj.t.p[2] + dz * step] }, this.snap);
  }
}

/** A 1 m grid with 10 m majors, 120 m across, a hair over the ground. */
export function buildGrid(scene: Scene, half = 60): LinesMesh {
  const lines: Vector3[][] = [], colors: Array<Array<import('@babylonjs/core').Color4>> = [];
  const minor = new Color3(0.55, 0.62, 0.72).toColor4(0.18), major = GHOST.toColor4(0.42);
  for (let i = -half; i <= half; i++) {
    const c = i % 10 === 0 ? major : minor;
    lines.push([new Vector3(i, 0.02, -half), new Vector3(i, 0.02, half)]); colors.push([c, c]);
    lines.push([new Vector3(-half, 0.02, i), new Vector3(half, 0.02, i)]); colors.push([c, c]);
  }
  const grid = MeshBuilder.CreateLineSystem('__studio_grid', { lines, colors, useVertexAlpha: true }, scene);
  grid.isPickable = false;
  grid.alwaysSelectAsActiveMesh = false;
  return grid;
}

