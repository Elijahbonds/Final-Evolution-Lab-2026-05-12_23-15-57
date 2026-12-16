// phoneSkinMap — knob `art.phoneSkin2048`: phones wear the skin library's 2048² map as a KTX2 (lane/phone-skin2048, 2026-12-15).
//
// On a phone the player's face is drawn from the skin library's map, put on at runtime (playerIdentity applySkinMap): today the 1024²
// JPEG twin (`<key>-1024.jpg`, 4 B/px on the GPU, 5.3 MB with mips). lane/phone-ktx2 measured the 2048² map as a UASTC KTX2 at the
// same GPU cost (1 B/px as ASTC 4×4 / BC7 / ETC2 RGBA) and sharper on the phone face (49.6 against 48.4 dB to desktop). The files:
// `public/models/skins/<key>-2048.ktx2` (scripts/probes/phone-ktx2/skin-ktx2.mts --ship), `phoneSkinUrl.ts` names them.
//
// HOW IT LOADS, so it can never cost the player a face or the game its start: the body wears the JPEG first, exactly as today; the
// KTX2 starts loading once the scene is ready (scene.executeWhenReady: it never holds the mode's READY back, and its bytes come after
// the first load), and only once it is on the GPU, compressed, does every material in the scene that wears that JPEG switch to it, and
// the JPEG is released. It stays on the JPEG, for good in that scene, when:
//   - the GPU has no compressed format the decoder can give a UASTC map (it would upload 22 MB of RGBA: phoneSkinUrl.compressedSkinOk);
//   - the file fails to load or decode (the Texture's onError: a 404, a decoder or worker failure);
//   - the map came up uncompressed after all (its GL format, phoneSkinUrl.isCompressedFormat);
//   - the JPEG was put on flipped (invertY: a compressed map cannot be flipped on upload; every MakeHuman body is glTF, invertY false).
// A paint layer (creator paint) reads the skin map's pixels, which a compressed map cannot give: the KTX2 carries its JPEG twin's url
// (`metadata.felReadableTwin`) and renderPaint reads that instead (the same pixels it read before).
// /TRY'S FIRST DUNK FIRST (FDB-4: the guest's bar of record, < 8,000,000 B before dunk 1, measured 7,784,430 B): on /try the KTX2
// waits until the first dunk is in (DunkMode's contest set → phoneSkinFirstDunkIn, the moment the soundtrack waits for too), so its
// 2.38 MB is never in that bar; the guest dunks in the 1024 JPEG, as before, and the face sharpens after. Every other page as above.
import type { Material, Scene, Texture } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { FIRST_DUNK_PATH } from '@/lib/soundtrack/policy';
import { compressedSkinOk, isCompressedFormat, phoneSkinKtx2Url } from './phoneSkinUrl';
import { useSelfHostedKtx2 } from './ktx2Decoder';

/** Knob `art.phoneSkin2048`: 1 = phones wear the 2048² KTX2 skin map; 0 = the 1024² JPEG, as before. SHIPS 1, measured (FEEL-PANEL
 *  "phone-skin2048"): the phone face closer to desktop in every close-up crop (upright 47.8 → 50.9 dB, control 50.7; the stubble and
 *  pores visible at native pixels), every swept phone row inside with the same draws, meshes and GPU texture MB (1v1 133.2 at both),
 *  first load +2.45 MB on a 1v1 (one 2.38 MB file: only the player wears the skin library). 0 = the 1024 JPEG. */
export const PHONE_SKIN_2048 = 1;
/** Pure: the knob's value → on. */
export function phoneSkin2048On(v: number = feel('art.phoneSkin2048', PHONE_SKIN_2048)): boolean { return v >= 0.5; }

/** Pure: the KTX2 waits for the first dunk on this page (/try, until dunk 1 is in). */
export function phoneSkinWaitsForDunk1(pathname: string | null | undefined, dunk1In: boolean): boolean {
  return !dunk1In && pathname === FIRST_DUNK_PATH;
}
let dunk1In = false;
const heldStarts: (() => void)[] = [];
/** DunkMode: the first dunk is in (with soundtrackFirstDunkIn). The KTX2 loads held on /try start now. */
export function phoneSkinFirstDunkIn(): void {
  if (dunk1In) return;
  dunk1In = true;
  for (const go of heldStarts.splice(0)) go();
}
/** Tests only: back to a page where no dunk is in yet. */
export function resetPhoneSkinDunk1ForTests(): void { dunk1In = false; heldStarts.length = 0; }
function pagePath(): string | null { try { return typeof location !== 'undefined' ? location.pathname : null; } catch { return null; } }

