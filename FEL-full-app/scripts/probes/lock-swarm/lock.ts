//   npx tsx scripts/probes/lock-swarm/lock.ts [knobId=value ...]     what the lock picks, how it switches, when it is lost, what the camera does
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import { MONSTERS, type MonsterDef } from '../../../lib/babylon/adventure/combat/monsters/defs';
import type { AdventureActor } from '../../../lib/babylon/adventure/contracts';
import { DT, FIGHTS, Rig, layout, mean, rng, wrap, type Foe } from './rig';
setFeelUser(true); setFeelSession(null);
for (const a of process.argv.slice(2)) { const [k, v] = a.split('='); if (setFeelOverride(k, +v) === null) throw new Error(`no knob ${k}`); }
console.debug = () => {}; console.info = () => {};
const pct = (n: number, d: number) => `${Math.round((100 * n) / Math.max(1, d))}%`;
/** Foes that stand still and hurt nobody, so a scene stays what it was set up as. */
const dummy = (d: MonsterDef): MonsterDef => ({ ...d, aggroM: 0.01, hp: 9999, moveSpeed: 0.01 } as MonsterDef);
const still = (f: Foe[]): Foe[] => f.map((x) => ({ ...x, def: dummy(x.def ?? MONSTERS[x.kind]) }));
const bearing = (r: Rig, a: AdventureActor) => Math.atan2(a.pos.x - r.host.player.pos.x, a.pos.z - r.host.player.pos.z);
const run = (r: Rig, sec: number, each?: (t: number) => void) => { for (let t = 0; t < sec; t += DT) { each?.(t); r.frame(); } };
const locked = (r: Rig) => (r.host.player.lock?.hard ? r.host.world.actors.get(r.host.player.lock.actorId) ?? null : null);
const pressLock = (r: Rig) => { r.press.lock = true; r.frame(); r.frame(); };
const row = (k: string, v: string) => console.log(`${k.padEnd(74)} ${v}`);

// A. the pick
{ let push = 0, pushN = 0, centre = 0, centreN = 0;
  for (let s = 1; s <= 60; s++) {
    const r = new Rig({ foes: still(layout(FIGHTS['8'], s)), seed: s }); const g = rng(s * 13);
    run(r, 0.5);
    // the player is standing and pushes the stick at one of the foes on the screen, then presses lock
    const seen = r.foes().filter((f) => r.sees(f)); const want = seen[Math.floor(g() * seen.length)];
    if (want) {
      const b = bearing(r, want); r.world = { x: Math.sin(b), z: Math.cos(b) }; run(r, 0.12); r.press.lock = true; r.frame(); r.frame(); r.world = null; pushN++;
      const got = locked(r);
      // right when it is the wanted one, or one in front of it on the same line (within 8 degrees and nearer)
      if (got && (got.id === want.id || (Math.abs(wrap(bearing(r, got) - bearing(r, want))) < 0.14 && Math.hypot(got.pos.x - r.host.player.pos.x, got.pos.z - r.host.player.pos.z) < Math.hypot(want.pos.x - r.host.player.pos.x, want.pos.z - r.host.player.pos.z)))) push++;
    }
    r.dispose();
    const q = new Rig({ foes: still(layout(FIGHTS['8'], s)), seed: s }); run(q, 0.5); pressLock(q); centreN++;
    const got = locked(q); if (got && q.sees(got)) centre++; q.dispose();
  }
  row('pick: the enemy the stick is pushed at (60 crowds of 8)', pct(push, pushN));
  row('pick: with no push, one that is on the screen', pct(centre, centreN));
}
{ let ok = 0;   // B. danger: one is winding up in reach on the left, another stands as near on the right
  for (let s = 1; s <= 20; s++) { const x = 1.5 + s * 0.04;
    const r = new Rig({ foes: [{ kind: 'skitter', x: -x, z: 2 }, { ...still([{ kind: 'skitter', x: x, z: 1.8 }])[0] }], seed: s });
    let t = 0; while (t < 4 && !r.host.combat.telegraphOf('skitter.0')) { r.frame(); t += DT; }
    pressLock(r); if (locked(r)?.id === 'skitter.0') ok++; r.dispose(); }
  row('pick: the one winding up beside you, not its idle neighbour', pct(ok, 20)); }
{ const wisp = { ...dummy(MONSTERS.flyer), id: 'harmless', aggroM: 0, attacks: MONSTERS.flyer.attacks } as MonsterDef; let ok = 0;
  for (let s = 0; s < 20; s++) { const r = new Rig({ foes: [{ kind: 'flyer', x: 0.5, z: 5, def: wisp }, { kind: 'brute', x: 1 + s * 0.1, z: 9, def: { ...MONSTERS.brute, moveSpeed: 0.01 } as MonsterDef }] }); run(r, 0.4); pressLock(r); if (locked(r)?.id === 'brute.1') ok++; r.dispose(); }
  row('pick: a real enemy at 9 m rather than a harmless light at 5 m', pct(ok, 20)); }
