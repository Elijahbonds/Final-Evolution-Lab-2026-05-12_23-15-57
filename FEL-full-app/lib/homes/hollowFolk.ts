/** HOMES AND BUILDINGS: somebody at the desk of the city's older rooms (lane/homes-cities; `homes.doorsFolk`, on since 2026-12-29). One keeper a room, behind its
 *  counter, facing whoever comes up to it, by day; nobody at night. Worked out from the room's own data, so a room that changes keeps its keeper. Pure. */
import type { DayPart } from '@/lib/adventure/city/cityLifePeople';
import type { Seat } from '@/lib/babylon/visual/crowd/crowdLayout';
import { hollowSolids, roomPoint, type Hollow } from './hollow';

/** Behind the counter's middle (m), and the room a body needs. [TUNE] */
const BEHIND = [0.95, 1.2, 1.5, 0.8] as const, BODY = 0.28;
/** Where the keeper stands in the city and the way they face, or null: this room has no counter by its desk with room behind it. */
export function keeperAt(h: Hollow): { x: number; z: number; yaw: number } | null {
  const [dx, dz] = h.spec.desk, counters = h.spec.items.filter((i) => i.kind === 'counter' && Math.hypot(i.x - dx, i.z - dz) < 3.2).sort((a, b) => Math.hypot(a.x - dx, a.z - dz) - Math.hypot(b.x - dx, b.z - dz)), solid = hollowSolids(h).filter((p) => p.top > 0.45), hw = h.spec.w / 2 - 0.35, hd = h.spec.d / 2 - 0.35;
  for (const c of counters) {
    const lz = c.z - dz, lx = c.x - dx, along = Math.abs(lz) >= Math.abs(lx), ux = along ? 0 : Math.sign(lx), uz = along ? Math.sign(lz) || -1 : 0;   // straight across the counter from you
    for (const b of BEHIND) for (const s of [0, 0.5, -0.5, 1, -1]) {
      const x = c.x + ux * b + (along ? s : 0), z = c.z + uz * b + (along ? 0 : s); if (Math.abs(x) > hw || Math.abs(z) > hd) continue;
      const [X, Z] = roomPoint(h, x, z), [tx, tz] = roomPoint(h, dx, dz);
      if (solid.some((p) => X > p.minX - BODY && X < p.maxX + BODY && Z > p.minZ - BODY && Z < p.maxZ + BODY)) continue;
      return { x: X, z: Z, yaw: Math.atan2(tx - X, tz - Z) };
    }
  }
  return null;
}
export function keeperSeats(h: Hollow, part: DayPart, phone: boolean): Seat[] {
  const k = part === 'night' ? null : keeperAt(h); let n = 0; for (const c of h.id) n = (n * 31 + c.charCodeAt(0)) % 997;
  return k ? [{ stand: 'home_shop_folk', pos: [k.x, 0.02, k.z], yaw: k.yaw, posture: 'standing', row: 0, along: 0, body: phone ? 0 : n & 3, phase: (n * 0.618) % 1, dist: 0 }] : [];
}
