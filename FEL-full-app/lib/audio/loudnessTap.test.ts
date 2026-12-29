// quality pass 30 (wave 8, #36): the loudness recorder, driven with a FAKE audio context. This proves what is recorded, how it is
// measured and when the hook exists. It proves nothing about what the game's mix measures: that needs a browser with sound.
import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  TAP_BLOCK, TAP_MAX_SEC, TAP_MAX_SEC_WITH_STEMS, loudnessAskFrom, makeLoudnessTap, mountLoudnessHook, resetLoudnessHookForTests, tapSeconds,
  type LoudnessHook, type TapEventLike, type TapGraphLike, type TapNodeLike, type TapProcessorLike,
} from './loudnessTap';
import { MASTER_MAX_TRUE_PEAK_DBTP, MASTER_TARGET_LUFS } from './mixOrder';

const RATE = 48000;

interface FakeNode extends TapNodeLike { name: string; to: FakeNode[]; gain: { value: number }; onaudioprocess: ((e: TapEventLike) => void) | null }
function fakeGraph() {
  const made: FakeNode[] = [];
  const node = (name: string): FakeNode => {
    const n: FakeNode = {
      name, to: [], gain: { value: 1 }, onaudioprocess: null,
      connect(to: unknown) { n.to.push(to as FakeNode); return to; },
      disconnect(from?: unknown) { n.to = from ? n.to.filter((x) => x !== from) : []; },
    };
    made.push(n);
    return n;
  };
  const destination = node('destination');
  const ctx = {
    sampleRate: RATE, state: 'running', destination,
    createScriptProcessor: (_size: number, _i: number, _o: number) => node('proc') as unknown as TapProcessorLike,
    createGain: () => node('mute'),
  };
  const g = { ctx, out: node('out'), voice: node('voice'), sfx: node('sfx'), music: node('music'), crowdDuck: node('crowdDuck') };
  /** Push `seconds` of a 1 kHz sine at `db` dBFS through every recorder wired to `from` (both channels alike). */
  const feed = (from: FakeNode, seconds: number, db: number, phase = 0) => {
    const amp = Math.pow(10, db / 20), total = Math.round(seconds * RATE);
    for (let at = 0; at < total; at += TAP_BLOCK) {
      const n = Math.min(TAP_BLOCK, total - at), buf = new Float32Array(n);
      for (let i = 0; i < n; i++) buf[i] = amp * Math.sin(phase + (2 * Math.PI * 1000 * (at + i)) / RATE);
      for (const p of from.to) p.onaudioprocess?.({ inputBuffer: { numberOfChannels: 2, getChannelData: () => buf } });
    }
  };
  return { g: g as unknown as TapGraphLike, nodes: g, ctx, made, feed, destination };
}

