// lane/city-c10 (phase 10, Together): the city presence, Watch and the made-game room on the REAL server, through real sockets.
// The rules are unit-tested in the app's suite (tests/city-presence/netd-together.test.ts); this proves them through the shell.
//
//   cd server/netd && npm test
// The clients are Node's own WebSocket (Node 22). NETD_EXTRA_IMPORT adds one `--import` to the server's node (a probe rig on a machine
// without `ws` maps it to a stand-in; never needed where `npm ci` ran).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { signTicket } from '../src/ticket.ts';

const PORT = 19000 + Math.floor(Math.random() * 1000);
const SECRET = 'netd-together-secret';
let server: ChildProcess;

before(async () => {
  const extra = process.env.NETD_EXTRA_IMPORT ? ['--import', process.env.NETD_EXTRA_IMPORT] : [];
  server = spawn(process.execPath, [...extra, '--import', 'tsx', 'src/index.ts'], {
    env: { ...process.env, PORT: String(PORT), PARTY_TICKET_SECRET: SECRET }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('netd did not start')), 15_000);
    server.stdout!.on('data', (d) => { if (String(d).includes('listening')) { clearTimeout(t); resolve(); } });
  });
});
after(() => { server.kill(); });

type Frame = Record<string, unknown>;
function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/party`);
  const frames: Frame[] = [];
  const waiters: { t: string; resolve: (m: Frame) => void }[] = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(String(ev.data)) as Frame;
    const w = waiters.findIndex((x) => x.t === m.t);
    if (w >= 0) waiters.splice(w, 1)[0].resolve(m); else frames.push(m);
  };
  const opened = new Promise<void>((r) => { ws.onopen = () => r(); });
  const next = (t: string, ms = 5000) => {
    const i = frames.findIndex((f) => f.t === t);
    if (i >= 0) return Promise.resolve(frames.splice(i, 1)[0]);
    return new Promise<Frame>((resolve, reject) => { waiters.push({ t, resolve }); setTimeout(() => reject(new Error(`no ${t}`)), ms); });
  };
  return { ws, opened, next, frames, send: (m: unknown) => ws.send(JSON.stringify(m)) };
}
const ticket = (name: string, adult: boolean) => signTicket({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult, exp: Date.now() + 60_000 }, SECRET);
const settle = (ms = 250) => new Promise((r) => setTimeout(r, ms));

async function member(code: string | null, name: string, adult: boolean) {
  const c = client();
  await c.opened;
  c.send({ t: 'p_hello', v: 1, ...(code ? { code } : { create: true }), ticket: ticket(name, adult) });
  const w = await c.next('p_welcome');
  return { ...c, you: String(w.you), code: String(w.code), features: w.features as string[] };
}

test('healthz and the welcome name city1 and made1 (after the party features)', async () => {
  const j = await (await fetch(`http://127.0.0.1:${PORT}/healthz`)).json() as { features: string[] };
  assert.deepEqual(j.features, ['party1', 'party2', 'bracket1', 'city1', 'made1', 'br1']);
});

test('presence: party only, stamped, clamped; a teen\'s look never relayed; a page that never says p_city gets none', async () => {
  const ana = await member(null, 'ANA', true);
  assert.ok(ana.features.includes('city1'));
  const bo = await member(ana.code, 'BO', true);
  const old = await member(ana.code, 'OLD', true);          // an old page: never sends p_city
  const other = await member(null, 'ZED', true);           // another party
  await settle();
  bo.send({ t: 'p_city', on: true, x: 1, z: 1, yaw: 0, act: 'idle' });
  other.send({ t: 'p_city', on: true, x: 1, z: 1, yaw: 0, act: 'idle' });
  await settle();
  ana.send({ t: 'p_city', on: true, x: 99999, z: 3.33333, yaw: 1, act: 'run', look: { top: '#112233' }, from: 'mFORGED' });
  const m = await bo.next('p_city');
  assert.deepEqual(m, { t: 'p_city', from: ana.you, x: 1290, z: 3.35, yaw: 1, act: 'run', look: { top: '#112233' } });
  await settle();
  assert.ok(!old.frames.some((f) => f.t === 'p_city'));
  assert.ok(!other.frames.some((f) => f.t === 'p_city'));
  // a teen joins (the host lets them in: a teen in the party makes it invite-only from then on, here they knock as a newcomer)
  const tee = client(); await tee.opened;
  tee.send({ t: 'p_hello', v: 1, code: ana.code, ticket: ticket('TEE', false) });
  const tw = await tee.next('p_welcome');
  await tee.next('p_wait');
  ana.send({ t: 'p_admit', peer: tw.you });
  await tee.next('p_state');
  tee.send({ t: 'p_city', on: true, x: 2, z: 2, yaw: 0, act: 'walk', look: { top: '#ff0000' } });
  const tm = await bo.next('p_city');
  assert.equal(tm.from, tw.you);
  assert.equal('look' in tm, false);
  ana.send({ t: 'p_city', on: false });
  assert.deepEqual(await bo.next('p_city_gone'), { t: 'p_city_gone', from: ana.you });
  for (const c of [ana, bo, old, other, tee]) c.ws.close();
});

test('Watch: none, then the party game\'s room on a w… seat', async () => {
  const ana = await member(null, 'ANA', true);
  const bo = await member(ana.code, 'BO', true);
  const cy = await member(ana.code, 'CY', true);
  await settle();
  cy.send({ t: 'p_watch' });
  assert.deepEqual(await cy.next('p_watch'), { t: 'p_watch', none: true });
  ana.send({ t: 'p_start', mode: 'onevone' });
  const st = await cy.next('p_start');
  await settle(5300);
  cy.send({ t: 'p_watch' });
  const w = await cy.next('p_watch');
  assert.equal(w.room, st.room);
  assert.equal(w.path, '/play/onevone');
  assert.match(String(w.peer), /^w/);
  for (const c of [ana, bo, cy]) c.ws.close();
});

test('the made-game room: def + version, seats in order, busy for another game', async () => {
  const ana = await member(null, 'ANA', true);
  const bo = await member(ana.code, 'BO', true);
  await settle();
  ana.send({ t: 'p_made', def: 'mode_k1', ver: 1 });
  const a = (await bo.next('p_made')).made as { room: string; players: Array<{ peer: string; seat: string }> };
  assert.match(a.room, /^mg-/);
  await ana.next('p_made');   // her own room's frame (every live member hears it)
  bo.send({ t: 'p_made', def: 'mode_k1', ver: 1 });
  const b = (await ana.next('p_made')).made as { players: Array<{ peer: string; seat: string }> };
  assert.deepEqual(b.players.map((p) => p.peer), [ana.you, bo.you]);
  assert.equal(b.players[1].seat, 'net1');
  bo.send({ t: 'p_made', def: 'mode_k2', ver: 1 });
  assert.equal((await bo.next('p_error')).code, 'made_busy');
  for (const c of [ana, bo]) c.ws.close();
});
