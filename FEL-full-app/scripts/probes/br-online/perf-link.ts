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
  // &crowd=1: the worst case, all six people within a few metres for the whole run (whoever strays is brought back to the ring, nobody goes out)
  const crowd = q.get('crowd') === '1';
  let last = 0, ring = 0, told = -5;
  const gather = (): void => {
    const m = others.find((p) => p.online.running)?.online.match, hub = m?.world.actors.get('person.1');
    if (!m || !hub || m.tSec < 2) return;
    [0, 1, 2, 3, 4, 5].forEach((n, i) => {
      const f = m.world.actors.get(`person.${n}`)!; f.stats.hp.cur = f.stats.hp.max;
      if (n === 1 || Math.hypot(f.pos.x - hub.pos.x, f.pos.z - hub.pos.z) < 7) return;
      const a = hub.facingYaw + (i - 2.5) * 0.35;   // in front of the camera, where they are drawn
      f.pos.x = hub.pos.x + Math.sin(a) * 5; f.pos.z = hub.pos.z + Math.cos(a) * 5; f.pos.y = hub.pos.y + 0.3; m.movement.reset(f.id);
    });
  };
  const turn = (): void => {
    const W = window as unknown as { __phase?: string };
    if (!me.online.ready && (W.__phase === "ready" || W.__phase === "playing")) me.online.setReady();
    const t = performance.now(), dt = last ? Math.min(100, t - last) : 0;
    last = t;
    if (dt > 0) play(net, others, dt / 1000);
    if (me.online.phase === 'gather') me.online.tick();
    if (crowd && t - ring > 700) { ring = t; gather(); }
    const at = me.online.match, hub = at.world.actors.get('person.1')!;
    // read back by the sweep's '[SUPER]' listener: the match really ran, on somebody else's page, with six people, and this many were near
    if (me.online.phase === 'play' && at.tSec - told >= 5) {
      told = at.tSec;
      console.log(`[SUPER] adventure_br.row ${at.tSec.toFixed(0)}S n=${me.online.people().length} mine=${+me.online.running} near=${[0, 2, 3, 4, 5].filter((n) => { const f = at.world.actors.get(`person.${n}`)!; return Math.hypot(f.pos.x - hub.pos.x, f.pos.z - hub.pos.z) < 15; }).length}`);
    }
    requestAnimationFrame(turn);
  };
  requestAnimationFrame(turn);
}
