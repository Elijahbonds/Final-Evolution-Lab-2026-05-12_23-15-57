// five-on-five slice 1: what ten bodies cost on the wire, from the REAL encoder (lib/net/mirror.ts sampleBody, the WorldMsg lib/net/play.ts
// publishes, netd's relay stamp from server/netd/src/index.ts). An estimate with synthetic poses; printed, and bounded so a change to
// the encoding shows up here. Nothing is sent anywhere.
import { describe, it, expect } from 'vitest';
import { Quaternion, Vector3 } from '@babylonjs/core';
import type { TransformNode } from '@babylonjs/core';
import { sampleBody } from '../../lib/net/mirror';
import { TICK_HZ, type WorldMsg } from '../../lib/net/protocol';
import { NET_POSE_HZ } from '../../lib/net/knobs';
import { SEAT_LAYOUTS } from '../../lib/net/seats';

const mk = (seed: number) => { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let r = Math.imul(s ^ (s >>> 15), 1 | s); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
const BONES = 22;   // the FEL rig (docs/AGENT-OPERATING-RULES.md: the 22-bone spec)

/** One tick's frame for `mode` as netd relays it to each other peer: the world, plus netd's stamp (from, serverTime, the ack map). */
function frameBytes(mode: 'threevthree' | 'fivevfive', withPose: boolean, halfLen: number): number {
  const rng = mk(7 + (withPose ? 1 : 0));
  const L = SEAT_LAYOUTS[mode], n = L.keys.length;
  const node = () => ({ position: new Vector3((rng() - 0.5) * 0.4, 0.9 + rng() * 0.2, (rng() - 0.5) * 0.4), rotationQuaternion: Quaternion.FromEulerAngles(rng() * 3 - 1.5, rng() * 3 - 1.5, rng() * 3 - 1.5), rotation: Vector3.Zero() }) as unknown as TransformNode;
  const bodies = Array.from({ length: n }, () => {
    const root = { position: new Vector3((rng() - 0.5) * 15, 0, (rng() - 0.5) * 2 * halfLen), rotation: new Vector3(0, rng() * 6.28 - 3.14, 0), rotationQuaternion: null } as unknown as TransformNode;
    return sampleBody(root, Array.from({ length: BONES }, node), withPose);
  });
  const peers = ['hAbCdEfGh', ...Object.keys(L.seats)];
  const seats: Record<string, number> = {}; peers.forEach((p, i) => { seats[p] = i; });
  const msg: WorldMsg = { t: 'world', from: peers[0], tick: 123456, sent: 4_123_456.7, bodies, loose: [[1234, 2345, -11234]], seats, teams: [...L.teams], epoch: 3 };
  const ack: Record<string, number> = {}; for (const p of peers) ack[p] = 123450;
  return JSON.stringify({ ...msg, from: peers[0], serverTime: 1_766_000_000_000, ack }).length;
}

describe('bytes on the wire: ten posed bodies', () => {
  const row = (mode: 'threevthree' | 'fivevfive', halfLen: number) => {
    const posed = frameBytes(mode, true, halfLen), bare = frameBytes(mode, false, halfLen);
    const n = SEAT_LAYOUTS[mode].keys.length;
    const perSec = NET_POSE_HZ * posed + (TICK_HZ - NET_POSE_HZ) * bare;
    return { mode, bodies: n, posedTick: posed, bareTick: bare, perBodyPosed: Math.round(posed / n), kbPerSecToEachPage: +(perSec / 1024).toFixed(1), kbPerSecOutOfNetd: +((perSec * (n - 1)) / 1024).toFixed(1), mbPerTenMinutesOutOfNetd: +((perSec * (n - 1) * 600) / 1048576).toFixed(0) };
  };
  const six = row('threevthree', 7.5), ten = row('fivevfive', 14);
  it('prints the estimate', () => {
    console.info('[FIVE-BYTES]', JSON.stringify(six)); console.info('[FIVE-BYTES]', JSON.stringify(ten));
    expect(TICK_HZ).toBe(30); expect(NET_POSE_HZ).toBe(15);
  });
  it('a posed body is ~0.4–0.7 KB (mirror.ts says ~0.4 KB), so ten are well under a 16 KB frame', () => {
    expect(six.perBodyPosed).toBeGreaterThan(350); expect(six.perBodyPosed).toBeLessThan(750);
    expect(ten.perBodyPosed).toBeGreaterThan(350); expect(ten.perBodyPosed).toBeLessThan(750);
    expect(ten.posedTick).toBeLessThan(8_000); expect(ten.bareTick).toBeLessThan(1_200);
  });
  it('ten bodies to nine pages is about two and a half times the six-body game\'s traffic out of netd, not ten times', () => {
    const ratio = ten.kbPerSecOutOfNetd / six.kbPerSecOutOfNetd;
    expect(ratio).toBeGreaterThan(2); expect(ratio).toBeLessThan(3.6);
    expect(ten.kbPerSecToEachPage).toBeLessThan(120);
  });
});
