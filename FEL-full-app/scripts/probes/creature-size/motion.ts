// CREATURE-SIZE (lane/creature-size, 2026-12-23): how far each body reaches while it MOVES, on the null engine: every foe through a walk, each
// wind-up, strike and recovery and a flinch; every road body through a run, a jump and a landing. Reach is the furthest vertex from the axis.
//   npx tsx scripts/probes/creature-size/motion.ts        (run it on the base tree and on this one: before / after)
import { FreeCamera, NullEngine, Scene, Vector3, VertexBuffer } from '@babylonjs/core';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import type { AdventureActor, PartnerDef } from '../../../lib/babylon/adventure/contracts';
import { buildMonsterBody, type PlaceholderBody } from '../../../lib/babylon/adventure/world/view';
import { partnerCreatureBody } from '../../../lib/babylon/adventure/world/creatureBody';
import { MONSTERS } from '../../../lib/babylon/adventure/combat/monsters/defs';
import { PLACEHOLDER_BOSS } from '../../../lib/babylon/adventure/combat/bosses/defs';
import { CHAMPION, WISP } from '../../../lib/babylon/adventure/world/ch1/bestiary';
setFeelUser(true); setFeelSession(null); setFeelOverride('art.foeBodiesV1', 1); setFeelOverride('art.creatureBodyV1', 1);
const actor = (r: number, h: number, element: string | null = null): AdventureActor => ({ id: 'x', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, facingYaw: 0, grounded: true, radius: r, height: h, stats: { hp: { cur: 100, max: 100 }, element } } as unknown as AdventureActor);
const ext = (sc: Scene, b: PlaceholderBody, e: { r: number; top: number; bot: number }) => {
  sc.render(); const m = b.meshes[0], p = m.getVerticesData(VertexBuffer.PositionKind)!, w = m.computeWorldMatrix(true), o = b.root.position;
  for (let i = 0; i < p.length; i += 3) { const v = Vector3.TransformCoordinates(new Vector3(p[i], p[i + 1], p[i + 2]), w); e.r = Math.max(e.r, Math.hypot(v.x - o.x, v.z - o.z)); e.top = Math.max(e.top, v.y); e.bot = Math.min(e.bot, v.y); }
};
const zero = () => ({ r: 0, top: 0, bot: 9 });
const s = (e: { r: number; top: number; bot: number }) => `${e.r.toFixed(2)} / ${e.top.toFixed(2)} / ${e.bot.toFixed(2)}`;
const newScene = () => { const sc = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 2, -9), sc); return sc; };
for (const [id, kind, r, h, el] of [...(['brute', 'skitter', 'caster', 'flyer', 'swarm'] as const).map((k) => [k, k, MONSTERS[k].radius, MONSTERS[k].height, null] as const),
  ['glint', 'flyer', WISP.radius, WISP.height, 'light'] as const, ['stonebanner', 'brute', CHAMPION.radius, CHAMPION.height, null] as const, ['stillwarden', 'boss', PLACEHOLDER_BOSS.radius, PLACEHOLDER_BOSS.height, 'earth'] as const]) {
  const sc = newScene(); let tell: unknown = null; const a = actor(r, h, el);
  const b = buildMonsterBody(sc, a, kind, () => tell as never);
  const idle = zero(), walk = zero(), wind = zero(), strike = zero(), rec = zero();
  for (let i = 0; i < 200; i++) ext(sc, b, idle);
  a.vel.x = 3; for (let i = 0; i < 200; i++) ext(sc, b, walk);
  a.vel.x = 0; for (let i = 0; i < 60; i++) sc.render();
  for (let i = 0; i <= 40; i++) { tell = { phase: 'windup', t01: i / 40, attackId: 'x' }; ext(sc, b, wind); }
  for (let i = 0; i < 20; i++) { tell = { phase: 'strike', t01: 1, attackId: 'x' }; ext(sc, b, strike); }
  tell = null; for (let i = 0; i < 60; i++) ext(sc, b, rec);
  console.log('RES', id.padEnd(12), `solid ${r} / ${h}`, '| reach/top/bottom idle', s(idle), '| walk', s(walk), '| windup', s(wind), '| strike', s(strike), '| recover', s(rec));
  b.dispose(); sc.dispose();
}
for (const k of [0, 1]) for (const sp of ['cinderpup', 'strideraptor', 'gardenite']) for (const st of k ? [2] : [0, 1, 2]) {
  setFeelOverride('art.kaelorLine', k);
  const sc = newScene(), a = actor(0.4, 1.8);
  const b = partnerCreatureBody(sc, a, { kind: 'creature', element: 'fire', creature: { speciesId: sp, stage: st } } as unknown as PartnerDef, st, null);
  const idle = zero(), run = zero(), air = zero(), land = zero();
  for (let i = 0; i < 200; i++) ext(sc, b, idle);
  a.vel.x = 6; for (let i = 0; i < 200; i++) ext(sc, b, run);
  a.grounded = false; for (let i = 0; i < 40; i++) ext(sc, b, air);
  a.grounded = true; a.vel.x = 0; for (let i = 0; i < 30; i++) ext(sc, b, land);
  console.log('RES', `${sp} s${st}${k ? ' kaelor' : ''}`.padEnd(24), '| idle', s(idle), '| run', s(run), '| air', s(air), '| land', s(land));
  b.dispose(); sc.dispose();
}
