/**
 * THE YARD, MOUNTED (docs/AGENT-YARD.md).
 *
 * Owner, 2026-12-28: "get all of my agents working in the Hub, in the 3D FEL Hub where I can see all of my agents
 * working, giving them a physical body."
 *
 * Stands the fleet in the hub's Town district: a body and a desk per agent (agentBody.ts), a nameplate over each,
 * and a board at the entrance with the count. Every state comes from the git survey (lib/agents/survey.ts) through
 * the pure rules in `agentState.ts` — this file decides nothing about who is working.
 *
 * It is owner-only. The route that mounts it 404s outside `next dev`, and nothing on any player route imports it.
 */

import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Texture, TransformNode, type Scene } from '@babylonjs/core';
import { FLEET, type AgentDef, type AgentPost } from '@/lib/agents/fleet';
import { STATE_COLOUR, agentLineOf, agentStateOf, tally, type AgentFacts, type AgentState } from '@/lib/agents/agentState';
import { PATH_HALF_W, PATH_Z, YARD, layOutStations, yardEntry, yardPieces, type Station, type StationWanted } from '@/lib/agents/yardLayout';
import type { FleetSurvey } from '@/lib/agents/survey';
import { AGENT_MESH, buildAgentBody, plateText, stationAt, type AgentBody } from './agentBody';

/**
 * The nameplate's size in metres and in pixels.
 *
 * The pixels are POWERS OF TWO, and the texture is made with mipmaps off AND an explicit bilinear sampling mode. Both
 * matter: a 640 x 172 plate (not a power of two) carrying the default TRILINEAR sampling with no mipmaps to sample is
 * an INCOMPLETE texture in WebGL, and every plate rendered as a blank white rectangle with no text and no stripe on
 * it. The texture itself was perfect — canvas pixels, upload size and `isReady` all checked out — which is what made
 * it worth measuring rather than guessing. `protoScene.ts`'s own signs are 512 x 128 for the same reason. [TUNE]
 */
const PLATE_W = 2.2, PLATE_H = 0.55, PLATE_PX_W = 1024, PLATE_PX_H = 256;
/** How high a plate floats above the agent's head (m). [TUNE] */
const PLATE_Y = 2.22;

/** One agent's standing in the yard: its roster row, where it stands, and what git says it is doing. */
export interface YardMember {
  readonly def: AgentDef;
  readonly station: Station;
  readonly state: AgentState;
  readonly line: string;
  readonly body: AgentBody;
}

export interface YardHandle {
  readonly root: TransformNode;
  /** Where to put a camera that reads the ranks: raised, south-west of the yard, looking up it. */
  readonly look: { readonly from: readonly [number, number, number]; readonly at: readonly [number, number, number] };
  /** A close look at the front rank, near enough to read a posture off a body rather than off its plate. */
  readonly closeLook: { readonly from: readonly [number, number, number]; readonly at: readonly [number, number, number] };
  readonly members: readonly YardMember[];
  /** Draws the yard costs, counted from the meshes it actually made. */
  readonly draws: number;
  readonly counts: Record<AgentState, number>;
  readonly entry: ReturnType<typeof yardEntry>;
  dispose(): void;
}

/** A lane worker's roster row, made on the spot: git found it, so the yard stands it. */
export function laneWorkerDef(id: string, name: string, i: number): AgentDef {
  return {
    id, name, post: 'lane', tier: 'mixed',
    owns: 'One lane, one job, one pull request into the integration lane.',
    refuses: 'Pushing the integration lane or `main`; rewriting a shared branch.',
    feed: 'branch', branchPrefix: [`lane/${name}`, `claude/${name}`],
    source: 'git: a lane branch that moved inside the window',
    // spread round the wheel from a fixed start, so the workers are told apart but never collide with a roster hue
    hue: (17 + i * 43) % 360,
  };
}

/**
 * Everything the yard will stand, in rank order: the roster first, then whatever lane workers the survey found.
 * Pure, so the composition is testable without a scene.
 */
export function yardRoster(survey: FleetSurvey | null): { def: AgentDef; facts: AgentFacts | null }[] {
  const byId = new Map((survey?.facts ?? []).map((f) => [f.id, f]));
  const out: { def: AgentDef; facts: AgentFacts | null }[] = FLEET.map((def) => ({ def, facts: byId.get(def.id) ?? null }));
  (survey?.laneWorkers ?? []).forEach((w, i) => out.push({ def: laneWorkerDef(w.id, w.name, i), facts: w.facts }));
  return out;
}

/**
 * The yard's own ground and the path in from the town. The yard is east of the hub grid, so `protoScene.ts` lays
 * nothing there — without this the bodies stand on the void. Two grounds, two draws.
 */
function ground(scene: Scene, parent: TransformNode): Mesh[] {
  const made: Mesh[] = [];
  const mat = (name: string, hex: string): StandardMaterial => {
    const m = new StandardMaterial(`${AGENT_MESH}${name}`, scene);
    m.diffuseColor = Color3.FromHexString(hex);
    m.specularColor = Color3.Black();
    return m;
  };
  for (const p of yardPieces()) {
    if (!p.id.startsWith('yard.floor') && !p.id.startsWith('yard.path')) continue;   // the rims are collision, not scenery
    const g = MeshBuilder.CreateGround(`${AGENT_MESH}${p.id.replace('.', '_')}`, { width: p.maxX - p.minX, height: p.maxZ - p.minZ }, scene);
    g.position.set((p.minX + p.maxX) / 2, 0, (p.minZ + p.maxZ) / 2);
    g.material = mat(p.id.replace('.', '_'), p.id === 'yard.path' ? '#5d5346' : '#3f4a42');
    g.parent = parent;
    g.isPickable = false;
    g.receiveShadows = true;
    made.push(g);
  }
  return made;
}

