// lib/soundtrack/client.ts — CREATOR SOUNDTRACK: the page's one player, and the small API other lanes mount.
//
// One line each, from the files their lanes hold (routed, never edited here):
//   boot-splash.tsx      setSoundtrackStage(props.phase)         every mode host's phase → loading / bed / end
//   ModeHarness.ts       enterBed() in firstInput(), exitBed() on teardown   (or a mode's `soundtrack: 'own'` → claimMusicFocus)
//   DanceMode / Academy  const release = claimMusicFocus('dance'); … release();
//   end-screen sideCards <NowPlayingCard />                      (components/soundtrack/now-playing-card.tsx)
//   DunkMode walk-out    resolveWalkOutSource(…) then playOnMusicBus(src.url, { gainDb: -7, who: 'walkout' })
//   boot-splash (hook)   useSoundtrackStage(props.phase)        (components/soundtrack/soundtrack-stage.tsx)
// Every export is a safe no-op on the server and before the dock has mounted.

import { SoundtrackPlayer, type PlayerEnv } from './player';
import { musicFocus, claimMusicFocus } from './focus';
import { stageForPhase } from './policy';
import { cachedSrc } from './cache';
import { readRunTrack } from './runTrack';
import type { SoundtrackCatalogue, SoundtrackStage, SoundtrackTrack } from './types';

export { claimMusicFocus };
/** The Dunk walk-out's catalogue source (routed: the Dunk lane mounts it). */
export { resolveWalkOutSource } from './walkout';
/** A clip (the walk-out) on the music bus, holding focus while it plays. */
export { playOnMusicBus } from './musicBusPlayer';

const PREFS_KEY = 'fel-soundtrack-prefs';
type SoundKitLike = { unlock(): void; graph(): { ctx: AudioContext; music: GainNode } | null };
let kit: SoundKitLike | null = null;
let kitLoad: Promise<SoundKitLike | null> | null = null;
let player: SoundtrackPlayer | null = null;

/** Load SoundKit ahead of the first tap (the tap must unlock its context synchronously). */
export function preloadSoundKit(): Promise<SoundKitLike | null> {
  kitLoad ??= import('@/lib/babylon/audio/SoundKit').then((m) => (kit = m.SoundKit as unknown as SoundKitLike)).catch(() => null);
  return kitLoad;
}

/** A 1 ms silent WAV: what the decks play inside the first gesture so iOS lets them play from script afterwards. */
export function silentWavDataUri(): string {
  const samples = 44, bytes = new Uint8Array(44 + samples * 2), v = new DataView(bytes.buffer);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 44100, true);
  v.setUint32(28, 88200, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples * 2, true);
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return `data:audio/wav;base64,${btoa(bin)}`;
}

function browserEnv(): PlayerEnv {
  return {
    createAudio: () => new Audio(),
    graph: async () => {
      const k = kit ?? await preloadSoundKit();
      if (!k) return null;
      k.unlock();
      const g = k.graph();
      return g ? { ctx: g.ctx, music: g.music } : null;
    },
    now: () => performance.now(),
    resolveSrc: (url) => cachedSrc(url, { saveData: saveDataOn() }),
    reportPlay: (trackId, heardSec) => {
      try {
        void fetch(`/api/v1/soundtrack/${encodeURIComponent(trackId)}/play`, {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ heardSec }), keepalive: true,
        }).catch(() => {});
      } catch { /* a play that is not counted is not an error */ }
    },
    runTrack: () => readRunTrack(),   // PIPELINES: the dock's "play this under my games" pick
    loadPrefs: () => { try { return JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}'); } catch { return {}; } },
    savePrefs: (p) => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* lasts the session */ } },
  };
}

