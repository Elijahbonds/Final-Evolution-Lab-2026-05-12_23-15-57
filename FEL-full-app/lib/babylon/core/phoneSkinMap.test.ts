// lane/phone-skin2048: the phone's 2048 KTX2 skin map — which file, when a phone may wear it, and the runtime's swap and fallbacks
// (a fake scene: the real decode is measured by scripts/probes/phone-ktx2/closeup.mjs on the rig).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PHONE_SKIN_2048, phoneSkin2048On, phoneSkinAlbedo, phoneSkinFirstDunkIn, phoneSkinStates, phoneSkinWaitsForDunk1, resetPhoneSkinDunk1ForTests, type MakeTexture } from './phoneSkinMap';
import { PHONE_SKIN_ENCODE, compressedSkinOk, isCompressedFormat, phoneSkinKtx2Url } from './phoneSkinUrl';
import { SKIN_DETAIL_NORMAL, SKIN_LIBRARY } from './skinLibrary';
import { skinMapUrl } from './playerIdentity';
import { ktx2Header, ktx2PhoneBytes } from './textureBytes';

const PUB = join(process.cwd(), 'public');

describe('phoneSkinUrl (pure)', () => {
  it('names the 2048 KTX2 of every skin library map, and nothing else', () => {
    expect(phoneSkinKtx2Url('/models/skins/light-male.jpg')).toBe('/models/skins/light-male-2048.ktx2');
    expect(phoneSkinKtx2Url('/models/skins/dark-female.jpg')).toBe('/models/skins/dark-female-2048.ktx2');
    expect(phoneSkinKtx2Url('/models/skins/light-male-1024.jpg')).toBeNull();
    expect(phoneSkinKtx2Url(SKIN_DETAIL_NORMAL)).toBeNull();
    expect(phoneSkinKtx2Url('/models/other/light-male.jpg')).toBeNull();
    for (const s of SKIN_LIBRARY) expect(phoneSkinKtx2Url(s.albedo), s.key).toBe(`/models/skins/${s.key}-2048.ktx2`);
    // skinMapUrl (the tier rule) passes a .ktx2 url through untouched
    expect(skinMapUrl('/models/skins/light-male-2048.ktx2', 'mobile')).toBe('/models/skins/light-male-2048.ktx2');
  });
  it('a GPU takes the map compressed with any of the decoder\'s UASTC targets; with none it keeps the JPEG', () => {
    for (const cap of ['astc', 'bptc', 'etc2', 'etc1', 's3tc', 'pvrtc']) expect(compressedSkinOk({ [cap]: {} }), cap).toBe(true);
    expect(compressedSkinOk({ astc: null, bptc: null, etc2: null, etc1: null, s3tc: null, pvrtc: null })).toBe(false);
    expect(compressedSkinOk(null)).toBe(false);
  });
  it('a compressed GL format is one under 4 bytes a pixel', () => {
    expect(isCompressedFormat(0x93b0)).toBe(true);   // ASTC 4x4
    expect(isCompressedFormat(0x9278)).toBe(true);   // ETC2 RGBA
    expect(isCompressedFormat(0x8e8c)).toBe(true);   // BC7
    expect(isCompressedFormat(5)).toBe(false);       // Babylon RGBA
    expect(isCompressedFormat(0x8058)).toBe(false);  // RGBA8
    expect(isCompressedFormat(undefined)).toBe(false);
  });
});

