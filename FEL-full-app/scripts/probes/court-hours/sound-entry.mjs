// court-hours sound probe page (owner 2026-12-25, "each court has its own sound bed"): the grade rig's page (the real mode through runMode)
// plus one probe-only function, since a page cannot import the app's modules: window.__courtBedLevels() renders each of the courts' loops
// offline for 8 s at its level in COURT_BEDS and returns its RMS in dBFS before the master, beside the crowd bed's synth (SoundKit's
// 'stadium': brown noise band-passed at 900 Hz, gain 0.05, breathing ±40 %) rendered the same way. Read-only: nothing here ships.
//   ENTRY=../court-hours/sound-entry.mjs node scripts/probes/hoops-gap/build.mjs <site> snd
import '../grade-rig/sweep-entry.mjs';
import { buildLoop } from '@/lib/envWeather/beds';
import { BED_GAIN } from '@/lib/envWeather/plan';
import { COURT_BEDS, HUM_GAIN } from '@/lib/babylon/audio/court/courtBed';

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
