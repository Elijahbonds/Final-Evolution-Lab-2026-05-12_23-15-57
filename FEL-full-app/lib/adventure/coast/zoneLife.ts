/**
 * THE COAST ZONE'S LIFE, phase B (lane/coast-b): the partner's body, the creatures' bodies, and the creature log's keeper.
 * CoastZoneMode owns the frame; this file draws and remembers.
 *
 *   partner body   a creature partner wears the Adventure's creature placeholder (world/view buildCreatureBody), a character
 *                  partner the hero body tinted, as AdventureMode draws them; both moved by the Adventure's movement view.
 *   creatures      zoneCreatures' herd, each in the same placeholder body (its element's colour, wings from stage 2), shown
 *                  only while its 64 m piece is drawn at full or LOD (the zone's streaming), with a small hop while it walks.
 *   the log        LogKeeper: the Adventure save loaded once, a new entry folded in (creatureLog withLog) and stored the
 *                  Adventure's way (save/deviceStore storeAdventureSave under the save policy). It never writes when the
 *                  device copy could not be read cleanly (a corrupt or unreadable save is the Adventure's to recover), and it
 *                  never writes a loaned partner.
 */

import { Color3, Matrix, Mesh, Quaternion, StandardMaterial, TransformNode, Vector3, VertexData, type Scene } from '@babylonjs/core';
import type { AdventureActor, AdventureSave, PartnerDef } from '@/lib/babylon/adventure/contracts';
import type { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { bindMovementView, type MovementView } from '@/lib/babylon/adventure/movement/view';
import { placeBody, type PlaceholderBody } from '@/lib/babylon/adventure/world/view';
import { partnerCreatureBody, zoneCreatureBody } from '@/lib/babylon/adventure/world/creatureBody';   // lane/models-c (models pass phase 2)
import { CharacterLibrary, type SpawnedCharacter } from '@/lib/babylon/core/CharacterLibrary';
import { DEFAULT_HERO_URL } from '@/lib/babylon/core/athleteRoster';
import { installSafePlay } from '@/lib/babylon/anim/clipRegistry';
import type { CharacterAnimator } from '@/lib/babylon/anim/CharacterAnimator';
import { loadAdventureSave, storeAdventureSave } from '@/lib/babylon/adventure/save/deviceStore';
import type { SavePolicy } from '@/lib/babylon/adventure/save/policy';
import { pieceAt, pieceKey, type Tier } from './zoneLayout';
import { ZONE_CREATURES, type CreatureHerd } from './zoneCreatures';
import { readLog, withLog, type LogEntry } from './creatureLog';
import type { Sighting } from './zoneUi';
import { GULL, gullAt, gullOrbits, type GullOrbit, type GullPose } from './zoneAmbient';

const NO_ANIM: Pick<CharacterAnimator, 'play' | 'setSpeed'> = { play: () => null, setSpeed: () => {} };

// ── the partner's body ───────────────────────────────────────────────────────────────────────────────────────────────

export interface PartnerBody { root: TransformNode; view: MovementView; skinned: boolean; dispose(): void }

/** `q`, `save`: another host's partner (lane/world-on: the one that joins the city's host on the Coast) and the save its looks come from. */
export async function mountPartnerBody(scene: Scene, host: AdventureHost, def: PartnerDef, modeId: string, q: AdventureActor | null = host.partnerActor, save: AdventureSave = host.save): Promise<PartnerBody | null> {
  if (!q) return null;
  const actor = () => host.world.actors.get(q.id);
  const telemetry = () => host.movement.inspect(q.id);
  const clock = () => host.tSec;
  if (def.kind === 'character') {
    const root = new TransformNode('coast_partner', scene);
    const pose = new TransformNode('coast_partner_pose', scene);
    pose.parent = root;
    const char: SpawnedCharacter = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { position: Vector3.Zero(), yawRad: 0, startClip: 'idle_stand', modeId, tint: '#fde68a' });
    installSafePlay(char.animator, modeId);
    char.root.parent = pose; char.root.position.set(0, 0, 0); char.root.rotation.set(0, 0, 0);
    const view = bindMovementView({ animator: char.animator, poseNode: pose, actor, telemetry, clock });
    placeBody(root, q);
    return { root, view, skinned: true, dispose() { view.dispose(); char.dispose(); pose.dispose(); root.dispose(); } };
  }
  const ph = partnerCreatureBody(scene, q, def, def.creature?.stage ?? 0, save);   // lane/models-c: art.creatureBodyV1 (0 = buildCreatureBody)
  const view = bindMovementView({ animator: NO_ANIM, poseNode: ph.pose, actor, telemetry, clock });
  placeBody(ph.root, q);
  return { root: ph.root, view, skinned: false, dispose() { view.dispose(); ph.dispose(); } };
}

// ── the creatures' bodies ────────────────────────────────────────────────────────────────────────────────────────────

export class CreatureBodies {
  private readonly bodies: PlaceholderBody[] = [];
  private t = 0;
  /** `later` (lane/travel, world.seams): build none yet; grow() builds the next one. */
  constructor(private readonly scene: Scene, private readonly herd: CreatureHerd, later = false) {
    // lane/models-c: art.creatureBodyV1 (0 = buildCreatureBody): each creature's garden visitor body
    while (!later && this.grow()) { /* every one */ }
  }
  /** The next creature's body; false when all stand. */
  grow(): boolean {
    const w = this.herd.walkers[this.bodies.length];
    if (!w) return false;
    this.bodies.push(zoneCreatureBody(this.scene, { id: `coast_c_${w.def.id}` } as AdventureActor, w.def.id, w.def.element, w.def.stage));
    return true;
  }

