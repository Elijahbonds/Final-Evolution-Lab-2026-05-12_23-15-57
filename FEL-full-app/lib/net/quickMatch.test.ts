// lane/hoops-online: PICKUP GAMES — the client of netd's queue, against a fake socket.
import { describe, it, expect } from 'vitest';
import { QuickMatchClient, quickHref, quickRefusalLine, quickSocketUrl, type QuickStatus } from './quickMatch';

class FakeWs {
  sent: string[] = [];
  onopen: (() => void) | null = null; onmessage: ((e: { data: string }) => void) | null = null; onclose: (() => void) | null = null; onerror: (() => void) | null = null;
  closed = false;
  send(s: string) { this.sent.push(s); }
  close() { this.closed = true; }
  frame(f: unknown) { this.onmessage?.({ data: JSON.stringify(f) }); }
}
async function rig(ticket: string | null = 'tk') {
  const seen: QuickStatus[] = [];
  let ws: FakeWs | null = null;
  const c = new QuickMatchClient((s) => seen.push(s), { socket: () => (ws = new FakeWs()) as unknown as WebSocket, ticket: async () => ticket }, 'ws://x/match');
  await c.find('threevthree');
  ws!.onopen!();
  return { c, seen, ws: ws! };
}

describe('pickup games: the client', () => {
  it('the socket URL is netd\'s /match (http mapped to ws); none without a netd', () => {
    expect(quickSocketUrl('https://netd.example.app')).toBe('wss://netd.example.app/match');
    expect(quickSocketUrl('ws://127.0.0.1:3950')).toBe('ws://127.0.0.1:3950/match');
    expect(quickSocketUrl('')).toBeNull(); expect(quickSocketUrl(undefined)).toBeNull(); expect(quickSocketUrl('ftp://x')).toBeNull();
  });
  it('hello with the ticket and the mode; waiting; matched → the shared game\'s URL', async () => {
    const { seen, ws } = await rig();
    expect(JSON.parse(ws.sent[0])).toEqual({ t: 'q_hello', v: 1, mode: 'threevthree', ticket: 'tk' });
    ws.frame({ t: 'q_wait', mode: 'threevthree', waiting: 2, fillInMs: 12_000 });
    expect(seen.at(-1)).toEqual({ kind: 'waiting', waiting: 2, fillInMs: 12_000 });
    ws.frame({ t: 'q_match', mode: 'threevthree', path: '/play/threevthree', room: 'qm-abc', seat: 'net1', bots: 4 });
    const last = seen.at(-1)!;
    expect(last.kind).toBe('matched');
    if (last.kind === 'matched') expect(quickHref(last.match)).toBe('/play/threevthree?net=qm-abc&peer=net1&qm=1');
    expect(ws.closed).toBe(true);
  });
  it('alone when the bots fill: a game against the bots on this page', () => {
    expect(quickHref({ mode: 'onevone', path: '/play/onevone', room: '', seat: null, bots: 1 })).toBe('/play/onevone?qm=solo');
  });
  it('an older netd (no /match) reads as "needs an update"; a refusal is said in words', async () => {
    const a = await rig();
    a.ws.frame({ t: 'error', reason: 'room and peer required' });
    expect(a.seen.at(-1)).toEqual({ kind: 'outdated' });
    const b = await rig(null);
    b.ws.frame({ t: 'q_refused', reason: 'adults_only' });
    expect(b.seen.at(-1)).toEqual({ kind: 'refused', reason: 'adults_only' });
    expect(quickRefusalLine('adults_only')).toMatch(/verified adults/);
  });
  it('cancel leaves the queue (the socket closes) and is idle', async () => {
    const { c, seen, ws } = await rig();
    c.cancel();
    expect(ws.closed).toBe(true); expect(seen.at(-1)).toEqual({ kind: 'idle' });
  });
});
