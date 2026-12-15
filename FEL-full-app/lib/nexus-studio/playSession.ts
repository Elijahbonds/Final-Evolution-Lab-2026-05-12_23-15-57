// PLAY HERE (finish pass phase 9; docs/NEXUS-ROADMAP.md §2.4, docs/NEXUS-STUDIO.md §15). The Studio runs the target's REAL mode
// in its own viewport, from the venue it has open, in memory — no new tab, no storage hand-off — and an edit made while the round
// runs reaches it on the next frame (or restarts the round, and says so, when the mode cannot take it live).
//
// WHY runMode NOW, when the editor's stage avoided it (NEXUS-STUDIO §4.1): the stage is an editor — it must not have a READY gate,
// a session card, a load watchdog or a perf guard moving the budget meter under the creator. A play IS a round, so it gets all
// of them, as the mode's own page would; what it must not have is a SESSION's consequences:
//   - the result sink and the card sink are no-ops: nothing is posted anywhere (no /api/sessions, arena, wallet, PRQ, score);
//   - `editorPlay` tells the harness not to write the creator record (session, completion, time) — the one write it makes;
//   - the venue reaches the mode through runtime.ts's in-memory source, which only /studio can set and which no competitive
//     run reads;
//   - the READY gate is passed for the creator (they pressed Play here); the watchdog and the perf guard run as in a game.
// This file imports no session, arena, wallet or score module (playHere.test.ts holds its import graph off them).

import type { ModeDefinition, ModePhase, HudValue } from '../babylon/core/ModeHarness';
import type { InputBus as InputBusT } from '../babylon/core/InputBus';
import type { StudioVenueExport } from './exportVenue';
import { livePlan, RESTART_COPY, type LivePlan, type RestartWhy } from './playHere';

/** The mode a target plays (the one its production page plays: the live tiebreak is Tennis's variant, TENNIS-TIEBREAK-FOLD). */
export const PLAY_HERE_MODES: Readonly<Record<string, () => Promise<ModeDefinition>>> = {
  tiebreak: async () => (await import('../babylon/modes/TennisMode')).TennisTiebreakMode,
  football: async () => (await import('../babylon/modes/FootballRushMode')).FootballRushMode,
  volleyball: async () => (await import('../babylon/modes/VolleyballMode')).VolleyballMode,
  derby: async () => (await import('../babylon/modes/precisionModes')).DerbyMode,
};

export interface PlayEvents {
  onPhase?(p: ModePhase, detail?: number | string): void;
  onHud?(h: Record<string, HudValue>): void;
  /** The round must restart for this edit (the host mounts a FRESH canvas — a disposed engine's canvas never draws again —
   *  and calls start on it). `text` is what the Studio says on screen. */
  onRestart?(why: RestartWhy, text: string): void;
  onError?(message: string): void;
}

/** What the rig and the tests read (window.__NEXUS_STUDIO_PLAY__ in a dev build or an agent run). */
export interface PlayStats { round: number; swaps: number; restarts: number; phase: ModePhase | 'stopped'; lastPlan: LivePlan | null; hud: Record<string, HudValue> }

export class StudioPlaySession {
  private stopRun: (() => void) | null = null;
  private exp: StudioVenueExport | null = null;
  private bus: InputBusT | null = null;
  private starting = 0;
  /** The runtime module, once a round has loaded it: an edit then swaps in the same task (no promise between it and the frame). */
  private rt: typeof import('./runtime') | null = null;
  readonly stats: PlayStats = { round: 0, swaps: 0, restarts: 0, phase: 'stopped', lastPlan: null, hud: {} };

  constructor(private ev: PlayEvents = {}) {}

  /** The bus the round reads (the touch deck emits into it). */
  get input(): InputBusT | null { return this.bus; }
  get venue(): StudioVenueExport | null { return this.exp; }

