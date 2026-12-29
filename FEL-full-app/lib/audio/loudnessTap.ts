// loudnessTap — RECORD THE GAME'S OWN MIX AND READ IT WITH THE METER (quality pass 30, wave 8; pass 3's loose end, item #36).
//
// MEASURED BEFORE (the code): lib/audio/loudnessMeter is pure and tested on synthetic signals; SoundKit.measureMix(seconds) can
// record the master for a person typing at a console. Nothing a script can drive rendered the game's mix through the meter, so
// the plan's target (−16 LUFS integrated, true peak at or under −1 dBTP) and its order ("no effect is louder than the coach
// voice") had no measured number.
//
// BUILT: a recorder a script can start and stop (scripts/qa/measure-loudness.mts, docs/QA-GATE-RUNBOOK.md "Loudness").
//   · the master: a second wire off the limiter (SoundKit.graph().out, the point captureMix and measureMix already tap), in stereo
//   · the stems, when asked: the voice, effects and music buses and the crowd duck, each summed to one channel, so the order
//     can be read with mixOrder.mixOrderReport. A stem is taken AFTER its bus's own gain and BEFORE the master's glue and limiter.
// Every tap ends in a gain of 0 into the destination: it has to reach the destination to be pulled, and adds nothing to the
// speakers. The samples stay in this page's memory and are dropped once measured. Nothing is sent anywhere.
//
// PUBLISHED as window.__FEL_LOUDNESS__ ONLY when the page was opened with `?loudness=1` AND dev / agent hooks are open
// (lib/agentRunHooks: `next dev`, or a server-marked agent run on a loopback host; never on the deployed site). Without the flag
// mountLoudnessHook does one string test and returns: no node, no listener, nothing read from the audio graph.
//
// NOT RUN IN A BROWSER (written in a headless tree). The tests drive it with a fake context: they prove what is recorded, how it
// is measured and when the hook exists, never what the game's mix measures. A ScriptProcessor is used because it needs no extra
// file to load; it is deprecated but present in every browser the game runs in. assumption: its 4096-frame blocks arrive without
// gaps on the machine that runs the proof (a dropped block would shorten the capture, and the record's seconds would show it).
import { devOrAgentHooks } from '../agentRunHooks';
import { measureLoudness } from './loudnessMeter';
import { captureReport, mixOrderReport, type CaptureReport, type MixBus, type MixViolation } from './mixOrder';

/** The longest capture kept (s): the master alone, and with the four stems. assumption: 15 minutes is a full session; the stems
 *  cost four more channels of memory, so their cap is lower (5 minutes is about 350 MB at 48 kHz). */
export const TAP_MAX_SEC = 900;
export const TAP_MAX_SEC_WITH_STEMS = 300;
/** The recorder's block size (frames). */
export const TAP_BLOCK = 4096;

// The few things the recorder needs from Web Audio, so a test can hand it a fake.
export interface TapNodeLike { connect(to: unknown): unknown; disconnect(from?: unknown): void }
export interface TapEventLike { inputBuffer: { numberOfChannels: number; getChannelData(c: number): ArrayLike<number> } }
export interface TapProcessorLike extends TapNodeLike { onaudioprocess: ((e: TapEventLike) => void) | null }
export interface TapContextLike {
  sampleRate: number;
  state: string;
  destination: unknown;
  createScriptProcessor?: (size: number, inputs: number, outputs: number) => TapProcessorLike;
  createGain(): TapNodeLike & { gain: { value: number } };
}
/** SoundKit.graph()'s shape, as far as the recorder reads it. */
export interface TapGraphLike { ctx: TapContextLike; out: TapNodeLike; voice?: TapNodeLike; sfx?: TapNodeLike; music?: TapNodeLike; crowdDuck?: TapNodeLike }

