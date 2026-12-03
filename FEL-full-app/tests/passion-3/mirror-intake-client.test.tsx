// PASSION-3, Cyber F2: the adult intake's CLIENT half, run for real. vitest here is node-only (no jsdom, and no new
// dependency for one), so this uses the repo's own hooks runtime (tests/helpers/hookRuntime.ts): the component is mounted, its
// effect runs, and the tree it returns is rendered to markup. window.sessionStorage is a recording fake, and fetch,
// sendBeacon, XMLHttpRequest, WebSocket, Image, window.open, postMessage and console.* are spies that must never be called.
// Tampered storage must never put a bad value in the markup or a link outside the three program pages.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { mount } from '@/tests/helpers/hookRuntime';
import { MirrorIntake } from '@/components/mirror/mirror-intake';
import { KEYS, gateRecord } from '@/lib/screen/store';
import { SUMMARY_VERSION } from '@/lib/screen/checks';
import { THRESHOLDS_VERSION } from '@/lib/screen/PROPOSED-thresholds';
import { LANE_SLUGS, LANES } from '@/lib/screen/PROPOSED-program-lanes';

vi.mock('react', async (importOriginal) => (await import('@/tests/helpers/hookRuntime')).hookedReact(await importOriginal()));

type Spy = ReturnType<typeof vi.fn>;
const g = globalThis as unknown as Record<string, unknown>;
let store: Map<string, string>;
let touched: string[];
let spies: Record<string, Spy>;

const flush = async () => { for (let i = 0; i < 3; i++) await new Promise<void>((r) => queueMicrotask(r)); };
const PROGRAM_HREFS = LANE_SLUGS.map((l) => `/screen/program/${l}`);

function install() {
  store = new Map(); touched = [];
  const storage = {
    get length() { return store.size; },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string) => { touched.push(`set ${k}`); },
    removeItem: (k: string) => { touched.push(`remove ${k}`); },
    clear: () => { touched.push('clear'); },
  };
  spies = {
    fetch: vi.fn(), sendBeacon: vi.fn(), xhr: vi.fn(), ws: vi.fn(), image: vi.fn(), open: vi.fn(), postMessage: vi.fn(),
    log: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn(),
  };
  vi.stubGlobal('fetch', spies.fetch);
  vi.stubGlobal('XMLHttpRequest', spies.xhr);
  vi.stubGlobal('WebSocket', spies.ws);
  vi.stubGlobal('Image', spies.image);
  vi.stubGlobal('navigator', { sendBeacon: spies.sendBeacon });
  vi.stubGlobal('window', { sessionStorage: storage, open: spies.open, fetch: spies.fetch, postMessage: spies.postMessage, navigator: { sendBeacon: spies.sendBeacon } });
  for (const k of ['log', 'warn', 'error', 'info', 'debug'] as const) vi.spyOn(console, k).mockImplementation(spies[k]);
}

/** Mount the component, let its effect run, and return the markup of the settled tree. */
async function view(): Promise<string> {
  const m = mount(() => MirrorIntake());
  await flush();
  const html = renderToStaticMarkup(m.tree as never);
  m.unmount();
  return html;
}

function expectNothingSent() {
  for (const [name, spy] of Object.entries(spies)) expect(spy, name).not.toHaveBeenCalled();
  expect(touched, 'no storage write or removal').toEqual([]);
}

/** A summary the screen's own parser accepts (the shape lib/screen/store.ts parseSummary checks), with a chosen lane. */
const summaryJson = (lane: unknown) => JSON.stringify({
  v: SUMMARY_VERSION, thresholdsVersion: THRESHOLDS_VERSION, checks: [], priorities: [], lane, topFlag: null,
  complete: true, clean: true, jumpBestIn: null,
});
const gateJson = (band: '18+' | '13-17' | 'under-13' | 'unknown') => JSON.stringify(gateRecord(band, false, new Date(0)));
const seed = (summary: string | null, gate: string | null) => {
  if (summary !== null) store.set(KEYS.summary, summary);
  if (gate !== null) store.set(KEYS.gate, gate);
};
const hrefsIn = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);

