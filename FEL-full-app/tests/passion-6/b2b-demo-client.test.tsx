// PASSION-6: the demo form's CLIENT half, run for real. vitest here is node-only (no jsdom, and no new dependency for one), so this uses
// the repo's own hooks runtime (tests/helpers/hookRuntime.ts): the form is mounted, its fields are driven through their own onChange
// handlers, it is submitted through its own onSubmit, and the tree it returns is rendered to markup. fetch is a stub that records the
// one allowed request; sendBeacon, XMLHttpRequest, WebSocket, Image, window.open, console.* are spies that must never be called, and
// window.sessionStorage/localStorage are recording fakes that must never be written.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { mount, type Mounted } from '@/tests/helpers/hookRuntime';

vi.mock('react', async (importOriginal) => (await import('@/tests/helpers/hookRuntime')).hookedReact(await importOriginal()));

import { B2bDemoForm } from '@/components/marketing/b2b-demo-form';
import { B2B_DEMO_COPY as C } from '@/lib/marketing/b2bDemo';

type Spy = ReturnType<typeof vi.fn>;
type Props = Record<string, unknown> & { children?: unknown };
type El = { props?: Props };
let spies: Record<string, Spy>;
let touched: string[];
let reply: { ok: boolean; status: number; body: unknown } | 'throw';

const flush = async () => { for (let i = 0; i < 12; i++) await new Promise<void>((r) => queueMicrotask(r)); };
const html = (m: Mounted) => renderToStaticMarkup(m.tree as never);

function install() {
  touched = []; reply = { ok: true, status: 201, body: { ok: true, youth: false, mirror: false } };
  const storage = () => ({ get length() { return 0; }, key: () => null, getItem: () => null, setItem: (k: string) => { touched.push(`set ${k}`); }, removeItem: (k: string) => { touched.push(`remove ${k}`); }, clear: () => { touched.push('clear'); } });
  spies = { fetch: vi.fn(async () => { if (reply === 'throw') throw new Error('offline'); return { ok: reply.ok, status: reply.status, json: async () => reply.body }; }),
    sendBeacon: vi.fn(), xhr: vi.fn(), ws: vi.fn(), image: vi.fn(), open: vi.fn(), log: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() };
  vi.stubGlobal('fetch', spies.fetch);
  vi.stubGlobal('XMLHttpRequest', spies.xhr); vi.stubGlobal('WebSocket', spies.ws); vi.stubGlobal('Image', spies.image);
  vi.stubGlobal('navigator', { sendBeacon: spies.sendBeacon });
  vi.stubGlobal('window', { sessionStorage: storage(), localStorage: storage(), open: spies.open, fetch: spies.fetch, navigator: { sendBeacon: spies.sendBeacon } });
  for (const k of ['log', 'warn', 'error', 'info', 'debug'] as const) vi.spyOn(console, k).mockImplementation(spies[k]);
}

function find(node: unknown, pred: (p: Props) => boolean): El | null {
  if (!node || typeof node !== 'object') return null;
  const el = node as El;
  if (el.props && pred(el.props)) return el;
  const kids = el.props?.children;
  for (const c of Array.isArray(kids) ? (kids as unknown[]).flat(Infinity) : [kids]) { const f = find(c, pred); if (f) return f; }
  return null;
}
const byName = (m: Mounted, name: string) => find(m.tree, (p) => p.name === name)!;
async function fill(m: Mounted, name: string, value: string | boolean) {
  const el = byName(m, name);
  const checkbox = el.props!.type === 'checkbox';
  (el.props!.onChange as (e: unknown) => void)({ target: { type: checkbox ? 'checkbox' : 'text', value: checkbox ? '' : value, checked: checkbox ? value : false } });
  await flush();
}
const submit = async (m: Mounted) => { await (find(m.tree, (p) => typeof p.onSubmit === 'function')!.props!.onSubmit as (e: unknown) => Promise<void>)({ preventDefault() {} }); await flush(); };
async function fillValid(m: Mounted, over: Record<string, string | boolean> = {}) {
  const v: Record<string, string | boolean> = { orgName: 'Iron Works Gym', orgType: 'gym', contactName: 'Sam Lee', email: 'sam@example.com', youngest: 'adults', demoTiming: 'next month', message: 'Hi', runMirror: false, adultContact: true, consent: true, ...over };
  for (const [k, val] of Object.entries(v)) await fill(m, k, val);
}
function expectNothingElseSent() {
  for (const name of ['sendBeacon', 'xhr', 'ws', 'image', 'open', 'log', 'warn', 'error', 'info', 'debug']) expect(spies[name], name).not.toHaveBeenCalled();
  expect(touched, 'no storage write or removal').toEqual([]);
}

