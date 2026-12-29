// THE STUDIO VENUE AT RUNTIME (docs/NEXUS-STUDIO.md §5). One path from a StudioVenueExport to a scene, used by BOTH the
// editor's viewport and a mode's load(): what the creator edits is what the mode draws.
//
//   look      → nexus/placeLooks PlaceLook over the mode's venue spec, mounted by NexusVenue.mountVenue (the mode's call)
//   kit       → a registered visual/venuePropSets set, mounted by mountVenue through VenueProps (thin instances)
//   meshy     → visual/meshyProps spawnMeshyProp
//   fixtures  → lit heads named for scene/FixtureLights' roles, found by the rig's captureVenue (desktop/high)
//   decals    → visual/GroundDecals' pool, stamped once with `persist` (a placed mark never fades)
//   crowd     → visual/crowd mountModeCrowd with the export's stands (it hears the mode's momentum when there is one)
//   weather   → premium/WeatherFx over core/WeatherKit.fromPick
//   intro     → the mode's `intro` getter + a director stepper (a mode with a fixed camera never steps the director)
//
// THREE SOURCES (NEX-02, NEX-06, round 8):
//   dev        `?venue=` (a play-test hand-off): outside a production build only, and never in a competitive run.
//   shared     `?share=<id>`: a share link's venue its landing handed over in this tab (shareHandoff.ts) — practice only, never
//              in a competitive run; GameShell starts the run unpaid.
//   studio     the venue open in the Studio, handed over IN MEMORY by the /studio page's "Play here" (finish-p9,
//              docs/NEXUS-STUDIO.md §16): only that page can set it (setStudioLiveVenue refuses any other path), never in a
//              competitive run, and it is the one source whose layers swap into a running round (`swapStudioLive`).
//   published  a venue the owner published (published.ts: committed, reviewed JSON), when the player's place pick for the mode
//              names it — which it does by default, since a published venue is first in the mode's place list.
// With neither, `studioVenueFor` answers null and a mode that reads it behaves exactly as it shipped.
//
// THE COMPETITIVE STAMP (NEX-03): in an arena, challenge, async-challenge, ladder or live run (core/playFrame.ts playStampFor,
// stamped on the scene by ModeHarness) a Studio venue is the LOOK only — the published one, never `?venue=` — with no scripts,
// no camera actions (the intro, the replay angles, a script's shot) and no cast.

import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import { readPlaceLook, type PlaceLook } from '../babylon/nexus/placeLooks';
import { propSetFor } from '../babylon/visual/VenueProps';
import { isCompetitive, playStampFor } from '../babylon/core/playFrame';
import { exportPlaceLook, publishedByPlace, publishedPlaceLook, type PublishedVenue } from './published';
import { readShareHandoff } from './shareHandoff';
import { spawnMeshyProp, type MeshyPropKey } from '../babylon/visual/meshyProps';
import { mountGroundDecals, decalCap } from '../babylon/visual/GroundDecals';
import { mountModeCrowd } from '../babylon/visual/crowd/modeCrowd';
import type { CrowdVenue } from '../babylon/visual/crowd/crowdLayout';
import { WeatherKit } from '../babylon/core/WeatherKit';
import { mountWeatherFx } from '../babylon/premium/WeatherFx';
import type { LightRigHandle } from '../babylon/scene/LightRig';
import type { QualityTier } from '../babylon/scene/QualityTier';
import type { VenueMood } from '../babylon/scene/moods';
import type { IntroKind, ReplayAngle } from '../babylon/scene/broadcastShots';
import type { WeatherFamily } from '../babylon/core/WeatherKit';
import type { HudValue } from '../babylon/core/ModeHarness';
import type { ExportCrowd, ExportDecal, ExportFixture, ExportMeshyProp, StudioVenueExport } from './exportVenue';
import { browserKV, decodeInline, readPlaytest, type KV } from './storage';
import { castFrameFor, targetOf } from './targets';
import { castIdentity } from './cast';
import { mountCrowdCastLayer } from './castLayer';
import type { CrowdReactions } from './castCheer';
import type { ReactionKind } from '../babylon/visual/crowd/crowdReact';
import { mountScriptHost, type ScriptHost, type ScriptHostCtx } from './scriptHost';
import { invalidateIdentity, primeIdentity } from '../babylon/core/playerIdentity';
import { isStudioPath, type LiveLayer } from './playHere';
import { mountBuildingLayer, type BuildingLayer } from './buildingLayer';   // lane/homes-cities

