// netd-redeploy (2026-12-26): what "input sent to the host only" saves, measured the way net-bytes.test.ts measures the world: the REAL
// encoder for the bodies (lib/net/mirror.ts sampleBody), the real input frame (protocol.ts packIntent), and netd's own relay
// (server/netd/src/relay.ts planRelay: the stamp, the ack map, who it goes to). Synthetic poses; nothing is sent anywhere.
// Counted: the world (30 a second, a pose on 15 of them), every drawing page's input (30 a second each) and the pongs. Not counted:
// HUD frames (a few a second, the same before and after) and the socket's own two-to-four bytes a frame.
import { describe, it, expect } from 'vitest';
import { Quaternion, Vector3 } from '@babylonjs/core';
import type { TransformNode } from '@babylonjs/core';
import { sampleBody } from '../../lib/net/mirror';
import { TICK_HZ, packIntent, type InputMsg, type WorldMsg } from '../../lib/net/protocol';
import { NET_POSE_HZ } from '../../lib/net/knobs';
import { SEAT_LAYOUTS } from '../../lib/net/seats';
import { PING_EVERY_MS } from '../../lib/net/NetdTransport';
import { planRelay } from '../../server/netd/src/relay';

const mk = (seed: number) => { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let r = Math.imul(s ^ (s >>> 15), 1 | s); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
const BONES = 22;
const NOW = 1_766_000_000_000;

function traffic(mode: 'threevthree' | 'fivevfive', halfLen: number, addressed: boolean) {
  const L = SEAT_LAYOUTS[mode], n = L.keys.length;
  const peers = ['hAbCdEfGh', ...Object.keys(L.seats)];
  const ack = () => Object.fromEntries(peers.map((p) => [p, 123450]));
  const world = (withPose: boolean): number => {
    const rng = mk(7 + (withPose ? 1 : 0));
    const node = () => ({ position: new Vector3((rng() - 0.5) * 0.4, 0.9 + rng() * 0.2, (rng() - 0.5) * 0.4), rotationQuaternion: Quaternion.FromEulerAngles(rng() * 3 - 1.5, rng() * 3 - 1.5, rng() * 3 - 1.5), rotation: Vector3.Zero() }) as unknown as TransformNode;
    const bodies = Array.from({ length: n }, () => sampleBody({ position: new Vector3((rng() - 0.5) * 15, 0, (rng() - 0.5) * 2 * halfLen), rotation: new Vector3(0, rng() * 6.28 - 3.14, 0), rotationQuaternion: null } as unknown as TransformNode, Array.from({ length: BONES }, node), withPose));
    const seats: Record<string, number> = {}; peers.forEach((p, i) => { seats[p] = i; });
    const msg: WorldMsg = { t: 'world', from: peers[0], tick: 123456, sent: 4_123_456.7, bodies, loose: [[1234, 2345, -11234]], seats, teams: [...L.teams], epoch: 3 };
    return planRelay(msg as unknown as Record<string, unknown>, peers[0], NOW, ack).payload.length;
  };
  const input = (from: string): { bytes: number; to: number } => {
    const msg: InputMsg = { t: 'input', from, tick: 123456, intent: packIntent({ moveX: 0.7071, moveY: -0.7071, sprint: true, action: false, actionHeld: 0.4321, pass: false, steal: false }), sent: 4_123_456.7, ...(addressed ? { to: peers[0] } : {}) };
    const plan = planRelay(msg as unknown as Record<string, unknown>, from, NOW, ack);
    return { bytes: plan.payload.length, to: plan.to === null ? n - 1 : 1 };
  };
  const posed = world(true), bare = world(false);
  const worldMsgs = TICK_HZ * (n - 1), worldBytes = (NET_POSE_HZ * posed + (TICK_HZ - NET_POSE_HZ) * bare) * (n - 1);
  let inMsgs = 0, inBytes = 0, oneInput = 0;
  for (const p of peers.slice(1)) { const i = input(p); oneInput = i.bytes; inMsgs += TICK_HZ * i.to; inBytes += TICK_HZ * i.to * i.bytes; }
  const pong = JSON.stringify({ t: 'pong', sent: NOW, serverTime: NOW }).length, pongs = n * (1000 / PING_EVERY_MS);
  return {
    humans: n, inputFrameBytes: oneInput,
    inputMsgsPerSec: inMsgs, inputKbPerSec: +(inBytes / 1024).toFixed(1),
    worldMsgsPerSec: worldMsgs, worldKbPerSec: +(worldBytes / 1024).toFixed(1),
    msgsPerSecOutOfNetd: inMsgs + worldMsgs + pongs, kbPerSecOutOfNetd: +((inBytes + worldBytes + pongs * pong) / 1024).toFixed(1),
  };
}

describe('messages and bytes out of netd, before and after input goes to the host only', () => {
  const rows = { six: { before: traffic('threevthree', 7.5, false), after: traffic('threevthree', 7.5, true) }, ten: { before: traffic('fivevfive', 14, false), after: traffic('fivevfive', 14, true) } };
  it('prints the table', () => {
    for (const [k, r] of Object.entries(rows)) { console.info('[NETD-TRAFFIC]', k, 'before', JSON.stringify(r.before)); console.info('[NETD-TRAFFIC]', k, 'after ', JSON.stringify(r.after)); }
    expect(TICK_HZ).toBe(30);
  });
  it('before: every drawing page\'s input went to every other page — (n−1)² × 30 frames a second', () => {
    expect(rows.six.before.inputMsgsPerSec).toBe(5 * 5 * 30); expect(rows.ten.before.inputMsgsPerSec).toBe(9 * 9 * 30);
  });
  it('after: it goes to the one page that reads it — (n−1) × 30 — and the frame is smaller without the ack map', () => {
    expect(rows.six.after.inputMsgsPerSec).toBe(5 * 30); expect(rows.ten.after.inputMsgsPerSec).toBe(9 * 30);
    expect(rows.six.after.inputFrameBytes).toBeLessThan(rows.six.before.inputFrameBytes);
    expect(rows.ten.after.inputFrameBytes).toBeLessThan(rows.ten.before.inputFrameBytes);
  });
  it('the world is untouched: the same frames to the same pages', () => {
    expect(rows.six.after.worldMsgsPerSec).toBe(rows.six.before.worldMsgsPerSec); expect(rows.six.after.worldKbPerSec).toBe(rows.six.before.worldKbPerSec);
    expect(rows.ten.after.worldKbPerSec).toBe(rows.ten.before.worldKbPerSec);
  });
  it('all together: two thirds fewer frames out of netd for six and four fifths fewer for ten; over a third and nearly half fewer bytes', () => {
    const cut = (r: typeof rows.six) => 1 - r.after.msgsPerSecOutOfNetd / r.before.msgsPerSecOutOfNetd;
    expect(cut(rows.six)).toBeGreaterThan(0.6); expect(cut(rows.ten)).toBeGreaterThan(0.75);
    const bytes = (r: typeof rows.six) => 1 - r.after.kbPerSecOutOfNetd / r.before.kbPerSecOutOfNetd;
    expect(bytes(rows.six)).toBeGreaterThan(0.3); expect(bytes(rows.ten)).toBeGreaterThan(0.4);
    expect(rows.six.after.kbPerSecOutOfNetd).toBeLessThan(rows.six.before.kbPerSecOutOfNetd);
    expect(rows.ten.after.kbPerSecOutOfNetd).toBeLessThan(rows.ten.before.kbPerSecOutOfNetd);
  });
});