describe('the shipped files (scripts/probes/phone-ktx2/skin-ktx2.mts --ship)', () => {
  it('every skin of the library has its 2048² UASTC KTX2 with mips, priced on a phone at what its 1024 JPEG costs', () => {
    for (const s of SKIN_LIBRARY) {
      const f = join(PUB, phoneSkinKtx2Url(s.albedo)!.replace(/^\//, ''));
      expect(existsSync(f), f).toBe(true);
      const b = new Uint8Array(readFileSync(f));
      const h = ktx2Header(b)!;
      expect([h.width, h.height, h.colorModel, h.levels > 1], s.key).toEqual([2048, 2048, 166, true]);   // 166 = UASTC
      // 2048² at 1 B/px ×1.33 = the 1024² JPEG at 4 B/px ×1.33
      expect(ktx2PhoneBytes(b), s.key).toBeCloseTo(1024 * 1024 * 4 * 1.33, 0);
      expect(b.byteLength, s.key).toBeLessThan(3 * 1048576);   // a download a phone can take: ~2.3 MB each
    }
    expect(PHONE_SKIN_ENCODE).toBe('uastc-rdo:1');
  });
  it('the skins manifest names each KTX2 at the URL the runtime loads (the credits guard covers the folder by the manifest)', () => {
    const m = JSON.parse(readFileSync(join(PUB, 'models/skins/manifest.json'), 'utf8')) as { skins: { key: string; albedo: string; albedoKtx2?: string }[] };
    expect(m.skins.map((s) => s.key).sort()).toEqual(SKIN_LIBRARY.map((s) => s.key).sort());
    for (const s of m.skins) expect(s.albedoKtx2, s.key).toBe(phoneSkinKtx2Url(s.albedo));
  });
});

// ── the runtime, on a fake scene ──
interface FakeTex { url: string; invertY: boolean; coordinatesIndex: number; level: number; uScale: number; vScale: number; uOffset: number; vOffset: number; metadata: unknown; ready: boolean; disposed: boolean; format: number | null;
  isReady(): boolean; dispose(): void; getInternalTexture(): { format: number } | null; onLoadObservable: { addOnce(f: () => void): void }; _onLoad: (() => void)[] }
function fakeTex(url: string, o: Partial<FakeTex> = {}): FakeTex {
  const t: FakeTex = { url, invertY: false, coordinatesIndex: 0, level: 1, uScale: 1, vScale: 1, uOffset: 0, vOffset: 0, metadata: null, ready: true, disposed: false, format: 5, _onLoad: [],
    isReady() { return this.ready; }, dispose() { this.disposed = true; }, getInternalTexture() { return this.format === null ? null : { format: this.format }; },
    onLoadObservable: { addOnce: (f) => { t._onLoad.push(f); } }, ...o };
  return t;
}
function fakeScene(caps: Record<string, unknown> = { astc: {} }) {
  const whenReady: (() => void)[] = [];
  return { materials: [] as { name: string; albedoTexture: unknown }[], getEngine: () => ({ getCaps: () => caps }), isDisposed: false, whenReady,
    executeWhenReady(f: () => void) { whenReady.push(f); }, ready() { whenReady.splice(0).forEach((f) => f()); } };
}
const SKIN_URL = '/models/skins/light-male.jpg';
function rig(caps?: Record<string, unknown>, jpegOpts: Partial<FakeTex> = {}) {
  const scene = fakeScene(caps);
  const jpeg = fakeTex('/models/skins/light-male-1024.jpg', { coordinatesIndex: 0, level: 1, ...jpegOpts });
  const made: { url: string; tex: FakeTex; onLoad: () => void; onError: (w?: string) => void }[] = [];
  const make = ((url: string, onLoad: () => void, onError: (w?: string) => void) => { const tex = fakeTex(url, { ready: false, format: null }); made.push({ url, tex, onLoad, onError }); return tex; }) as unknown as MakeTexture;
  const released: unknown[] = [];
  const jpegCalls = { n: 0 };
  const wear = () => phoneSkinAlbedo(scene as never, SKIN_URL, () => { jpegCalls.n++; return jpeg as never; }, make, (j) => released.push(j)) as unknown as FakeTex;
  return { scene, jpeg, made, released, wear, jpegCalls };
}

describe('phoneSkinAlbedo (the runtime)', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); resetPhoneSkinDunk1ForTests(); });
  it('the knob ships as measured, read through feel()', () => {
    expect(phoneSkin2048On(0)).toBe(false); expect(phoneSkin2048On(1)).toBe(true); expect(phoneSkin2048On()).toBe(PHONE_SKIN_2048 >= 0.5);
  });
  it('wears the JPEG first, then every material wearing it switches to the KTX2 once it is on the GPU compressed; the JPEG is released', () => {
    vi.useFakeTimers();
    const r = rig();
    const a = { name: 'skin_a', albedoTexture: r.wear() }; const b = { name: 'skin_b', albedoTexture: r.wear() }; const other = { name: 'kit', albedoTexture: fakeTex('/x.png') };
    r.scene.materials.push(a, b, other);
    expect(a.albedoTexture).toBe(r.jpeg); expect(b.albedoTexture).toBe(r.jpeg);
    expect(r.made.length).toBe(0);   // nothing loads before the scene is ready (the mode's READY is never held back)
    r.scene.ready();
    expect(r.made.map((m) => m.url)).toEqual(['/models/skins/light-male-2048.ktx2']);   // one load per scene and skin
    expect((r.made[0].tex.metadata as { felReadableTwin: string }).felReadableTwin).toBe('/models/skins/light-male-1024.jpg');
    expect(phoneSkinStates(r.scene as never)['/models/skins/light-male-2048.ktx2'].state).toBe('loading');
    r.made[0].tex.format = 0x93b0; r.made[0].tex.ready = true; r.made[0].onLoad();
    expect(a.albedoTexture).toBe(r.made[0].tex); expect(b.albedoTexture).toBe(r.made[0].tex); expect(other.albedoTexture).not.toBe(r.made[0].tex);
    expect(r.released).toEqual([r.jpeg]);
    vi.runAllTimers();
    expect(r.jpeg.disposed).toBe(true);
    // a body put on later wears the KTX2 at once, and never loads the JPEG again
    const n = r.jpegCalls.n;
    expect(r.wear()).toBe(r.made[0].tex); expect(r.jpegCalls.n).toBe(n);
    expect(phoneSkinStates(r.scene as never)['/models/skins/light-male-2048.ktx2'].state).toBe('ready');
  });
  it('keeps the JPEG for good when the file fails to load or decode', () => {
    const r = rig(); const a = { name: 'skin', albedoTexture: r.wear() }; r.scene.materials.push(a); r.scene.ready();
    r.made[0].onError('404');
    expect(a.albedoTexture).toBe(r.jpeg); expect(r.jpeg.disposed).toBe(false); expect(r.released).toEqual([]);
    expect(r.wear()).toBe(r.jpeg); expect(r.made.length).toBe(1);
    expect(phoneSkinStates(r.scene as never)['/models/skins/light-male-2048.ktx2']).toEqual({ state: 'failed', why: '404' });
  });
  it('keeps the JPEG when the map came up uncompressed (RGBA), and drops the KTX2', () => {
    const r = rig(); const a = { name: 'skin', albedoTexture: r.wear() }; r.scene.materials.push(a); r.scene.ready();
    r.made[0].tex.format = 5; r.made[0].onLoad();
    expect(a.albedoTexture).toBe(r.jpeg); expect(r.made[0].tex.disposed).toBe(true);
    expect(phoneSkinStates(r.scene as never)['/models/skins/light-male-2048.ktx2'].why).toBe('uploaded uncompressed');
  });
  it('never loads the KTX2 on a GPU without a compressed format, or for a flipped map', () => {
    const r = rig({ astc: null, bptc: null, etc2: null, etc1: null, s3tc: null, pvrtc: null });
    r.scene.ready(); expect(r.wear()).toBe(r.jpeg); expect(r.made.length).toBe(0);
    expect(phoneSkinStates(r.scene as never)['/models/skins/light-male-2048.ktx2'].why).toBe('no compressed texture format');
    const f = rig(undefined, { invertY: true });
    expect(f.wear()).toBe(f.jpeg); f.scene.ready(); expect(f.made.length).toBe(0);
  });
  it('a material that wears something else by the time the KTX2 is ready (a paint composite) is left alone', () => {
    vi.useFakeTimers();
    const r = rig(); const a = { name: 'skin', albedoTexture: r.wear() as unknown }; r.scene.materials.push(a); r.scene.ready();
    const composite = fakeTex('paint'); a.albedoTexture = composite;
    r.made[0].tex.format = 0x93b0; r.made[0].onLoad();
    expect(a.albedoTexture).toBe(composite);
    vi.runAllTimers(); expect(r.jpeg.disposed).toBe(true);
  });
  it('a JPEG still loading is disposed only once it has loaded (a paint layer reading it has read it)', () => {
    vi.useFakeTimers();
    const r = rig(undefined, { ready: false }); const a = { name: 'skin', albedoTexture: r.wear() }; r.scene.materials.push(a); r.scene.ready();
    r.made[0].tex.format = 0x93b0; r.made[0].onLoad();
    vi.runAllTimers(); expect(r.jpeg.disposed).toBe(false);
    r.jpeg.ready = true; r.jpeg._onLoad.forEach((f) => f()); vi.runAllTimers(); expect(r.jpeg.disposed).toBe(true);
  });
  it('/try (FDB-4): the KTX2 waits for the first dunk, so it is never in the guest\'s bar before dunk 1; every other page loads it once ready', () => {
    expect(phoneSkinWaitsForDunk1('/try', false)).toBe(true);
    expect(phoneSkinWaitsForDunk1('/try', true)).toBe(false);
    expect(phoneSkinWaitsForDunk1('/play/dunk', false)).toBe(false);
    expect(phoneSkinWaitsForDunk1(null, false)).toBe(false);
    vi.stubGlobal('location', { pathname: '/try' });
    const r = rig(); const a = { name: 'skin', albedoTexture: r.wear() }; r.scene.materials.push(a);
    r.scene.ready();
    expect(r.made.length).toBe(0);   // ready, but no dunk yet: the guest dunks in the JPEG
    expect(a.albedoTexture).toBe(r.jpeg);
    phoneSkinFirstDunkIn();
    expect(r.made.map((m) => m.url)).toEqual(['/models/skins/light-male-2048.ktx2']);
    phoneSkinFirstDunkIn();   // the contest's later sets do not start it twice
    expect(r.made.length).toBe(1);
    // after dunk 1, a new scene on /try (DUNK AGAIN) loads it once ready, as anywhere else
    const r2 = rig(); r2.wear(); r2.scene.ready();
    expect(r2.made.length).toBe(1);
  });
  it('a held /try load of a scene disposed before dunk 1 never starts', () => {
    vi.stubGlobal('location', { pathname: '/try' });
    const r = rig(); r.wear(); r.scene.ready();
    r.scene.isDisposed = true;
    phoneSkinFirstDunkIn();
    expect(r.made.length).toBe(0);
  });
});
