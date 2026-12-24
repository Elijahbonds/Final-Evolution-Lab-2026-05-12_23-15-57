// lane/br-online RIG ONLY: with ?online=1 the measured page is a phone PLAYING an online match (seat net1): the running page and four more people are in
// this same page, without a picture, over the tests' made-up network (lib/net/br/testkit.ts) on the page's own clock. So the phone row is
// read with six people in the match, and nothing depends on a server or on real time. Imported before the perf entry starts the mode.
import { setBrLink } from '@/lib/net/br/current';
import type { BrLink } from '@/lib/net/br/attach';
import { FakeNet, openPage, play } from '@/lib/net/br/testkit';

const q = new URLSearchParams(window.location.search);
if (q.get('online') === '1') {
  const seed = q.get('seed') ?? '7', net = new FakeNet({ delayMs: 40, jitterMs: 40, loss: 0.01, seed: Number(seed) }), room = `row-${seed}`;
  const others = ['habc', 'net2', 'net3', 'net4', 'net5'].map((id, i) => openPage(net, id, { room, expected: 6, thumbs: 40 + i }));
  const me = openPage(net, 'net1', { room, expected: 6, phone: true, name: 'ME', thumbs: null });
  for (const p of others) p.online.setReady();
  setBrLink({ online: me.online, room, state: () => 'open', rttMs: () => 80, dispose: () => {} } as BrLink);
  let last = 0;
  const turn = (): void => {
    const W = window as unknown as { __phase?: string; __brRow?: unknown };
    if (!me.online.ready && (W.__phase === "ready" || W.__phase === "playing")) me.online.setReady();
    const t = performance.now(), dt = last ? Math.min(100, t - last) : 0;
    last = t;
    if (dt > 0) play(net, others, dt / 1000);
    if (me.online.phase === 'gather') me.online.tick();
    W.__brRow = { phase: me.online.phase, t: me.online.match.tSec, people: me.online.people().length, running: me.online.running };
    requestAnimationFrame(turn);
  };
  requestAnimationFrame(turn);
}
