// swap-in: which of the looks a player can pick in the Closet show on the finished body, and which keep today's? One choice at a time, on an account
// that changed nothing else, asked of the real rule (heroOneWho.ts).   npx tsx scripts/probes/swap-in/covered.mts
import * as whoNs from '../../../lib/babylon/core/heroOneWho.ts';
import * as catNs from '../../../lib/closet/wearable-catalog.ts';
import * as idNs from '../../../lib/babylon/core/playerIdentity.ts';
import * as ansNs from '../hero-closet/players.mts';
const un = <T,>(m: T): T => (m as unknown as { default?: T }).default ?? m, W = un(whoNs), C = un(catNs), I = un(idNs), A = un(ansNs);
let shows = 0, all = 0;
for (const body of ['kit-male', 'kit-female']) {
  const wears = (w: object, scan = false): string | null => { const a = A.answers({ body, ...w } as never) as { closet: never; body: never }; const v = W.heroOneFor((I.identityFrom as (...x: unknown[]) => never)(a.closet, a.body, scan)); return v.wear ? null : v.why.join(', '); };
  const row = (what: string, picks: [string, object][]): void => { const no = picks.filter(([, w]) => wears(w)).map(([n]) => n); shows += picks.length - no.length; all += picks.length; console.log(`${body} ${what}: ${picks.length - no.length} of ${picks.length}${no.length ? `; today's body: ${no.join(', ')}` : ''}`); };
  console.log(`${body} untouched account: ${wears({}) ?? 'finished'}`);
  const face = (k: string, l: readonly string[]): void => row(k, l.map((v) => [v, { face: { [k]: v } }]));
  face('skinTone', C.SKIN_TONES); face('hairColor', C.HAIR_COLORS); face('hairStyle', C.HAIR_STYLES); face('faceShape', C.FACE_SHAPES); face('eyeShape', C.EYE_SHAPES); face('eyeColor', C.EYE_COLORS); face('brows', C.BROWS); face('mouth', C.MOUTHS); face('nose', C.NOSES);
  for (const s of C.SLOTS) row(s, C.WEARABLES.filter((x: { slot: string }) => x.slot === s).map((x: { itemId: string }) => [x.itemId, { equipped: { [s]: x.itemId } }]));
}
console.log(`one choice at a time: ${shows} of ${all} show on the finished pair`);
