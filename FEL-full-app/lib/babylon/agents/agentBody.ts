/**
 * AN AGENT, BUILT (docs/AGENT-YARD.md).
 *
 * Takes the pure shape (agentShape.ts) and the pure posture (agentPose.ts) and makes a body in the scene: primitives
 * under a tree of nodes, baked by `bakeParts` into ONE vertex-coloured mesh that still poses from those nodes.
 *
 * THE COST. One agent is one draw in the picture. A yard of 27 is 27 draws plus its desks, against the phone row's
 * 450 and the Venice hub's measured 117 — and the yard is a dev-only view a phone never loads anyway. No GLB, no
 * texture, no download: every vertex is generated here.
 *
 * Mesh names carry the '__' the rig reads as "not scenery" (crowdStands.CROWD_MESH does the same), so no agent body
 * is ever registered as a shadow caster, inked, or taken into the glow layer's occluders.
 */

import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3, type Mesh, type Observer, type Scene } from '@babylonjs/core';
import { bakeParts, type PartsBake } from '@/lib/sanctuary/bodyBake';
import { STATE_COLOUR, STATE_LAMP, type AgentState } from '@/lib/agents/agentState';
import { BADGE_OF, agentShape, deskShape, type AgentShape, type BadgeKind, type Solid } from './agentShape';
import { isFrozen, phaseOf, poseAt } from './agentPose';

/** Every mesh the yard makes sits under this prefix. The '__' keeps it out of the shadow, ink and glow passes. */
export const AGENT_MESH = '__agent_';

function partMat(scene: Scene, hex: string, glow: number): StandardMaterial {
  const m = new StandardMaterial(`${AGENT_MESH}m_${hex.slice(1)}_${glow}`, scene);
  const c = Color3.FromHexString(hex);
  m.diffuseColor = c;
  m.specularColor = new Color3(0.06, 0.06, 0.06);
  if (glow > 0) m.emissiveColor = c.scale(glow);
  return m;
}

function solidMesh(scene: Scene, name: string, s: Solid): Mesh {
  const [a, b, c] = s.s;
  switch (s.kind) {
    case 'box': return MeshBuilder.CreateBox(name, { width: a, height: b, depth: c }, scene);
    case 'sphere': return MeshBuilder.CreateSphere(name, { diameterX: a, diameterY: b, diameterZ: c, segments: 6 }, scene);
    case 'cyl': return MeshBuilder.CreateCylinder(name, { diameter: a, height: b, tessellation: 8 }, scene);
    default: return MeshBuilder.CreateCylinder(name, { diameterTop: c, diameterBottom: a, height: b, tessellation: 8 }, scene);
  }
}

/** Builds a shape's nodes and primitives under `inner` and bakes them. Shared by the body and the desk. */
function buildShape(scene: Scene, key: string, inner: TransformNode, shape: AgentShape): { bake: PartsBake; nodes: Map<string, TransformNode> } {
  const nodes = new Map<string, TransformNode>([['pose', inner]]);
  const parts: Mesh[] = [];
  /**
   * The part materials are SCRATCH. bakeParts reads each part's colour into the one mesh's vertex colours and then
   * disposes the parts — but a mesh's dispose does not take its material with it, so every one of these outlived the
   * body that needed it, in a scene the yard only borrows.
   *
   * Measured, not reasoned about: a census of the hub scene before and after standing the yard down found ~460
   * `__agent_m_*` materials still in it. They are kept here so they can be disposed the moment the bake has read
   * them, which is the last instant anything needs them.
   */
  const scratch: StandardMaterial[] = [];
  try {
    for (const n of shape.nodes) {
      const t = new TransformNode(`${AGENT_MESH}${key}_${n.name}`, scene);
      t.parent = nodes.get(n.parent) ?? inner;
      t.position.set(n.at[0], n.at[1], n.at[2]);
      nodes.set(n.name, t);
    }
    shape.solids.forEach((s, i) => {
      const m = solidMesh(scene, `${AGENT_MESH}${key}_p${i}`, s);
      const pal = shape.palette[s.col] ?? { hex: '#a8a29e' };
      const pm = partMat(scene, pal.hex, pal.glow ?? 0);
      scratch.push(pm);
      m.material = pm;
      m.parent = nodes.get(s.node) ?? inner;
      m.position.set(s.c[0], s.c[1], s.c[2]);
      if (s.rot) m.rotation.set(s.rot[0], s.rot[1], s.rot[2]);
      parts.push(m);
    });
  } catch (e) {
    for (const m of parts) m.dispose();
    for (const m of scratch) m.dispose();
    throw e;
  }
  // `own` matters: without a name, bakeParts hands back ONE material shared by every baked body in the scene
  // (bodyBake.bakedMaterial), so recolouring one agent's lamp would recolour the whole yard — and the foes too, in a
  // scene that has them. Each body owns its material, and `bake.dispose()` then disposes it.
  const bake = bakeParts(scene, inner, parts, { name: `${AGENT_MESH}${key}_b`, own: key });
  // the bake has read every part's colour into the mesh's vertices, so the scratch materials are done
  for (const m of scratch) m.dispose();
  return { bake, nodes };
}

export interface AgentBodyOpts {
  readonly id: string;
  readonly hue: number;
  readonly post: string;
  /** Where it stands, in the scene's own metres. */
  readonly at: readonly [number, number, number];
  readonly yaw: number;
  readonly state: AgentState;
}

