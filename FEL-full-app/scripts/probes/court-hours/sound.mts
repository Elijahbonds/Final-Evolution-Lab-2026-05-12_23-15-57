// court-hours sound probe (owner 2026-12-25, "each court has its own sound bed"): does the court's bed START under the crowd, DUCK under a
// voice, and STOP with the mode? On the real mode in a browser, on the real clock (the audio clock cannot be virtual), with autoplay allowed.
// Nobody hears it: it reads the graph. Per court it logs, twice a second:
//   bed      scene.metadata.felCourtBed.state(): allowed (the crowd bed is sounding), each layer's gain, whether the hum is built
//   sfx      the SFX bus's gain, which the bed plays into (so its fall under a voice IS the bed's duck); crowd: the crowd duck's gain
// and then disposes the mode (window.__stop) and reads the hook again. Verdict lines: STARTS / DUCKS / STOPS, each yes or no with the numbers.
//   node scripts/probes/hoops-gap/build.mjs <site> snd   (ENTRY=../court-hours/sound-entry.mjs)
//   PAGE=http://127.0.0.1:3998/snd.html LOCATIONS=rooftop,orbit SECONDS=25 npx tsx scripts/probes/court-hours/sound.mts
// CONTROL: FEEL='{"court.ownSound":0}' must read STARTS no (no bed is mounted).
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
const SECONDS = Number(process.env.SECONDS ?? 25), MODE = process.env.MODE ?? 'onevone';
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let levelsDone = false;
for (const place of (process.env.LOCATIONS ?? 'rooftop').split(',')) {
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(600000);
  const said: string[] = [], t0 = Date.now(), at = (): string => ((Date.now() - t0) / 1000).toFixed(1);
  p.on('console', (m) => { if (/^\[(MIC|COURT-BED)\]/.test(m.text())) { said.push(`${at()}s ${m.text().slice(0, 110)}`); } });
  p.on('pageerror', (e) => console.log(`  [${place}] pageerror ${e.message.slice(0, 200)}`));
  try {
    await p.goto(`${process.env.PAGE}?mode=${MODE}&location=${place}&perf=off&seed=7&feel=${encodeURIComponent(process.env.FEEL ?? '{}')}`, { waitUntil: 'domcontentloaded' });
    if (!levelsDone) { levelsDone = true; console.log(`LEVELS (RMS dBFS before the master, 8 s offline): ${JSON.stringify(await p.evaluate('window.__courtBedLevels ? window.__courtBedLevels() : null'))}`); }
    for (const end = Date.now() + 600000; (await p.evaluate('window.__phase')) !== 'playing';) { if (Date.now() > end || await p.evaluate('window.__err')) throw new Error('never played: ' + await p.evaluate('window.__phase + " " + window.__err')); await new Promise((q) => setTimeout(q, 500)); }
    const read = `(() => { const d = window.__FEL_DEV__, s = d && d.scene, bed = s && s.metadata && s.metadata.felCourtBed, g = d && d.audio && d.audio();
      return { bed: bed ? bed.state() : null, ctx: g ? g.ctx.state : 'none', sfx: g ? +g.sfx.gain.value.toFixed(4) : null, crowd: g ? +g.crowdDuck.gain.value.toFixed(4) : null }; })()`;
    const rows: { t: number; bed: any; ctx: string; sfx: number | null; crowd: number | null }[] = [];
    const playAt = Date.now();
    while (Date.now() - playAt < SECONDS * 1000) { rows.push({ t: +((Date.now() - playAt) / 1000).toFixed(1), ...(await p.evaluate(read) as any) }); await new Promise((q) => setTimeout(q, 500)); }
    const on = rows.filter((r) => r.bed?.allowed), first = on[0], rest = Math.max(...rows.map((r) => r.sfx ?? 0)), low = Math.min(...rows.filter((r) => r.bed?.allowed).map((r) => r.sfx ?? 9), 9);
    const lv = (r: typeof rows[number] | undefined): string => r?.bed ? Object.entries(r.bed.levels as Record<string, number>).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v.toFixed(4)}`).join(', ') : 'no bed mounted';
    console.log(`${place}: ${rows.length} reads over ${SECONDS} s, audio context ${rows.at(-1)?.ctx}; console: ${said.join(' | ')}`);
    console.log(`${place} STARTS ${first ? 'yes' : 'no'}: ${first ? `first sounding ${first.t} s into play, gains ${lv(first)}${first.bed.humBuilt ? ' (hum built)' : ''}; before it ${rows.filter((r) => r.bed && !r.bed.allowed).length} reads with the crowd bed silent and every gain 0: ${rows.filter((r) => r.bed && !r.bed.allowed).every((r) => Object.values(r.bed.levels as Record<string, number>).every((v) => v === 0))}` : lv(rows.at(-1))}`);
    console.log(`${place} DUCKS ${first && low < rest * 0.9 ? 'yes' : 'no'}: the SFX bus it plays into rests at ${rest} and fell to ${low === 9 ? 'n/a' : low} while the bed sounded (${first && rest > 0 && low !== 9 ? (20 * Math.log10(low / rest)).toFixed(1) + ' dB' : 'n/a'}); the crowd duck fell to ${Math.min(...rows.map((r) => r.crowd ?? 9))}`);
    await p.evaluate('window.__stop && window.__stop()'); await new Promise((q) => setTimeout(q, 800));
    const after = await p.evaluate(`(() => { const d = window.__FEL_DEV__, s = d && d.scene; return { hook: !!(s && s.metadata && s.metadata.felCourtBed) }; })()`) as { hook: boolean };
    const lastBed = rows.at(-1)?.bed ? await p.evaluate('null') : null; void lastBed;
    console.log(`${place} STOPS ${!after.hook && (!first || said.some((x) => /stopped/.test(x))) ? 'yes' : 'no'}: after the mode's dispose the probe hook is ${after.hook ? 'STILL THERE' : 'gone'}${first ? `, "[COURT-BED] ${place}: stopped" ${said.some((x) => /stopped/.test(x)) ? 'logged' : 'NOT logged'}` : ''}`);
  } catch (e) { console.log(`${place} FAILED: ${String((e as Error).message).slice(0, 300)}`); } finally { await Promise.race([ctx.close(), new Promise((q) => setTimeout(q, 15000))]); }
}
await b.close();
process.exit(0);
