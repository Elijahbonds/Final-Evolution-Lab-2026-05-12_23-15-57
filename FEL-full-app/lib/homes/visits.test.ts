// lane/homes-cities (homes.visits, ships 0): a home goes only to a party member who asked at an open door; look and use, never keep or change
import { describe, expect, it } from 'vitest';
import { HOME_TEMPLATES, starterHome } from './templates';
import { applyEdit } from './edit';
import { homeProblems } from './plan';
import { HOME_CODE_MAX, homeCode, homeFromCode } from './homeCode';
import { HomeVisits, VISIT } from './visits';
import { HOMES_VISITS } from './knobs';
import type { BuildDoc } from './doc';
import { connect, createParty, disconnect, handle, type Claims, type Party } from '../../server/netd/src/party';
import { HOME_LINE_MAX, cleanHomeLine } from '../../server/netd/src/togetherRules';
import { EMPTY_PARTY, type PartyState } from '@/lib/party/social/state';

/** A home without its ids (a line gives new ones). */
const shape = (d: BuildDoc) => { const n = new Map(d.items.map((i, k) => [i.id, k])); return { name: d.name, size: d.size, trim: d.trim, parts: d.parts.map(({ id: _i, ...p }) => p), roofs: d.roofs.map(({ id: _i, ...r }) => r), items: d.items.map(({ id: _i, on, ...i }) => ({ ...i, on: on ? n.get(on) : undefined })) }; };

describe('a home as a line', () => {
  it('ships switched off', () => { expect(HOMES_VISITS).toBe(0); });
  it('every finished home, one with a second floor too, arrives exactly, in a line that fits one frame', () => {
    const tall = applyEdit(starterHome(), { do: 'storey', on: true }); if (!tall.ok) throw new Error(tall.why);
    for (const d of [...HOME_TEMPLATES.map((t) => t.make()), tall.doc]) { const c = homeCode(d), b = homeFromCode(c)!; expect(shape(b)).toEqual(shape(d)); expect(homeProblems(b)).toEqual([]); expect(c.length).toBeLessThan(4000); expect(cleanHomeLine(c)).toBe(c); }
    expect(HOME_LINE_MAX).toBe(HOME_CODE_MAX);
  });
  it('junk, words, another plot size and a line cut short are never a home that throws', () => {
    const c = homeCode(starterHome()); for (const x of [null, 7, '', 'h1', 'h1....', 'hello there', c.replace('h1', 'h2'), `${c}.x`, 'x'.repeat(9000), c.replace(/^h1\.(..)../, 'h1.$1zz')]) expect(homeFromCode(x)).toBeNull();
    let s = 5; const r = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    for (let n = 0; n < 300; n++) { const i = Math.floor(r() * c.length), t = c.slice(0, i) + 'aZ_9-0'[Math.floor(r() * 6)] + c.slice(i + 1 + Math.floor(r() * 3)); expect(() => { const d = homeFromCode(t); if (d) expect(d.items.length).toBeLessThanOrEqual(160); }).not.toThrow(); }
    expect(cleanHomeLine('h1.aaaaa.<script>..')).toBeNull(); expect(cleanHomeLine('h1.aaaaa.hello there..')).toBeNull();
  });
});

