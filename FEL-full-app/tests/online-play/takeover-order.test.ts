// netd-redeploy (2026-12-26): who takes a shared 3v3 over when the page that runs it goes away, and which game wins when two pages
// run at once. Before `net.orderedTakeover`, every drawing page took over at the same moment (each restarted the game from a
// check-up and told its player it was theirs to run), and a page that had been taken over from won its stale game back when it
// returned, because only peer ids were compared and `h…` sorts before `net1`. Both cases fail with the knob at 0.
// An in-process relay that behaves as netd's does, and a fake ModeContext (no Babylon scene), as in play.test.ts.
import { describe, it, expect } from 'vitest';
import { NetSession } from '../../lib/net/NetSession';
import { NetPlay, GONE_MS, type PlayHooks } from '../../lib/net/play';
import { NET_TAKE_STEP_MS, NET_ORDERED_TAKEOVER, NET_INPUT_TO_RUNNER } from '../../lib/net/knobs';
import { seatRank } from '../../lib/net/seats';
import type { NetMsg, Transport, WorldMsg } from '../../lib/net/protocol';
import type { ModeContext } from '../../lib/babylon/core/ModeHarness';

function relay() {
  const peers = new Map<string, (m: NetMsg) => void>();
  const sent: NetMsg[] = [];
  const cut = new Set<string>();
  return {
    sent, cut,
    transport(id: string): Transport {
      return {
        // netd with `to1`: an addressed input reaches that page alone
        send: (m) => { if (cut.has(id)) return; sent.push(m); const to = m.t === 'input' ? (m as { to?: string }).to : undefined; for (const [p, h] of peers) if (p !== id && !cut.has(p) && (!to || to === p)) h({ ...m, from: id } as NetMsg); },
        onMessage: (h) => { peers.set(id, h); },
        close: () => { peers.delete(id); },
      };
    },
  };
}
function page(r: ReturnType<typeof relay>, id: string, mode: string, clock: { t: number }) {
  const session = new NetSession({ transport: r.transport(id), selfId: id, isAuthority: false, now: () => clock.t });
  const play = new NetPlay(session, mode, () => clock.t, 'room1');
  const hud: Record<string, unknown>[] = [], renders: (() => void)[] = [], took: string[] = [];
  const obs = { add: (f: () => void) => { renders.push(f); return f; }, remove: () => {} };
  const ctx = {
    scene: { onAfterRenderObservable: obs, onAfterAnimationsObservable: obs, onAfterPhysicsObservable: obs },
    setHud: (u: Record<string, unknown>) => { hud.push(u); }, end: () => {},
    heroRef: { current: null }, objectiveRef: { current: null }, camDirector: { update: () => {} },
  } as unknown as ModeContext;
  const hooks: PlayHooks = {
    cast: () => null,
    localIntent: () => ({ moveX: 1, moveY: 0, sprint: false, action: false, actionHeld: 0, pass: false, steal: false }),
    takeOver: (_s, why) => { took.push(why); }, scores: () => ({ mine: 0, theirs: 0 }),
  };
  play.bind(ctx, hooks);
  return { id, session, play, ctx, hooks, hud, took, frame: () => play.frame(ctx, 1 / 60, hooks) };
}
const world = (from: string, epoch: number, tick = 1): WorldMsg => ({ t: 'world', from, tick, sent: 0, bodies: [], loose: [], seats: {}, teams: [], epoch });

function room3v3(ids = ['h1', 'net1', 'net2', 'net3', 'net4', 'net5']) {
  const r = relay(); const clock = { t: 1_000_000 };
  const pages = ids.map((id) => page(r, id, 'threevthree', clock));
  for (const p of pages) p.session.notePeers(ids);
  pages.forEach((p, i) => p.play.opened(i === 0));
  // every drawing page has seen the host's world
  for (const p of pages.slice(1)) p.play.receive(world('h1', 0), clock.t);
  return { r, clock, pages, byId: (id: string) => pages.find((p) => p.id === id)! };
}
const running = (pages: ReturnType<typeof page>[]) => pages.filter((p) => p.play.role === 'run').map((p) => p.id);

