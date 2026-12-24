// THE CROWD IN A ONE-LOOK MODE (lane/one-look, 2026-12-24; docs/ONE-LOOK.md): a stand full of different people.
//
// A painted stand was rows of one rounded block in five strong colours with black between the rows, and a phone's cut-out fans were four
// people in four shirts. Same painted texture, same cards, same draws: only what is painted is new. Real clothes are mostly quiet with a
// few bright ones, people differ in height, build and how they sit, and the row behind disappears into the shade of the row in front.
import { placeRng } from './PlacePack';

type Ctx = CanvasRenderingContext2D;
/** What a crowd wears: quiet first, a few bright. */
export const CROWD_CLOTHES = ['#e9e4d8', '#c9cdd2', '#8f98a3', '#5d6876', '#39424f', '#2c3a55', '#4d6a8c', '#7fa3bf', '#a8543f', '#c97b4a', '#d8b36a', '#6f7f5a', '#8b6f5a', '#b9a58c', '#f3efe6', '#24282f'] as const;
/** The four people a phone's cut-out crowd is drawn from: four shirts that differ in light as well as in colour, so the tints between them read. */
export const CARD_CLOTHES = ['#ece6d8', '#5d80a6', '#b8463a', '#4a5a48'] as const;
export const CROWD_BRIGHT = ['#d6453c', '#e9b23a', '#2f6fb3', '#3f9a68', '#ffffff'] as const;
export const CROWD_SKIN = ['#f1c7a5', '#dca37c', '#c08457', '#94603d', '#6b4530', '#4a2f22'] as const;
export const CROWD_HAIR = ['#17120f', '#2b1b12', '#4a3020', '#7a5230', '#b98f58', '#8d8d8d'] as const;

