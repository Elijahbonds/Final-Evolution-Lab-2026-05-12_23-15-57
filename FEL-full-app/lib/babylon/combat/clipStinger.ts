// CLIP STINGER (lane/combat-hud) — the optional video that may open an ULTIMATE (owner 2026-12-17: "clips from higgsfield to create
// special moves and special finishers, ultimate attacks"; the coordinator's answer the owner took: the moves run in-engine on the
// player's own body; a generated clip only ever fills an AVATAR-FREE stinger — the partner powering up, the arena lighting up, an
// energy burst — because a clip cannot show the player's own character or the real opponent).
//
// The slot, not the clips: the files go in `public/clips/ultimates/<super id>.mp4` (docs/CLIPS.md is the owner's brief: one prompt per
// ultimate, the phone limits and the licence line). This ships with NO clips and `combat.clipStingers` at 0, so nothing is looked for.
// With the switch at 1 a mode asks for its own ultimate's file once, at load, from its own site (a same-origin <video>, no outside
// call, no dependency); a file that is not there fails quietly and the in-engine beat plays alone, as it does today.
//
// The rules a stinger keeps: at most STINGER_MAX_SEC, MUTED (no audio track is ever played; the element is muted and has no
// controls), skippable on any press (the mode routes its input to `skip()`), never under reduced motion, never over a paused game.

export const STINGER_MAX_SEC = 2;
/** Where the clips live, served from `public/`. */
export const CLIP_DIR = '/clips/ultimates/';
export const stingerUrl = (superId: string): string => `${CLIP_DIR}${encodeURIComponent(superId)}.mp4`;

/** What opens an ultimate: its clip, or the in-engine beat alone. Pure. */
export function stingerPlan(on: boolean, ready: boolean, reducedMotion: boolean): 'clip' | 'beat' {
  return on && ready && !reducedMotion ? 'clip' : 'beat';
}

/** How long a clip plays: its own length, never past the cap (a clip with no length read yet plays to the cap). Pure. */
export function stingerSec(durationSec: number): number {
  return Number.isFinite(durationSec) && durationSec > 0 ? Math.min(STINGER_MAX_SEC, durationSec) : STINGER_MAX_SEC;
}

/** The video element's attributes (pure, so a test can hold the "muted, inline, no controls" rule). */
export const STINGER_ATTRS: Readonly<Record<string, string>> = {
  muted: '', playsinline: '', 'webkit-playsinline': '', preload: 'auto', disablepictureinpicture: '', 'aria-hidden': 'true',
};

/**
 * One mode's stingers. `prepare` (switch on only) makes one hidden <video> per id; a file that loads is `ready`. `play` shows it over the
 * stage for at most STINGER_MAX_SEC and calls `done` when it ends, is skipped, or fails. Everything is a no-op with no DOM (a test, the
 * server).
 */
export class ClipStinger {
  private vids = new Map<string, HTMLVideoElement>();
  private readyIds = new Set<string>();
  private cur: { id: string; left: number; done: () => void } | null = null;

  constructor(private parent: HTMLElement | null) {}

  /** Look for these clips (call once at load, only with the switch on). */
  prepare(ids: readonly string[]): void {
    if (!this.parent || typeof document === 'undefined') return;
    for (const id of ids) {
      if (this.vids.has(id)) continue;
      const v = document.createElement('video');
      for (const [k, val] of Object.entries(STINGER_ATTRS)) v.setAttribute(k, val);
      v.muted = true; v.defaultMuted = true; v.controls = false; v.loop = false; v.volume = 0;
      v.setAttribute('data-fel-overlay', 'stinger');
      v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;z-index:31;display:none;background:#000;';
      v.addEventListener('loadeddata', () => { this.readyIds.add(id); });
      v.addEventListener('error', () => { this.readyIds.delete(id); });
      v.src = stingerUrl(id);
      this.parent.appendChild(v);
      this.vids.set(id, v);
    }
  }

  ready(id: string): boolean { return this.readyIds.has(id); }
  get playing(): boolean { return this.cur !== null; }

  /** Play `id`'s clip, then `done`. Returns false (and does not call `done`) when there is no clip to play. */
  play(id: string, done: () => void): boolean {
    const v = this.vids.get(id);
    if (!v || !this.readyIds.has(id)) return false;
    this.cur = { id, left: stingerSec(v.duration), done };
    v.currentTime = 0; v.muted = true; v.style.display = 'block';
    const p = v.play();
    if (p && typeof p.catch === 'function') p.catch(() => this.finish());   // autoplay refused: the beat plays alone
    return true;
  }

  /** Advance on the mode's real dt (the clip runs on the wall clock; the game is held while it plays). */
  step(dt: number): void {
    if (!this.cur) return;
    this.cur.left -= Math.max(0, dt);
    const v = this.vids.get(this.cur.id);
    if (this.cur.left <= 0 || (v && v.ended)) this.finish();
  }

  /** Any press skips it. */
  skip(): void { if (this.cur) this.finish(); }

  private finish(): void {
    const c = this.cur;
    if (!c) return;
    this.cur = null;
    const v = this.vids.get(c.id);
    if (v) { v.pause(); v.style.display = 'none'; }
    c.done();
  }

  dispose(): void {
    this.cur = null;
    for (const v of this.vids.values()) { v.pause(); v.removeAttribute('src'); v.load?.(); v.remove(); }
    this.vids.clear(); this.readyIds.clear();
  }
}
