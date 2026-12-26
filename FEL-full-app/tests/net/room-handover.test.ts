// netd-redeploy (2026-12-26): who inherits a match room when its first page leaves. room.ts said "the longest-present remaining peer"
// and sorted by `lastSeen` ascending, which is the peer netd has heard from LEAST recently. The older test of this (room.test.ts,
// "the longest-present peer inherits") passed only because its early joiner also happened to be the one heard from longer ago.
// These fail on the old line and pass on join order.
import { describe, it, expect } from 'vitest';
import { createRoom, join, leave, touch, reap, PEER_TIMEOUT_MS } from '../../server/netd/src/room';

const T0 = 1_000_000;

describe('authority goes to the page that has been in the room longest, whoever spoke last', () => {
  it('the early joiner inherits even when it was heard from more recently than a later one', () => {
    const r = createRoom('r', 'threevthree', T0);
    join(r, 'host', T0); join(r, 'early', T0 + 5); join(r, 'late', T0 + 50);
    touch(r, 'late', T0 + 61); touch(r, 'early', T0 + 70);   // `early` spoke last: the old sort picked `late`
    expect(leave(r, 'host', T0 + 100)).toEqual({ newAuthority: 'early', changed: true });
  });
  it('it does not hand the game to the page nearest its own timeout', () => {
    const r = createRoom('r', 'threevthree', T0);
    join(r, 'host', T0); join(r, 'net1', T0 + 1); join(r, 'net2', T0 + 2);
    // net2's tab has stalled: nothing for nine seconds. net1 is talking.
    touch(r, 'net1', T0 + 9_000); touch(r, 'host', T0 + 9_000);
    leave(r, 'host', T0 + 9_100);
    expect(r.authority).toBe('net1');
    // and when the stalled one is reaped a second later nothing moves again
    touch(r, 'net1', T0 + PEER_TIMEOUT_MS + 500);
    expect(reap(r, T0 + PEER_TIMEOUT_MS + 600)).toEqual({ dropped: ['net2'], authorityChanged: false });
    expect(r.authority).toBe('net1');
  });
  it('a page that left and came back is the newest, not the oldest', () => {
    const r = createRoom('r', 'threevthree', T0);
    join(r, 'host', T0); join(r, 'a', T0 + 1); join(r, 'b', T0 + 2);
    leave(r, 'a', T0 + 10); join(r, 'a', T0 + 20);
    leave(r, 'host', T0 + 30);
    expect(r.authority).toBe('b');
  });
  it('through every page leaving in turn the order is join order, in a room of ten', () => {
    const r = createRoom('r', 'fivevfive', T0, true);
    const ids = ['h1', ...Array.from({ length: 9 }, (_, i) => `net${i + 1}`)];
    ids.forEach((id, i) => join(r, id, T0 + i));
    ids.forEach((id, i) => touch(r, id, T0 + 1000 - i * 10));   // the later a page joined, the longer ago it spoke
    for (let i = 0; i < ids.length - 1; i++) expect(leave(r, ids[i], T0 + 2000 + i).newAuthority).toBe(ids[i + 1]);
  });
});
