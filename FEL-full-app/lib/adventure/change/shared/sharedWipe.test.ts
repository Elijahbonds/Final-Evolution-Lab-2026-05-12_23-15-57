// lane/world-change: a mark one of the party sweeps away (react.ts) goes on every page; a hole or a stone never can be taken by a frame.
import { describe, expect, it } from 'vitest';
import type { TogetherHost } from '@/lib/party/social/together';
import type { PartyState } from '@/lib/party/social/state';
import { react } from '../react';
import { ChangeField, type NewStamp } from '../state';
import { SharedGround } from './sharedGround';

const at = (k: NewStamp['k'], x: number): NewStamp => ({ k, x, z: 0, y: 0, r: 2, len: 0, yaw: 0, h: k === 'scorch' ? 0 : 0.4, src: 'fire' });
function page(you: string) {
  const sent: Record<string, unknown>[] = [], field = new ChangeField(), t = { ms: 0 };
  const host = { getState: () => ({ status: 'live', you, members: ['a', 'b'].map((peer) => ({ peer, pub: peer })) }) as unknown as PartyState, subscribe: () => () => {}, supports: () => true, blockedPubs: () => new Set<string>(), tap: () => () => {}, send: (m: Record<string, unknown>) => { sent.push(m); return true; } } as TogetherHost;
  return { field, sent, g: new SharedGround(host, field, 'coast', false, () => (t.ms += 300), () => 1000 + t.ms) };
}
describe('a swept mark in the party', () => {
  it('goes for the friend too, whoever made it; the crater stays', () => {
    const a = page('a'), b = page('b'); a.field.add(at('scorch', 0)); a.field.add(at('crater', 10)); a.g.step();
    b.g.onFrame({ ...a.sent[0], from: 'a' }); expect(b.field.list.map((s) => s.k)).toEqual(['scorch', 'crater']);
    react(b.field, 'water', 0, 0, ['puddle']); b.g.step(); const f = b.sent.find((m) => m.gone)!; expect(f.gone).toEqual([{ p: 'a', n: 0 }]);
    a.g.onFrame({ ...f, from: 'b' }); expect(a.field.list.map((s) => s.k)).toEqual(['crater']);
    a.g.onFrame({ t: 'p_ground', at: 'coast', from: 'b', gone: [{ p: 'a', n: 1 }] }); expect(a.field.list.map((s) => s.k)).toEqual(['crater']);
  });
});
