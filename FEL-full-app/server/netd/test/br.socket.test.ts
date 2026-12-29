// fel-netd: the battle royale's frames (br1, lane/br-online), on the real server through real sockets. What an older page sees must not change.
//
//   cd server/netd && npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { WebSocket } from 'ws';

const PORT = 21000 + Math.floor(Math.random() * 1000);
let server: ChildProcess;

before(async () => {
  server = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
    env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('netd did not start')), 15_000);
    server.stdout!.on('data', (d) => { if (String(d).includes('listening')) { clearTimeout(t); resolve(); } });
  });
});
after(() => { server.kill(); });

/** Open a socket and collect frames; `next(t)` waits for the next frame of that type. */
function client(path: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}${path}`);
  const frames: Record<string, unknown>[] = [];
  const waiters: { t: string; resolve: (m: Record<string, unknown>) => void }[] = [];
  ws.on('message', (raw) => {
    const m = JSON.parse(String(raw));
    const w = waiters.findIndex((x) => x.t === m.t);
    if (w >= 0) waiters.splice(w, 1)[0].resolve(m); else frames.push(m);
  });
  const opened = new Promise<void>((r) => ws.on('open', () => r()));
  const next = (t: string) => {
    const i = frames.findIndex((f) => f.t === t);
    if (i >= 0) return Promise.resolve(frames.splice(i, 1)[0]);
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      waiters.push({ t, resolve });
      setTimeout(() => reject(new Error(`no ${t}`)), 5000);
    });
  };
  return { ws, opened, next, send: (m: unknown) => ws.send(JSON.stringify(m)), frames };
}

const join3 = async (room: string) => {
  const list = [];
  for (const id of ['habc', 'net1', 'net2']) { const c = client(`/?room=${room}&peer=${id}&mode=adventure_br`); await c.opened; list.push({ c, w: await c.next('welcome') }); }
  return list;
};
const quiet = () => new Promise((r) => setTimeout(r, 200));

test('the match room says it speaks br1', async () => {
  const [a, b, d] = await join3('br-a');
  assert.ok((a.w.features as string[]).includes('br1'));
  for (const x of [a, b, d]) x.c.ws.close();
});

test('a frame for everyone reaches the others, stamped with the sender, with no ack map; the sender does not hear itself', async () => {
  const [a, b, d] = await join3('br-b');
  a.c.send({ t: 'br', k: 'f', from: 'net2', d: 'AAAA' });
  for (const x of [b, d]) {
    const m = await x.c.next('br');
    assert.equal(m.from, 'habc');
    assert.equal(m.d, 'AAAA');
    assert.equal(typeof m.serverTime, 'number');
    assert.equal('ack' in m, false);
  }
  await quiet();
  assert.equal(a.c.frames.some((f) => f.t === 'br'), false);
  for (const x of [a, b, d]) x.c.ws.close();
});

test('a frame for one page reaches that page alone, and never another room', async () => {
  const [a, b, d] = await join3('br-c');
  const other = await join3('br-d');
  d.c.send({ t: 'br', k: 'i', to: 'habc', d: 'BBBB' });
  assert.equal((await a.c.next('br')).from, 'net2');
  await quiet();
  for (const x of [b, ...other]) assert.equal(x.c.frames.some((f) => f.t === 'br'), false);
  for (const x of [a, b, d, ...other]) x.c.ws.close();
});

test('every other frame is relayed as it was, ack map and all', async () => {
  const [a, b, d] = await join3('br-e');
  a.c.send({ t: 'input', tick: 3, x: 1 });
  const m = await b.c.next('input');
  assert.equal(m.from, 'habc');
  assert.ok(m.ack);
  for (const x of [a, b, d]) x.c.ws.close();
});