describe('the switches ship on', () => {
  it('ordered take-over and input-to-the-runner are 1; the step is the battle royale\'s second', () => {
    expect(NET_ORDERED_TAKEOVER).toBe(1); expect(NET_INPUT_TO_RUNNER).toBe(1); expect(NET_TAKE_STEP_MS).toBe(1000);
  });
  it('seat order: the host, then the seats as the party hands them out; a watcher and a stranger have none', () => {
    expect(['h9x', 'net1', 'net2', 'net3', 'net4', 'net5'].map((p) => seatRank('threevthree', p))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(seatRank('onevone', 'hA')).toBe(0); expect(seatRank('onevone', 'foe')).toBe(1);
    expect(seatRank('fivevfive', 'net9')).toBe(9);
    expect(seatRank('threevthree', 'wbench')).toBeNull(); expect(seatRank('threevthree', 'p12345')).toBeNull(); expect(seatRank('nomode', 'h1')).toBeNull();
  });
});

describe('3v3: the page that runs the game leaves', () => {
  it('netd says the host left: ONE page takes over (the next seat), not all five', () => {
    const { pages, byId } = room3v3();
    for (const p of pages.slice(1)) { p.session.peerLeft('h1'); p.play.peerLeft('h1'); }
    expect(running(pages.slice(1))).toEqual(['net1']);
    expect(pages.slice(1).map((p) => p.took.length)).toEqual([1, 0, 0, 0, 0]);
    // only the page that took it over told its player so
    expect(pages.slice(1).filter((p) => p.hud.some((u) => String(u.banner ?? '').includes('YOURS TO RUN'))).map((p) => p.id)).toEqual(['net1']);
    expect(byId('net1').play.stats.takeOvers).toBe(1);
  });
  it('the others stand down as soon as the new runner\'s world arrives, however long they wait', () => {
    const { clock, pages, byId } = room3v3();
    for (const p of pages.slice(1)) { p.session.peerLeft('h1'); p.play.peerLeft('h1'); }
    clock.t += 40; for (const p of pages.slice(2)) p.play.receive(world('net1', 1, 2), clock.t);
    for (let i = 0; i < 20; i++) { clock.t += 500; for (const p of pages.slice(2)) { p.play.receive(world('net1', 1, 3 + i), clock.t); p.frame(); } }
    expect(running(pages.slice(1))).toEqual(['net1']);
    expect(byId('net2').play.runner).toBe('net1');
  });
  it('if the next seat cannot (its page is still loading, or it is gone too), the one after takes it a step later, and so on down', () => {
    const { r, clock, pages, byId } = room3v3();
    r.cut.add('net1');                                                  // net1 is in the room but its page does nothing
    for (const p of pages.slice(2)) { p.session.peerLeft('h1'); p.play.peerLeft('h1'); }
    expect(running(pages.slice(2))).toEqual([]);
    clock.t += NET_TAKE_STEP_MS - 20; for (const p of pages.slice(2)) p.frame();
    expect(running(pages.slice(2))).toEqual([]);
    clock.t += 40; for (const p of pages.slice(2)) p.frame();          // net2 is second in line: one step
    expect(running(pages.slice(2))).toEqual(['net2']);
    expect(byId('net3').took).toEqual([]);
  });
  it('a dead tab netd has not noticed: the pages do not all take over at GONE_MS', () => {
    const { clock, pages } = room3v3();
    clock.t += GONE_MS + 1; for (const p of pages.slice(1)) p.frame();
    expect(running(pages.slice(1))).toEqual(['net1']);
    expect(pages.slice(1).map((p) => p.took.length)).toEqual([1, 0, 0, 0, 0]);
  });
});

describe('two pages running at once: the newer hand-over wins, whatever the peer ids', () => {
  it('3v3: the host comes back after it was taken over from (a backgrounded phone): it draws the newer game', () => {
    const { clock, pages, byId } = room3v3(['h1', 'net1', 'net2']);
    const host = byId('h1'), n1 = byId('net1'), n2 = byId('net2');
    for (const p of [n1, n2]) { p.session.peerLeft('h1'); p.play.peerLeft('h1'); }
    expect(n1.play.role).toBe('run');
    // the host's page wakes up still running its old game and both hear each other
    n2.play.receive(world('net1', 1, 49), clock.t);
    n1.play.receive(world('h1', 0, 50), clock.t); n2.play.receive(world('h1', 0, 50), clock.t);
    host.play.receive(world('net1', 1, 51), clock.t);
    expect(running(pages)).toEqual(['net1']);                           // before: ['h1'] — the stale game came back
    expect(n2.play.runner).toBe('net1');
  });
  it('a world from an older hand-over still in flight does not move a drawing page\'s runner', () => {
    const { clock, byId } = room3v3(['h1', 'net1', 'net2']);
    const n2 = byId('net2');
    n2.play.receive(world('net1', 1, 9), clock.t);
    n2.play.receive(world('h1', 0, 10), clock.t);
    expect(n2.play.runner).toBe('net1');
  });
});

describe('input goes to the page that runs the game', () => {
  it('a drawing page addresses its input once a world has named the runner; before that it goes to everyone', () => {
    const r = relay(); const clock = { t: 5_000 };
    const host = page(r, 'h1', 'threevthree', clock), a = page(r, 'net1', 'threevthree', clock), b = page(r, 'net2', 'threevthree', clock);
    for (const p of [host, a, b]) p.session.notePeers(['h1', 'net1', 'net2']);
    host.play.opened(true); a.play.opened(false); b.play.opened(false);
    a.frame();
    expect(r.sent.filter((m) => m.t === 'input').map((m) => (m as { to?: string }).to)).toEqual([undefined]);
    a.play.receive(world('h1', 0), clock.t);
    clock.t += 40; a.frame();
    const last = r.sent.filter((m) => m.t === 'input').pop() as { to?: string; from: string };
    expect(last).toMatchObject({ from: 'net1', to: 'h1' });
    expect(host.session.intentFor('net1')?.moveX).toBe(1);             // the running page reads it
  });
  it('1v1 does not address its input (the running page changes with the ball)', () => {
    const r = relay(); const clock = { t: 5_000 };
    const host = page(r, 'h1', 'onevone', clock), g = page(r, 'foe', 'onevone', clock);
    host.session.notePeers(['foe']); g.session.notePeers(['h1']); host.play.opened(true); g.play.opened(false);
    g.play.receive(world('h1', 0), clock.t); clock.t += 40; g.frame();
    expect(r.sent.filter((m) => m.t === 'input').every((m) => (m as { to?: string }).to === undefined)).toBe(true);
  });
});