// C. switching
{ let right = 0, n = 0, swing: number[] = [], off: number[] = [], edge = 0;
  for (let s = 1; s <= 40; s++) for (const side of [1, -1]) {
    const r = new Rig({ foes: still(layout(FIGHTS['8'], s)), seed: s }); run(r, 0.5); pressLock(r); run(r, 0.8);
    const cur = locked(r); if (!cur) { r.dispose(); continue; }
    const cy = r.ndc(cur.pos.x, cur.pos.y + 1, cur.pos.z).x;
    const on = r.foes().filter((f) => f !== cur && r.sees(f)).map((f) => ({ f, x: r.ndc(f.pos.x, f.pos.y + 1, f.pos.z).x - cy })).filter((q) => q.x * side > 0).sort((a, b) => Math.abs(a.x) - Math.abs(b.x));
    const yaw0 = r.liveYaw();
    // a real thumb: 0.18 s out and back
    let peak = 0; run(r, 0.18, () => { r.look.x = side; }); r.look.x = 0;
    run(r, 0.6, () => { const w = bearing(r, locked(r) ?? cur); peak = Math.max(peak, Math.abs(wrap(r.liveYaw() - yaw0))); void w; });
    const got = locked(r); if (on.length) { n++; if (got && got.id === on[0].f.id) right++; } else { edge++; }
    if (got) { swing.push(peak); off.push(Math.abs(r.ndc(got.pos.x, got.pos.y + 1, got.pos.z).x)); }
    r.dispose();
  }
  row('switch: a flick goes to the next one on that side of the screen', `${pct(right, n)} of ${n}`);
  row('switch: how far the view swings, degrees (mean / worst)', `${((mean(swing) * 180) / Math.PI).toFixed(0)} / ${((Math.max(...swing) * 180) / Math.PI).toFixed(0)}`); void off; void edge; }
// D. how it is lost
{ const r = new Rig({ foes: [{ kind: 'brute', x: 0, z: 8, def: { ...MONSTERS.brute, hp: 5, moveSpeed: 0.01 } as MonsterDef }, ...still([{ kind: 'brute', x: 4, z: 9 }])] });
  run(r, 0.4); pressLock(r); if (locked(r)?.id !== 'brute.0') { r.look.x = -1; r.frame(); r.look.x = 0; run(r, 0.4); }
  const v = r.host.world.actors.get('brute.0')!; v.stats.hp.cur = 0; let at = -1; let peak = 0, prev = r.liveYaw(), prop = r.host.camera.rig().hint; const rigs = new Set<string>([prop]);
  run(r, 1.5, (t) => { if (at < 0 && locked(r)?.id === 'brute.1') at = t; const y = r.liveYaw(); peak = Math.max(peak, Math.abs(wrap(y - prev)) / DT); prev = y; rigs.add(r.host.camera.rig().hint); });
  row('defeated: seconds until the lock is on the next enemy', at < 0 ? 'never (the lock is dropped)' : at.toFixed(2)); row('defeated: fastest view turn after it, rad/s; camera rigs used', `${peak.toFixed(1)}; ${[...rigs].join(' > ')}`); r.dispose(); }
{ const r = new Rig({ foes: still([{ kind: 'brute', x: 0, z: 8 }]), blocks: [[-6, -2, 3, 4, 4]] }); run(r, 0.4); pressLock(r); r.world = { x: -1, z: 0 }; let lost = -1, back = -1; run(r, 6, (t) => { if (t > 0.9 && t < 2.6) r.world = null; else if (t >= 2.6) r.world = { x: 1, z: 0 }; if (t >= 3.6) r.world = null; if (lost < 0 && t > 0.2 && !locked(r)) lost = t; if (lost >= 0 && back < 0 && locked(r)) back = t; });
  row('behind a wall: lost after / taken back when it is seen again', `${lost < 0 ? 'kept' : lost.toFixed(1) + ' s'} / ${back < 0 ? 'never by itself' : back.toFixed(1) + ' s'}`); r.dispose(); }
