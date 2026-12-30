// quality pass 30 (wave 8), item #59, owner 2026-12-28: the muscle map's one server read (the sets logged for a coach) is made only
// when the page says `coachRows`, which it says only for a verified adult (lib/mirror-loop/strainCoachRowsPage.test.tsx). Here the
// panel is MOUNTED so its effects run (tests/helpers/hookRuntime.ts: there is no DOM in this suite), with a fetch handed in, and
// the calls are counted. NO SCREEN WAS SEEN.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (importOriginal) => (await import('@/tests/helpers/hookRuntime')).hookedReact(await importOriginal()));
const sw = vi.hoisted(() => ({ on: true }));
vi.mock('@/lib/mirror-loop/switches', async (orig) => ({ ...(await orig<typeof import('@/lib/mirror-loop/switches')>()), strainMapOn: () => sw.on }));

import { mount } from '@/tests/helpers/hookRuntime';
import { COACH_TODAY_API } from '@/lib/mirror-loop/strainCoachRows';
import type { StrainStorage } from '@/lib/mirror-loop/strainMap';
import { StrainMapPanel } from './strain-map';

const flush = async () => { for (let i = 0; i < 6; i++) await new Promise<void>((r) => queueMicrotask(r)); };
const memory = (): StrainStorage & { writes: number } => {
  const m = new Map<string, string>();
  const st = { writes: 0, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { st.writes += 1; m.set(k, v); } };
  return st;
};
const fetchSpy = () => vi.fn(async () => ({ ok: true, json: async () => ({ program: null, today: null, open: null }) }) as unknown as Response);
type Props = Parameters<typeof StrainMapPanel>[0];
async function run(props: Props) {
  const m = mount(() => StrainMapPanel(props));
  await flush();
  const drawn = m.tree !== null;
  m.unmount();
  return drawn;
}

beforeEach(() => { sw.on = true; });

describe('#59 the map reads the coach rows only when the page says so (a verified adult)', () => {
  it('an under-18 or an unknown age (coachRows false, or not given at all): the map is drawn and NO request is made', async () => {
    for (const coachRows of [false, undefined] as const) {
      const f = fetchSpy();
      const store = memory();
      const drawn = await run({ store, fetchImpl: f as unknown as typeof fetch, ...(coachRows === undefined ? {} : { coachRows }) });
      expect(drawn, String(coachRows)).toBe(true);                    // the device-only map is still theirs
      expect(f, String(coachRows)).not.toHaveBeenCalled();
      expect(store.writes).toBe(0);
    }
  });

  it('the browser\'s own fetch is not reached for either: with no fetch handed in and no test store, nothing is requested', async () => {
    const real = vi.fn(async () => ({ ok: false, json: async () => null }) as unknown as Response);
    vi.stubGlobal('fetch', real);
    try {
      await run({});
      await run({ coachRows: false });
      expect(real).not.toHaveBeenCalled();
      await run({ coachRows: true });                                // the control: this is the path that does reach it
      expect(real).toHaveBeenCalledTimes(1);
    } finally { vi.unstubAllGlobals(); }
  });

  it('a verified adult (coachRows true): exactly one GET of the athlete\'s own Today, nothing sent with it', async () => {
    const f = fetchSpy();
    await run({ store: memory(), fetchImpl: f as unknown as typeof fetch, coachRows: true });
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0]).toEqual([COACH_TODAY_API, { cache: 'no-store' }]);
  });

  it('the map switched off: nothing drawn and no request, even with coachRows true', async () => {
    sw.on = false;
    const f = fetchSpy();
    expect(await run({ store: memory(), fetchImpl: f as unknown as typeof fetch, coachRows: true })).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
});
