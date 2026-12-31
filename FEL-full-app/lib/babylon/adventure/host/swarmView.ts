/**
 * lane/lock-swarm: what the crowd's rules and the lock show. All small, steady shapes (nothing flashes), pooled and made only when a switch
 * is on:
 *   an ARROW at the edge of the picture for an enemy about to strike from outside it (combat.edgeWarn; and the crowd's own first warning),
 *   a MARK over each enemy that has been called to a rush, and a smaller one over a leader (combat.swarm / combat.swarmRoles),
 *   a faint RING on the enemy a spell would aim at while no lock is chosen (combat.lockAim).
 */
import { Color3, Mesh, MeshBuilder, StandardMaterial, Vector3, type Scene, type TargetCamera } from '@babylonjs/core';
import type { ActorId, AdventureActor } from '../contracts';
import type { CombatSystem } from '../combat/index';
import type { SwarmCue } from '../combat/swarm';
import { edgeWarnOn, lockAimOn, swarmOn } from '../combat/swarmTuning';

/** [TUNE] sizes as a share of the picture's height, and how far in from the edge the arrow sits. */
export const EDGE = { pool: 3, poolUpright: 2, upright: 0.72, size: 0.034, grow: 0.022, inset: 0.86, marks: 12, markM: 0.24, leaderM: 0.16 } as const;
export type SwarmSound = SwarmCue | 'warn';

/** Where the arrow for a point outside the picture goes: x, y on the inset frame (-1..1) and its turn. False = it is in the picture. */
export function edgePlace(vx: number, vy: number, vz: number, half: number, aspect: number, out: { x: number; y: number; turn: number }): boolean {
  if (vz > 0.05) { const nx = vx / (vz * half * aspect), ny = vy / (vz * half); if (Math.abs(nx) <= 1 && Math.abs(ny) <= 1) return false; }
  // behind the eye the picture is mirrored, so go by the side it is on; straight behind = the bottom edge
  let dx = vx / aspect, dy = vz > 0.05 ? vy : -Math.abs(vz) * 0.6 - Math.abs(vy) * 0.2;
  const m = Math.max(Math.abs(dx), Math.abs(dy), 1e-6); dx /= m; dy /= m;
  out.x = dx * EDGE.inset; out.y = dy * EDGE.inset; out.turn = Math.atan2(dy, dx * aspect);
  return true;
}

export interface SwarmView { sync(nowMs: number, reduced: boolean): void; dispose(): void; /** arrows shown now (tests) */ readonly arrows: number }

