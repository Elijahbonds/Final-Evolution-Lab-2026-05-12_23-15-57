// VISUAL-PASS (2026-12-25, audit only): what the screens crawlers share — the three sizes, the in-page reading, the sheet.
//   AUDIT    a string evaluated in the page: sideways overflow, text under 12 px, placeholder words, broken pictures, things
//            hanging off the right edge, weak contrast (ratio under 3 against the nearest painted background), small tap targets.
//            Every number is a pointer to a picture, never a finding by itself (the report cites what was looked at).
//   sheet()  a labelled contact sheet with ImageMagick's montage (already on the box; no dependency added).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

export const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  side: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  desk: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
} as const;
export type SizeId = keyof typeof SIZES;

export const AUDIT = `(() => {
  const vw = window.innerWidth, vh = window.innerHeight;
  const de = document.documentElement;
  const out = { vw, vh, docW: de.scrollWidth, docH: de.scrollHeight, overflowX: Math.max(0, de.scrollWidth - vw), small: [], smallCount: 0, placeholders: [], broken: [], offRight: [], lowContrast: [], lowContrastCount: 0, tinyTap: [], tinyTapCount: 0, textLen: (document.body.innerText || '').length };
  const vis = (el) => { const s = getComputedStyle(el); if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) < 0.05) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const scroller = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1) return true; } return false; };
  const rgb = (c) => { const m = /rgba?\\(([^)]+)\\)/.exec(c); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const bgOf = (el) => { let acc = null; for (let p = el; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.backgroundImage && s.backgroundImage !== 'none') return null; const c = rgb(s.backgroundColor); if (c && c.a > 0) { if (!acc) acc = { ...c }; else { const a = acc.a; acc = { r: acc.r * a + c.r * (1 - a), g: acc.g * a + c.g * (1 - a), b: acc.b * a + c.b * (1 - a), a: a + c.a * (1 - a) }; } if (acc.a >= 0.98) return acc; } } const a = acc ? acc.a : 0; const base = { r: 5, g: 5, b: 5 }; return acc ? { r: acc.r * a + base.r * (1 - a), g: acc.g * a + base.g * (1 - a), b: acc.b * a + base.b * (1 - a), a: 1 } : { ...base, a: 1 }; };
  const sel = (el) => { let s = el.tagName.toLowerCase(); if (el.id) s += '#' + el.id; const c = String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || '').trim().split(/\\s+/).slice(0, 4).join('.'); return c ? s + '.' + c : s; };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = (n.nodeValue || '').trim(); if (!t) continue;
    const el = n.parentElement; if (!el || seen.has(el) || !vis(el)) continue; seen.add(el);
    if (/^(script|style|noscript|pre)$/i.test(el.tagName)) continue;
    const s = getComputedStyle(el); const px = parseFloat(s.fontSize);
    const r = el.getBoundingClientRect();
    if (px < 12) { out.smallCount++; if (out.small.length < 10) out.small.push({ px: Math.round(px * 10) / 10, text: t.slice(0, 50), el: sel(el), y: Math.round(r.top + window.scrollY) }); }
    if (/\\[PLACEHOLDER\\]|lorem ipsum|\\bTODO\\b|\\bTBD\\b|\\bundefined\\b|\\bNaN\\b|\\{\\{|\\[object Object\\]|coming soon/i.test(t) && out.placeholders.length < 10) out.placeholders.push({ text: t.slice(0, 80), el: sel(el) });
    const fg = rgb(s.color); const bg = bgOf(el);
    if (fg && bg && fg.a > 0) { const a = fg.a * Number(s.opacity || 1); const mix = { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a) }; const L1 = lum(mix), L2 = lum(bg); const cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); if (cr < 3) { out.lowContrastCount++; if (out.lowContrast.length < 10) out.lowContrast.push({ cr: Math.round(cr * 100) / 100, px: Math.round(px), text: t.slice(0, 50), el: sel(el), y: Math.round(r.top + window.scrollY) }); } }
  }
  for (const img of document.images) { if (img.complete && img.naturalWidth === 0 && vis(img) && out.broken.length < 10) out.broken.push((img.currentSrc || img.src || '').slice(-80)); }
  for (const el of document.body.querySelectorAll('*')) {
    if (!vis(el)) continue; const r = el.getBoundingClientRect();
    if (r.right > vw + 2 && r.left < vw && r.width < vw * 3 && !scroller(el) && getComputedStyle(el).position !== 'fixed' && out.offRight.length < 8 && el.children.length === 0) out.offRight.push({ by: Math.round(r.right - vw), el: sel(el), text: (el.textContent || '').trim().slice(0, 40), y: Math.round(r.top + window.scrollY) });
  }
  if (matchMedia('(pointer: coarse)').matches || vw < 900) for (const el of document.body.querySelectorAll('a[href],button,[role=button],input,select')) {
    if (!vis(el)) continue; const r = el.getBoundingClientRect(); if (Math.min(r.width, r.height) < 32) { out.tinyTapCount++; if (out.tinyTap.length < 8) out.tinyTap.push({ w: Math.round(r.width), h: Math.round(r.height), el: sel(el), text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30) }); }
  }
  return out;
})()`;

/** A labelled contact sheet. `tiles` = [label, file]; missing files are skipped. `geom` is each tile's box in px. */
export function sheet(outFile: string, tiles: [string, string][], cols: number, geom: string, title?: string): void {
  const args: string[] = [];
  for (const [label, f] of tiles) if (fs.existsSync(f)) args.push('-label', label, f);
  if (!args.length) return;
  execFileSync('montage', [...args, '-tile', `${cols}x`, '-geometry', `${geom}+4+4`, '-pointsize', '15', '-background', '#16161c', '-fill', '#e8e8ee', ...(title ? ['-title', title] : []), outFile], { stdio: 'inherit' });
}
