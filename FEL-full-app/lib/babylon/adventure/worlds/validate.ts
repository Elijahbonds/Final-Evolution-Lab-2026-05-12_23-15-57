/**
 * QUALITY PASS 26: the lint a world must pass before the registry lists it (docs/WORLDS-AND-PLANETS.md §3). Empty = it may be
 * listed. Every rule is geometry or bookkeeping over the spec and the worlds already on the map; none of it says a world is good
 * to look at or to play.
 *
 *   names        the world's name and every gate label is `[PLACEHOLDER] …` or a name the owner picked (story/names.ts). A world
 *                whose art is not final must say so: a stand-in's name is a placeholder that carries the words "stand-in".
 *   ids          lower-case id not already on the map; every spawn, anchor, zone and piece id starts with `<id>.`, every gate id
 *                with `gate.<id>`, so nothing can collide with another world's.
 *   footprint    clear of every other world's by `gapMinM`; every piece inside it; ground under every cell of it (no hole).
 *   standing     the arrival spawn exists; every spawn and anchor stands ON the ground (its y is the ground's).
 *   gates        at least one gate back; each leads to a spawn the hub has; a gate stands on the ground and no spawn stands inside
 *                one (or arriving would warp straight back). The hub's gate stands on the hub's ground, inside the hub, clear of
 *                the hub's spawns and its other gates, and can be walked to from the hub's home spawn.
 *   reach        from the arrival spawn, on foot (steps of at most `stepUpM` up, any step down): every gate, spawn, anchor, zone
 *                and walk-line point can be reached.
 *   closed       it has a rim; the ground walked to from the arrival never touches the footprint's edge and never borders a hole;
 *                and every spawn, gate, anchor, zone and walk line lies on the ground the keeper holds the party on. A rim alone
 *                does NOT close a world in this engine: a body in the air that flies into a block lands on its top, whatever its
 *                height (movement/air.ts tryLand, as it has always been). So the closing is the keeper's (worlds/keeper.ts).
 *   walk lines   each is walkable sample by sample; the first starts at the arrival spawn; one ends inside a gate back.
 *   zones        pass 18's own rules (at least `zoneMinM` a side, a group a level 1 player may meet, known groups), level ground
 *                all over, and clear of every spawn, anchor and gate by roaming's own safe distances (roam/switches.ts ROAM).
 *   anchors      a radius, and no gate within reach of it.
 *   kill height  at least `killBelowM` under the lowest ground.
 *   art, budget  an art state and a note; a budget row named, and the counted numbers equal to what the drawing code would make
 *                (worlds/budget.ts), so the row in the docs cannot drift from the data.
 * Pure: no Babylon, no DOM.
 */

import type { Vec3 } from '../contracts';
import { encounterById } from '../roam/data';
import { ROAM } from '../roam/switches';
import { namedOrPlaceholder } from '../story/names';
import { groundYOf, type GroundPiece } from '../world/pieces';
import type { StoryWorldSpec } from '../world/story/spec';
import { countWorldView } from './budget';
import { compileWorld, WORLD_ART_STATES, WORLD_KINDS, type CompiledWorld, type WorldSpec } from './spec';
import { WORLD_LINT } from './switches';

type Area = StoryWorldSpec['area'];

/** The cells of `area` that can be reached from `start` when a step may rise at most `maxRise` (any step down is allowed). */
export function flood(pieces: readonly GroundPiece[], area: Area, start: Pick<Vec3, 'x' | 'z'>, maxRise: number, cellM: number = WORLD_LINT.cellM) {
  const nx = Math.max(1, Math.round((area.maxX - area.minX) / cellM)), nz = Math.max(1, Math.round((area.maxZ - area.minZ) / cellM));
  const cx = (i: number) => area.minX + (i + 0.5) * cellM, cz = (j: number) => area.minZ + (j + 0.5) * cellM;
  const ix = (x: number) => Math.min(nx - 1, Math.max(0, Math.floor((x - area.minX) / cellM))), iz = (z: number) => Math.min(nz - 1, Math.max(0, Math.floor((z - area.minZ) / cellM)));
  const h: (number | null)[] = new Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = groundYOf(pieces, cx(i), cz(j));
  const seen = new Uint8Array(nx * nz);
  const s = iz(start.z) * nx + ix(start.x);
  const queue: number[] = [];
  if (h[s] !== null) { seen[s] = 1; queue.push(s); }
  let touchesEdge = false, bordersHole = false;
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q], i = k % nx, j = (k - i) / nx, here = h[k] as number;
    if (i === 0 || j === 0 || i === nx - 1 || j === nz - 1) touchesEdge = true;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
      const n = b * nx + a, there = h[n];
      if (there === null) { bordersHole = true; continue; }
      if (seen[n] || there - here > maxRise) continue;
      seen[n] = 1; queue.push(n);
    }
  }
  return {
    reached: queue.length, touchesEdge, bordersHole,
    holes: h.filter((y) => y === null).length,
    has: (p: Pick<Vec3, 'x' | 'z'>): boolean => p.x >= area.minX && p.x <= area.maxX && p.z >= area.minZ && p.z <= area.maxZ && seen[iz(p.z) * nx + ix(p.x)] === 1,
  };
}