function plate(scene: Scene, key: string, name: string, line: string, stateHex: string): Mesh {
  const tex = new DynamicTexture(
    `${AGENT_MESH}plate_${key}`, { width: PLATE_PX_W, height: PLATE_PX_H }, scene,
    false,                              // no mipmaps …
    Texture.BILINEAR_SAMPLINGMODE,      // … so say so in the sampling mode too, or the texture is incomplete
  );
  const c = tex.getContext() as CanvasRenderingContext2D;
  c.clearRect(0, 0, PLATE_PX_W, PLATE_PX_H);
  c.fillStyle = '#100e14';                       // opaque: a translucent plate washed out against the sky
  c.fillRect(0, 0, PLATE_PX_W, PLATE_PX_H);
  c.fillStyle = stateHex;                        // the state's own stripe down the edge
  c.fillRect(0, 0, 22, PLATE_PX_H);
  const [top, bottom] = plateText(name, line);
  c.fillStyle = '#f5f3f0';
  c.font = 'bold 80px sans-serif';
  c.textBaseline = 'top';
  c.fillText(top, 50, 26, PLATE_PX_W - 80);
  c.fillStyle = '#b9b2c2';
  c.font = '52px sans-serif';
  c.fillText(bottom, 50, 140, PLATE_PX_W - 80);
  // the order and the flags that protoScene.ts's own signs use, and they render: update FIRST, then say it has no
  // alpha, and do NOT hand the same texture in as an opacity map. An earlier draft did both of those and every plate
  // came out a solid white rectangle with no text on it at all.
  tex.update();
  tex.hasAlpha = false;

  const mat = new StandardMaterial(`${AGENT_MESH}platemat_${key}`, scene);
  mat.emissiveTexture = tex;
  // BLACK, not white. The emissive colour is ADDED to the emissive texture, not multiplied by it, so a white one
  // washed every plate out to a blank white rectangle — the fault that cost the most time here. It read as a broken
  // texture and was not: tinting the material red showed the plate's own text, white on red, which is addition.
  mat.emissiveColor = Color3.Black();
  mat.diffuseColor = Color3.Black();
  mat.specularColor = Color3.Black();
  mat.disableLighting = true;
  mat.backFaceCulling = false;

  const q = MeshBuilder.CreatePlane(`${AGENT_MESH}plate_m_${key}`, { width: PLATE_W, height: PLATE_H }, scene);
  q.material = mat;
  q.isPickable = false;
  q.billboardMode = Mesh.BILLBOARDMODE_Y;
  return q;
}

/** Mounts the whole yard. `now` is passed in so a probe can pin the clock and get the same picture every run. */
export function mountAgentYard(scene: Scene, survey: FleetSurvey | null, now = Date.now()): YardHandle {
  const root = new TransformNode('__agent_yard', scene);
  const roster = yardRoster(survey);
  const wanted: StationWanted[] = roster.map(({ def }) => ({ id: def.id, name: def.name, post: def.post as AgentPost }));
  const stations = new Map(layOutStations(wanted).map((s) => [s.id, s]));

  const members: YardMember[] = [];
  const extra: Mesh[] = [...ground(scene, root)];
  for (const { def, facts } of roster) {
    const station = stations.get(def.id);
    if (!station) continue;                       // laid out nowhere: never guess a place
    const state = agentStateOf(def, facts, now);
    const line = agentLineOf(def, facts, state);
    const body = buildAgentBody(scene, {
      id: def.id, hue: def.hue, post: def.post,
      at: stationAt(station.at), yaw: station.yaw, state,
    });
    body.root.parent = root;
    const p = plate(scene, def.id.replace(/[^a-z0-9]+/gi, '_'), def.name, line, STATE_COLOUR[state]);
    p.parent = body.root;
    p.position.set(0, PLATE_Y, 0);
    extra.push(p);
    members.push({ def, station, state, line, body });
  }

  const counts = tally(members.map((m) => m.state));
  // a raised oblique from the yard's south-west corner: every rank in one frame, plates legible, not edge-on
  const look = {
    from: [YARD.minX - 7, 19, PATH_Z + 21] as const,
    at: [(YARD.minX + YARD.maxX) / 2, 1.4, (PATH_Z + YARD.minZ) / 2] as const,
  };
  // close enough that the lean, the folded arms and the slump tell the states apart without the plates
  const front = members.filter((m) => m.station.rank === Math.min(...members.map((x) => x.station.rank)));
  const fx = front.length ? front.reduce((n, m) => n + m.station.at[0], 0) / front.length : (YARD.minX + YARD.maxX) / 2;
  const fz = front.length ? front[0].station.at[1] : PATH_Z;
  const closeLook = { from: [fx - 2, 3.4, fz + 11] as const, at: [fx, 1.2, fz] as const };
  return {
    root,
    look,
    closeLook,
    members,
    draws: members.reduce((n, m) => n + m.body.draws, 0) + extra.length,
    counts,
    entry: yardEntry(),
    dispose() {
      for (const m of members) m.body.dispose();
      for (const e of extra) { e.material?.dispose(); e.dispose(); }
      root.dispose();
    },
  };
}