describe('the recorder over a fake audio graph', () => {
  it('records the master in stereo and reads it with the meter: a 1 kHz sine at -23 dBFS reads -23 LUFS', () => {
    const f = fakeGraph();
    const tap = makeLoudnessTap(() => f.g);
    expect(tap.start(4)).toBe(true);
    expect(tap.recording()).toBe(true);
    f.feed(f.nodes.out, 4, -23);
    expect(tap.done()).toBe(true);
    const r = tap.stop();
    expect(r.contextState).toBe('running');
    expect(r.full).toBe(true);
    expect(r.master!.durationSec).toBeCloseTo(4, 3);
    expect(r.master!.lufs).toBeCloseTo(-23, 1);
    expect(r.master!.targetLufs).toBe(MASTER_TARGET_LUFS);
    expect(r.master!.maxTruePeakDb).toBe(MASTER_MAX_TRUE_PEAK_DBTP);
    expect(r.master!.onTarget).toEqual({ loudness: false, peak: true });
    expect(r.stemsRecorded).toEqual([]);
    expect(tap.recording()).toBe(false);
  });

  it('a master at the target reads on target, and one over the peak limit reads off it', () => {
    const f = fakeGraph();
    const tap = makeLoudnessTap(() => f.g);
    tap.start(3); f.feed(f.nodes.out, 3, -16);
    expect(tap.stop().master!.onTarget).toEqual({ loudness: true, peak: true });
    tap.start(3); f.feed(f.nodes.out, 3, -0.2);
    const hot = tap.stop().master!;
    expect(hot.onTarget.peak).toBe(false);
    expect(hot.truePeakDb).toBeGreaterThan(MASTER_MAX_TRUE_PEAK_DBTP);
  });

  it('the tap adds nothing to the speakers: every recorder ends in a gain of 0, and stop takes every wire out', () => {
    const f = fakeGraph();
    const tap = makeLoudnessTap(() => f.g);
    tap.start(2, { stems: true });
    const procs = f.made.filter((n) => n.name === 'proc'), mutes = f.made.filter((n) => n.name === 'mute');
    expect(procs).toHaveLength(5);   // the master and the four stems
    expect(mutes).toHaveLength(5);
    for (const m of mutes) { expect(m.gain.value).toBe(0); expect(m.to).toEqual([f.destination]); }
    for (const p of procs) { expect(p.to).toHaveLength(1); expect(p.to[0].name).toBe('mute'); }   // never straight to the destination
    expect(f.nodes.out.to).toHaveLength(1);
    tap.stop();
    for (const n of [f.nodes.out, f.nodes.voice, f.nodes.sfx, f.nodes.music, f.nodes.crowdDuck]) expect(n.to).toEqual([]);
    for (const p of procs) { expect(p.onaudioprocess).toBeNull(); expect(p.to).toEqual([]); }
    for (const m of mutes) expect(m.to).toEqual([]);
  });

  it('with stems: the order is read from the buses, and an effect louder than the voice is named', () => {
    const f = fakeGraph();
    const tap = makeLoudnessTap(() => f.g);
    tap.start(3, { stems: true });
    f.feed(f.nodes.out, 3, -16); f.feed(f.nodes.voice, 3, -18); f.feed(f.nodes.sfx, 3, -22); f.feed(f.nodes.music, 3, -28);   // the crowd stays silent
    const ok = tap.stop();
    expect(ok.stemsRecorded).toEqual(['voice', 'sfx', 'music', 'crowd']);
    expect(Object.keys(ok.stems).sort()).toEqual(['music', 'sfx', 'voice']);   // a silent stem has no number
    expect(ok.stems.voice! - ok.stems.sfx!).toBeCloseTo(4, 1);
    expect(ok.violations).toEqual([]);

    tap.start(3, { stems: true });
    f.feed(f.nodes.out, 3, -16); f.feed(f.nodes.voice, 3, -24); f.feed(f.nodes.sfx, 3, -18);
    const bad = tap.stop();
    expect(bad.violations).toHaveLength(1);
    expect(bad.violations[0]).toMatchObject({ louder: 'sfx', than: 'voice' });
    expect(bad.violations[0].byLu).toBeCloseTo(6, 1);
  });

  it('stopping early keeps what was recorded and says so; samples past the asked length are not kept', () => {
    const f = fakeGraph();
    const tap = makeLoudnessTap(() => f.g);
    tap.start(10); f.feed(f.nodes.out, 2, -20);
    expect(tap.done()).toBe(false);
    const early = tap.stop();
    expect(early.full).toBe(false);
    expect(early.askedSec).toBe(10);
    expect(early.master!.durationSec).toBeCloseTo(2, 3);
    tap.start(1); f.feed(f.nodes.out, 3, -20);
    expect(tap.stop().master!.durationSec).toBeCloseTo(1, 3);
  });

  it('nothing recorded is a record with no master, never a number; a parked context is reported as it is', () => {
    const f = fakeGraph();
    const tap = makeLoudnessTap(() => f.g);
    expect(tap.stop()).toMatchObject({ contextState: 'none', master: null });   // stop with no capture
    f.ctx.state = 'suspended';
    tap.start(2);
    expect(tap.stop()).toMatchObject({ contextState: 'suspended', master: null, full: false });
  });

  it('refuses to start with no graph, with no recorder in the browser, or twice at once', () => {
    expect(makeLoudnessTap(() => null).start(2)).toBe(false);
    const f = fakeGraph();
    const bare = { ...f.g, ctx: { ...f.g.ctx, createScriptProcessor: undefined } };
    expect(makeLoudnessTap(() => bare).start(2)).toBe(false);
    const tap = makeLoudnessTap(() => f.g);
    expect(tap.start(2)).toBe(true);
    expect(tap.start(2)).toBe(false);
    expect(f.made.filter((n) => n.name === 'proc')).toHaveLength(1);
  });

  it('the length is capped: 15 minutes alone, 5 with the stems; a bad number is one minute', () => {
    expect(tapSeconds(5000, false)).toBe(TAP_MAX_SEC);
    expect(tapSeconds(5000, true)).toBe(TAP_MAX_SEC_WITH_STEMS);
    expect(tapSeconds(undefined, false)).toBe(60);
    expect(tapSeconds(NaN, false)).toBe(60);
    expect(tapSeconds(0, false)).toBe(0.5);
  });
});

