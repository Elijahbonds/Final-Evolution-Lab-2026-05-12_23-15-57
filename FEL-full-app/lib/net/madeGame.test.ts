// lane/made-mp (§4e Stage B): a made game online, host-authoritative, over an in-memory relay that behaves like netd's match room
// (every frame to everyone else, stamped with the sender). The real-socket proof is the two-tab loopback (scripts/probes/made-mp/).
import { describe, expect, it } from 'vitest';
import type { NetMsg, Transport } from './protocol';
import { isNetMsg } from './protocol';
import { MADE_NET, MadeNetGame, seatOfPeer } from './madeGame';
import { newModeDef, sanitizeModeDef, SYNC_KEYS, type StudioModeDef } from '@/lib/nexus-studio/modeDef';
import { MADE_ENVELOPE, SYNC_WIRE } from '@/lib/nexus-studio/madeSync';

class Relay {
  peers = new Map<string, (m: NetMsg) => void>();
  wire: Array<{ from: string; msg: Record<string, unknown> }> = [];
  transport(self: string): Transport {
    let closed = false;
    return {
      send: (msg) => {
        if (closed) return;
        const stamped = { ...msg, from: self } as Record<string, unknown>;
        this.wire.push({ from: self, msg: stamped });
        const copy = JSON.parse(JSON.stringify(stamped));
        if (!isNetMsg(copy)) return;
        for (const [p, h] of this.peers) if (p !== self) h(copy);
      },
      onMessage: (h) => { this.peers.set(self, h); },
      close: () => { closed = true; this.peers.delete(self); },
    };
  }
}

const game = (): StudioModeDef => sanitizeModeDef({
  ...newModeDef('Party Pops', undefined, 'mode_party1'),
  params: { round: { shots: 4 }, combo: { every: 3, bonus: 10 }, winLine: 0, distance: 11, board: { halfW: 3.66, height: 2.44 } },
  targets: [{ id: 'a', kind: 'still', at: [-2, 1.2], size: 0.6, points: 10 }, { id: 'b', kind: 'still', at: [2, 1.2], size: 0.6, points: 10 }, { id: 'c', kind: 'still', at: [0, 1.8], size: 0.6, points: 20 }],
  players: { min: 2, max: 3 }, sync: ['players', 'objects', 'score', 'timer'], spectators: 1,
})!;

function rig(defForClients: StudioModeDef | null, gameDef = game()) {
  let t = 1000;
  const now = () => t;
  const relay = new Relay();
  const mk = (peer: string, def: StudioModeDef | null) => new MadeNetGame({ transport: relay.transport(peer), self: peer, defId: gameDef.id, ver: 1, def, seed: 4, now });
  const host = mk('hA1', gameDef);
  const pages: MadeNetGame[] = [host];
  const add = (peer: string) => { const g = mk(peer, defForClients); pages.push(g); return g; };
  const run = (ms: number, each?: () => void) => { for (let k = 0; k < ms / 16; k++) { t += 16; each?.(); for (const p of pages) p.step(0.016); } };
  const drop = (g: MadeNetGame) => { pages.splice(pages.indexOf(g), 1); };
  return { host, add, run, relay, drop, def: gameDef };
}

describe('seats from netd\'s made room', () => {
  it('h… is the host (seat 0), net1…net5 the seats, w… and anything else watch', () => {
    expect(seatOfPeer('hX9')).toBe(0);
    expect(seatOfPeer('net1')).toBe(1);
    expect(seatOfPeer('net5')).toBe(5);
    expect(seatOfPeer('net6')).toBeNull();
    expect(seatOfPeer('wAb')).toBeNull();
    expect(seatOfPeer('foe')).toBeNull();
  });
});

