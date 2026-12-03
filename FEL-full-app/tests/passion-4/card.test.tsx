// PASSION-4: the card's CLIENT half run for real with the repo's hooks runtime (no jsdom in this repo, and no new dependency).
// Mounting sends nothing and stores nothing: fetch, sendBeacon, XMLHttpRequest, WebSocket, Image and console.* are spies and
// sessionStorage / localStorage record every write. Hostile answers from the server never reach the markup.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { mount } from '@/tests/helpers/hookRuntime';
import { CoachReferralCard, readView } from '@/components/marketing/coach-referral-card';

vi.mock('react', async (importOriginal) => (await import('@/tests/helpers/hookRuntime')).hookedReact(await importOriginal()));

let spies: Record<string, ReturnType<typeof vi.fn>>;
let touched: string[];
const flush = async () => { for (let i = 0; i < 3; i++) await new Promise<void>((r) => queueMicrotask(r)); };
const VIEW = { code: 'ABCDEFGH23', path: '/?ref=ABCDEFGH23', clicks: 3, signups: 1, pending: 2, windowDays: 30 };

beforeEach(() => {
  touched = [];
  const storage = { getItem: () => null, setItem: (k: string) => { touched.push(`set ${k}`); }, removeItem: (k: string) => { touched.push(`remove ${k}`); }, clear: () => { touched.push('clear'); }, key: () => null, length: 0 };
  spies = { fetch: vi.fn(), beacon: vi.fn(), xhr: vi.fn(), ws: vi.fn(), image: vi.fn(), log: vi.fn(), warn: vi.fn(), error: vi.fn() };
  vi.stubGlobal('fetch', spies.fetch); vi.stubGlobal('XMLHttpRequest', spies.xhr); vi.stubGlobal('WebSocket', spies.ws); vi.stubGlobal('Image', spies.image);
  vi.stubGlobal('navigator', { sendBeacon: spies.beacon });
  vi.stubGlobal('window', { location: { origin: 'https://fel.test' }, sessionStorage: storage, localStorage: storage, fetch: spies.fetch });
  vi.stubGlobal('localStorage', storage); vi.stubGlobal('sessionStorage', storage);
  for (const k of ['log', 'warn', 'error'] as const) vi.spyOn(console, k).mockImplementation(spies[k]);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function view(initial = VIEW) {
  const m = mount(() => CoachReferralCard({ initial }));
  await flush();
  const html = renderToStaticMarkup(m.tree as never);
  m.unmount();
  return html;
}

describe('PASSION-4 card: mounting sends and stores nothing', () => {
  it('shows the link with this page\'s own origin and the three counts; no request, no storage write, no log', async () => {
    const html = await view();
    expect(html).toContain('https://fel.test/?ref=ABCDEFGH23');
    expect(html).toMatch(/>3<\/dd>.*>2<\/dd>.*>1<\/dd>/);
    for (const [name, spy] of Object.entries(spies)) expect(spy, name).not.toHaveBeenCalled();
    expect(touched).toEqual([]);
  });
  it('with no link yet it offers the one button and no link', async () => {
    const html = await view({ ...VIEW, code: null, path: null });
    expect(html).toContain('data-referral-create');
    expect(html).not.toContain('data-referral-link');
    expect(spies.fetch).not.toHaveBeenCalled();
  });
  it('holds no third-party host, pixel or tracker in what it renders', async () => {
    const html = await view();
    expect(html).not.toMatch(/<img|<script|<iframe|https?:\/\/(?!fel\.test)/);
  });
});

describe('PASSION-4 card: an answer from the server is shown only if it is well-formed', () => {
  it('a hostile or malformed answer becomes "no link" and clean numbers', () => {
    expect(readView(null)).toBeNull();
    expect(readView('x')).toBeNull();
    const bad = readView({ code: '<img src=x onerror=1>', path: 'javascript:alert(1)', clicks: -5, signups: 'many', pending: NaN, windowDays: 1e9 });
    expect(bad!.code).toBeNull();
    expect(bad!.path).toBeNull();
    expect(bad!.clicks).toBe(0); expect(bad!.signups).toBe(0); expect(bad!.pending).toBe(0);
    const ok = readView({ code: 'ABCDEFGH23', clicks: 9.7, signups: 2, pending: 1, windowDays: 30 });
    expect(ok).toEqual({ code: 'ABCDEFGH23', path: '/?ref=ABCDEFGH23', clicks: 9, signups: 2, pending: 1, windowDays: 30 });
  });
  it('the path is rebuilt from the code, never taken from the answer', () => {
    expect(readView({ code: 'ABCDEFGH23', path: 'https://evil.test/?ref=ABCDEFGH23' })!.path).toBe('/?ref=ABCDEFGH23');
  });
});