const planar = (a: Pick<Vec3, 'x' | 'z'>, b: Pick<Vec3, 'x' | 'z'>): number => Math.hypot(a.x - b.x, a.z - b.z);
/** How far a point is from a rectangle on the ground (0 inside it). */
const toRect = (p: Pick<Vec3, 'x' | 'z'>, r: { minX: number; maxX: number; minZ: number; maxZ: number }): number =>
  Math.hypot(Math.max(r.minX - p.x, 0, p.x - r.maxX), Math.max(r.minZ - p.z, 0, p.z - r.maxZ));

/** Sample points along a walk line, `everyM` apart, its corners included. */
export function walkSamples(points: readonly Vec3[], everyM = 0.5): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.max(1, Math.ceil(planar(a, b) / everyM));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n; out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }); }
  }
  return out;
}

export interface WorldLintContext {
  /** The worlds already on the map (the hub among them). */
  base: readonly StoryWorldSpec[];
  hubId: string;
}

/** The lint (see the header). `c` may be passed when the caller already compiled the spec. */
export function validateWorld(spec: WorldSpec, ctx: WorldLintContext, c: CompiledWorld = compileWorld(spec)): string[] {
  const errs: string[] = [], L = WORLD_LINT, w = c.world, id = spec.id;
  const bad = (m: string) => errs.push(`${id}: ${m}`);
  const hub = ctx.base.find((x) => x.id === ctx.hubId) ?? null;

  // names and what the world says it is
  if (!namedOrPlaceholder(spec.name)) bad('its name must stay [PLACEHOLDER] until the owner names it (story/names.ts)');
  if (!WORLD_KINDS.includes(spec.kind)) bad(`unknown kind ${String(spec.kind)}`);
  if (!WORLD_ART_STATES.includes(spec.art.state)) bad(`unknown art state ${String(spec.art.state)}`);
  if (!spec.art.note.trim()) bad('its art has no note saying what is there');
  if (!spec.mood.note.trim()) bad('its mood has no note');
  if (spec.art.state !== 'final' && !spec.art.needs.length) bad('its art is not final, so it must list what it still needs');
  if (spec.art.state === 'stand-in' && !(spec.name.startsWith('[PLACEHOLDER]') && /stand-in/i.test(spec.name))) bad('a stand-in must say so in its name: [PLACEHOLDER] … (stand-in)');
  for (const g of [...spec.gates, spec.hubGate]) if (!namedOrPlaceholder(g.label)) bad(`gate ${g.id}: its label must stay [PLACEHOLDER] until the owner names it`);

  // ids
  if (!/^[a-z][a-z0-9]*$/.test(id)) errs.push(`${id}: a world id is lower-case letters and digits`);
  if (ctx.base.some((x) => x.id === id)) bad('a world with this id is already on the map');
  const ids = new Set<string>();
  const own = (what: string, x: string, prefix: string) => {
    if (!x.startsWith(prefix)) bad(`${what} ${x} must start with ${prefix}`);
    if (ids.has(x)) bad(`${what} ${x} is used twice`);
    ids.add(x);
  };
  for (const k of Object.keys(spec.spawns)) own('spawn', k, `${id}.`);
  for (const a of spec.anchors) own('anchor', a.id, `${id}.`);
  for (const z of spec.zones) own('zone', z.id, `${id}.`);
  for (const p of w.pieces) own('piece', p.id, `${id}.`);
  for (const l of spec.walkLines) own('walk line', l.id, `${id}.`);
  for (const g of [...spec.gates, spec.hubGate]) own('gate', g.id, `gate.${id}`);
  const taken = new Set(ctx.base.flatMap((x) => [...Object.keys(x.spawns), ...x.gates.map((g) => g.id), ...x.pieces.map((p) => p.id)]));
  for (const x of ids) if (taken.has(x)) bad(`${x} is already used by another world`);

  // footprint
  if (!(spec.size.halfX > 0 && spec.size.halfZ > 0)) { bad('it has no size'); return errs; }
  for (const o of ctx.base) {
    const a = w.area, b = o.area;
    if (a.minX - L.gapMinM < b.maxX && b.minX < a.maxX + L.gapMinM && a.minZ - L.gapMinM < b.maxZ && b.minZ < a.maxZ + L.gapMinM) bad(`its footprint is within ${L.gapMinM} m of ${o.id}`);
  }
  for (const p of w.pieces) if (p.minX < w.area.minX - 1e-6 || p.maxX > w.area.maxX + 1e-6 || p.minZ < w.area.minZ - 1e-6 || p.maxZ > w.area.maxZ + 1e-6) bad(`piece ${p.id} leaves its footprint`);

  // standing
  const groundAt = (p: Pick<Vec3, 'x' | 'z'>) => groundYOf(w.pieces, p.x, p.z);
  const onGround = (p: Vec3, what: string): boolean => {
    const g = groundAt(p);
    if (g === null) { bad(`${what} stands over a hole`); return false; }
    if (Math.abs(g - p.y) > 0.01) { bad(`${what} stands at y ${p.y} but the ground is ${g}`); return false; }
    return true;
  };
  const arrive = w.spawns[spec.arrive];
  if (!arrive) { bad(`no arrival spawn ${spec.arrive}`); return errs; }
  for (const [k, s] of Object.entries(w.spawns)) onGround(s.pos, `spawn ${k}`);

  // gates
  if (!w.gates.length) bad('it has no gate back to the hub');
  for (const g of w.gates) {
    onGround(g.pos, `gate ${g.id}`);
    if (!(g.radius > 0)) bad(`gate ${g.id} has no radius`);
    if (!hub?.spawns[g.to!.spawnId]) bad(`gate ${g.id} leads to a spawn the hub does not have (${g.to!.spawnId})`);
    for (const [k, s] of Object.entries(w.spawns)) if (planar(s.pos, g.pos) <= g.radius + 1) bad(`spawn ${k} stands inside gate ${g.id}`);
    for (const a of c.anchors) if (planar(a.pos, g.pos) <= g.radius + a.radiusM) bad(`anchor ${a.id} reaches into gate ${g.id}`);
  }
  for (const a of c.anchors) if (!(a.radiusM > 0)) bad(`anchor ${a.id} has no radius`);
  if (!hub) bad(`the map has no hub ${ctx.hubId}`);
  else {
    const hg = c.hubGate, a = hub.area;
    const g = groundYOf(hub.pieces, hg.pos.x, hg.pos.z);
    if (hg.pos.x < a.minX || hg.pos.x > a.maxX || hg.pos.z < a.minZ || hg.pos.z > a.maxZ) bad(`its hub gate ${hg.id} is outside the hub`);
    else if (g === null || Math.abs(g - hg.pos.y) > 0.01) bad(`its hub gate ${hg.id} does not stand on the hub's ground`);
    if (!(hg.radius > 0)) bad(`its hub gate ${hg.id} has no radius`);
    for (const [k, s] of Object.entries(hub.spawns)) if (planar(s.pos, hg.pos) <= hg.radius + 1) bad(`the hub's spawn ${k} stands inside its hub gate`);
    for (const o of hub.gates) if (planar(o.pos, hg.pos) <= o.radius + hg.radius + 1) bad(`its hub gate overlaps the hub's gate ${o.id}`);
    const home = hub.spawns['hub.home'] ?? Object.values(hub.spawns)[0];
    if (home && g !== null && !flood(hub.pieces, hub.area, home.pos, L.stepUpM).has(hg.pos)) bad(`its hub gate ${hg.id} cannot be walked to from the hub's home`);
  }

  // reach, and the closed bounds
  const walk = flood(w.pieces, w.area, arrive.pos, L.stepUpM), keep = c.keep;
  if (walk.holes > 0) bad(`its ground has holes (${walk.holes} cells of its footprint have nothing under them)`);
  if (!(spec.rim.thickM > 0 && spec.rim.heightM > L.stepUpM)) bad('its bounds are open: it has no rim a walk cannot climb');
  if (walk.touchesEdge) bad('its bounds are open: the ground that can be walked to touches the edge of its footprint');
  if (walk.bordersHole) bad('its bounds are open: the ground that can be walked to borders a hole');
  const kept = (p: Pick<Vec3, 'x' | 'z'>, r = 0): boolean => p.x - r >= keep.minX && p.x + r <= keep.maxX && p.z - r >= keep.minZ && p.z + r <= keep.maxZ;
  for (const [k, s] of Object.entries(w.spawns)) if (!kept(s.pos)) bad(`spawn ${k} is outside the ground the party is kept on`);
  for (const g of w.gates) if (!kept(g.pos, g.radius)) bad(`gate ${g.id} is outside the ground the party is kept on`);
  for (const z of c.zones) if (!(z.minX >= keep.minX && z.maxX <= keep.maxX && z.minZ >= keep.minZ && z.maxZ <= keep.maxZ)) bad(`zone ${z.id} is outside the ground the party is kept on`);
  for (const l of c.walkLines) if (!l.points.every((p) => kept(p))) bad(`walk line ${l.id} is outside the ground the party is kept on`);
  for (const g of w.gates) if (!walk.has(g.pos)) bad(`gate ${g.id} cannot be walked to from the arrival spawn`);
  for (const [k, s] of Object.entries(w.spawns)) if (!walk.has(s.pos)) bad(`spawn ${k} cannot be walked to from the arrival spawn`);

  // walk lines
  if (!c.walkLines.length) bad('it has no walk line (the scripted player has nothing to walk)');
  c.walkLines.forEach((l, li) => {
    if (l.points.length < 2) { bad(`walk line ${l.id} has no length`); return; }
    if (li === 0 && planar(l.points[0], arrive.pos) > 1) bad(`walk line ${l.id} must start at the arrival spawn`);
    const pts = walkSamples(l.points);
    let prev: number | null = null;
    for (const p of pts) {
      const g = groundAt(p);
      if (g === null) { bad(`walk line ${l.id} crosses a hole at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`); break; }
      if (prev !== null && g - prev > L.stepUpM) { bad(`walk line ${l.id} meets a step it cannot climb at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`); break; }
      if (prev !== null && prev - g > L.walkDropM) { bad(`walk line ${l.id} drops ${(prev - g).toFixed(1)} m at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`); break; }
      prev = g;
    }
    for (const p of l.points) if (!walk.has(p)) { bad(`walk line ${l.id} leaves the ground that can be walked to`); break; }
  });
  if (c.walkLines.length && !c.walkLines.some((l) => w.gates.some((g) => planar(l.points[l.points.length - 1], g.pos) < g.radius))) bad('no walk line ends inside a gate back to the hub');

  // zones (pass 18's shape and its own safe distances)
  for (const z of c.zones) {
    const what = `zone ${z.id}`;
    if (!(z.maxX - z.minX >= L.zoneMinM && z.maxZ - z.minZ >= L.zoneMinM)) { bad(`${what} is too small`); continue; }
    if (z.minX < w.area.minX || z.maxX > w.area.maxX || z.minZ < w.area.minZ || z.maxZ > w.area.maxZ) { bad(`${what} is outside its world`); continue; }
    if (!z.encounters.length) bad(`${what}: nothing roams here`);
    for (const e of z.encounters) if (!encounterById(e)) bad(`${what}: unknown group ${e}`);
    if (!z.encounters.some((e) => encounterById(e)?.minLevel === 1)) bad(`${what}: nothing for a level 1 player`);
    let level = true;
    for (let x = z.minX; x <= z.maxX + 1e-6 && level; x += 1) for (let zz = z.minZ; zz <= z.maxZ + 1e-6; zz += 1) {
      const g = groundYOf(w.pieces, x, zz);
      if (g === null || Math.abs(g - z.y) > 0.3) { level = false; break; }
    }
    if (!level) bad(`${what} is not level ground at y ${z.y} all over`);
    if (!walk.has({ x: (z.minX + z.maxX) / 2, z: (z.minZ + z.maxZ) / 2 })) bad(`${what} cannot be walked to from the arrival spawn`);
    for (const [k, s] of Object.entries(w.spawns)) if (toRect(s.pos, z) < ROAM.safeSpawnM) bad(`${what} is within ${ROAM.safeSpawnM} m of spawn ${k}`);
    for (const g of w.gates) if (toRect(g.pos, z) < ROAM.safeGateM + g.radius) bad(`${what} is within ${ROAM.safeGateM + g.radius} m of gate ${g.id}`);
  }

  // kill height
  const lowest = Math.min(...w.pieces.map((p) => (p.kind === 'flat' ? p.y : p.kind === 'ramp' ? Math.min(p.y0, p.y1) : p.top)));
  if (!(spec.killY <= lowest - L.killBelowM)) bad(`its kill height must be at least ${L.killBelowM} m under its lowest ground`);

  // budget
  if (!spec.budget.row.trim()) bad('it names no phone budget row');
  const n = countWorldView(w, c.hubGate), b = spec.budget.counted;
  if (b.meshes !== n.meshes || b.draws !== n.draws || b.triangles !== n.triangles) bad(`its budget says ${b.meshes} meshes, ${b.draws} draws, ${b.triangles} triangles but its drawing code makes ${n.meshes}, ${n.draws}, ${n.triangles}`);
  return errs;
}
