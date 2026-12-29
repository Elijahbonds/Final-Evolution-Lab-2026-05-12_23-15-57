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
import { STATE_COLOUR, agentLineOf, agentStateOf, agoWords, tally, type AgentFacts, type AgentState } from '@/lib/agents/agentState';
import { PATH_HALF_W, PATH_Z, YARD, layOutStations, yardEntry, yardGate, yardPieces, type Station, type StationWanted } from '@/lib/agents/yardLayout';
import type { FleetSurvey } from '@/lib/agents/survey';
import type { YardMove } from '@/lib/agents/yardLog';
import { AGENT_MESH, buildAgentBody, plateText, stationAt, type AgentBody } from './agentBody';
import { agentOfPick, focusViewOf, type FocusView, type Parented } from './agentFocus';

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
/** A nameplate and the hook that repaints it, so a state change does not rebuild the yard. */
interface PlateHandle {
  readonly mesh: Mesh;
  repaint(name: string, line: string, stateHex: string, age: string): void;
}

export interface YardMember {
  readonly def: AgentDef;
  readonly station: Station;
  /** Mutable: `refresh()` moves a body between states in place. */
  state: AgentState;
  line: string;
  /** How long since this agent last did anything here: "now", "12m", "3h", "2d", "5w", or '' if nothing has. */
  age: string;
  /** Epoch ms of its newest commit here, or undefined if it has landed nothing. What "last worked" sorts on. */
  lastMs?: number;
  readonly body: AgentBody;
}

/** What a refresh changed, for the readout beside the canvas. */
export interface YardRefresh {
  readonly counts: Record<AgentState, number>;
  readonly members: readonly YardMember[];
  /** Agents whose state actually moved, for a log line. Empty on a quiet tick. */
  readonly moved: readonly { readonly name: string; readonly from: AgentState; readonly to: AgentState }[];
  /**
   * The same moves, carrying the agent's id as well — what the change log records and what makes a logged line
   * clickable. `moved` keeps its original shape rather than growing an `id`, because its exact shape is pinned by
   * tests that are not this change's to rewrite, and a public shape that other code may read is not worth
   * breaking for a field a sibling can carry.
   */
  readonly movedAgents: readonly YardMove[];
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
  /** Where the path leaves the hub: stand here and the yard is ahead of you, a walk away. */
  readonly gate: ReturnType<typeof yardGate>;
  /**
   * Who is standing here, as a stable key. The yard can refresh a body's STATE in place, but it cannot grow or lose
   * one — a lane that appears or goes quiet changes the ranks, which is a rebuild. The caller compares this.
   */
  readonly rosterKey: string;
  /**
   * Re-read a newer survey onto the bodies already standing: posture, lamp, tint and plate, with no mesh rebuilt and
   * the camera left exactly where you put it. Only valid while `rosterKey` still matches the new survey.
   */
  refresh(next: FleetSurvey | null, now?: number): YardRefresh;
  /**
   * Whose body is this? Give it whatever a pick landed on — a baked body, a desk, a nameplate — and it climbs to
   * the agent that owns it, or answers null. Matching is by NODE, never by name: a name here comes from an agent's
   * id through a lossy transform, so a name match would be a guess that usually works.
   *
   * The yard installs no pointer handler of its own. Who listens, and whether anything listens at all, is the
   * caller's business — with AGENT_YARD_INTERACT_ENABLED unset, nothing calls this.
   */
  memberOfPick(hit: unknown): YardMember | null;
  /** Where to stand to look one agent in the face, or null if nobody by that id stands here. */
  focusOn(id: string): FocusView | null;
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
    // floor, apron and path are scenery you stand on; the rims are collision and are not drawn
    if (!/^yard\.(floor|apron|path)$/.test(p.id)) continue;
    const g = MeshBuilder.CreateGround(`${AGENT_MESH}${p.id.replace('.', '_')}`, { width: p.maxX - p.minX, height: p.maxZ - p.minZ }, scene);
    g.position.set((p.minX + p.maxX) / 2, 0, (p.minZ + p.maxZ) / 2);
    // the apron is the town's own sandy ground carried east, so the yard reads as attached to it rather than
    // dropped beside it; the path is the darker marked route across both
    const hex = p.id === 'yard.path' ? '#5d5346' : p.id === 'yard.apron' ? '#8d8166' : '#3f4a42';
    g.material = mat(p.id.replace('.', '_'), hex);
    g.parent = parent;
    g.isPickable = false;
    g.receiveShadows = true;
    made.push(g);
  }
  return made;
}

