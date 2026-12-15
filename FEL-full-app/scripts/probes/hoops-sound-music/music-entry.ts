// lane/hoops-sound (2026-12-08): the page side of ./music.mts. Renders the court music, the crowd bed and THE MIC's own voice
// pipeline into an OfflineAudioContext through SoundKit's OWN graph (the music bus, the voice chain and its duck, the glue and the
// limiter), and hands back the PCM so the node side writes WAVs and measures loudness with ffmpeg's EBU R128 meter.
//
//   level:<0..3>:<full|lite>   the court music alone at one level (venice), for loudness and the node count (the phone's CPU)
//   bed                         the crowd bed alone (the stadium bed, the recorded bank)
//   mc                          THE MIC's MC alone: six lines through VoiceKit (the PA, the loudness trim)
//   stretch:ones / :threes      a 1v1 (Venice) and a 3v3 (Rooftop) stretch: the music follows the score, the MC calls the plays,
//                               the booth's calls (PlayByPlay) come back as captions, the music ducks under every line and stings
//                               the win. `:nomusic` renders the same stretch without the music (the before).
//
// The stretches drive CourtMusic and PlayByPlay with the calls CourtShow makes (setState, moment, sting; score, hear, final), so
// the rig needs no Babylon scene. performance.now is the render clock while a stretch renders, so THE MIC's voice lane times its
// lines on the audio clock exactly as it does on the real one.
import { SoundKit } from '@/lib/babylon/audio/SoundKit';
import { VoiceKit } from '@/lib/babylon/audio/mic/VoiceKit';
import type { MicCue } from '@/lib/babylon/audio/mic/MicDirector';
import { CourtMusic } from '@/lib/babylon/audio/court/CourtMusic';
import { styleFor, type CourtState, type MoodLevel } from '@/lib/babylon/audio/court/courtMood';
import { PlayByPlay, type PbpCall } from '@/lib/babylon/audio/pbp/PlayByPlay';

const RATE = 44100;
let LEN = RATE * 20;
let cur: OfflineAudioContext | null = null;
class Offline extends OfflineAudioContext { constructor() { super(2, LEN, RATE); cur = this; } }
(window as unknown as { AudioContext: unknown }).AudioContext = Offline;
type Kit = { ctx: unknown; graph: () => { ctx: OfflineAudioContext; music: GainNode } | null; useSampleBank: (n: 'hoops' | null) => Promise<void>; startAmbient: (k: string) => void; stopAmbient: () => void };
const K = SoundKit as unknown as Kit;
const realNow = performance.now.bind(performance);
/** THE MIC's voice lane is one per page and times lines on performance.now: each render's audio clock starts at 0, so the rig keeps
 *  one clock that only moves forward (this render's time plus every render before it), or the lane would think the last render's
 *  line is still playing. */
let clockBase = 1000;
const renderClock = (ctx: BaseAudioContext) => () => (clockBase + ctx.currentTime) * 1000;