  /** Start a round of `exp`'s target mode on `canvas` (a fresh canvas each round). Resolves when the mode is mounted. */
  async start(canvas: HTMLCanvasElement, exp: StudioVenueExport): Promise<void> {
    this.stopRound();
    const ticket = ++this.starting;
    const load = PLAY_HERE_MODES[exp.target];
    if (!load) { this.ev.onError?.('This venue has no game to play it in yet.'); return; }
    const runtime = await import('./runtime');
    this.rt = runtime;
    if (!runtime.setStudioLiveVenue(exp)) { this.ev.onError?.('Play here runs on the Studio page only.'); return; }
    this.exp = exp;
    const [{ runMode }, { InputBus }, def] = await Promise.all([import('../babylon/core/ModeHarness'), import('../babylon/core/InputBus'), load()]);
    if (ticket !== this.starting) return;   // stopped (or restarted) while the mode's code loaded
    const bus = new InputBus();
    this.bus = bus;
    this.stats.round++;
    this.stats.phase = 'loading';
    this.stats.hud = {};
    let started = false;
    try {
      const stop = await runMode(def, {
        canvas, input: bus, editorPlay: true,
        resultSink: async () => undefined,   // never a real session: a round's end is shown, never sent
        cardSink: async () => undefined,
        onPhase: (p, d) => {
          if (ticket !== this.starting) return;
          this.stats.phase = p;
          // the creator pressed Play here: the READY gate is passed for them, once
          if (p === 'ready' && !started) { started = true; setTimeout(() => { if (ticket === this.starting) bus.emit({ t: 'button', btn: 'START', pressed: true }); }, 0); }
          this.ev.onPhase?.(p, d);
        },
        onHud: (h) => { if (ticket === this.starting) { Object.assign(this.stats.hud, h); this.ev.onHud?.(h); } },
      });
      if (ticket !== this.starting) { stop(); return; }
      this.stopRun = stop;
    } catch (e) {
      if (ticket === this.starting) { this.stats.phase = 'error'; this.ev.onError?.(e instanceof Error ? e.message : String(e)); }
    }
  }

  /**
   * The venue changed in the editor. A presentation layer swaps into the running round (the next frame draws it); the mood, the
   * court, the venue's look or the cast restart the round instead (onRestart says why; the host starts it on a fresh canvas).
   * Returns the plan, or null when no round is running.
   */
  edit(next: StudioVenueExport): LivePlan | null {
    if (this.rt) return this.editNow(next, this.rt);
    const prev = this.exp;
    if (!prev || !this.stopRun) { this.exp = next; return null; }
    const plan = livePlan(prev, next);
    this.stats.lastPlan = plan;
    this.exp = next;
    if (plan.restart) {
      this.stats.restarts++;
      this.stopRound();
      this.exp = next;
      void import('./runtime').then((r) => r.setStudioLiveVenue(next));
      this.ev.onRestart?.(plan.restart, RESTART_COPY[plan.restart]);
      return plan;
    }
    if (plan.swap.length) {
      void import('./runtime').then((r) => { if (r.swapStudioLive(next, plan.swap)) this.stats.swaps++; });
    }
    return plan;
  }

  /** Synchronous swap for a host that already loaded the runtime (the rig's timing probe; the tests). */
  editNow(next: StudioVenueExport, runtime: Pick<typeof import('./runtime'), 'swapStudioLive' | 'setStudioLiveVenue'>): LivePlan | null {
    const prev = this.exp;
    if (!prev || !this.stopRun) { this.exp = next; return null; }
    const plan = livePlan(prev, next);
    this.stats.lastPlan = plan;
    this.exp = next;
    if (plan.restart) { this.stats.restarts++; this.stopRound(); this.exp = next; runtime.setStudioLiveVenue(next); this.ev.onRestart?.(plan.restart, RESTART_COPY[plan.restart]); return plan; }
    if (plan.swap.length && runtime.swapStudioLive(next, plan.swap)) this.stats.swaps++;
    return plan;
  }

  /** The rig's measure of a running round's engine, in the budget meter's own unit (budget.ts textureMb: the phone ceiling's). */
  async textureMbOf(engine: { getLoadedTexturesCache?: () => unknown[] }): Promise<number> {
    const { textureMb } = await import('./budget');
    return textureMb((engine.getLoadedTexturesCache?.() ?? []) as Parameters<typeof textureMb>[0]);
  }

  private stopRound(): void {
    this.starting++;
    const s = this.stopRun; this.stopRun = null; this.bus = null;
    this.stats.phase = 'stopped';
    try { s?.(); } catch (e) { console.warn('[NEXUS-STUDIO] play: stopping the round failed:', e instanceof Error ? e.message : e); }
  }

  /** Back to editing: the round is torn down and the in-memory venue taken back. */
  stop(): void {
    this.stopRound();
    this.exp = null;
    const ticket = this.starting;   // a start after this stop must keep the venue it set
    void import('./runtime').then((r) => { if (ticket === this.starting) r.setStudioLiveVenue(null); });
  }
}