// ── the mode's side: is there a Studio venue for this mode? ─────────────────────────────────────────────────────────

/** The `?venue=` load path exists only outside a production build. */
export function studioLoadAllowed(env: string | undefined = process.env.NODE_ENV): boolean { return env !== 'production'; }

let cache: { key: string; exp: StudioVenueExport | null } | null = null;

/** Where a mode's Studio venue came from, and whether the run is competitive (then it is the look only). */
export interface StudioPick { exp: StudioVenueExport; source: 'studio' | 'dev' | 'shared' | 'published'; competitive: boolean; published?: PublishedVenue }

const pageSearch = (): string => { try { return typeof window !== 'undefined' ? window.location.search : ''; } catch { return ''; } };
const pagePath = (): string => { try { return typeof window !== 'undefined' ? window.location.pathname : ''; } catch { return ''; } };

// ── finish-p9: the Studio's in-memory source ("Play here") ─────────────────────────────────────────────────────────────

let liveVenue: StudioVenueExport | null = null;
/** The extras a round mounted from the in-memory source: the one handle `swapStudioLive` swaps layers into. */
let liveExtras: StudioExtras | null = null;

/**
 * The /studio page hands the venue it has open to a mode it runs in place (null takes it back). Refused (false) on any page but
 * /studio, so no game page can be made to load an unreviewed venue this way. Not a hand-off: nothing is written to storage.
 */
export function setStudioLiveVenue(exp: StudioVenueExport | null, pathname: string = pagePath()): boolean {
  if (exp && !isStudioPath(pathname)) return false;
  liveVenue = exp;
  if (!exp) liveExtras = null;
  return true;
}
/** The venue the Studio is playing in place, or null. */
export function studioLiveVenue(): StudioVenueExport | null { return liveVenue; }

/**
 * Swap `which` layers of `next` into the round running the Studio's venue (playHere.ts livePlan decides which; a change the
 * mode cannot take live restarts the round instead). False when no round is running it. The next frame draws them.
 */
export function swapStudioLive(next: StudioVenueExport, which: Iterable<LiveLayer>): boolean {
  if (!liveVenue || !liveExtras?.swap || next.target !== liveVenue.target) return false;
  liveVenue = next;
  liveExtras.swap(next, which);
  return true;
}

/** The look only (NEX-03): no scripts, no camera actions, no cast — what a competitive run may load. */
export function lookOnly(exp: StudioVenueExport): StudioVenueExport {
  const { cast: _c, scripts: _s, ...rest } = exp;
  void _c; void _s;
  return { ...rest, intro: 'none', replayAngles: [] };
}

/**
 * The Studio venue `modeKey` loads on this page, and where it came from, or null. `o.competitive` overrides the page's own stamp
 * (a mode's mount passes its scene's stamp; it is OR-ed with the page's, so a missing stamp fails closed).
 */
export function studioPickFor(modeKey: string, o: { search?: string; kv?: KV | null; env?: string; competitive?: boolean; files?: readonly unknown[] } = {}): StudioPick | null {
  // §13.3: only a play-test target loads a venue (targets.ts). NetSportMode reads its venue by its own modeId and builds Tennis
  // too; Tennis has no row (its weather is gameplay and it has had no review), so it never loads one, whatever the page carries.
  if (!targetOf(modeKey)) return null;
  const q = o.search ?? pageSearch();
  const competitive = o.competitive === true || playStampFor(q).felCompetitive;
  // finish-p9: the venue the Studio is playing in place (only /studio can set it; never in a competitive run)
  if (!competitive && liveVenue && liveVenue.target === modeKey) return { exp: liveVenue, source: 'studio', competitive: false };
  if (!competitive && studioLoadAllowed(o.env)) {
    const dev = devVenueFor(modeKey, q, o.kv, o.search !== undefined || o.kv !== undefined);
    if (dev) return { exp: dev, source: 'dev', competitive: false };
  }
  // NEX-06: a share link's venue, handed over by its landing in this tab (practice only: never in a competitive run)
  if (!competitive) {
    const shared = readShareHandoff(new URLSearchParams(q).get('share'), sessionStore());
    if (shared && shared.target === modeKey) return { exp: shared, source: 'shared', competitive: false };
  }
    // the published venue the player's place pick names (the mode's default place when one is published)
  const pub = publishedByPlace(modeKey, placePick(modeKey, q), o.files);
  if (!pub) return null;
  return { exp: competitive ? lookOnly(pub.venue) : pub.venue, source: 'published', competitive, published: pub };
}