const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
/** Pure: a colour scaled toward black (k < 1) or white (k > 1). */
export function shade(h: string, k: number): string {
  const c = rgb(h).map((v) => Math.round(k <= 1 ? v * k : v + (255 - v) * Math.min(1, k - 1)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export interface OneCrowdOpts { rows: number; accent: string; bg?: string; perRow?: number; seed?: number }
/** Paint one tile of a stand full of people: the top row is the back of the stand. Wraps left to right. */
export function paintCrowdOne(ctx: Ctx, W: number, H: number, o: OneCrowdOpts): void {
  const r = placeRng(o.seed ?? 0x5eed), rows = o.rows * 2, rowH = H / rows, per = Math.round((o.perRow ?? 34) * 1.18), pitch = W / per;
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length];
  ctx.fillStyle = '#4a525e'; ctx.fillRect(0, 0, W, H);
  for (let row = 0; row < rows; row++) {
    const y0 = row * rowH, light = 0.74 + 0.26 * (row / Math.max(1, rows - 1));   // the back rows sit deeper under the stand
    // the tread, the seat backs, and the shade the row in front throws on it
    ctx.fillStyle = shade('#5b6472', light); ctx.fillRect(0, y0, W, rowH);
    ctx.fillStyle = shade('#3d4a5e', light); ctx.fillRect(0, y0 + rowH * 0.42, W, rowH * 0.44);
    ctx.fillStyle = shade('#8a919b', light); ctx.fillRect(0, y0 + rowH * 0.86, W, rowH * 0.05);
    ctx.fillStyle = shade('#2f3640', light); ctx.fillRect(0, y0 + rowH * 0.91, W, rowH * 0.09);
    const off = (row % 2) * 0.5;
    for (let i = 0; i < per; i++) {
      const gone = r() < 0.06, cx0 = (i + off + 0.5) * pitch + (r() - 0.5) * pitch * 0.34, stand = r() < 0.16, big = 0.86 + r() * 0.28;
      const cloth = r() < 0.06 ? o.accent : r() < 0.22 ? pick(CROWD_BRIGHT) : pick(CROWD_CLOTHES), skin = pick(CROWD_SKIN), hair = pick(CROWD_HAIR), arms = r(), hat = r() < 0.14, lean = (r() - 0.5) * pitch * 0.14, band = r() < 0.22 ? pick(CROWD_CLOTHES) : null;
      if (gone) continue;
      const bw = pitch * 0.86 * big, bh = pitch * (stand ? 1.42 : 0.98) * (0.92 + r() * 0.16), base = y0 + rowH * 0.94, top = base - bh, hr = pitch * 0.205 * (0.94 + r() * 0.12);
      for (const cx of cx0 + bw > W ? [cx0, cx0 - W] : [cx0]) {
        const g = ctx.createLinearGradient(cx - bw / 2, 0, cx + bw / 2, 0);   // the light comes from one side for everybody
        if (g) { g.addColorStop(0, shade(cloth, light * 1.0)); g.addColorStop(0.55, shade(cloth, light * 0.9)); g.addColorStop(1, shade(cloth, light * 0.62)); }
        ctx.fillStyle = g ?? shade(cloth, light);
        ctx.beginPath(); ctx.moveTo(cx - bw * 0.4, base); ctx.lineTo(cx - bw * 0.5 + lean * 0.6, top + pitch * 0.26); ctx.quadraticCurveTo(cx - bw * 0.48 + lean, top + pitch * 0.05, cx - bw * 0.2 + lean, top);
        ctx.lineTo(cx + bw * 0.2 + lean, top); ctx.quadraticCurveTo(cx + bw * 0.48 + lean, top + pitch * 0.05, cx + bw * 0.5 + lean * 0.6, top + pitch * 0.26); ctx.lineTo(cx + bw * 0.4, base); ctx.closePath(); ctx.fill();
        if (band) { ctx.fillStyle = shade(band, light * 0.95); ctx.fillRect(cx - bw * 0.42, top + bh * 0.42, bw * 0.84, bh * 0.2); }   // a stripe, a scarf, a bag
        ctx.fillStyle = 'rgba(12,16,24,0.34)'; ctx.fillRect(cx - bw / 2, base - bh * 0.16, bw, bh * 0.16);
        const hx = cx + lean, hy = top - hr * 0.72;
        ctx.fillStyle = shade(skin, light * 0.72); ctx.fillRect(hx - hr * 0.36, hy + hr * 0.5, hr * 0.72, hr * 0.7);
        if (stand && arms < 0.6) {
          ctx.strokeStyle = shade(cloth, light * 0.92); ctx.lineWidth = Math.max(2, pitch * 0.13); ctx.lineCap = 'round';
          for (const s of arms < 0.35 ? [-1, 1] : [arms < 0.48 ? -1 : 1]) { ctx.beginPath(); ctx.moveTo(cx + s * bw * 0.4, top + bh * 0.14); ctx.lineTo(cx + s * bw * 0.62, hy - pitch * 0.3); ctx.stroke(); ctx.fillStyle = shade(skin, light); ctx.beginPath(); ctx.arc(cx + s * bw * 0.62, hy - pitch * 0.32, pitch * 0.075, 0, Math.PI * 2); ctx.fill(); }
        }
        ctx.fillStyle = shade(skin, light); ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = shade(skin, light * 0.74); ctx.beginPath(); ctx.arc(hx, hy, hr, -Math.PI / 2.4, Math.PI / 2.2); ctx.fill();
        ctx.fillStyle = shade(hat ? cloth : hair, light); ctx.beginPath(); ctx.arc(hx, hy - hr * 0.16, hr * 1.05, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
        if (hat) ctx.fillRect(hx - hr * 1.3, hy - hr * 0.3, hr * 2.0, hr * 0.26);
      }
    }
  }
}

/** Pure: how much lighter, darker, warmer or cooler one fan's clothes and skin come out (a multiplier per channel): wider than a plain crowd's. */
export function crowdShadeOne(a: number, b: number): [number, number, number, number] {
  const v = 0.66 + a * 0.5, warm = (b - 0.5) * 0.26;
  return [Math.min(1.25, v * (1 + warm)), v, Math.min(1.25, v * (1 - warm)), 1];
}
