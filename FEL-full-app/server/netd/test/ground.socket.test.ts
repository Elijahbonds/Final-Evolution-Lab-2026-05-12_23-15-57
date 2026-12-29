// lane/world-change (world.changeShared): the party's one ground on the REAL server, through real sockets: off as it ships, and on with
// NETD_GROUND_ON=1. The rules are unit-tested in the app's suite (lib/adventure/change/shared/sharedGround.test.ts).
//   cd server/netd && npm test      (NETD_EXTRA_IMPORT: as in together.socket.test.ts)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { signTicket } from '../src/ticket.ts';

const SECRET = 'netd-ground-secret';
type Frame = Record<string, unknown>;
async function withServer(on: boolean, fn: (port: number) => Promise<void>): Promise<void> {
  const port = 20000 + Math.floor(Math.random() * 1000), env = { ...process.env, PORT: String(port), PARTY_TICKET_SECRET: SECRET, NETD_GROUND_ON: on ? '1' : '' };
  const extra = process.env.NETD_EXTRA_IMPORT ? ['--import', process.env.NETD_EXTRA_IMPORT] : [];
  const server = spawn(process.execPath, [...extra, '--import', 'tsx', 'src/index.ts'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise<void>((resolve, reject) => { const t = setTimeout(() => reject(new Error('netd did not start')), 15_000); server.stdout!.on('data', (d) => { if (String(d).includes('listening')) { clearTimeout(t); resolve(); } }); });
    await fn(port);
  } finally { server.kill(); }
}
async function member(port: number, name: string, to: Frame) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/party`), frames: Frame[] = []; let wake = () => {};
  ws.onmessage = (e) => { frames.push(JSON.parse(String(e.data)) as Frame); wake(); };
  await new Promise<void>((r) => { ws.onopen = () => r(); });
  const next = async (t: string, ms = 4000): Promise<Frame> => { const end = Date.now() + ms; for (;;) { const i = frames.findIndex((f) => f.t === t); if (i >= 0) return frames.splice(i, 1)[0]; if (Date.now() > end) throw new Error(`no ${t}`); await new Promise<void>((r) => { wake = r; setTimeout(r, 50); }); } };
  const send = (m: Frame) => ws.send(JSON.stringify(m));
  send({ t: 'p_hello', v: 1, ticket: signTicket({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult: true, exp: Date.now() + 60_000 }, SECRET), ...to });
  return { send, next, frames, welcome: await next('p_welcome'), close: () => ws.close() };
}
const crater = { n: 1, k: 'crater', x: 92, y: 0.5, z: 48, r: 2, len: 0, yaw: 0, h: 0.4, src: 'fire', age: 0, left: 180, ord: 1_700_000_000_000, note: 'x' };

test('as it ships: not named, and answered as an unknown message', async () => withServer(false, async (port) => {
  const a = await member(port, 'Ana', { create: true });
  assert.ok(!(a.welcome.features as string[]).includes('ground1'));
  a.send({ t: 'p_ground', at: 'coast', s: [crater] }); const e = await a.next('p_error');
  assert.equal(e.code, 'unknown_message'); assert.equal(e.got, 'p_ground'); a.close();
}));

test('started for it: a change reaches the member in the same place, cleaned and stamped, and no one else', async () => withServer(true, async (port) => {
  const a = await member(port, 'Ana', { create: true }); assert.ok((a.welcome.features as string[]).includes('ground1'));
  const code = String(a.welcome.code), b = await member(port, 'Bo', { code }), c = await member(port, 'Cy', { code });
  b.send({ t: 'p_ground', at: 'coast', hi: true }); c.send({ t: 'p_ground', at: 'city', hi: true }); await new Promise((r) => setTimeout(r, 200));
  a.send({ t: 'p_ground', at: 'coast', s: [crater, { ...crater, k: 'lava' }] });
  const got = await b.next('p_ground'), { note: _n, ...clean } = crater; void _n;
  assert.equal(got.from, a.welcome.you); assert.deepEqual(got.s, [clean]);
  await new Promise((r) => setTimeout(r, 200)); assert.ok(!c.frames.some((f) => f.t === 'p_ground')); assert.ok(!a.frames.some((f) => f.t === 'p_ground' && f.s));
  for (const q of [a, b, c]) q.close();
}));