export interface AgentBody {
  readonly root: TransformNode;
  readonly id: string;
  /** The agent's state. Set it and the body changes posture and the lamp changes colour. */
  state: AgentState;
  /** The two baked meshes: the body and its desk. */
  readonly meshes: readonly Mesh[];
  /** Draws this body costs. */
  readonly draws: number;
  dispose(): void;
}

/**
 * One agent at one station: a body, a desk and a lamp.
 *
 * The posture is driven from `agentPose.poseAt`, so what the body does is decided by the pure rules a test can read,
 * not by anything written here. A frozen state (offline, blocked) is posed ONCE and then left alone — no per-frame
 * work at all, and nothing that could make a stopped agent twitch as though it were alive.
 */
export function buildAgentBody(scene: Scene, o: AgentBodyOpts): AgentBody {
  const key = o.id.replace(/[^a-z0-9]+/gi, '_');
  const stateHex = STATE_COLOUR[o.state];
  const badge = (BADGE_OF[o.post] ?? 'spindle') as BadgeKind;

  const root = new TransformNode(`${AGENT_MESH}${key}`, scene);
  root.position.set(o.at[0], o.at[1], o.at[2]);
  root.rotation.y = o.yaw;

  // the body
  const bodyPose = new TransformNode(`${AGENT_MESH}${key}_bodypose`, scene);
  bodyPose.parent = root;
  const built = buildShape(scene, key, bodyPose, agentShape(o.hue, badge, stateHex));

  // the desk it stands at, half a metre in front
  const deskPose = new TransformNode(`${AGENT_MESH}${key}_deskpose`, scene);
  deskPose.parent = root;
  deskPose.position.set(0, 0, 0.62);
  let desk = buildShape(scene, `${key}_desk`, deskPose, deskShape(stateHex, STATE_LAMP[o.state]));

  const torso = built.nodes.get('torso')!;
  const head = built.nodes.get('head')!;
  const armL = built.nodes.get('arm-l')!;
  const armR = built.nodes.get('arm-r')!;
  const body = built.nodes.get('body')!;
  const restArmL = armL.position.clone();
  const restArmR = armR.position.clone();
  const restBodyY = body.position.y;

  const phase = phaseOf(o.id);
  let state: AgentState = o.state;
  let t = 0;
  let posedOnce = false;

  const apply = (): void => {
    const p = poseAt(state, t, phase);
    torso.rotation.x = p.torsoPitch;
    head.rotation.x = p.headPitch;
    head.rotation.y = p.headYaw;
    armL.rotation.x = p.armL;
    armR.rotation.x = p.armR;
    armL.position.x = restArmL.x + p.armIn;
    armR.position.x = restArmR.x - p.armIn;
    body.position.y = restBodyY + p.bob;
    built.bake.update();
    posedOnce = true;
  };
  apply();

  const obs: Observer<Scene> | null = scene.onBeforeRenderObservable.add(() => {
    // a frozen state is posed once and then costs nothing: no numbers to re-read, no buffer to re-upload
    if (isFrozen(state) && posedOnce) return;
    const raw = scene.getEngine().getDeltaTime();
    t += raw > 0 ? Math.min(0.1, raw / 1000) : 1 / 60;
    apply();
  });

  const setState = (s: AgentState): void => {
    if (s === state) return;
    state = s;
    posedOnce = false;
    const hex = STATE_COLOUR[s];
    const c = Color3.FromHexString(hex);
    built.bake.material.emissiveColor = c.scale(0.1);

    /**
     * THE DESK IS REBUILT, not re-tinted. Its mat and lamp carry the state as BAKED VERTEX COLOURS, and a bake's
     * vertex colours cannot be rewritten from here — `bakeParts` is shared with the garden body and the story's
     * foes and does not hand back which vertices belong to which part, and it is not this view's to change.
     *
     * Re-tinting the whole mesh's emissive, which is all the first version did, left the mat showing the colour of
     * the state the agent used to be in: the yard's clearest signal would have gone stale on exactly the agents
     * that had just moved. Only a body whose state actually changed pays for this, and only its desk.
     */
    desk.bake.dispose();
    desk = buildShape(scene, `${key}_desk`, deskPose, deskShape(hex, STATE_LAMP[s]));
    desk.bake.material.emissiveColor = c.scale(0.45);
    apply();
  };

  return {
    root,
    id: o.id,
    get state() { return state; },
    set state(s: AgentState) { setState(s); },
    get meshes() { return [built.bake.mesh, desk.bake.mesh]; },
    draws: 2,
    dispose() {
      if (obs) scene.onBeforeRenderObservable.remove(obs);
      built.bake.dispose();
      desk.bake.dispose();
      root.dispose();
    },
  };
}

/** The scene-metre position of a station, from its hub-metre place. The hub's ground is y 0. */
export function stationAt(at: readonly [number, number]): readonly [number, number, number] {
  return [at[0], 0, at[1]];
}

/** A nameplate's text: the agent's name and, under it, what it is doing. Kept here so the 3D and a readout agree. */
export function plateText(name: string, line: string, width = 34): readonly [string, string] {
  const one = line.length > width ? `${line.slice(0, width - 1).trimEnd()}\u2026` : line;
  return [name, one];
}