export function bindSwarmView(o: { scene: Scene; combat: CombatSystem; actors: ReadonlyMap<ActorId, AdventureActor>; localPlayerId: ActorId; onSound?: (kind: SwarmSound, id: ActorId) => void }): SwarmView {
  const { scene, combat, actors } = o;
  let arrows: Mesh[] | null = null, marks: Mesh[] | null = null, ring: Mesh | null = null, shown = 0;
  const own: { dispose(): void }[] = [], v = new Vector3(), at = { x: 0, y: 0, turn: 0 };
  const warned = new Set<ActorId>();
  // the most urgent ones outside the picture, soonest first; an upright screen shows two, or its edges fill up
  const pick = Array.from({ length: EDGE.pool }, () => ({ x: 0, y: 0, turn: 0, going: 0 }));
  const mat = (name: string, hex: string, alpha: number): StandardMaterial => { const m = new StandardMaterial(name, scene); m.emissiveColor = Color3.FromHexString(hex); m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.disableLighting = true; m.alpha = alpha; m.backFaceCulling = false; own.push(m); return m; };
  const tri = (name: string, m: StandardMaterial): Mesh => { const d = MeshBuilder.CreateDisc(name, { radius: 1, tessellation: 3 }, scene); d.isPickable = false; d.material = m; d.setEnabled(false); own.push(d); return d; };
  const arrowsOf = (): Mesh[] => { if (!arrows) { const m = mat('adv_edge_warn', '#ff5a3b', 0.9); arrows = Array.from({ length: EDGE.pool }, (_, k) => { const d = tri(`adv_edge_${k}`, m); d.renderingGroupId = 1; return d; }); } return arrows; };
  const marksOf = (): Mesh[] => { if (!marks) { const m = mat('adv_call_mark', '#ffb347', 0.95); marks = Array.from({ length: EDGE.marks }, (_, k) => { const d = tri(`adv_call_${k}`, m); d.billboardMode = 7; d.rotation.z = -Math.PI / 2; return d; }); } return marks; };
  const off = (l: Mesh[] | null, from: number): void => { if (l) for (let k = from; k < l.length; k++) if (l[k].isEnabled()) l[k].setEnabled(false); };

  const ringOf = (): void => { if (ring) return; ring = MeshBuilder.CreateTorus('adv_soft_ring', { diameter: 0.5, thickness: 0.03, tessellation: 20 }, scene); ring.isPickable = false; ring.billboardMode = 7; ring.rotation.x = Math.PI / 2; ring.material = mat('adv_soft_ring_mat', '#e6fbff', 0.45); own.push(ring); ring.setEnabled(false); };
  // made as the place loads, not in the middle of a fight (a switch turned on later still makes its own)
  if (lockAimOn()) ringOf(); if (swarmOn() || edgeWarnOn()) arrowsOf(); if (swarmOn()) marksOf();

  return {
    get arrows() { return shown; },
    sync(nowMs, reduced) {
      const me = actors.get(o.localPlayerId), cam = scene.activeCamera as TargetCamera | null, crowd = swarmOn(), sw = combat.swarm;
      shown = 0; let k = 0;
      if (me && cam) {
        const half = Math.tan(cam.fov / 2), aspect = scene.getEngine().getAspectRatio(cam) || 1.78;
        if (crowd || lockAimOn()) sw.viewHalfRad = Math.atan(half * aspect);   // the lock asks who is in the picture too, with the crowd's rules off
        if (crowd) { sw.drainCues((kind, id) => { if (id === o.localPlayerId) o.onSound?.(kind, id); }); }
        if (crowd || edgeWarnOn()) {
          const view = cam.getViewMatrix(), most = aspect < 1 ? EDGE.poolUpright : EDGE.pool;
          for (const q of pick) q.going = 0;
          for (const a of actors.values()) {
            if ((a.kind !== 'monster' && a.kind !== 'boss') || !(a.stats.hp.cur > 0)) continue;
            const t = combat.telegraphOf(a.id), m = sw.memberOf(a.id);
            const going = (t && t.phase === 'windup' && (!m || m.brain.targetId === me.id)) ? 0.4 + 0.6 * t.t01 : crowd && m?.brain.targetId === me.id ? sw.warning(a.id) * 0.4 : -1;
            if (going < 0) { warned.delete(a.id); continue; }
            v.set(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z); Vector3.TransformCoordinatesToRef(v, view, v);
            if (!edgePlace(v.x, v.y, v.z, half, aspect, at)) continue;
            if (!warned.has(a.id)) { warned.add(a.id); o.onSound?.('warn', a.id); }
            let i = shown < most ? shown++ : most - 1;
            if (i === most - 1 && shown === most && pick[i].going >= going && pick[i].going > 0) continue;
            for (; i > 0 && pick[i - 1].going < going; i--) { const u = pick[i], w = pick[i - 1]; pick[i - 1] = u; pick[i] = w; }
            const q = pick[i]; q.x = at.x; q.y = at.y; q.turn = at.turn; q.going = going;
          }
          const z = Math.max(1, cam.minZ * 3);
          for (let i = 0; i < shown; i++) {
            const d = arrowsOf()[i], q = pick[i], s = (EDGE.size + EDGE.grow * q.going) * 2 * half * z * (aspect < 1 ? EDGE.upright : 1);
            d.parent = cam; d.position.set(q.x * half * aspect * z, q.y * half * z, z); d.rotation.z = q.turn; d.scaling.set(s, s * 0.8, 1);
            if (!d.isEnabled()) d.setEnabled(true);
          }
        }
        if (crowd) for (const a of actors.values()) {
          if (a.kind !== 'monster' || !(a.stats.hp.cur > 0) || k >= EDGE.marks) continue;
          const c = sw.calling(a.id), lead = sw.isLeader(a.id);
          if (c < 0 && !lead) continue;
          const d = marksOf()[k++], s = c >= 0 ? EDGE.markM * (0.7 + 0.5 * c) : EDGE.leaderM, bob = reduced || c < 0 ? 0 : Math.sin(nowMs * 0.008) * 0.05;
          d.position.set(a.pos.x, a.pos.y + a.height + 0.35 + bob, a.pos.z); d.scaling.set(s, s * 1.15, 1);
          if (!d.isEnabled()) d.setEnabled(true);
        }
      }
      off(arrows, shown); off(marks, k);
      // the soft aim: a thin small ring, only while nothing is locked by hand
      const soft = lockAimOn() && me?.softAim && !me.lock ? actors.get(me.softAim) : undefined;
      if (soft && soft.stats.hp.cur > 0) {
        ringOf();
        ring!.position.set(soft.pos.x, soft.pos.y + soft.height * 0.6, soft.pos.z); ring!.setEnabled(true);
      } else if (ring?.isEnabled()) ring.setEnabled(false);
    },
    dispose() { for (let i = own.length - 1; i >= 0; i--) own[i].dispose(); own.length = 0; arrows = null; marks = null; ring = null; warned.clear(); },
  };
}