  /** Place every creature; a creature whose piece is drawn far (the streamer) is hidden, and does not move on screen. */
  frame(dt: number, tiers: ReadonlyMap<string, Tier>): number {
    this.t += dt;
    let shown = 0;
    this.herd.walkers.forEach((w, i) => {
      const b = this.bodies[i], s = w.s;
      if (!b) return;
      const [pi, pj] = pieceAt(s.x, s.z);
      const on = (tiers.get(pieceKey(pi, pj)) ?? 'far') !== 'far';
      b.root.setEnabled(on);
      if (!on) return;
      shown++;
      b.root.position.set(s.x, s.y, s.z);
      b.root.rotation.y = s.yaw;
      // a hop while it walks; quicker and higher when it is coming over to you or bolting (open-world pass, phase 6)
      const lively = s.mood === 'come' || s.mood === 'flee';
      b.pose.position.y = s.moving ? Math.abs(Math.sin(this.t * (lively ? 13 : 9) + i)) * (lively ? 0.2 : 0.12) : 0;
    });
    return shown;
  }

  dispose(): void { for (const b of this.bodies) b.dispose(); }
}

// ── the gulls (open-world pass, phase 6: zoneAmbient.ts is where they fly) ──────────────────────────────────────────────

/** The flock: ONE mesh (two wings, 2 triangles), a thin instance a gull. A wing beat is the instance's height scale. */
export class GullFlock {
  readonly mesh: Mesh;
  private readonly orbits: GullOrbit[];
  private readonly buf: Float32Array;
  private readonly mat: StandardMaterial;
  private t = 0;
  private readonly pose: GullPose = { x: 0, y: 0, z: 0, yaw: 0, bank: 0, flap: 0 };
  private readonly m = new Matrix(); private readonly q = new Quaternion(); private readonly sc = new Vector3(); private readonly at = new Vector3();
  constructor(scene: Scene, count: number) {
    this.orbits = gullOrbits(count);
    const mesh = new Mesh('coast_gulls', scene), vd = new VertexData();
    // nose, tail, left tip, right tip: the tips a little up and back (a shallow M from behind)
    vd.positions = [0, 0, 0.22, 0, 0, -0.2, -0.5, 0.14, -0.06, 0.5, 0.14, -0.06];
    vd.indices = [0, 1, 2, 0, 3, 1];
    vd.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
    vd.applyToMesh(mesh);
    this.mat = new StandardMaterial('coast_gull_mat', scene);
    this.mat.disableLighting = true; this.mat.emissiveColor = new Color3(0.93, 0.94, 0.95); this.mat.backFaceCulling = false;
    mesh.material = this.mat; mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true;   // its instances are spread over the whole zone
    this.buf = new Float32Array(Math.max(1, this.orbits.length) * 16);
    mesh.thinInstanceSetBuffer('matrix', this.buf, 16, false);
    mesh.thinInstanceCount = this.orbits.length;
    mesh.setEnabled(this.orbits.length > 0);
    this.mesh = mesh;
    this.frame(0);
  }

  get count(): number { return this.orbits.length; }

  frame(dt: number): void {
    this.t += dt;
    this.orbits.forEach((o, i) => {
      const p = gullAt(o, this.t, this.pose);
      Quaternion.RotationYawPitchRollToRef(p.yaw, 0, p.bank, this.q);
      this.sc.set(GULL.spanM, GULL.spanM * (0.4 + p.flap * 1.4), GULL.spanM);
      this.at.set(p.x, p.y, p.z);
      Matrix.ComposeToRef(this.sc, this.q, this.at, this.m);
      this.m.copyToArray(this.buf, i * 16);
    });
    if (this.orbits.length) this.mesh.thinInstanceBufferUpdated('matrix');
  }

  dispose(): void { this.mesh.dispose(); this.mat.dispose(); }
}

// ── the log's keeper ─────────────────────────────────────────────────────────────────────────────────────────────────

export class LogKeeper {
  private save: AdventureSave;
  /** May this keeper write the device save? Only when it was read cleanly (or there was none yet). */
  readonly canStore: boolean;
  stores = 0;
  constructor(private readonly o: { now: () => number; policy: SavePolicy; storage?: Parameters<typeof loadAdventureSave>[0]['storage'] }) {
    const r = loadAdventureSave({ now: o.now(), storage: o.storage });
    this.save = r.save;
    this.canStore = r.status === 'loaded' || r.status === 'migrated' || r.status === 'empty';
  }

  /** lane/travel: read the device's save again (you were in another place that saves too). A copy that cannot be read cleanly changes nothing. */
  reload(): void { const r = loadAdventureSave({ now: this.o.now(), storage: this.o.storage }); if (r.status === 'loaded' || r.status === 'migrated') this.save = r.save; }

  /** The save as read (for the party: its partner, if it has one). */
  get doc(): AdventureSave { return this.save; }
  entries(): LogEntry[] { return readLog(this.save); }

  /** Fold a change into the save and store it (the quests, the played marks): `fn` returns the new save, or null for no change. */
  update(fn: (save: AdventureSave) => AdventureSave | null): boolean {
    const next = fn(this.save);
    if (!next) return false;
    this.save = next;
    if (this.canStore) { storeAdventureSave(next, { now: this.o.now(), policy: this.o.policy, storage: this.o.storage }); this.stores++; }
    return true;
  }

  /** Log `id` at `level`. Returns the new entry's note, or null when it was already logged that far. */
  note(id: string, level: 1 | 2): Sighting | null {
    const next = withLog(this.save, id, level);
    if (!next) return null;
    this.save = next;
    if (this.canStore) { storeAdventureSave(next, { now: this.o.now(), policy: this.o.policy, storage: this.o.storage }); this.stores++; }
    const c = ZONE_CREATURES.find((x) => x.id === id)!;
    return { id, name: c.name, level, at: this.o.now() };
  }
}
