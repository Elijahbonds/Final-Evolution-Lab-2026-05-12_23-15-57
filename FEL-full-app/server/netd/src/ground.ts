// fel-netd — "one ground" (lane/world-change): the p_ground frame on the party's own rules (the same members, blocks and rate buckets as
// together.ts). Pure state. Called only on a netd started with NETD_GROUND_ON=1 (party.ts); the rules and the reasons: groundRules.ts.
import { cleanGround } from './groundRules.js';
import type { Effects, Member, Party } from './party.js';
import type { TogetherHelpers } from './together.js';

export function handleGround(p: Party, me: Member, msg: Record<string, unknown>, now: number, h: Pick<TogetherHelpers, 'limited' | 'audience'>): Effects | null {
  if (msg.t !== 'p_ground') return null;
  const none: Effects = { out: [], close: [] };
  if (msg.on === false) { me.ground = undefined; return none; }
  if (h.limited(me, 'ground', now)) return none;   // over the limit: dropped quietly, as p_city
  const f = cleanGround(msg);
  if (!f) return { out: [{ to: [me.peer], msg: { t: 'p_error', code: 'bad_place' } }], close: [] };
  me.ground = f.at;
  return { out: [{ to: h.audience(p, me, (m) => m.ground === f.at), msg: { t: 'p_ground', from: me.peer, at: f.at, ...(f.s.length ? { s: f.s } : {}), ...(f.gone.length ? { gone: f.gone } : {}), ...(f.hi ? { hi: true } : {}) } }], close: [] };
}
