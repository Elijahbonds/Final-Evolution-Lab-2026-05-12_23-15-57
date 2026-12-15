// lane/hoops-sound: the PLAY-BY-PLAY level — saved on the device, clamped, a broken save reads as the default; the live store the
// MIX panel listens to.
import { afterEach, describe, expect, it } from 'vitest';
import { courtShowLive, DEFAULT_PBP_LEVEL, PBP_LEVEL_KEY, pbpLevel, resetPbpLevelCache, setCourtShowLive, setPbpLevel, subscribeCourtShowLive } from './pbpLevel';

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); },
  clear: () => store.clear(), key: () => null, length: 0,
} as Storage;

describe('pbpLevel', () => {
  afterEach(() => { store.clear(); resetPbpLevelCache(); });
  it('the default with nothing saved, or a save that will not parse', () => {
    expect(pbpLevel()).toBe(DEFAULT_PBP_LEVEL);
    store.set(PBP_LEVEL_KEY, '{oops'); resetPbpLevelCache();
    expect(pbpLevel()).toBe(DEFAULT_PBP_LEVEL);
    store.set(PBP_LEVEL_KEY, '"loud"'); resetPbpLevelCache();
    expect(pbpLevel()).toBe(DEFAULT_PBP_LEVEL);
  });
  it('a set is clamped to 0..1, kept, and read back after a reload', () => {
    expect(setPbpLevel(0.4)).toBe(0.4);
    expect(setPbpLevel(3)).toBe(1);
    expect(setPbpLevel(-1)).toBe(0);
    resetPbpLevelCache();
    expect(pbpLevel()).toBe(0);
    expect(store.get(PBP_LEVEL_KEY)).toBe('0');
  });
  it('the live store tells the MIX panel what is playing', () => {
    let n = 0; const off = subscribeCourtShowLive(() => { n++; });
    setCourtShowLive({ music: true, pbp: true });
    expect(courtShowLive()).toEqual({ music: true, pbp: true });
    setCourtShowLive({ music: false, pbp: false });
    off(); setCourtShowLive({ music: true, pbp: false });
    expect(n).toBe(2);
  });
});