beforeEach(install);
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('PASSION-6 client: one request when sent, nothing else', () => {
  it('on mount: the empty form, no request, no storage write', async () => {
    const m = mount(() => B2bDemoForm()); await flush();
    expect(html(m)).toContain('data-b2b-demo-form');
    expect(html(m)).not.toMatch(/data-b2b-demo-done|data-b2b-demo-error/);
    expect(spies.fetch).not.toHaveBeenCalled();
    expectNothingElseSent();
    m.unmount();
  });

  it('a complete request: exactly one POST to the intake route with the form fields only', async () => {
    const m = mount(() => B2bDemoForm()); await flush();
    await fillValid(m); await submit(m);
    expect(spies.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = spies.fetch.mock.calls[0] as unknown as [string, { method: string; headers: Record<string, string>; body: string }];
    expect(url).toBe('/api/marketing/b2b-demo');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'content-type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({ orgName: 'Iron Works Gym', orgType: 'gym', contactName: 'Sam Lee', email: 'sam@example.com', youngest: 'adults', demoTiming: 'next month', message: 'Hi', runMirror: false, adultContact: true, consent: true, website: '' });
    expect(html(m)).toContain('data-b2b-demo-done');
    expect(html(m)).toContain(C.done);
    expect(html(m)).not.toContain('data-b2b-demo-mirror'); // not asked for
    expectNothingElseSent();
    m.unmount();
  });

  it('with the opt-in, the answer carries one plain link to the existing free check, with the postural-assessment note', async () => {
    reply = { ok: true, status: 201, body: { ok: true, youth: false, mirror: true } };
    const m = mount(() => B2bDemoForm()); await flush();
    await fillValid(m, { runMirror: true }); await submit(m);
    const out = html(m);
    expect(out).toMatch(/<a href="\/play\/mirror\/assess"[^>]*data-b2b-demo-mirror/);
    expect(out).toContain(C.mirrorNote);
    expect([...out.matchAll(/href="([^"]*)"/g)].map((x) => x[1])).toEqual(['/play/mirror/assess']);
    expectNothingElseSent();
  });

  it('a school: the youth note shows before sending, and the answer says store, booking and 1:1 stay off', async () => {
    reply = { ok: true, status: 201, body: { ok: true, youth: true, mirror: false } };
    const m = mount(() => B2bDemoForm()); await flush();
    expect(html(m)).not.toContain('data-b2b-demo-youth-note');
    await fillValid(m, { orgType: 'school', youngest: '13-17' });
    expect(html(m)).toContain('data-b2b-demo-youth-note');
    expect(html(m)).toContain('store, booking and live 1:1 are always off');
    await submit(m);
    expect(html(m)).toContain('data-b2b-demo-youth');
    expect(html(m)).toContain(C.doneYouth);
    expect(html(m)).not.toMatch(/name="(enable|store|booking)/i);
  });

  it('a physical therapist sees the movement-education note and nothing clinical', async () => {
    const m = mount(() => B2bDemoForm()); await flush();
    await fill(m, 'orgType', 'physical_therapist');
    expect(html(m)).toContain('data-b2b-demo-therapist');
    expect(html(m)).toContain('movement education and assessment only');
    expect(html(m)).not.toMatch(/diagnos|clinical|patient|treat/i);
  });

  it('"some participants are under 13": the reason shows, the button is off, and a send does nothing', async () => {
    const m = mount(() => B2bDemoForm()); await flush();
    await fillValid(m, { youngest: 'under-13' });
    expect(html(m)).toContain('data-b2b-demo-under13');
    expect(html(m)).toContain(C.under13);
    expect(html(m)).toMatch(/data-b2b-demo-send[^>]*disabled/);
    await submit(m);
    expect(spies.fetch).not.toHaveBeenCalled();
    expectNothingElseSent();
  });

  it('a server refusal shows its issues and its message; the form stays; a 503 says unavailable; an offline send says so', async () => {
    reply = { ok: false, status: 400, body: { error: 'Check the highlighted fields.', issues: [{ field: 'email', message: 'Enter a valid email.' }] } };
    const m = mount(() => B2bDemoForm()); await flush();
    await fillValid(m); await submit(m);
    expect(html(m)).toContain('Enter a valid email.');
    expect(html(m)).toContain('data-b2b-demo-form');
    reply = { ok: false, status: 503, body: { error: 'demo_unavailable', message: C.unavailable } };
    await submit(m);
    expect(html(m)).toContain(C.unavailable);
    reply = 'throw';
    await submit(m);
    expect(html(m)).toContain('Could not send that.');
    expectNothingElseSent();
  });

  it('a filled honeypot field is sent as the server expects (it drops it); nothing else is added to the body', async () => {
    const m = mount(() => B2bDemoForm()); await flush();
    await fillValid(m, { website: 'x' }); await submit(m);
    expect(JSON.parse((spies.fetch.mock.calls[0] as unknown as [string, { body: string }])[1].body).website).toBe('x');
  });
});