const sessionStore = (): Pick<Storage, 'getItem'> | null => { try { return typeof window !== 'undefined' ? window.sessionStorage ?? null : null; } catch { return null; } };

/** The player's place pick for a mode on this page (`?place=`, then the remembered pick, then the list's first). */
function placePick(modeKey: string, search: string): string | null {
  const q = new URLSearchParams(search).get('place');
  if (q) return q;
  try { return readPlaceLook(modeKey)?.id ?? null; } catch { return null; }
}

/** The dev hand-off: `?venue=<id>` from this device's play-test storage, or `?venue=b64:` inline. Cached on the page's query. */
function devVenueFor(modeKey: string, search: string, kv: KV | null | undefined, explicit: boolean): StudioVenueExport | null {
  const param = new URLSearchParams(search).get('venue');
  if (!param) return null;
  const memo = `${modeKey}|${param}`;
  if (!explicit && cache?.key === memo) return cache.exp;
  const exp = param.startsWith('b64:') ? decodeInline(param) : readPlaytest(kv === undefined ? browserKV() : kv, param);
  const ok = exp && exp.target === modeKey ? exp : null;
  if (exp && !ok) console.warn(`[NEXUS-STUDIO] ?venue= was made for "${exp.target}", not "${modeKey}" — ignored`);
  if (!explicit) cache = { key: memo, exp: ok };
  return ok;
}

/**
 * The Studio venue this page asks `modeKey` to load, or null (no `?venue=` in a dev build and nothing published, a venue made for
 * another mode, nothing under that id, a mode with no play-test target row). In a competitive run, the published look only.
 * Read several times per mount (mood, intro, look); the dev hand-off is cached on the page's query.
 */
export function studioVenueFor(modeKey: string, search?: string, kv?: KV | null, env?: string): StudioVenueExport | null {
  return studioPickFor(modeKey, { search, kv, env })?.exp ?? null;
}
/** Tests: forget the cached page answer. */
export function resetStudioVenueCache(): void { cache = null; }

/** The mood a mode lights with: the Studio venue's, else its own. (The mood is the look: it holds in a competitive run.) */
export function studioMood(modeKey: string, fallback: VenueMood): VenueMood { return studioVenueFor(modeKey)?.mood ?? fallback; }
/** The broadcast intro a mode opens on: the Studio venue's, else none. A competitive run has no Studio camera action. */
export function studioIntro(modeKey: string): IntroKind | undefined {
  const pick = studioPickFor(modeKey);
  if (!pick || pick.competitive) return undefined;
  const i = pick.exp.intro;
  return i && i !== 'none' ? i : undefined;
}

/**
 * §11: the intro for a mode that HAS its own (Football Rush opens on the walk-in): with a Studio venue the venue's choice —
 * including 'none' — else the mode's own, exactly as it shipped. In a competitive run, always the mode's own (NEX-03).
 */
export function studioIntroOr(modeKey: string, fallback: IntroKind | undefined): IntroKind | undefined {
  const pick = studioPickFor(modeKey);
  if (!pick || pick.competitive) return fallback;
  return pick.exp.intro !== 'none' ? pick.exp.intro : undefined;
}

/** §11: the replay angles a Studio venue picked for this mode's replays, or undefined (the replay director's own cut, and always
 *  in a competitive run). */