function pcm(buf: AudioBuffer): string {
  const n = buf.length, a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : a;
  const out = new Int16Array(n * 2);
  for (let i = 0; i < n; i++) { out[2 * i] = Math.max(-32768, Math.min(32767, Math.round(a[i] * 32767))); out[2 * i + 1] = Math.max(-32768, Math.min(32767, Math.round(b[i] * 32767))); }
  const bytes = new Uint8Array(out.buffer); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** A fresh SoundKit graph on a fresh offline context of `sec` seconds; `tick(t)` runs every 50 ms of render time. */
async function render(sec: number, setup: (ctx: OfflineAudioContext) => Promise<void> | void, tick?: (t: number) => Promise<void> | void): Promise<{ buf: AudioBuffer; ms: number }> {
  LEN = Math.ceil(RATE * sec);
  K.ctx = null; (VoiceKit as unknown as { pa: unknown }).pa = null;
  K.graph();
  const ctx = cur!;
  await setup(ctx);
  if (tick) {
    await tick(0);
    for (let k = 1; k * 0.05 < sec - 0.05; k++) {
      const t = k * 0.05;
      void ctx.suspend(t).then(async () => { await tick(t); await ctx.resume(); });
    }
  }
  const t0 = realNow();
  const buf = await ctx.startRendering();
  clockBase += sec + 60;
  return { buf, ms: Math.round(realNow() - t0) };
}

/** Warm the 808 kit (CourtMusic decodes it once per page) so a render plays the kit from its first bar. */
async function warmKit(): Promise<void> {
  LEN = RATE; K.ctx = null; K.graph();
  const ctx = cur!;
  const m = new CourtMusic({ style: styleFor('venice'), lite: false, rig: { ctx, out: ctx.destination } });
  m.update();
  for (let i = 0; i < 100 && m.stats.kit < 4; i++) await new Promise((r) => setTimeout(r, 30));
  m.dispose();
}

interface Ev { t: number; mc?: string; us?: number; them?: number; clock?: number | null; point?: boolean; big?: boolean; result?: 'win' | 'loss'; live?: boolean; moment?: string }
const STRETCH: Record<string, { court: string; cast: string; mode: 'ones' | 'threes'; target: number; sec: number; events: Ev[] }> = {
  ones: {
    court: 'venice', cast: 'boardwalk', mode: 'ones', target: 11, sec: 44, events: [
      { t: 0.6, mc: 'game.intro.ones' },
      { t: 7, live: true, us: 0, them: 0 },
      { t: 9, mc: 'game.make', us: 1, them: 0 },
      { t: 13, mc: 'game.rival.make', us: 1, them: 1 },
      { t: 16.5, mc: 'game.three', us: 3, them: 1 },
      { t: 20, mc: 'game.steal', moment: 'game.steal' },
      { t: 22.5, mc: 'game.dunk', us: 5, them: 3, big: true },
      { t: 25.5, mc: 'game.rival.make', us: 7, them: 6 },
      { t: 29, mc: 'game.make', us: 8, them: 8 },
      { t: 32, mc: 'game.point', us: 10, them: 9, point: true },
      { t: 36.5, mc: 'game.win', us: 11, them: 9, result: 'win' },
    ],
  },
  threes: {
    court: 'rooftop', cast: 'velvet', mode: 'threes', target: 21, sec: 46, events: [
      { t: 0.6, mc: 'game.intro.threes' },
      { t: 7, live: true, us: 0, them: 0, clock: 90 },
      { t: 9, mc: 'game.assist', us: 2, them: 0, clock: 86 },
      { t: 13, mc: 'game.rival.make', us: 2, them: 2, clock: 80 },
      { t: 16, mc: 'game.alleyoop', us: 4, them: 2, clock: 75, big: true },
      { t: 20, mc: 'game.block', moment: 'game.block', clock: 70 },
      { t: 23, mc: 'game.rival.make', us: 12, them: 11, clock: 45 },
      { t: 26.5, mc: 'game.three', us: 14, them: 12, clock: 38 },
      { t: 30, mc: 'game.clock', us: 16, them: 15, clock: 18 },
      { t: 34, mc: 'game.make', us: 18, them: 15, clock: 9 },
      { t: 38.5, mc: 'game.win', us: 18, them: 15, clock: 0, result: 'win' },
    ],
  },
};

async function stretch(name: string, music: boolean): Promise<Record<string, unknown>> {
  const s = STRETCH[name];
  await VoiceKit.load([{ cast: s.cast, group: 'game' }]);
  const idx = (await VoiceKit.loadIndex([{ cast: s.cast, group: 'game' }]))[0] as unknown as { lines: { id: string; moment: string; text: string; sec: number }[] };
  const used = new Map<string, number>();
  const pick = (moment: string) => { const ls = idx.lines.filter((l) => l.moment === moment); const n = used.get(moment) ?? 0; used.set(moment, n + 1); return ls[(n * 3 + 1) % ls.length]; };
  const pbp = new PlayByPlay({ mode: s.mode, noRepeatPoss: 12 });
  const state: CourtState = { phase: 'pre', us: 0, them: 0, target: s.target, clockLeft: null, point: false, streak: 0 };
  const said: { t: number; who: string; text: string; how: string }[] = [];
  const booth = (t: number, c: PbpCall | null) => { if (c) said.push({ t, who: 'BOOTH', text: c.text, how: c.context ? 'caption' : 'unsaid (a play call: heard once rendered)' }); };
  let m: CourtMusic | null = null;
  let next = 0;
  const r = await render(s.sec, async (ctx) => {
    await K.useSampleBank('hoops');
    K.startAmbient('stadium');
    (performance as unknown as { now: () => number }).now = renderClock(ctx);
    if (music) m = new CourtMusic({ style: styleFor(s.court), lite: false, rig: { ctx, out: K.graph()!.music } });
    booth(0, pbp.tip());
    pbp.score(0, 0, 0, s.target);
  }, async (t) => {
    while (next < s.events.length && s.events[next].t <= t + 1e-6) {
      const e = s.events[next++];
      if (e.live) state.phase = 'live';
      if (e.clock !== undefined) state.clockLeft = e.clock;
      if (e.point !== undefined) state.point = e.point;
      if (e.us !== undefined) { state.us = e.us; state.them = e.them!; }
      if (e.mc) {
        const l = pick(e.mc);
        if (l) {
          const cue: MicCue = { cast: s.cast, role: 'mc', channel: 'booth', clips: [`${s.cast}/${l.id}`], caption: l.text, speaker: s.cast.toUpperCase(), sec: l.sec, priority: e.result ? 3 : 1, interrupt: false, pan: 0, gain: 1, moment: e.mc };
          const res = await VoiceKit.playEx(cue, s.court);
          said.push({ t, who: s.cast.toUpperCase(), text: l.text, how: res });
        }
        if (e.mc === 'game.point') booth(t, pbp.hear('game.point', [], t));
        else if (e.mc !== 'game.win' && !e.mc.startsWith('game.intro')) booth(t, pbp.hear(e.mc, [], t));
      }
      if (e.us !== undefined) booth(t, pbp.score(e.us, e.them!, t + 0.01, s.target));
      if (e.big) m?.moment();
      if (e.result) { state.phase = 'over'; booth(t, pbp.final(e.result)); m?.sting(e.result === 'win'); }
    }
    if (m) { if (state.phase !== 'over') m.setState(state); m.update(); }
  });
  (performance as unknown as { now: () => number }).now = realNow;
  K.stopAmbient();
  return { pcm: pcm(r.buf), ms: r.ms, said, stats: m ? (m as CourtMusic).stats : null };
}

(window as unknown as { __RUN: (job: string) => Promise<unknown> }).__RUN = async (job: string) => {
  const [kind, a, b] = job.split(':');
  if (kind === 'warm') { await warmKit(); return { ok: true }; }
  if (kind === 'level') {
    const level = Number(a) as MoodLevel, lite = b === 'lite';
    let m: CourtMusic | null = null;
    const r = await render(20, (ctx) => { m = new CourtMusic({ style: styleFor('venice'), lite, rig: { ctx, out: K.graph()!.music } }); m.setLevel(level); }, () => { m!.update(); });
    const st = (m as unknown as CourtMusic).stats;
    return { pcm: pcm(r.buf), ms: r.ms, stats: { ...st }, perSec: { notes: +(st.notes / 20).toFixed(1), nodes: +(st.nodes / 20).toFixed(1) } };
  }
  if (kind === 'bed') {
    const r = await render(20, async () => { await K.useSampleBank('hoops'); K.startAmbient('stadium'); });
    K.stopAmbient();
    return { pcm: pcm(r.buf), ms: r.ms };
  }
  if (kind === 'mc') {
    await VoiceKit.load([{ cast: 'boardwalk', group: 'game' }]);
    const idx = (await VoiceKit.loadIndex([{ cast: 'boardwalk', group: 'game' }]))[0] as unknown as { lines: { id: string; moment: string; text: string; sec: number }[] };
    const lines = ['game.make', 'game.three', 'game.dunk', 'game.point', 'game.steal', 'game.win'].map((mo) => idx.lines.find((l) => l.moment === mo)!);
    let i = 0;
    const r = await render(24, (ctx) => { (performance as unknown as { now: () => number }).now = renderClock(ctx); }, async (t) => {
      if (i < lines.length && t >= 0.5 + i * 3.8) {
        const l = lines[i++];
        await VoiceKit.playEx({ cast: 'boardwalk', role: 'mc', channel: 'booth', clips: [`boardwalk/${l.id}`], caption: l.text, speaker: 'MC', sec: l.sec, priority: 1, interrupt: false, pan: 0, gain: 1, moment: l.moment }, 'venice');
      }
    });
    (performance as unknown as { now: () => number }).now = realNow;
    return { pcm: pcm(r.buf), ms: r.ms };
  }
  if (kind === 'stretch') return stretch(a, b !== 'nomusic');
  throw new Error(`unknown job ${job}`);
};