function plate(scene: Scene, key: string, name: string, line: string, stateHex: string, age: string): PlateHandle {
  const tex = new DynamicTexture(
    `${AGENT_MESH}plate_${key}`, { width: PLATE_PX_W, height: PLATE_PX_H }, scene,
    false,                              // no mipmaps …
    Texture.BILINEAR_SAMPLINGMODE,      // … so say so in the sampling mode too, or the texture is incomplete
  );
  const c = tex.getContext() as CanvasRenderingContext2D;
  const paint = (nm: string, ln: string, hex: string, ag: string) => {
  c.clearRect(0, 0, PLATE_PX_W, PLATE_PX_H);
  c.fillStyle = '#100e14';                       // opaque: a translucent plate washed out against the sky
  c.fillRect(0, 0, PLATE_PX_W, PLATE_PX_H);
  c.fillStyle = hex;                             // the state's own stripe down the edge
  c.fillRect(0, 0, 22, PLATE_PX_H);
  const [top, bottom] = plateText(nm, ln);
  // the age, right-aligned in the top line's corner: a station three weeks cold and one from five minutes ago read
  // exactly alike without it. The name is clipped to what is left, so a long name can never run into it.
  c.textBaseline = 'top';
  let right = PLATE_PX_W - 50;
  if (ag) {
    c.font = '46px sans-serif';
    c.fillStyle = '#8f8a99';
    c.textAlign = 'right';
    c.fillText(ag, right, 36);
    right -= c.measureText(ag).width + 26;
    c.textAlign = 'left';
  }
  c.fillStyle = '#f5f3f0';
  c.font = 'bold 80px sans-serif';
  c.fillText(top, 50, 26, Math.max(80, right - 50));
  c.fillStyle = '#b9b2c2';
  c.font = '52px sans-serif';
  c.fillText(bottom, 50, 140, PLATE_PX_W - 80);
  // the order and the flags that protoScene.ts's own signs use, and they render: update FIRST, then say it has no
  // alpha, and do NOT hand the same texture in as an opacity map. An earlier draft did both of those and every plate
  // came out a solid white rectangle with no text on it at all.
  tex.update();
  tex.hasAlpha = false;
  };
  paint(name, line, stateHex, age);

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
  return { mesh: q, repaint: paint };
}

/** Mounts the whole yard. `now` is passed in so a probe can pin the clock and get the same picture every run. */
/** Who stands in the yard, as a stable key: the same agents in the same ranks, or a different yard. */
export function rosterKeyOf(survey: FleetSurvey | null): string {
  return yardRoster(survey).map(({ def }) => def.id).join('|');
}

export function mountAgentYard(scene: Scene, survey: FleetSurvey | null, now = Date.now()): YardHandle {
  const root = new TransformNode('__agent_yard', scene);
  const roster = yardRoster(survey);
  const wanted: StationWanted[] = roster.map(({ def }) => ({ id: def.id, name: def.name, post: def.post as AgentPost }));
  const stations = new Map(layOutStations(wanted).map((s) => [s.id, s]));

  const members: YardMember[] = [];
  const plates = new Map<string, PlateHandle>();
  // which body belongs to whom, by NODE. A pick lands on a mesh, never on the root that identifies the agent, so
  // agentOfPick climbs the parent chain to the first node in here.
  const owners = new Map<unknown, YardMember>();
  const extra: Mesh[] = [...ground(scene, root)];
  for (const { def, facts } of roster) {
    const station = stations.get(def.id);
    if (!station) continue;                       // laid out nowhere: never guess a place
    const state = agentStateOf(def, facts, now);
    const line = agentLineOf(def, facts, state);
    const age = agoWords(facts?.lastCommitMs, now);
    const lastMs = facts?.lastCommitMs;
    const body = buildAgentBody(scene, {
      id: def.id, hue: def.hue, post: def.post,
      at: stationAt(station.at), yaw: station.yaw, state,
    });
    body.root.parent = root;
    const p = plate(scene, def.id.replace(/[^a-z0-9]+/gi, '_'), def.name, line, STATE_COLOUR[state], age);
    p.mesh.parent = body.root;
    p.mesh.position.set(0, PLATE_Y, 0);
    extra.push(p.mesh);
    const member: YardMember = { def, station, state, line, age, lastMs, body };
    members.push(member);
    owners.set(body.root, member);
    plates.set(def.id, p);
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
    gate: yardGate(),
    rosterKey: rosterKeyOf(survey),
    /**
     * A newer survey onto the bodies already standing. Nothing is rebuilt: each body takes its new state (which
     * re-poses it, re-tints its lamp, and stops its per-frame work again if the new state is a frozen one) and its
     * plate is repainted. The camera is not touched, so a refresh cannot move your view out from under you.
     *
     * The frozen rule rides along for free: the state comes from `agentStateOf`, so an agent whose work has gone
     * quiet drops back to offline and stops moving, exactly as it would on a reload.
     */
    refresh(next: FleetSurvey | null, at = Date.now()): YardRefresh {
      const by = new Map(yardRoster(next).map(({ def, facts }) => [def.id, facts]));
      const moved: { name: string; from: AgentState; to: AgentState }[] = [];
      const movedAgents: YardMove[] = [];
      for (const m of members) {
        const facts = by.get(m.def.id) ?? null;
        const state = agentStateOf(m.def, facts, at);
        const line = agentLineOf(m.def, facts, state);
        const age = agoWords(facts?.lastCommitMs, at);
        if (state === m.state && line === m.line && age === m.age) continue;
        if (state !== m.state) {
          moved.push({ name: m.def.name, from: m.state, to: state });
          movedAgents.push({ id: m.def.id, name: m.def.name, from: m.state, to: state });
          m.body.state = state;
        }
        m.state = state;
        m.line = line;
        m.age = age;
        m.lastMs = facts?.lastCommitMs;
        plates.get(m.def.id)?.repaint(m.def.name, line, STATE_COLOUR[state], age);
      }
      return { counts: tally(members.map((x) => x.state)), members, moved, movedAgents };
    },
    memberOfPick(hit) {
      return agentOfPick(hit as Parented | null, owners);
    },
    focusOn(id) {
      const m = members.find((x) => x.def.id === id);
      return m ? focusViewOf(stationAt(m.station.at), m.station.yaw) : null;
    },
    dispose() {
      for (const m of members) m.body.dispose();
      // (false, true): dispose the TEXTURES too. Babylon's material.dispose() leaves them, and each nameplate carries a
      // 1024x256 DynamicTexture — a census found all 28 still in the hub scene after the yard had been stood down.
      for (const e of extra) { e.material?.dispose(false, true); e.dispose(); }
      root.dispose();
    },
  };
}