export function studioReplayAngles(modeKey: string): ReplayAngle[] | undefined {
  const pick = studioPickFor(modeKey);
  if (!pick || pick.competitive) return undefined;
  const a = pick.exp.replayAngles;
  return a && a.length ? [...a] : undefined;
}

/** The dressing set's key for this export: registered on first use, so VenueProps and NexusVenue's surround see it. */
export function studioPropSetKey(exp: StudioVenueExport): string | null | undefined {
  return studioLook(exp).propSet;
}

/** The export as the PlaceLook mountVenue lays over the spec (published.ts exportPlaceLook, the dev hand-off's id and set key). */
export function studioLook(exp: StudioVenueExport): PlaceLook {
  return exportPlaceLook(exp, { id: 'studio', sub: 'NEXUS STUDIO', tint: '#00e5ff', setKey: `studio_${exp.venueId}`, baseSet: propSetFor(exp.spec) });
}

/** The PlaceLook for `modeKey` when the page carries a Studio venue for it (the mode's one-line `look:` hook). A published venue
 *  is the same PlaceLook its splash entry is (published.ts publishedPlaceLook). */
export function studioLookFor(modeKey: string): PlaceLook | undefined {
  const pick = studioPickFor(modeKey);
  if (!pick) return undefined;
  return pick.published ? publishedPlaceLook(pick.published) : studioLook(pick.exp);
}

// ── the layers ──────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Layer { dispose(): void }

const place = (n: TransformNode, at: readonly number[], yaw: number, s: number): void => {
  n.position.set(at[0], at[1], at[2]); n.rotation.set(0, yaw, 0); n.rotationQuaternion = null; n.scaling.setAll(s);
};

/** The Meshy scans, each under its own node. Missing files are skipped (meshyProps warns once). */
export function mountMeshyLayer(scene: Scene, parent: TransformNode | null, items: readonly ExportMeshyProp[]): Layer & { ready: Promise<number> } {
  const root = new TransformNode('studio_meshy', scene); root.parent = parent;
  let gone = false;
  const ready = Promise.all(items.map(async (m, i) => {
    const node = await spawnMeshyProp(scene, m.key as MeshyPropKey, root, `studio_meshy_${i}_${m.key}`).catch(() => null);
    if (!node) return 0;
    if (gone) { node.dispose(); return 0; }
    place(node, m.at, m.yaw, m.scale);
    return 1;
  })).then((r) => r.reduce<number>((a, b) => a + b, 0));
  return { ready, dispose() { gone = true; root.dispose(); } };
}

/** The name a fixture's lit head takes so scene/FixtureLights.fixtureRole (and EmissiveGlow) know it. */
export function fixtureHeadName(role: ExportFixture['role'], id: string): string {
  return `${role === 'flood' ? 'flood_' : role === 'lamp' ? 'lhead_' : 'lantern_'}studio_${id}`;
}