// E. circling
for (const [k, st] of [['right', { x: 1, y: 0 }], ['left and forward', { x: -0.7, y: 0.7 }], ['back', { x: 0, y: -1 }]] as const) {
  const r = new Rig({ foes: still([{ kind: 'brute', x: 0, z: 4 }]) }); run(r, 0.4); pressLock(r); run(r, 0.6);
  const t = locked(r)!, me = r.host.player; const d0 = Math.hypot(t.pos.x - me.pos.x, t.pos.z - me.pos.z), b0 = bearing(r, t); r.stick = { ...st }; let face = 0, n = 0, turned = 0, b = b0;
  run(r, 4, () => { face += Math.abs(wrap(me.facingYaw - bearing(r, t))); n++; const q = bearing(r, t); turned += wrap(q - b); b = q; });
  row(`circling: stick held ${k} 4 s: distance to the target, start > end, m`, `${d0.toFixed(1)} > ${Math.hypot(t.pos.x - me.pos.x, t.pos.z - me.pos.z).toFixed(1)}; went round ${Math.abs((turned * 180) / Math.PI).toFixed(0)} deg; facing off by ${((face / n) * 180 / Math.PI).toFixed(0)} deg; locked ${!!locked(r)}`); r.dispose(); }
// F. flight and air
{ const r = new Rig({ foes: still([{ kind: 'flyer', x: 0, z: 8 }]) }); const me = r.host.player; run(r, 0.4); pressLock(r); run(r, 0.4); r.press.jump = true; let off = 0, n = 0; run(r, 0.5, () => { r.stick = { x: 1, y: 0 }; if (me.state === 'air') { off += Math.abs(wrap(me.facingYaw - bearing(r, locked(r) ?? me))); n++; } });
  row('jump sideways while locked: facing off the target by', `${((off / Math.max(1, n)) * 180 / Math.PI).toFixed(0)} deg`); r.dispose(); }
// G. both in the picture, wide and phone upright, while circling; a big one near a wall
for (const [name, aspect] of [['wide 16:9', 16 / 9], ['phone upright 9:19', 9 / 19]] as const) {
  let both = 0, n = 0, tgt = 0, wall = 0; const by: Record<string, number[]> = {};
  for (const z of [3, 6, 10, 16, 22]) for (const x of [1, -1]) { const r = new Rig({ foes: still([{ kind: 'brute', x: 0, z: Math.min(z, 19) }]), aspect, blocks: [[-9, 9, -4, -3, 4]] }); run(r, 0.4); pressLock(r); r.stick = { x, y: z > 19 ? -1 : 0 };
    run(r, 0.6); run(r, 3, () => { const t = locked(r); if (!t) return; n++; (by[z] ??= []).push(r.sees(t) && r.sees(r.host.player) ? 1 : 0); const a = r.sees(t), b = r.sees(r.host.player); if (a) tgt++; if (a && b) both++; const p = r.cam.position; for (const w of r.boxes) if (p.x > w.minX - 0.02 && p.x < w.maxX + 0.02 && p.z > w.minZ - 0.02 && p.z < w.maxZ + 0.02 && p.y < w.maxY) wall++; }); r.dispose(); }
  row(`camera (${name}): player and target both in the picture`, `${pct(both, n)} (target ${pct(tgt, n)}); frames with the eye in a wall ${wall}; by distance ${Object.entries(by).map(([k, v]) => `${k}m ${pct(v.reduce((a, b) => a + b, 0), v.length)}`).join(' ')}`);
}
{ let agree = 0, n = 0;   // H. the stick against the view: turn the view by hand while locked
  const r = new Rig({ foes: still([{ kind: 'brute', x: 0, z: 6 }]) }); run(r, 0.4); pressLock(r); run(r, 0.8); const y0 = r.liveYaw(); r.look.x = 0.6; run(r, 1.2); const y1 = r.liveYaw(); n++; if (Math.abs(wrap(y1 - y0)) > 0.3) agree++; r.look.x = 0;
  row('view: R stick held at 60% for 1.2 s while locked turns the view by', `${((wrap(y1 - y0) * 180) / Math.PI).toFixed(0)} deg`); void agree; r.dispose(); }
