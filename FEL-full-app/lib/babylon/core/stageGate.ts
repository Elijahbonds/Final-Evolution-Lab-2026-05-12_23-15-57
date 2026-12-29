/**
 * THE STAGE GATE (lane/travel, 2026-12-29; docs/WORLD-SEAMS.md): lets a place be BUILT while another is still being played, and take over
 * without a page change. A host that passes none (every sport, the Physics Arena, every page with world.seams at 0) runs exactly as before.
 *
 *   behind     (live = false) the mode loads into its own hidden canvas. It draws nothing, takes no input, starts by nothing, and leaves alone what
 *              the page has one of: the sound, the ready mark, the dev handles
 *   go live    open(): it plays from that moment (the stage then tells it what is held down)
 *   hand over  (handedOver = true, on the place being left) its teardown leaves those same things to the one now playing
 *
 * Its input bus is a line from the stage (lib/adventure/world/stage.ts ZoneBus): nothing comes down it while it is behind.
 */
export class StageGate {
  live = false;
  handedOver = false;
  private readonly waiting: Array<() => void> = [];
  /** Run now if the place is live, else the moment it goes live. */
  whenLive(fn: () => void): void { if (this.live) fn(); else this.waiting.push(fn); }
  open(): void { if (this.live) return; this.live = true; for (const f of this.waiting.splice(0)) f(); }
}