/** Pole + lit head. The head emits its colour (≥ 0.2, FixtureLights' "a lamp that is off is not a light"). */
export function mountFixtureLayer(scene: Scene, parent: TransformNode | null, items: readonly ExportFixture[]): Layer & { heads: Mesh[] } {
  const root = new TransformNode('studio_fixtures', scene); root.parent = parent;
  // the pole stands right under its own light: lit, it blows out to white (a clustered light cannot exclude it), so it is a
  // flat dark metal that reads the same at noon and at night
  const poleMat = new StandardMaterial('studio_fixture_pole_m', scene);
  poleMat.disableLighting = true; poleMat.emissiveColor = new Color3(0.13, 0.14, 0.16); poleMat.diffuseColor = Color3.Black();
  const heads: Mesh[] = [];
  const mats: StandardMaterial[] = [poleMat];
  for (const f of items) {
    const holder = new TransformNode(`studio_fixture_${f.id}`, scene); holder.parent = root;
    place(holder, f.at, f.yaw, f.scale);
    const h = f.height;
    const pole = MeshBuilder.CreateCylinder(`studio_pole_${f.id}`, { height: h, diameter: f.role === 'flood' ? 0.28 : 0.12, tessellation: 10 }, scene);
    pole.position.y = h / 2; pole.parent = holder; pole.material = poleMat; pole.receiveShadows = true;
    const head = f.role === 'flood'
      ? MeshBuilder.CreateBox(fixtureHeadName(f.role, f.id), { width: 1.4, height: 0.7, depth: 0.25 }, scene)
      : MeshBuilder.CreateSphere(fixtureHeadName(f.role, f.id), { diameter: f.role === 'lamp' ? 0.45 : 0.22, segments: 10 }, scene);
    head.parent = holder;
    head.position.y = h + (f.role === 'flood' ? 0.2 : 0);
    head.position.z = f.role === 'lamp' ? 0.35 : 0;   // a lamp hangs off its arm, toward the play (+z of the fixture)
    if (f.role === 'flood') head.rotation.x = 0.5;   // tipped toward the play (+z of the fixture)
    const c = Color3.FromHexString(f.color);
    // a near-black pick still lights: FixtureLights skips a head whose brightest channel is under 0.2
    const peak = Math.max(c.r, c.g, c.b);
    const lit = peak < 0.01 ? new Color3(0.25, 0.25, 0.25) : peak < 0.25 ? c.scale(0.25 / peak) : c;
    const m = new StandardMaterial(`studio_fixture_head_m_${f.id}`, scene);
    m.emissiveColor = lit; m.diffuseColor = Color3.Black(); m.disableLighting = true;
    head.material = m; mats.push(m);
    heads.push(head);
  }
  return { heads, dispose() { root.dispose(false, true); for (const m of mats) m.dispose(); } };
}

/**
 * Placed marks: GroundDecals' pool with `persist` stamps (docs/NEXUS-STUDIO.md §8), so a mark is stamped once, never fades and
 * a mode's transient marks never take its slot. At most `cap` kept marks per kind (the pool's size): the rest are not drawn.
 */
export function mountDecalLayer(scene: Scene, tier: QualityTier, items: readonly ExportDecal[]): Layer & { stamped: number; live(): number } {
  if (!items.length) return { stamped: 0, live: () => 0, dispose() {} };
  const pool = mountGroundDecals(scene, tier);
  const cap = decalCap(tier);
  const kinds = new Map<ExportDecal['kind'], number>();
  let stamped = 0;
  for (const d of items) {
    const n = kinds.get(d.kind) ?? 0;
    if (n >= cap) continue;
    pool.stamp(d.kind, d.at[0], d.at[2], d.yaw, { y: d.at[1], scale: d.scale, persist: true });
    kinds.set(d.kind, n + 1); stamped++;
  }
  /** Marks on the ground now. */
  const live = (): number => { let n = 0; for (const k of kinds.keys()) n += pool.live(k); return n; };
  return { stamped, live, dispose() { pool.dispose(); } };
}

/** The crowd layer's handle: the crowd's react, and (studio-5) every reaction it makes, for the cast fans. */
export interface StudioCrowd extends CrowdReactions { react(kind: string, strength?: number): void }

/**
 * The export's stands as a crowd (visual/crowd). `ctx` may carry the mode's momentum and phase: the crowd then reacts.
 * studio-5 (§13.1): `crowd.onReact` hears EVERY reaction the crowd makes, whoever asked — mountModeCrowd's momentum, tier and
 * end-of-match listeners, a script's crowd action, the dev rig's `felCrowd` — because they all call the handle's `react`, which
 * is wrapped here once. The crowd's own reaction runs first and unchanged; the listeners (the cast fans) only hear it.
 */