/** Builds the KTX2 texture (playerIdentity passes `new Texture(url, scene, false, invertY, TRILINEAR, onLoad, onError)`). */
export type MakeTexture = (url: string, onLoad: () => void, onError: (why?: string) => void) => Texture;
type State = 'loading' | 'ready' | 'failed';
interface Entry { state: State; tex: Texture | null; jpeg: Texture | null; why?: string }
const perScene = new WeakMap<object, Map<string, Entry>>();

/** What happened to each phone skin map in this scene (a probe and the diag read it). */
export function phoneSkinStates(scene: Scene): Record<string, { state: State; why?: string }> {
  const m = perScene.get(scene); const out: Record<string, { state: State; why?: string }> = {};
  if (m) for (const [k, e] of m) out[k] = { state: e.state, ...(e.why ? { why: e.why } : {}) };
  return out;
}

type AlbedoMat = Material & { albedoTexture?: Texture | null };
function wearers(scene: Scene, t: Texture): AlbedoMat[] { return (scene.materials as AlbedoMat[]).filter((m) => m.albedoTexture === t); }

/** The skin map a phone body wears for the skin library map `albedoUrl` (desktop's 2048² url): the KTX2 once it is ready in this scene,
 *  else the JPEG (`jpeg()`: playerIdentity's cached `-1024.jpg` texture; called only when the KTX2 is not ready, so a released JPEG is
 *  never loaded again), starting the KTX2's load the first time. `release(jpeg)` drops the JPEG from the caller's cache before it is
 *  disposed. Call it only with the knob on, on the mobile tier. */
export function phoneSkinAlbedo(scene: Scene, albedoUrl: string, jpeg: () => Texture, make: MakeTexture, release: (jpeg: Texture) => void): Texture {
  const url = phoneSkinKtx2Url(albedoUrl);
  if (!url) return jpeg();
  let map = perScene.get(scene); if (!map) { map = new Map(); perScene.set(scene, map); }
  const had = map.get(url);
  if (had?.state === 'ready' && had.tex) return had.tex;
  const j = jpeg();
  if (had) return j;
  const e: Entry = { state: 'loading', tex: null, jpeg: j };
  map.set(url, e);
  if (j.invertY) { e.state = 'failed'; e.why = 'flipped map (invertY)'; return j; }
  if (!compressedSkinOk(scene.getEngine().getCaps() as never)) { e.state = 'failed'; e.why = 'no compressed texture format'; return j; }
  const start = () => {
    if (e.state !== 'loading' || scene.isDisposed) return;
    useSelfHostedKtx2();
    let t: Texture | null = null;
    const fail = (why: string) => {
      if (e.state !== 'loading') return;
      e.state = 'failed'; e.why = why; e.tex = null;
      try { t?.dispose(); } catch { /* already gone */ }
    };
    let loaded = false;
    const check = () => {
      if (e.state !== 'loading' || !t) return;
      if (!isCompressedFormat(t.getInternalTexture()?.format)) { fail('uploaded uncompressed'); return; }
      e.state = 'ready'; e.tex = t;
      swapIn(scene, e, release);
    };
    // a map Babylon already holds may call back before the constructor returns: checked once `t` is set
    t = make(url, () => { loaded = true; check(); }, (why) => fail(why || 'load error'));
    t.metadata = { ...((t.metadata as object | null) ?? {}), felReadableTwin: j.url };
    if ((e.state as State) === 'failed') { try { t.dispose(); } catch { /* already gone */ } } else if (loaded) check();
  };
  const go = () => { if (phoneSkinWaitsForDunk1(pagePath(), dunk1In)) heldStarts.push(start); else start(); };
  if (typeof scene.executeWhenReady === 'function') scene.executeWhenReady(go); else go();
  return j;
}

/** Every material wearing the JPEG switches to the KTX2 (the same UV set and level), and the JPEG is released once loaded (so a paint
 *  layer that is reading it has read it) and worn by nothing. */
function swapIn(scene: Scene, e: Entry, release: (jpeg: Texture) => void): void {
  const j = e.jpeg, k = e.tex; if (!j || !k) return;
  k.coordinatesIndex = j.coordinatesIndex; k.level = j.level;
  k.uScale = j.uScale; k.vScale = j.vScale; k.uOffset = j.uOffset; k.vOffset = j.vOffset;
  for (const m of wearers(scene, j)) m.albedoTexture = k;
  e.jpeg = null;
  release(j);
  const drop = () => setTimeout(() => { if (!wearers(scene, j).length) j.dispose(); }, 0);
  if (j.isReady()) drop(); else j.onLoadObservable.addOnce(drop);
}
