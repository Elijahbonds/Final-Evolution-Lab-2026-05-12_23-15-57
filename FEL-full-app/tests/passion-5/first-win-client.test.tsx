// PASSION-5: the one step's CLIENT half, run for real. vitest here is node-only (no jsdom, and no new dependency for one), so this
// uses the repo's own hooks runtime (tests/helpers/hookRuntime.ts): the component is mounted, its effects run on fake timers, and the
// tree it returns is rendered to markup. fetch, sendBeacon, XMLHttpRequest, WebSocket, Image, window.open and console.* are spies
// that must never be called, window.sessionStorage/localStorage are recording fakes that must never be written, and the repo's
// analytics bus is a spy: mount sends nothing, and finishing the breaths sends the existing first_win event exactly once.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { mount } from '@/tests/helpers/hookRuntime';

vi.mock('react', async (importOriginal) => (await import('@/tests/helpers/hookRuntime')).hookedReact(await importOriginal()));
const track = vi.hoisted(() => vi.fn());
vi.mock('@/lib/analytics', () => ({ track }));

import { MirrorFirstWin } from '@/components/onboarding/mirror-first-win';
import { BREATH_LEAD_SEC, breathSeconds } from '@/lib/onboarding/firstWin';
import { FIRST_WIN } from '@/lib/onboarding/mirrorFirstWin';

type Spy = ReturnType<typeof vi.fn>;
let spies: Record<string, Spy>;
let touched: string[];

const flush = async () => { for (let i = 0; i < 4; i++) await new Promise<void>((r) => queueMicrotask(r)); };

function install() {
  touched = [];
  const storage = () => ({
    get length() { return 0; }, key: () => null, getItem: () => null,
    setItem: (k: string) => { touched.push(`set ${k}`); }, removeItem: (k: string) => { touched.push(`remove ${k}`); }, clear: () => { touched.push('clear'); },
  });
  spies = { fetch: vi.fn(), sendBeacon: vi.fn(), xhr: vi.fn(), ws: vi.fn(), image: vi.fn(), open: vi.fn(), log: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() };
  vi.stubGlobal('fetch', spies.fetch);
  vi.stubGlobal('XMLHttpRequest', spies.xhr);
  vi.stubGlobal('WebSocket', spies.ws);
  vi.stubGlobal('Image', spies.image);
  vi.stubGlobal('navigator', { sendBeacon: spies.sendBeacon });
  vi.stubGlobal('window', {
    sessionStorage: storage(), localStorage: storage(), open: spies.open, fetch: spies.fetch, navigator: { sendBeacon: spies.sendBeacon },
    setInterval: (...a: Parameters<typeof setInterval>) => setInterval(...a), clearInterval: (id: number) => clearInterval(id),
  });
  for (const k of ['log', 'warn', 'error', 'info', 'debug'] as const) vi.spyOn(console, k).mockImplementation(spies[k]);
}

const html = (m: { tree: unknown }) => renderToStaticMarkup(m.tree as never);
type El = { props?: { onClick?: () => void; children?: unknown } };
function findStart(node: unknown): El | null {
  if (!node || typeof node !== 'object') return null;
  const el = node as El;
  if (el.props && (el.props as Record<string, unknown>)['data-breath-start'] !== undefined) return el;
  const kids = (el.props as { children?: unknown } | undefined)?.children;
  for (const c of Array.isArray(kids) ? kids.flat(Infinity) : [kids]) { const f = findStart(c); if (f) return f; }
  return null;
}
function expectNothingSent() {
  for (const [name, spy] of Object.entries(spies)) expect(spy, name).not.toHaveBeenCalled();
  expect(touched, 'no storage write or removal').toEqual([]);
}

beforeEach(() => { install(); track.mockClear(); vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-02T12:00:00Z')); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('PASSION-5 client: one free step, recorded once, nothing else leaves', () => {
  it('on mount: the start button, the safety line, no link, no event, no request, no storage write', async () => {
    const m = mount(() => MirrorFirstWin());
    await flush();
    const out = html(m);
    expect(out).toContain('data-breath-start');
    expect(out).toContain('data-first-win-safety');
    expect(out).toContain('data-first-win-done="false"');
    expect(out).not.toMatch(/href=|data-you-did-it/);
    expect(track).not.toHaveBeenCalled();
    expectNothingSent();
    m.unmount();
  });

  it('start, then the three breaths, then "you did it": one first_win event (path train, seconds), a free door, still nothing else sent', async () => {
    const m = mount(() => MirrorFirstWin());
    await flush();
    findStart(m.tree)!.props!.onClick!();
    await flush();
    expect(html(m)).toContain('data-breath="ready"');
    expect(track).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync((BREATH_LEAD_SEC + breathSeconds() / 2) * 1000);
    await flush();
    expect(html(m)).toMatch(/data-breath="(in|hold|out)"/);
    expect(track).not.toHaveBeenCalled(); // not before the end

    await vi.advanceTimersByTimeAsync((breathSeconds() / 2 + 2) * 1000);
    await flush();
    await vi.advanceTimersByTimeAsync(5000); // more time must not fire it again
    await flush();
    const out = html(m);
    expect(out).toContain('data-you-did-it');
    expect(out).toContain('data-first-win-done="true"');
    expect(track).toHaveBeenCalledTimes(1);
    const [name, props] = track.mock.calls[0] as [string, { path: string; sec: number }];
    expect(name).toBe('first_win');
    expect(props.path).toBe('train');
    expect(Number.isFinite(props.sec)).toBe(true);
    expect(props.sec).toBeGreaterThanOrEqual(BREATH_LEAD_SEC + breathSeconds());
    expect(Object.keys(props).sort()).toEqual(['path', 'sec']); // no id, no score, no personal data
    // the only link is the existing free door: today's drill
    const hrefs = [...out.matchAll(/href="([^"]*)"/g)].map((x) => x[1]);
    expect(hrefs).toEqual([FIRST_WIN.next.href]);
    expect(hrefs[0]).not.toMatch(/store|book|checkout|coach/);
    expectNothingSent();
    m.unmount();
  });

  it('leaving before the end records nothing', async () => {
    const m = mount(() => MirrorFirstWin());
    await flush();
    findStart(m.tree)!.props!.onClick!();
    await flush();
    await vi.advanceTimersByTimeAsync(10_000);
    m.unmount();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(track).not.toHaveBeenCalled();
    expectNothingSent();
  });
});