export function mountCrowdLayer(ctx: { scene: Scene; momentum?: unknown; phase?: () => string }, crowd: ExportCrowd | null): Layer & { seats: number; crowd: StudioCrowd | null } {
  if (!crowd?.stands.length) return { seats: 0, crowd: null, dispose() {} };
  const venue: CrowdVenue = {
    stands: crowd.stands.map((s) => ({ id: `studio_${s.id}`, front: [...s.front] as [number, number, number], yaw: s.yaw, width: s.width, rows: s.rows, step: [...s.step] as [number, number], posture: s.posture, benches: s.benches, gaps: s.gaps })),
    focus: [...crowd.focus] as [number, number, number], eye: [...crowd.eye] as [number, number, number],
    camera: { at: [...crowd.camera.at] as [number, number, number], into: [...crowd.camera.into] as [number, number], margin: crowd.camera.margin },
  };
  const h = mountModeCrowd(ctx as Parameters<typeof mountModeCrowd>[0], 'tennis', { venue });
  if (!h) return { seats: 0, crowd: null, dispose() {} };
  const heard = new Set<(kind: ReactionKind, strength: number) => void>();
  const own = h.react.bind(h);
  h.react = (kind, strength) => {
    own(kind, strength);
    for (const fn of [...heard]) { try { fn(kind, strength ?? 1); } catch (e) { console.warn('[NEXUS-STUDIO] a crowd listener failed:', e instanceof Error ? e.message : e); } }
  };
  const handle: StudioCrowd = {
    react: (kind, strength) => h.react(kind as ReactionKind, strength),
    onReact(fn) { heard.add(fn); return () => { heard.delete(fn); }; },
  };
  return { seats: h.seats, crowd: handle, dispose() { heard.clear(); h.dispose(); } };
}

/** The weather's look (never its gameplay: nothing here reads the kit's modifiers). 'natural' mounts nothing. */
export function mountWeatherLayer(scene: Scene, lights: LightRigHandle | null, pick: string, family: WeatherFamily, opts: { tier: QualityTier; keepSky: boolean; seed?: number }): Layer {
  if (!lights || !pick || pick === 'natural') return { dispose() {} };
  const fx = mountWeatherFx(scene, lights, WeatherKit.fromPick(pick, family, opts.seed ?? 7), { tier: opts.tier, keepSky: opts.keepSky });
  const obs = scene.onBeforeRenderObservable.add(() => fx.update(Math.min(0.1, scene.getEngine().getDeltaTime() / 1000)));
  return { dispose() { scene.onBeforeRenderObservable.remove(obs); fx.dispose(); } };
}

// ── everything but the venue itself, for a mode ─────────────────────────────────────────────────────────────────────

export interface StudioModeCtx {
  scene: Scene;
  lights?: LightRigHandle | null;
  momentum?: unknown;
  phase?: () => string;
  camDirector?: { inIntro: boolean; update(subject: Vector3, velocity: Vector3, objective: Vector3 | null): void };
  heroRef?: { current: TransformNode | null };
  /** The mode's play camera (put back as the mode left it when the intro ends). */
  camera?: { position: Vector3; fov: number; getTarget(): Vector3; setTarget(t: Vector3): void };
  objectiveRef?: { current: Vector3 | null };
  /** track 4: the HUD bridge (the script host taps it to hear the score, and writes its banner through it) */
  setHud?: (u: Record<string, HudValue>) => void;
  /** track 4: the mode's replay (a script's replay shot), where the mode replays */
  highlight?: () => Promise<void>;
}

export interface StudioExtras extends Layer {
  readonly layers: Record<'meshy' | 'fixtures' | 'decals' | 'crowd' | 'weather', Layer>;
  readonly scripts?: ScriptHost;
  /** finish-p9: re-mount these layers from `next` in the running round (dispose the old, mount the new; the next frame draws
   *  them). A crowd or fixtures swap re-mounts the scripts too (they hold the crowd and the lamp heads). */
  swap?(next: StudioVenueExport, which: Iterable<LiveLayer>): void;
}

/** finish-p9: mountStudioExtras' layers, each re-mountable by a live swap. */
type StudioLayers = { meshy: Layer; buildings: BuildingLayer; fixtures: Layer & { heads: Mesh[] }; decals: Layer; crowd: Layer & { crowd: StudioCrowd | null }; weather: Layer; crowdCast: Layer | null };

