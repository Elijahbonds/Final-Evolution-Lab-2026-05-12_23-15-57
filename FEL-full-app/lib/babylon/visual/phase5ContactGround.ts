/**
 * #26 Grounded contact shadows under props, NPCs and ungrounded bodies
 * (behind `look.p5ContactGround`, default 0).
 * Q-6 & N-2: every mobile pool slot uses a disposable TransformNode so dispose() frees
 * its slot in `fel_discs_contact`, and every body disc + desktop material is disposed cleanly.
 */
import { Color3, Mesh, StandardMaterial, TransformNode, VertexData } from '@babylonjs/core';
import type { AbstractMesh, Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import type { QualityTier } from '../scene/QualityTier';
import { sceneModeId } from '../scene/lookPolicy';
import { oneLookOn } from '../scene/oneLook';
import { phase5Allowed } from '../scene/phase5Guard';
import { attachContactShadow } from './contactShadow';

export const P5_CONTACT_GROUND = 0;
const MAX_PROPS = 96;
const FLOOR_TOL_M = 0.08;

export function p5ContactGroundOn(modeId: string | null | undefined): boolean {
  if (!phase5Allowed(modeId)) return false;
  try {
    return feel('look.p5ContactGround', P5_CONTACT_GROUND) >= 0.5;
  } catch {
    return P5_CONTACT_GROUND >= 0.5;
  }
}

export interface Phase5ContactHandle {
  readonly laid: number;
  readonly mesh: Mesh | null;
  dispose(): void;
}

function isCandidateProp(m: AbstractMesh): boolean {
  if (!m.isEnabled() || !m.isVisible) return false;
  if (m.getTotalVertices() <= 0) return false;
  const meta = (m.metadata ?? {}) as Record<string, unknown>;
  if (meta.felMidgroundFootprint) return false;
  const n = m.name.toLowerCase();
  if (n.includes('p5_') || n.includes('contact') || n.includes('shadow') || n.includes('sky') || n.includes('dome')) return false;
  return (
    n.includes('prop_') ||
    n.includes('venue_props') ||
    n.includes('bench') ||
    n.includes('crate') ||
    n.includes('post') ||
    n.includes('pole') ||
    n.includes('lamp') ||
    n.includes('npc') ||
    Boolean(meta.felProp)
  );
}

function buildDesktopPropMesh(
  scene: Scene,
  discs: Array<{ x: number; y: number; z: number; rx: number; rz: number }>,
): Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const SEGS = 12;

  for (const d of discs) {
    const base = positions.length / 3;
    const y = d.y + 0.014;
    positions.push(d.x, y, d.z);
    normals.push(0, 1, 0);
    colors.push(0, 0, 0, 0.38);
    for (let i = 0; i < SEGS; i++) {
      const a = (i / SEGS) * Math.PI * 2;
      positions.push(d.x + Math.cos(a) * d.rx, y, d.z + Math.sin(a) * d.rz);
      normals.push(0, 1, 0);
      colors.push(0, 0, 0, 0);
    }
    for (let i = 0; i < SEGS; i++) {
      const next = (i + 1) % SEGS;
      indices.push(base, base + 1 + i, base + 1 + next);
    }
  }

  const mesh = new Mesh('p5_prop_contacts', scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.colors = colors;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  const mat = new StandardMaterial('p5_prop_contacts_mat', scene);
  mat.disableLighting = true;
  mat.diffuseColor = Color3.Black();
  mat.emissiveColor = Color3.Black();
  mat.zOffset = -2;
  mat.backFaceCulling = false;
  mesh.material = mat;
  mesh.hasVertexAlpha = true;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  return mesh;
}

export function mountPhase5ContactGround(
  scene: Scene,
  tier: QualityTier,
  _at: unknown = null,
): Phase5ContactHandle | null {
  const modeId = sceneModeId(scene);
  if (!p5ContactGroundOn(modeId)) return null;
  if (tier === 'mobile' && oneLookOn(modeId)) return null;

  const discs: Array<{ x: number; y: number; z: number; rx: number; rz: number }> = [];
  for (const m of scene.meshes) {
    if (discs.length >= MAX_PROPS) break;
    if (!isCandidateProp(m)) continue;
    m.computeWorldMatrix(true);
    const bb = m.getBoundingInfo().boundingBox;
    const minY = bb.minimumWorld.y;
    if (!Number.isFinite(minY) || Math.abs(minY) > FLOOR_TOL_M) continue;
    const cx = (bb.minimumWorld.x + bb.maximumWorld.x) * 0.5;
    const cz = (bb.minimumWorld.z + bb.maximumWorld.z) * 0.5;
    const rx = Math.max(0.22, Math.min(2.8, (bb.maximumWorld.x - bb.minimumWorld.x) * 0.65));
    const rz = Math.max(0.22, Math.min(2.8, (bb.maximumWorld.z - bb.minimumWorld.z) * 0.65));
    if (!Number.isFinite(cx) || !Number.isFinite(cz) || !Number.isFinite(rx) || !Number.isFinite(rz)) continue;
    discs.push({ x: cx, y: minY, z: cz, rx, rz });
  }

  const ownedNodes: TransformNode[] = [];
  const attachedDiscs: Mesh[] = [];

  if (tier === 'mobile') {
    const root = new TransformNode('p5_contact_root', scene);
    ownedNodes.push(root);
    for (let i = 0; i < discs.length; i++) {
      const d = discs[i];
      const node = new TransformNode(`p5_prop_contact_${i}`, scene);
      node.parent = root;
      node.position.set(d.x, d.y, d.z);
      ownedNodes.push(node);
      const discMesh = attachContactShadow(scene, node, {
        diameter: Math.max(d.rx, d.rz) * 2,
        strength: 0.36,
      });
      attachedDiscs.push(discMesh);
    }
    return {
      laid: discs.length,
      mesh: null,
      dispose() {
        for (let i = ownedNodes.length - 1; i >= 0; i--) {
          if (!ownedNodes[i].isDisposed()) ownedNodes[i].dispose();
        }
        for (const dm of attachedDiscs) {
          if (dm && !dm.isDisposed() && dm.name !== 'fel_discs_contact') {
            dm.dispose(false, true);
          }
        }
      },
    };
  }

  const mesh = discs.length > 0 ? buildDesktopPropMesh(scene, discs) : null;
  return {
    laid: discs.length,
    mesh,
    dispose() {
      if (mesh && !mesh.isDisposed()) mesh.dispose(false, true);
    },
  };
}
