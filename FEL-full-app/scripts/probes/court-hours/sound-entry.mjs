// court-hours sound probe page (owner 2026-12-25, "each court has its own sound bed"): the grade rig's page (the real mode through runMode)
// plus one probe-only function, since a page cannot import the app's modules: window.__courtBedLevels() renders each of the courts' loops
// offline for 8 s at its level in COURT_BEDS and returns its RMS in dBFS before the master, beside the crowd bed's synth (SoundKit's
// 'stadium': brown noise band-passed at 900 Hz, gain 0.05, breathing ±40 %) rendered the same way. Read-only: nothing here ships.
//   ENTRY=../court-hours/sound-entry.mjs node scripts/probes/hoops-gap/build.mjs <site> snd
import '../grade-rig/sweep-entry.mjs';
import { buildLoop } from '@/lib/envWeather/beds';
import { BED_GAIN } from '@/lib/envWeather/plan';
import { COURT_BEDS, COURT_CUE_TRIM, HUM_GAIN } from '@/lib/babylon/audio/court/courtBed';

window.__courtBedLevels = async () => {
  const SR = 22050, SEC = 8, out = {};
  const rms = (b) => { const d = b.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return +(10 * Math.log10(s / d.length + 1e-20)).toFixed(1); };
  for (const [place, mix] of Object.entries(COURT_BEDS)) for (const kind of ['wind', 'hum']) {
    const lvl = mix[kind] ?? 0; if (!(lvl > 0)) continue;
    const ctx = new OfflineAudioContext(1, SR * SEC, SR), v = buildLoop(ctx, kind, ctx.destination);
    v.out.gain.value = (kind === 'hum' ? HUM_GAIN : BED_GAIN.wind) * lvl;
    out[`${place}.${kind}`] = rms(await ctx.startRendering());
  }
  { // the crowd bed's synth, as SoundKit.startAmbient('stadium') builds it
    const ctx = new OfflineAudioContext(1, SR * SEC, SR), n = SR * 4, buf = ctx.createBuffer(1, n, SR), d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.4;
    const g = ctx.createGain(); g.gain.value = 0.05;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.15; const lg = ctx.createGain(); lg.gain.value = 0.05 * 0.4; lfo.connect(lg).connect(g.gain); lfo.start();
    src.connect(bp).connect(g).connect(ctx.destination); src.start();
    out['crowd.synth'] = rms(await ctx.startRendering());
  }
  return out;
};

// ── owner 2026-12-25 "tune both on": every layer of every court's bed, measured ──────────────────────────────────────────────
// window.__courtBedLayers(): per court, each layer rendered offline at ITS level in COURT_BEDS through the real builders (buildLoop
// for wind and hum; playNature for a wave, a bird and a gull, with SoundKit.graph pointed at the offline context for the render):
//   rms / peak   dBFS over the layer's own sounding time (a loop: 8 s; a cue: its length), before the SFX bus (gain 1 at rest)
//   long         a cue's RMS spread over its mean wait (rms + 10·log10(length / wait)): what it adds to the bed over a minute
//   hi           the same RMS above 300 Hz (two 300 Hz high-passes): what a phone's speaker can carry
// and `bed`: the court's layers summed as powers (loops' rms + cues' long), all and above 300 Hz.
import { SoundKit } from '@/lib/babylon/audio/SoundKit';
import { playNature } from '@/lib/babylon/audio/natureSfx';
import { BED_CUES } from '@/lib/envWeather/plan';
window.__SK = SoundKit;
window.__courtBedLayers = async () => {
  const SR = 44100, dB = (p) => +(10 * Math.log10(p + 1e-20)).toFixed(1), out = {};
  const stats = (d) => { let s = 0, pk = 0; for (let i = 0; i < d.length; i++) { s += d[i] * d[i]; const a = Math.abs(d[i]); if (a > pk) pk = a; } return { pow: s / d.length, peak: +(20 * Math.log10(pk + 1e-10)).toFixed(1) }; };
  const render = async (sec, build, hi) => {
    const ctx = new OfflineAudioContext(1, Math.ceil(SR * sec), SR); let dest = ctx.destination;
    if (hi) { const a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(); for (const f of [a, b]) { f.type = 'highpass'; f.frequency.value = 300; f.Q.value = 0.707; } a.connect(b).connect(ctx.destination); dest = a; }
    build(ctx, dest); return stats((await ctx.startRendering()).getChannelData(0));
  };
  const CUE = { waves: ['wave', 2.5], birds: ['chirp', 0.33], gulls: ['gull', 0.5] };
  {
    for (const [place, mix] of Object.entries(COURT_BEDS)) {
      const row = {}; let all = 0, high = 0;
      for (const [layer, lvl] of Object.entries(mix)) {
        if (!(lvl > 0)) continue;
        if (layer === 'wind' || layer === 'hum') {
          const build = (ctx, dest) => { const v = buildLoop(ctx, layer, dest); v.out.gain.value = (layer === 'hum' ? HUM_GAIN : BED_GAIN.wind) * lvl; };
          const a = await render(8, build, false), h = await render(8, build, true);
          row[layer] = { rms: dB(a.pow), peak: a.peak, hi: dB(h.pow) }; all += a.pow; high += h.pow;
        } else {
          const [cue, len] = CUE[layer], c = BED_CUES[layer], wait = (c.min + c.span / 2) / Math.max(0.25, Math.min(1, lvl));
          // the patch lives for this one synchronous call: the game running on the page reads SoundKit.graph() too
          const build = (ctx, dest) => { SoundKit.graph = () => ({ ctx, sfx: dest }); try { playNature(cue, { volume: c.volume * Math.min(1, lvl) * COURT_CUE_TRIM[place], pitch: 1 }); } finally { delete SoundKit.graph; } };
          const a = await render(len, build, false), h = await render(len, build, true), duty = len / wait;
          row[layer] = { rms: dB(a.pow), peak: a.peak, long: dB(a.pow * duty), hi: dB(h.pow * duty), everySec: +wait.toFixed(1) }; all += a.pow * duty; high += h.pow * duty;
        }
      }
      row.bed = { rms: dB(all), hi: dB(high) }; out[place] = row;
    }
  }
  return out;
};