/** Mount everything the export adds over the venue (call right after mountVenue with `studioLook(exp)`). */
export function mountStudioExtras(ctx: StudioModeCtx, exp: StudioVenueExport, opts: { stepIntro?: boolean } = {}): StudioExtras {
  const { scene } = ctx;
  const tier = ((scene.metadata as { felTier?: QualityTier } | null)?.felTier ?? ctx.lights?.tier ?? 'desktop') as QualityTier;
  const family = targetOf(exp.target)?.weatherFamily ?? 'court';
  // the routed GlossyFloor line reads this (docs/NEXUS-STUDIO.md §8); the floor kind is the export's own
  const meta = (scene.metadata ??= {}) as Record<string, unknown>;
  if (exp.glossyFloor) meta.felStudioGround = 'court'; else delete meta.felStudioGround;
  // finish-p9: the fields are re-assigned by a live swap (StudioLayers keeps them typed wide enough for that)
  const layers = {
    meshy: mountMeshyLayer(scene, null, exp.meshy),
    fixtures: mountFixtureLayer(scene, null, exp.fixtures),
    decals: mountDecalLayer(scene, tier, exp.decals),
    buildings: mountBuildingLayer(scene, null, tier, exp.buildings ?? []),   // lane/homes-cities
    crowd: mountCrowdLayer({ scene, momentum: ctx.momentum, phase: ctx.phase }, exp.crowd),
    weather: mountWeatherLayer(scene, ctx.lights ?? null, exp.weather, family, { tier, keepSky: !!exp.look.sky }),
    crowdCast: null,
  } as StudioLayers;
  // studio-4b: project characters seated among the fans (castLayer.ts), visual only; none on the mobile tier.
  // studio-5: they hear the crowd's reactions and cheer with it (castCheer.ts)
  layers.crowdCast = mountCrowdCastLayer(scene, exp.cast?.crowd, exp.crowd, { tier, frame: castFrameFor(exp.target), hears: layers.crowd.crowd });
  // A mode with a fixed camera (Tiebreak snaps once) never steps its director, so the intro it was given would never run.
  // The stepper runs it on the frame the mode set up when play began (that subject, that objective), and when the intro
  // ends puts the mode's own camera back exactly as the mode left it: the play camera is the mode's, not the follow's.
  const zero = Vector3.Zero();
  let held: { subject: Vector3; objective: Vector3 | null; pos: Vector3; target: Vector3; fov: number } | null = null;
  // track 4: a project's scripts, run by the host on the mode's own events (presentation only — scriptHost.ts)
  const target = targetOf(exp.target);
  const hostFor = (e: StudioVenueExport): ScriptHost => mountScriptHost(ctx as ScriptHostCtx, e.scripts ?? [], {
    crowd: layers.crowd.crowd, fixtureHeads: layers.fixtures.heads, subject: e.subject ?? target?.subject, ...(target?.scoreKeys ? { scoreKeys: target.scoreKeys } : {}),
  });
  let scripts = hostFor(exp);
  const scriptedShots = (exp.scripts ?? []).some((s) => s.nodes.some((n) => n.kind === 'camera' && n.params.shot !== 'replay'));
  const stepper = opts.stepIntro && ctx.camDirector && (exp.intro !== 'none' || scriptedShots)
    ? scene.onBeforeRenderObservable.add(() => {
      const d = ctx.camDirector!;
      const cam = ctx.camera;
      if (!d.inIntro) {
        if (held && cam) { cam.position.copyFrom(held.pos); cam.setTarget(held.target); cam.fov = held.fov; }
        held = null;
        return;
      }
      const hero = ctx.heroRef?.current;
      if (!hero) return;
      if (!held) {
        held = { subject: hero.getAbsolutePosition().clone(), objective: ctx.objectiveRef?.current?.clone() ?? null,
          pos: cam?.position.clone() ?? Vector3.Zero(), target: cam?.getTarget().clone() ?? Vector3.Zero(), fov: cam?.fov ?? 0.8 };
      }
      d.update(held.subject, zero, held.objective);
      if (!d.inIntro && cam) { cam.position.copyFrom(held.pos); cam.setTarget(held.target); cam.fov = held.fov; held = null; }
    })
    : null;
  return {
    layers,
    get scripts() { return scripts; },
    swap(next, which) {
      // finish-p9 (play-and-edit): each named layer is disposed and mounted again from `next`, exactly as it was first mounted
      const set = new Set(which);
      const rescript = set.has('scripts') || set.has('crowd') || set.has('fixtures');
      if (rescript) scripts.dispose();   // first: it holds the crowd and the lamp heads it may light
      if (set.has('meshy')) { layers.meshy.dispose(); layers.meshy = mountMeshyLayer(scene, null, next.meshy); }
      if (set.has('fixtures')) {
        layers.fixtures.dispose(); layers.fixtures = mountFixtureLayer(scene, null, next.fixtures);
        // the fixtures' own lights (desktop/high): only that line of captureVenue, centred where the round centred it
        ctx.lights?.recaptureFixtures?.(ctx.heroRef?.current?.getAbsolutePosition() ?? null);
      }
      if (set.has('buildings')) { layers.buildings.dispose(); layers.buildings = mountBuildingLayer(scene, null, tier, next.buildings ?? []); }   // lane/homes-cities
      if (set.has('decals')) { layers.decals.dispose(); layers.decals = mountDecalLayer(scene, tier, next.decals); }
      if (set.has('crowd')) {
        layers.crowdCast?.dispose(); layers.crowd.dispose();
        layers.crowd = mountCrowdLayer({ scene, momentum: ctx.momentum, phase: ctx.phase }, next.crowd);
        layers.crowdCast = mountCrowdCastLayer(scene, next.cast?.crowd, next.crowd, { tier, frame: castFrameFor(next.target), hears: layers.crowd.crowd });
      }
      if (set.has('weather')) { layers.weather.dispose(); layers.weather = mountWeatherLayer(scene, ctx.lights ?? null, next.weather, family, { tier, keepSky: !!next.look.sky }); }
      if (rescript) scripts = hostFor(next);
    },
    dispose() {
      scripts.dispose();
      if (stepper) scene.onBeforeRenderObservable.remove(stepper);
      for (const l of Object.values(layers)) l?.dispose();
      delete meta.felStudioGround;
    },
  };
}