/** What one capture measured. Plain data: the script writes it to a file as it is. */
export interface LoudnessRecord {
  version: 1;
  /** The audio context's state when the capture ended ('running' is the only one that recorded anything). */
  contextState: string;
  sampleRate: number;
  /** Seconds asked for, and whether the capture ran that long (false: stopped early). */
  askedSec: number;
  full: boolean;
  /** The master against the plan's target; null when nothing could be recorded. */
  master: CaptureReport | null;
  /** Each stem's integrated loudness (LUFS), for the buses that were recorded and were not silent. */
  stems: Partial<Record<MixBus, number>>;
  /** Which stems were recorded at all (a silent one is listed here and missing from `stems`). */
  stemsRecorded: MixBus[];
  /** Every pair where a lower tier of the mix order measured louder than a higher one. */
  violations: MixViolation[];
}

export interface LoudnessHook {
  recording(): boolean;
  /** Start a capture of `seconds` (capped). False: no audio graph, no recorder in this browser, or one is already running. */
  start(seconds?: number, opts?: { stems?: boolean }): boolean;
  /** True once the asked seconds are in (the script may stop sooner). */
  done(): boolean;
  /** End the capture (if one runs) and measure what was recorded. */
  stop(): LoudnessRecord;
}

/** One tapped node's samples, kept block by block (so stopping early keeps what there is). */
class TapStore {
  private readonly chunks: Float32Array[][] = [];
  got = 0;
  constructor(private readonly want: number, private readonly mono: boolean) {}
  get full(): boolean { return this.got >= this.want; }
  push(e: TapEventLike): void {
    if (this.full) return;
    const b = e.inputBuffer, l = b.getChannelData(0), r = b.numberOfChannels > 1 ? b.getChannelData(1) : l;
    const n = Math.min(l.length, this.want - this.got);
    if (!(n > 0)) return;
    if (this.mono) {
      const m = new Float32Array(n);
      for (let i = 0; i < n; i++) m[i] = (l[i] + r[i]) / 2;
      this.chunks.push([m]);
    } else {
      const cl = new Float32Array(n), cr = new Float32Array(n);
      for (let i = 0; i < n; i++) { cl[i] = l[i]; cr[i] = r[i]; }
      this.chunks.push([cl, cr]);
    }
    this.got += n;
  }
  /** The recorded samples, one array per channel. */
  channels(): Float32Array[] {
    const out = Array.from({ length: this.mono ? 1 : 2 }, () => new Float32Array(this.got));
    let at = 0;
    for (const c of this.chunks) { for (let ch = 0; ch < out.length; ch++) out[ch].set(c[ch], at); at += c[0].length; }
    return out;
  }
}

const STEM_NODES: ReadonlyArray<{ bus: MixBus; key: 'voice' | 'sfx' | 'music' | 'crowdDuck' }> = [
  { bus: 'voice', key: 'voice' }, { bus: 'sfx', key: 'sfx' }, { bus: 'music', key: 'music' }, { bus: 'crowd', key: 'crowdDuck' },
];

/** How long a capture may be (s) for what was asked. */
export function tapSeconds(seconds: number | undefined, stems: boolean): number {
  const s = typeof seconds === 'number' && Number.isFinite(seconds) ? seconds : 60;
  return Math.max(0.5, Math.min(stems ? TAP_MAX_SEC_WITH_STEMS : TAP_MAX_SEC, s));
}