describe('a made game online: the host runs it, the others send Intent and draw', () => {
  it('an invited friend with no copy gets the game from the host, checked against the room\'s id; then plays it to the end', () => {
    const r = rig(null);
    const b = r.add('net1');
    r.run(400);
    expect(b.status().ready).toBe(true);
    expect(b.game()!.id).toBe(r.def.id);
    expect(r.host.status().present).toBe(2);
    expect(r.host.start()).toBe(true);
    // B aims at target b and shoots; the host aims at a
    r.run(300);
    b.aim(2, 1.2); r.host.aim(-2, 1.2);
    let presses = 0;
    r.run(30_000, () => { if (presses++ % 50 === 0) { b.press(); r.host.press(); } });
    const hv = r.host.view()!, bv = b.view()!;
    expect(hv.end).not.toBeNull();
    expect(bv.end).toBe(hv.end);
    expect(bv.score!.seats.map((s) => s.score)).toEqual(hv.score!.seats.map((s) => s.score));
    expect(bv.score!.seats[1].hits + bv.score!.seats[1].misses).toBe(4);   // B's four shots all reached the host
    expect(b.status().seat).toBe(1);
  });

  it('the host sends ONLY the def\'s sync list beside the envelope; a client sends only Intent', () => {
    const def = sanitizeModeDef({ ...game(), sync: ['score'] })!;
    const r = rig(def, def);
    r.add('net1');
    r.run(300); r.host.start(); r.run(2000);
    const frames = r.relay.wire.filter((w) => w.msg.t === 'made');
    expect(frames.length).toBeGreaterThan(20);
    for (const f of frames) for (const k of Object.keys(f.msg)) expect([...MADE_ENVELOPE, SYNC_WIRE.score]).toContain(k);
    const fromClient = r.relay.wire.filter((w) => w.from === 'net1').map((w) => w.msg.t);
    expect(new Set(fromClient)).toEqual(new Set(['hello', 'input']));
    const inputs = r.relay.wire.filter((w) => w.from === 'net1' && w.msg.t === 'input').map((w) => Object.keys(w.msg.intent as object).sort());
    expect(inputs[0]).toEqual(['action', 'actionHeld', 'moveX', 'moveY', 'pass', 'sprint', 'steal']);
    expect(SYNC_KEYS).toContain('score');
  });

  it('a watcher draws and sends no input; past the spectator cap a watcher is told and sent nothing more', () => {
    const r = rig(game());
    r.add('net1');
    const w1 = r.add('wOne');
    r.run(200);
    const w2 = r.add('wTwo');
    r.run(600); r.host.start(); r.run(1500);
    w1.aim(1, 1); w1.press(); r.run(500);
    expect(r.relay.wire.some((x) => x.from === 'wOne' && x.msg.t === 'input')).toBe(false);
    expect(w1.status()).toMatchObject({ role: 'watcher', seat: null, problem: null });
    expect(w1.view()!.players).toHaveLength(3);
    expect(w2.status().problem).toBe('watch_full');   // spectators: 1
  });

  it('late join: a seat arriving after the start watches unless the def allows it', () => {
    const r = rig(game());
    r.add('net1');
    r.run(300); r.host.start(); r.run(300);
    const late = r.add('net2');
    r.run(800);
    expect(late.status().seat).toBeNull();
    const d = sanitizeModeDef({ ...game(), lateJoin: true })!;
    const q = rig(d, d);
    q.add('net1');
    q.run(300); q.host.start(); q.run(300);
    const late2 = q.add('net2');
    q.run(800);
    expect(late2.status().seat).toBe(2);
  });

  it('a forged frame from a non-host, a frame for another game, and a def that is not the room\'s are all ignored', () => {
    const r = rig(null);
    const b = r.add('net1');
    const evil = r.relay.transport('net2');
    evil.send({ t: 'mdef', from: 'net2', sent: 0, to: 'net1', def: newModeDef('Other', undefined, 'mode_other'), ver: 1 });
    evil.send({ t: 'made', from: 'net2', sent: 0, tick: 0, def: r.def.id, ver: 1, seats: { net1: 0 }, s: { v: [[999, 0, 0, 0]] } });
    expect(b.status().ready).toBe(false);
    expect(b.view()).toBeNull();
    const c = new MadeNetGame({ transport: r.relay.transport('net3'), self: 'net3', defId: 'mode_wrong', ver: 1, def: null, seed: 1, now: () => 0 });
    r.run(400);
    expect(c.status().ready).toBe(false);
    expect(b.status().ready).toBe(true);
  });

  it('the host leaving ends it for everyone, said plainly', () => {
    const r = rig(game());
    const b = r.add('net1');
    r.run(300); r.host.start(); r.run(500);
    expect(b.status().problem).toBeNull();
    r.host.close();
    r.drop(r.host);   // the host's page is gone: only B steps now
    r.run(MADE_NET.hostGoneMs + 500);
    expect(b.status().problem).toBe('host_left');
  });
});