describe('the hook: only with the flag, only on a dev or agent build', () => {
  beforeEach(() => resetLoudnessHookForTests());
  const win = (search: string) => ({ location: { search } } as { __FEL_LOUDNESS__?: LoudnessHook; location: { search: string } });

  it('the flag is exactly ?loudness=1', () => {
    expect(loudnessAskFrom('?loudness=1')).toBe(true);
    expect(loudnessAskFrom('?agent=1&loudness=1&perf=off')).toBe(true);
    for (const s of ['', '?loudness=0', '?loudness=true', '?loud=1', '?agent=1']) expect(loudnessAskFrom(s)).toBe(false);
  });

  it('no flag: nothing is published, the graph is never asked for, and the page is not asked again', () => {
    const w = win('?agent=1');
    let asked = 0, allowedAsked = 0;
    const graph = () => { asked++; return null; };
    const allowed = () => { allowedAsked++; return true; };
    expect(mountLoudnessHook(graph, w, allowed)).toBeNull();
    w.location.search = '?loudness=1';   // a page's flag does not change after load; the first answer stands
    expect(mountLoudnessHook(graph, w, allowed)).toBeNull();
    expect(w.__FEL_LOUDNESS__).toBeUndefined();
    expect([asked, allowedAsked]).toEqual([0, 0]);
  });

  it('the flag on the deployed site (hooks closed): nothing is published', () => {
    const w = win('?loudness=1');
    expect(mountLoudnessHook(() => null, w, () => false)).toBeNull();
    expect(w.__FEL_LOUDNESS__).toBeUndefined();
  });

  it('the flag with hooks open: published once, and it records the graph it is handed', () => {
    const w = win('?loudness=1');
    const f = fakeGraph();
    let open = false;
    expect(mountLoudnessHook(() => f.g, w, () => open)).toBeNull();   // the agent marker has not arrived yet
    open = true;
    const hook = mountLoudnessHook(() => f.g, w, () => open);
    expect(hook).not.toBeNull();
    expect(w.__FEL_LOUDNESS__).toBe(hook);
    expect(mountLoudnessHook(() => f.g, w, () => open)).toBe(hook);   // the same one, not a second
    expect(f.made.filter((n) => n.name === 'proc')).toHaveLength(0);   // publishing wires nothing
    hook!.start(2); f.feed(f.nodes.out, 2, -16);
    expect(hook!.stop().master!.lufs).toBeCloseTo(-16, 1);
  });

  it('no window (the server): nothing', () => {
    expect(mountLoudnessHook(() => null, null, () => true)).toBeNull();
  });

  it('SoundKit publishes it from unlock, the player first input, and nowhere else', () => {
    const src = readFileSync(join(__dirname, '..', 'babylon', 'audio', 'SoundKit.ts'), 'utf8');
    expect(src.match(/mountLoudnessHook\(/g)).toHaveLength(1);
    expect(src).toMatch(/unlock\(\): void \{[\s\S]{0,400}mountLoudnessHook\(\(\) => this\.graph\(\)\);/);
  });
});