/** The recorder over one audio graph (SoundKit.graph(), asked for at each start so a context built later is found). */
export function makeLoudnessTap(graph: () => TapGraphLike | null): LoudnessHook {
  let run: {
    g: TapGraphLike; asked: number; master: TapStore; stems: Array<{ bus: MixBus; store: TapStore }>;
    wires: Array<{ from: TapNodeLike; proc: TapProcessorLike; mute: TapNodeLike }>;
  } | null = null;

  const unwire = () => {
    if (!run) return;
    for (const w of run.wires) {
      w.proc.onaudioprocess = null;
      try { w.from.disconnect(w.proc); w.proc.disconnect(); w.mute.disconnect(); } catch { /* already gone */ }
    }
    run.wires.length = 0;
  };

  return {
    recording: () => run !== null && run.wires.length > 0,
    done: () => run !== null && run.master.full,
    start(seconds, opts) {
      if (run && run.wires.length > 0) return false;
      const g = graph();
      if (!g || typeof g.ctx.createScriptProcessor !== 'function') return false;
      const wantStems = opts?.stems === true;
      const asked = tapSeconds(seconds, wantStems), want = Math.ceil(asked * g.ctx.sampleRate);
      const next: NonNullable<typeof run> = { g, asked, master: new TapStore(want, false), stems: [], wires: [] };
      const wire = (from: TapNodeLike, store: TapStore) => {
        const proc = g.ctx.createScriptProcessor!(TAP_BLOCK, 2, 2), mute = g.ctx.createGain();
        mute.gain.value = 0;   // the tap must reach the destination to be pulled, and must add nothing to the speakers
        proc.onaudioprocess = (e) => store.push(e);
        from.connect(proc); proc.connect(mute); mute.connect(g.ctx.destination);
        next.wires.push({ from, proc, mute });
      };
      wire(g.out, next.master);
      if (wantStems) for (const s of STEM_NODES) {
        const node = g[s.key];
        if (!node) continue;
        const store = new TapStore(want, true);
        next.stems.push({ bus: s.bus, store });
        wire(node, store);
      }
      run = next;
      return true;
    },
    stop() {
      const r = run;
      if (!r) return { version: 1, contextState: 'none', sampleRate: 0, askedSec: 0, full: false, master: null, stems: {}, stemsRecorded: [], violations: [] };
      unwire();
      run = null;
      const rate = r.g.ctx.sampleRate;
      const stems: Partial<Record<MixBus, number>> = {};
      for (const s of r.stems) {
        const lufs = s.store.got > 0 ? measureLoudness(s.store.channels(), rate).lufs : -Infinity;
        if (Number.isFinite(lufs)) stems[s.bus] = lufs;
      }
      return {
        version: 1,
        contextState: r.g.ctx.state,
        sampleRate: rate,
        askedSec: r.asked,
        full: r.master.full,
        master: r.master.got > 0 ? captureReport(r.master.channels(), rate) : null,
        stems,
        stemsRecorded: r.stems.map((s) => s.bus),
        violations: mixOrderReport(stems),
      };
    },
  };
}

/** Pure: did the page ask for the recorder? */
export function loudnessAskFrom(search: string): boolean {
  try { return new URLSearchParams(search).get('loudness') === '1'; } catch { return false; }
}

type HookWindow = { __FEL_LOUDNESS__?: LoudnessHook; location?: { search?: string } };
let refused = false;
let mounted: LoudnessHook | null = null;

/**
 * SoundKit.unlock (a player's first input) calls this. It publishes window.__FEL_LOUDNESS__ once, only with `?loudness=1` on a
 * dev / agent build. A page without the flag is refused for good on the first call (one string test, then one boolean a call).
 * A page with the flag whose hooks are not open yet is asked again at the next unlock (the agent marker arrives with the run).
 */
export function mountLoudnessHook(graph: () => unknown, win: HookWindow | null = typeof window !== 'undefined' ? (window as unknown as HookWindow) : null, allowed: () => boolean = devOrAgentHooks): LoudnessHook | null {
  if (mounted || refused || !win) return mounted;
  let search = '';
  try { search = win.location?.search ?? ''; } catch { /* no location */ }
  if (!loudnessAskFrom(search)) { refused = true; return null; }
  if (!allowed()) return null;
  mounted = makeLoudnessTap(() => graph() as TapGraphLike | null);
  win.__FEL_LOUDNESS__ = mounted;
  return mounted;
}

/** Tests only: forget the page's answer. */
export function resetLoudnessHookForTests(): void { refused = false; mounted = null; }