export function saveDataOn(): boolean {
  try { return (navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData === true; } catch { return false; }
}

/** The page's player (created on first ask, in the browser only). */
export function getSoundtrackPlayer(): SoundtrackPlayer | null {
  if (typeof window === 'undefined') return null;
  if (!player) {
    player = new SoundtrackPlayer(browserEnv());
    player.setFocusHeld(musicFocus.count > 0);
    musicFocus.subscribe(() => player?.setFocusHeld(musicFocus.count > 0));
  }
  return player;
}

/** How long a tapped link's destination holds the soundtrack if the page never gets there (a drag that started on the link). */
export const HEADING_TIMEOUT_MS = 15_000;

/**
 * The first tap: unlock SoundKit's context and the decks inside the gesture, then let the soundtrack start.
 * FDB-2: `headingTo` is where that tap is navigating (the dock reads the tapped link). It is set BEFORE the unlock, so the tap
 * on /links' "Play FEL" — the way into /try — never starts a song on the way out; /try's own hold takes over once it lands.
 */
export function unlockSoundtrackFromGesture(headingTo: string | null = null): void {
  const p = getSoundtrackPlayer();
  if (!p) return;
  try { kit?.unlock(); } catch { /* the harness unlocks it on a game's first input anyway */ }
  if (headingTo) {
    p.headTo(headingTo);
    setTimeout(() => { if (p.conditions.headingTo === headingTo) p.headTo(null); }, HEADING_TIMEOUT_MS);
  }
  p.primeFromGesture(silentWavDataUri());
}

/** FDB-2: the guest's first dunk is in — DunkMode's contest set calls this at its `fel:dunk1-in` mark; /try's soundtrack starts. */
export function soundtrackFirstDunkIn(): void {
  getSoundtrackPlayer()?.setFirstDunkIn(true);
}

/** A host's phase ('loading' | 'ready' | 'playing' | 'ended' | …) or a stage; null hands the stage back to the page. */
export function setSoundtrackStage(phaseOrStage: string | null): void {
  const p = getSoundtrackPlayer();
  if (!p) return;
  if (phaseOrStage === null) { p.requestStage(null); return; }
  const stages: SoundtrackStage[] = ['menu', 'loading', 'bed', 'end', 'off'];
  p.requestStage((stages as string[]).includes(phaseOrStage) ? phaseOrStage as SoundtrackStage : stageForPhase(phaseOrStage));
}

/** quality pass 28 (audio.cityRadioOn): the city's radios scale the soundtrack's level by distance; null hands it back (× 1).
 *  Never builds the player: with none on the page there is nothing to scale. */
export function setSoundtrackWorldGain(k: number | null): void { player?.setWorldGain(k); }

/** In-game bed: the harness calls this on a mode's first input… */
export const enterBed = (): void => setSoundtrackStage('bed');
/** …and this on teardown. */
export const exitBed = (): void => setSoundtrackStage(null);

/** How long one read of the catalogue answers every asker on the page (the route itself is CDN-cached 5 min). */
const CATALOGUE_TTL_MS = 5 * 60_000;
let catalogueRead: { at: number; p: Promise<SoundtrackTrack[] | null> } | null = null;
/**
 * FIRST-DUNK-BUDGET (2026-10-17): the soundtrack catalogue, read ONCE for the page (and again after CATALOGUE_TTL_MS). The dock and
 * the Dunk walk-out each fetched /api/v1/soundtrack on every /try run. Null when the read failed (a failure is not remembered).
 */
export function fetchSoundtrackTracks(): Promise<SoundtrackTrack[] | null> {
  const t = Date.now();
  if (catalogueRead && t - catalogueRead.at < CATALOGUE_TTL_MS) return catalogueRead.p;
  const p = fetch('/api/v1/soundtrack').then((r) => (r.ok ? r.json() : null)).then((c: SoundtrackCatalogue | null) => (Array.isArray(c?.tracks) ? c!.tracks : null)).catch(() => null);
  const read = { at: t, p };
  catalogueRead = read;
  void p.then((tracks) => { if (!tracks && catalogueRead === read) catalogueRead = null; });
  return p;
}
