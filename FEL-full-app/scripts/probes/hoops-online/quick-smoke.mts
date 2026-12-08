// lane/hoops-online: PICKUP GAMES through the real netd socket shell (/match), against a LOCAL netd (scripts/probes/hoops-online/
// pipeline.sh's way of starting one, with PARTY_TICKET_SECRET=rig-secret). Node's own WebSocket; tickets signed with the rig's secret.
//   NETD=ws://127.0.0.1:3950 npx tsx scripts/probes/hoops-online/quick-smoke.mts [out.json]
import fs from 'node:fs';
import * as ticketNs from '../../../server/netd/src/ticket';
const pick = <T,>(ns: unknown, k: string): T => ((ns as Record<string, unknown>)[k] ?? ((ns as { default?: Record<string, unknown> }).default ?? {})[k]) as T;
const signTicket = pick<typeof ticketNs.signTicket>(ticketNs, 'signTicket');
const NETD = process.env.NETD ?? 'ws://127.0.0.1:3950';
const SECRET = process.env.SECRET ?? 'rig-secret';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ticket = (name: string, adult: boolean) => signTicket({ uid: `u-${name}`, pub: `p-${name}`, name, adult, exp: Date.now() + 60_000 }, SECRET);
function client(mode: string, tk: string | null) {
  const ws = new WebSocket(`${NETD}/match`);
  const frames: Record<string, unknown>[] = [];
  ws.onopen = () => ws.send(JSON.stringify({ t: 'q_hello', v: 1, mode, ticket: tk }));
  ws.onmessage = (e) => frames.push(JSON.parse(String(e.data)));
  return { ws, frames, last: (t: string) => [...frames].reverse().find((f) => f.t === t) ?? null };
}
const out: Record<string, unknown> = {};
const check = (k: string, ok: boolean, d: unknown) => { out[k] = { ok, d }; console.log(`${ok ? 'PASS' : 'FAIL'} ${k} ${JSON.stringify(d)}`); };
// a teen / guest is refused
const teen = client('onevone', ticket('kid', false)); const guest = client('onevone', null);
await sleep(600);
check('a teen is refused (adults only)', (teen.last('q_refused') as { reason?: string } | null)?.reason === 'adults_only', teen.frames);
check('no ticket (a guest) is refused', (guest.last('q_refused') as { reason?: string } | null)?.reason === 'adults_only', guest.frames);
// two adults in 1v1: matched at once into one room, h… and foe
const a = client('onevone', ticket('ana', true));
await sleep(400);
const waitA = a.last('q_wait');
const b = client('onevone', ticket('bo', true));
await sleep(600);
const ma = a.last('q_match') as Record<string, unknown> | null, mb = b.last('q_match') as Record<string, unknown> | null;
check('1v1: the first waits (q_wait), the second makes a game: one room, seats h… and foe', !!waitA && !!ma && !!mb && ma.room === mb.room && /^qm-/.test(String(ma.room)) && /^h/.test(String(ma.seat)) && mb.seat === 'foe', { waitA, ma, mb });
// three adults in 3v3: the bots fill after 30 s
const t3 = ['c1', 'c2', 'c3'].map((n) => client('threevthree', ticket(n, true)));
await sleep(1500);
const w3 = t3[0].last('q_wait');
check('3v3: three waiting, told when the bots fill', (w3 as { waiting?: number } | null)?.waiting === 3, w3);
const health = await (await fetch(NETD.replace(/^ws/, 'http') + '/healthz')).json();
check('healthz names quick1 and the waiting count', (health as { quick?: { features?: string[]; waiting?: number } }).quick?.features?.includes('quick1') === true && (health as { quick: { waiting: number } }).quick.waiting === 3, health);
if (process.env.FULL !== '0') {
  await sleep(31_000);
  const m3 = t3.map((c) => c.last('q_match') as Record<string, unknown> | null);
  check('3v3: after 30 s the three go into one game, three bots fill', m3.every((m) => m && m.room === m3[0]!.room && m.bots === 3), m3);
}
for (const c of [teen, guest, a, b, ...t3]) try { c.ws.close(); } catch { /* closed */ }
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 2));
process.exit(Object.values(out).every((v) => (v as { ok: boolean }).ok) ? 0 : 1);