const adult = (name: string): Claims => ({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult: true });
/** A real party server's rules, with pages on it. */
function net(...names: string[]) {
  let now = 1_000_000, n = 0; const rand = () => `r${(++n).toString(36)}`, p: Party = createParty('ABCDEF', now), sent: Array<{ to: string; msg: Record<string, unknown> }> = [];
  const pages = names.map((name) => { const r = connect(p, { claims: adult(name) }, now, rand); if (!r.ok) throw new Error(r.reason); return { peer: r.member.peer, taps: new Set<(f: Record<string, unknown>) => void>(), subs: new Set<() => void>(), blocked: new Set<string>(), gone: false, homes: [] as Array<BuildDoc | null>, visits: null as HomeVisits | null }; });
  const state = (peer: string): PartyState => ({ ...EMPTY_PARTY, status: pages.find((q) => q.peer === peer)!.gone ? 'idle' : 'live', you: peer, features: ['city1'], members: [...p.members.values()].map((m) => ({ peer: m.peer, name: m.name, pub: m.pub, connected: m.connected })) } as unknown as PartyState);
  const put = (out: ReadonlyArray<{ to: string[]; msg: Record<string, unknown> }>) => { for (const o of out) for (const to of o.to) { sent.push({ to, msg: o.msg }); const q = pages.find((w) => w.peer === to); q?.taps.forEach((f) => f(o.msg)); } };
  const make = (i: number, home: BuildDoc) => { const q = pages[i]; q.visits = new HomeVisits({ getState: () => state(q.peer), subscribe: (f) => { q.subs.add(f); return () => { q.subs.delete(f); }; }, send: (m) => { put(handle(p, q.peer, JSON.parse(JSON.stringify(m)), now, rand).out as never); return true; }, supports: () => true, tap: (f) => { q.taps.add(f); return () => { q.taps.delete(f); }; }, blockedPubs: () => q.blocked }, () => home, (d) => q.homes.push(d), () => now); return q.visits; };
  return { p, pages, sent, make, wait: (ms: number) => { now += ms; for (const q of pages) q.visits?.tick(); }, drop: (i: number) => { disconnect(p, pages[i].peer, now); for (const q of pages) q.subs.forEach((f) => f()); }, now: () => now, rand };
}
describe('at the door', () => {
  const own = starterHome(), other = HOME_TEMPLATES[2].make();
  it('open, visit, look, go home', () => {
    const w = net('Ana', 'Bo', 'Cy'), a = w.make(0, other), b = w.make(1, own), c = w.make(2, own);
    expect(b.getSnapshot().doors).toEqual([]); a.setOpen(true); expect(b.getSnapshot().doors).toEqual([{ peer: w.pages[0].peer, name: 'ANA' }]);
    expect(w.sent.some((s) => 'code' in s.msg)).toBe(false);   // an open door sends no home
    b.see(w.pages[0].peer); expect(shape(w.pages[1].homes[0]!)).toEqual(shape(other)); expect(b.getSnapshot().at?.name).toBe('ANA'); expect(w.sent.filter((s) => 'code' in s.msg).map((s) => s.to)).toEqual([w.pages[1].peer]); expect(c.getSnapshot().at).toBeNull();
    b.leave(); expect(w.pages[1].homes.at(-1)).toBeNull(); expect(b.getSnapshot().at).toBeNull();
  });
  it('the owner closes the door, or leaves: the visitor is home again', () => {
    const w = net('Ana', 'Bo'), a = w.make(0, other), b = w.make(1, own); a.setOpen(true); b.see(w.pages[0].peer); expect(b.getSnapshot().at).not.toBeNull(); a.setOpen(false); expect(b.getSnapshot().at).toBeNull(); expect(w.pages[1].homes.at(-1)).toBeNull(); expect(b.getSnapshot().said).toContain('home again');
    a.setOpen(true); b.see(w.pages[0].peer); expect(b.getSnapshot().at).not.toBeNull(); w.drop(0); w.wait(1); expect(b.getSnapshot().at).toBeNull();
  });
  it('a door is said again, and one unheard of is forgotten; an ask nobody answers ends', () => {
    const w = net('Ana', 'Bo'), a = w.make(0, other), b = w.make(1, own); a.setOpen(true); for (let i = 0; i < 6; i++) w.wait(VISIT.again); expect(b.getSnapshot().doors).toHaveLength(1);
    w.pages[0].visits = null; w.pages[0].taps.clear(); b.see(w.pages[0].peer); expect(b.getSnapshot().asking).not.toBeNull(); w.wait(VISIT.wait + 1); expect(b.getSnapshot()).toMatchObject({ asking: null, said: 'Nobody came to the door.' }); w.wait(VISIT.stale + 1); expect(b.getSnapshot().doors).toEqual([]);
  });
  it('the server: no home without an ask, none through a shut door, none past a block, no words', () => {
    const w = net('Ana', 'Bo'), [a, b] = w.pages.map((q) => q.peer), say = (peer: string, m: Record<string, unknown>) => handle(w.p, peer, { t: 'p_home', ...m }, w.now(), w.rand).out, code = homeCode(other);
    expect(say(a, { to: b, code })).toEqual([]);   // shut, unasked
    expect(say(b, { see: a })).toEqual([{ to: [b], msg: { t: 'p_home', from: a, on: false } }]);
    say(a, { on: true }); expect(say(a, { to: b, code })).toEqual([]); expect(say(b, { see: a })[0]).toMatchObject({ to: [a], msg: { from: b, see: true } });
    expect(say(a, { to: b, code: 'come and see <b>me</b>' })[0].msg).toMatchObject({ t: 'p_error', code: 'bad_home' });
    expect(say(a, { to: b, code, name: 'words', from: 'x' })).toEqual([{ to: [b], msg: { t: 'p_home', from: a, code } }]); expect(say(a, { to: b, code })).toEqual([]);   // once an ask
    handle(w.p, b, { t: 'p_block', pub: 'pub-Ana' }, w.now(), w.rand); expect(say(b, { see: a })[0].msg).toMatchObject({ on: false }); expect(say(a, { on: true }).flatMap((o) => o.to)).toEqual([]);
    expect(JSON.stringify([...w.p.members.values()].map((m) => ({ ...m, home: undefined })))).not.toContain(code.slice(0, 40));
  });
  it('a home nobody asked this page for is not taken, and a server that does not know homes is left alone', () => {
    const w = net('Ana', 'Bo'); w.make(0, other); const b = w.make(1, own); w.pages[1].taps.forEach((f) => f({ t: 'p_home', from: w.pages[0].peer, code: homeCode(other) })); expect(w.pages[1].homes).toEqual([]);
    w.pages[1].taps.forEach((f) => f({ t: 'p_error', code: 'unknown_message', got: 'p_home' })); expect(b.getSnapshot().can).toBe(false); const n = w.sent.length; b.setOpen(true); w.wait(60_000); expect(w.sent.length).toBe(n);
  });
  it('putting the page away closes the door behind you', () => { const w = net('Ana', 'Bo'), a = w.make(0, other), b = w.make(1, own); a.setOpen(true); a.dispose(); expect(b.getSnapshot().doors).toEqual([]); });
});