beforeEach(install);
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('PASSION-3 client: reads this tab, sends and writes nothing', () => {
  it('no result in the tab: "No screen in this tab yet", the Start link, and no request', async () => {
    const html = await view();
    expect(html).toContain('data-intake-next="none"');
    expect(html).toContain('No screen in this tab yet');
    expect(html).toContain('data-intake-start');
    expect(html).not.toContain('data-intake-program');
    expectNothingSent();
  });

  it.each(LANE_SLUGS)('an adult result with lane %s: one link, to exactly that program page', async (lane) => {
    seed(summaryJson(lane), gateJson('18+'));
    const html = await view();
    expect(html).toContain(`data-intake-program="${lane}"`);
    expect(html).toContain(LANES[lane].name.replace(/&/g, '&amp;')); // the markup escapes &
    expect(hrefsIn(html).filter((h) => h.startsWith('/screen/'))).toEqual([`/screen/program/${lane}`]);
    expect(hrefsIn(html).sort()).toEqual([`/play/mirror/assess`, `/screen/program/${lane}`].sort());
    expectNothingSent();
  });

  it('a finished screen with no lane pick: "run it again", no program link', async () => {
    seed(summaryJson(null), gateJson('18+'));
    const html = await view();
    expect(html).toContain('data-intake-next="retake"');
    expect(html).not.toContain('data-intake-program');
    expectNothingSent();
  });

  it('the intake client source never mentions postMessage', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const src = readFileSync(join(__dirname, '../../components/mirror/mirror-intake.tsx'), 'utf8');
    expect(src).not.toMatch(/postMessage/);
  });
});

describe('PASSION-3 client: tampered sessionStorage never reaches the markup or a link', () => {
  const BAD_LANES = ['<img src=x onerror=alert(1)>', 'x', '../../etc/passwd', 'correctives/../../admin', 'javascript:alert(1)', '', 7, {}, ['posture']];

  it.each(BAD_LANES.map((l) => [JSON.stringify(l), l] as const))('lane %s: no program link, not in the markup', async (_label, lane) => {
    seed(summaryJson(lane), gateJson('18+'));
    const html = await view();
    expect(html).not.toContain('data-intake-program');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('passwd');
    for (const h of hrefsIn(html)) expect(['/play/mirror/assess', ...PROGRAM_HREFS]).toContain(h);
    expectNothingSent();
  });

  it.each([
    ['bad JSON in the summary', 'not json {', gateJson('18+')],
    ['bad JSON in the gate', summaryJson('posture'), '}{'],
    ['an empty string in the summary', '', gateJson('18+')],
    ['a gate with extra fields', summaryJson('posture'), JSON.stringify({ ...gateRecord('18+', false), extra: '<script>' })],
    ['an old summary version', JSON.stringify({ ...JSON.parse(summaryJson('posture')), v: -1 }), gateJson('18+')],
    ['a summary with a payload where the checks go', JSON.stringify({ ...JSON.parse(summaryJson('posture')), checks: '<b>x</b>' }), gateJson('18+')],
  ])('%s: "No screen in this tab yet", never a link', async (_label, summary, gate) => {
    seed(summary, gate);
    const html = await view();
    expect(html).toContain('data-intake-next="none"');
    expect(html).not.toContain('data-intake-program');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>x</b>');
    expectNothingSent();
  });

  it.each(['13-17', 'under-13', 'unknown'] as const)('a result under a %s gate record is refused: no program link', async (band) => {
    seed(summaryJson('posture'), gateJson(band));
    const html = await view();
    expect(html).not.toContain('data-intake-program');
    expect(html).toContain('data-intake-next="none"');
    expectNothingSent();
  });

  it('a summary with no gate record at all is refused', async () => {
    seed(summaryJson('posture'), null);
    const html = await view();
    expect(html).not.toContain('data-intake-program');
    expectNothingSent();
  });

  it('no sessionStorage at all (a browser that refuses it): still renders, still sends nothing', async () => {
    vi.stubGlobal('window', { get sessionStorage(): never { throw new Error('SecurityError'); }, open: spies.open, postMessage: spies.postMessage });
    const html = await view();
    expect(html).toContain('data-intake-next="none"');
    expectNothingSent();
  });
});