/**
 * A mode's one-line hook: the extras for the Studio venue this page carries for `modeKey` (or the published one the player's
 * place pick names), or null. A venue that casts a player (track 3; a dev hand-off only — a publication carries no cast) seats
 * that look as the session's identity HERE — before the mode's load() spawns its hero — so the mode's own spawn
 * (CharacterLibrary.spawn → resolveIdentity → the body file → applyIdentity) dresses the hero in it. Dispose forgets it, so the
 * next mount resolves the player's own look again.
 * NEX-03: the scene's competitive stamp (ModeHarness) is read here, OR-ed with the page's: in a competitive run the extras are the
 * look only — no scripts, no intro stepper, no cast (lookOnly).
 */
export function mountStudioFor(modeKey: string, ctx: StudioModeCtx): StudioExtras | null {
  const pick = studioPickFor(modeKey, { competitive: isCompetitive(ctx.scene?.metadata) });
  if (!pick) return null;
  const exp = pick.exp;
  console.info(`[NEXUS-STUDIO] ${modeKey}: "${exp.name}" (${pick.source}${pick.competitive ? ', competitive: the look only' : ''}) — ${exp.kit.length} kit props, ${exp.meshy.length} scans, ${exp.fixtures.length} fixtures, ${exp.crowd?.stands.length ?? 0} stands, ${exp.decals.length} decals${exp.cast?.player ? `, cast: ${exp.cast.player.name}` : ''}`);
  const cast = exp.cast?.player ?? null;
  // the cast's own height and build only where this mode's fairness review allows it (targets.ts castFrame), else the standard frame
  if (cast) primeIdentity(castIdentity(cast, { frame: castFrameFor(modeKey) }));
  // a mode that steps its own director (Football Rush's follow camera) runs the intro itself; a second stepper would double it
  const extras = mountStudioExtras(ctx, exp, { stepIntro: !pick.competitive && targetOf(modeKey)?.stepsOwnDirector !== true });
  const out: StudioExtras = {
    layers: extras.layers,
    get scripts() { return extras.scripts; },
    swap: (next, which) => extras.swap?.(next, which),
    dispose() { if (liveExtras === out) liveExtras = null; extras.dispose(); if (cast) invalidateIdentity(); },
  };
  // finish-p9: a round running the Studio's in-memory venue is the one the Studio swaps edits into
  if (pick.source === 'studio') liveExtras = out;
  return out;
}
