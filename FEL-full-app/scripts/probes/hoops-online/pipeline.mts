// lane/hoops-online: the ONLINE INPUT-TO-SCREEN PIPELINE, measured headless (no rendering: the shared machine draws a 3D frame every few
// seconds under load, so in-browser milliseconds would be frame time). The app's own netcode (NetdTransport, NetSession, its input
// queue, WorldBuffer and the adaptive draw delay, the local lead) against a LOCAL netd, two peers in one process so both read one clock:
//   a host page runs a body the guest drives (60 fps, 30 Hz worlds, exactly as lib/net/play.ts publishes them);
//   the guest presses right, then lets go; we time when the guest's DRAWN body (the world it was given, through the buffer and the
//   draw delay) has moved 5 cm — and, with the local lead on, when the drawn body plus the lead has.
// Also: the round trip and its spread (the transport's ping), the draw delay, and how far the drawn body trails the host's real one.
//   NETD_URL=ws://127.0.0.1:3950 npx tsx scripts/probes/hoops-online/pipeline.mts [out.json]
// EXTRA_MS=<n>: hold every world the guest receives and every input it sends n ms (a one-way WAN leg) — the netd hop is localhost.
import fs from 'node:fs';
import * as sessionNs from '../../../lib/net/NetSession';
import * as transportNs from '../../../lib/net/NetdTransport';
import * as bufNs from '../../../lib/net/worldBuffer';
import * as leadNs from '../../../lib/net/localLead';
import type { NetSession as NetSessionT } from '../../../lib/net/NetSession';
import type { Intent, WorldMsg, PlayMsg } from '../../../lib/net/protocol';

const pick = <T,>(ns: unknown, k: string): T => ((ns as Record<string, unknown>)[k] ?? ((ns as { default?: Record<string, unknown> }).default ?? {})[k]) as T;
const NetSession = pick<typeof sessionNs.NetSession>(sessionNs, 'NetSession');
const NetdTransport = pick<typeof transportNs.NetdTransport>(transportNs, 'NetdTransport');
const WorldBuffer = pick<typeof bufNs.WorldBuffer>(bufNs, 'WorldBuffer');
const adaptiveDelayMs = pick<typeof bufNs.adaptiveDelayMs>(bufNs, 'adaptiveDelayMs');
const LocalLead = pick<typeof leadNs.LocalLead>(leadNs, 'LocalLead');
const URL_ = process.env.NETD_URL ?? 'ws://127.0.0.1:3950';
const EXTRA = Number(process.env.EXTRA_MS ?? 0);
const TICK = 1000 / 30, SPEED = 4.6, N = Number(process.env.N ?? 20);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const intent = (o: Partial<Intent> = {}): Intent => ({ moveX: 0, moveY: 0, sprint: false, action: false, actionHeld: 0, pass: false, steal: false, ...o });

function peer(room: string, id: string, delayIn = 0) {
  let session: NetSessionT;
  let rtt: () => number | null = () => null;
  const t = new NetdTransport({ url: URL_, roomId: room, peerId: id, mode: 'threevthree', onStatus: (s) => { if (s.kind === 'open') session?.setAuthority(s.isAuthority); } });
  rtt = () => t.rttMs;
  session = new NetSession({ transport: t, selfId: id, isAuthority: false });
  if (delayIn) { const send = t.send.bind(t); t.send = (m) => { setTimeout(() => send(m), delayIn); }; }
  return { id, session, transport: t, rtt };
}

const room = `pipe-${Date.now().toString(36)}`;
const host = peer(room, 'hPIPE');
await sleep(300);
const guest = peer(room, 'net1', EXTRA);
const buf = new WorldBuffer();
guest.session.onPlay = (m: PlayMsg, at: number) => { if (m.t !== 'world') return; if (EXTRA) setTimeout(() => buf.push(m as WorldMsg, Date.now()), EXTRA); else buf.push(m as WorldMsg, at); };
await sleep(1500);

let hostX = 0, lastTick = -1, guestIntent = intent();
const lead = new LocalLead();
const drawnX = (now: number, withLead: boolean, dt: number): number | null => {
  if (!buf.size) return null;
  const delay = adaptiveDelayMs(buf.jitterMs);
  const s = buf.sample(buf.renderTick(now, delay));
  if (!s) return null;
  const A = s.a.bodies[0].p[0], B = (s.b.bodies[0] ?? s.a.bodies[0]).p[0];
  const x = (A + (B - A) * s.k) / 1000;
  if (!withLead) return x;
  const lagSec = ((guest.rtt() ?? 0) + TICK + delay) / 1000;
  return x + lead.step(guestIntent, { x: 0, z: -1 }, { x: 1, z: 0 }, lagSec, dt, 0.9).x;
};

/** One 60 fps frame of both pages. */
async function frame(withLead: boolean, dt = 1 / 60): Promise<number | null> {
  guest.session.sendLocalIntent(guestIntent);
  const i = host.session.intentFor('net1');
  if (i) hostX += i.moveX * SPEED * dt;
  const now = Date.now();
  const tick = Math.floor(now / TICK);
  if (tick !== lastTick) {
    lastTick = tick;
    host.session.sendPlay({ t: 'world', from: 'hPIPE', tick, sent: now, bodies: [{ p: [Math.round(hostX * 1000), 0, 0] }], loose: [], seats: { hPIPE: 0 }, teams: [0], epoch: 0 } as WorldMsg);
  }
  const x = drawnX(now, withLead, dt);
  await sleep(1000 / 60);
  return x;
}

async function trial(withLead: boolean) {
  const lat: number[] = [], trailMax: number[] = [], overshoot: number[] = [];
  for (let n = 0; n < N; n++) {
    guestIntent = intent();
    for (let k = 0; k < 40; k++) await frame(withLead);   // settle
    const x0 = (await frame(withLead)) ?? 0;
    guestIntent = intent({ moveX: 1 });
    const t0 = Date.now(); let seen = -1; let worst = 0;
    for (let k = 0; k < 60; k++) {
      const x = await frame(withLead);
      if (x !== null && seen < 0 && x - x0 > 0.05) seen = Date.now() - t0;
      if (x !== null && k > 30) worst = Math.max(worst, Math.abs(hostX - x));
    }
    guestIntent = intent();
    let over = 0;
    for (let k = 0; k < 40; k++) { const x = await frame(withLead); if (x !== null) over = Math.max(over, x - hostX); }
    lat.push(seen); trailMax.push(+worst.toFixed(3)); overshoot.push(+over.toFixed(3));
  }
  const s = [...lat].filter((x) => x >= 0).sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))];
  const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  return { samplesMs: lat, medianMs: q(0.5), p90Ms: q(0.9), spreadMs: q(0.9) - q(0.1), trailWhileRunningM: med(trailMax), overshootOnLetGoM: med(overshoot) };
}

const off = await trial(false);
const on = await trial(true);
const result = {
  netd: URL_, extraOneWayMs: EXTRA, rttMs: guest.rtt(), pingSpreadMs: guest.transport.jitterMs, worldJitterMs: +buf.jitterMs.toFixed(1),
  drawDelayMs: adaptiveDelayMs(buf.jitterMs), noLead: off, withLead: on,
};
console.log(JSON.stringify(result, null, 1));
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(result, null, 2));
host.session.dispose(); guest.session.dispose();
process.exit(0);
