// courts-three: HUD text on the HUD's plate over each court, from the frames shots.mts measured. Read-only; the kit is not edited.
// The sum is components/games/tv-hud/kit.test.tsx's: the plate (HUD_PLATE) composited on the court's colour, then each tone on that.
// The court's colour is the brightest and the darkest 32-px cell under where the HUD sits (the top 16% and bottom 22% of the frame),
// over every stop and profile of a court. Control: the kit test's own BRIGHT (sunlit Venice sand) and DARK samples.
//   OUT=<dir of shots.mts> TAG=c npx tsx scripts/probes/courts-three/hud.mts
import fs from 'node:fs';
import * as kitNs from '../../../components/games/tv-hud/tokens.ts';
const kit = ((kitNs as unknown as { default?: typeof kitNs }).default ?? kitNs);
const { HUD_PLATE, HUD_RGB, HUD_TEXT_ALPHA } = kit as unknown as { HUD_PLATE: { background: string }; HUD_RGB: Record<string, [number, number, number]>; HUD_TEXT_ALPHA: Record<string, number> };
type RGB = readonly [number, number, number];
const lum = (c: RGB): number => { const f = (v: number): number => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const over = (fg: RGB, a: number, bg: RGB): RGB => [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a)];
const ratio = (a: RGB, b: RGB): number => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const plate = /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(HUD_PLATE.background)!;
const plateOn = (court: RGB): RGB => over([Number(plate[1]), Number(plate[2]), Number(plate[3])], Number(plate[4]), court);
const on = (tone: string, court: RGB, alpha = 1): number => ratio(over(HUD_RGB[tone], alpha, plateOn(court)), plateOn(court));
const row = (name: string, court: RGB): void => {
  const tones = Object.keys(HUD_RGB).filter((t) => t !== 'ink');
  const cells = tones.map((t) => `${t} ${on(t, court).toFixed(1)}`).join('  ');
  console.log(`${name.padEnd(26)} rgb(${court.map((v) => Math.round(v)).join(',')}) lum ${lum(court).toFixed(3)} | ${cells} | muted ${on('text', court, HUD_TEXT_ALPHA.muted).toFixed(1)} faint ${on('text', court, HUD_TEXT_ALPHA.faint).toFixed(1)}`);
};
console.log(`plate ${HUD_PLATE.background}; AA 4.5, large text 3`);
row('control: Venice BRIGHT', [207, 182, 152]); row('control: Venice DARK', [15, 24, 33]);
const OUT = process.env.OUT ?? '/tmp/courts-three', TAG = process.env.TAG ?? 'c';
const by = new Map<string, { bright: { rgb: RGB; L: number; at: string }; dark: { rgb: RGB; L: number; at: string } }>();
for (const f of fs.readdirSync(OUT).filter((x) => x.startsWith(TAG + '-') && x.endsWith('.json'))) {
  const j = JSON.parse(fs.readFileSync(`${OUT}/${f}`, 'utf8'));
  for (const stop of ['tip', 'mid']) for (const band of ['top', 'bottom']) {   // (`close` is the probe's own camera, not one the game shows)
    const h = j[stop]?.hud?.[band]; if (!h) continue;
    const cur = by.get(j.place), at = `${j.mode} ${j.profile} ${stop} ${band}`;
    const b = { rgb: h.bright.rgb as RGB, L: h.bright.L as number, at }, d = { rgb: h.dark.rgb as RGB, L: h.dark.L as number, at };
    if (!cur) by.set(j.place, { bright: b, dark: d }); else { if (b.L > cur.bright.L) cur.bright = b; if (d.L < cur.dark.L) cur.dark = d; }
  }
}
for (const [place, v] of by) { row(`${place} brightest`, v.bright.rgb); console.log(`    (${v.bright.at})`); row(`${place} darkest`, v.dark.rgb); console.log(`    (${v.dark.at})`); }
