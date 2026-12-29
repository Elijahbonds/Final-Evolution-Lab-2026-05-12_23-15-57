// lane/combat-hud (owner 2026-12-17, "health bars/energy bars"): the shared fight bars as a phone sees them — the duel row (you, the
// round, the rival mirrored), the horde's chi-only stack, the story's HEART / STAMINA / SPELL column and a boss bar with its phase ticks — rendered
// from components/games/combat-bars.tsx itself (renderToStaticMarkup) over a dark frame, shot at 390×844 and 844×390, DPR 3.
// A browser job: run it inside a gate-run.sh hold.   OUT=<dir> npx tsx scripts/probes/combat-hud/bars-shot.mts
import fs from 'node:fs';
import * as ReactNs from 'react';
import { createElement as h } from 'react';
(globalThis as unknown as { React: unknown }).React = (ReactNs as unknown as { default?: unknown }).default ?? ReactNs;   // the app's .tsx compile to React.createElement here (jsx: preserve)
import { renderToStaticMarkup } from 'react-dom/server';
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import * as CBM from '../../../components/games/combat-bars';
// tsx loads the .tsx as CommonJS here, so the named exports sit on the module's default
const CB = ((CBM as unknown as { default?: typeof CBM }).default ?? CBM) as typeof CBM;
const { BossBar, DuelBarsRow, FightBar, FIGHT_BAR_PX, FighterBars } = CB;

const OUT = process.env.OUT ?? '/tmp/combat-hud-bars';
fs.mkdirSync(OUT, { recursive: true });

// The handful of utility classes the bars use (the app's Tailwind build is not on this page).
const CSS = `
html,body{margin:0;background:#0b0f16;color:#fff;font-family:system-ui,-apple-system,sans-serif}
.flex{display:flex}.flex-col{flex-direction:column}.flex-row-reverse{flex-direction:row-reverse}.flex-1{flex:1 1 0%}
.items-start{align-items:flex-start}.items-end{align-items:flex-end}.items-center{align-items:center}.justify-between{justify-content:space-between}
.gap-2{gap:.5rem}.px-4{padding-left:1rem;padding-right:1rem}.py-3{padding-top:.75rem;padding-bottom:.75rem}.shrink-0{flex-shrink:0}
.w-full{width:100%}.min-w-0{min-width:0}.relative{position:relative}.absolute{position:absolute}.overflow-hidden{overflow:hidden}
.inset-y-0{top:0;bottom:0}.pointer-events-none{pointer-events:none}
[class*="gap-[0.25em]"]{gap:.25em}[class*="gap-[0.35em]"]{gap:.35em}[class*="gap-[0.2em]"]{gap:.2em}[class*="w-[2px]"]{width:2px}
.frame{position:relative;width:100%;height:100vh;background:radial-gradient(ellipse at 50% 70%,#2a3444 0%,#0b0f16 70%);overflow:hidden}
.top{position:absolute;left:0;right:0;top:0}.story{position:absolute;right:12px;top:12px;width:14rem;display:flex;flex-direction:column;gap:4px}
.horde{position:absolute;left:12px;top:12px;width:11rem}.boss{position:absolute;left:50%;transform:translateX(-50%);bottom:16%;width:min(56vw,26rem)}
.round{font:800 12px system-ui;letter-spacing:.12em;color:#ffd75e;text-align:center}.tag{position:absolute;left:12px;bottom:10px;font:600 11px system-ui;color:#9aa4b2}
`;

const duel = renderToStaticMarkup(h(DuelBarsRow, { hud: { hp: 72, chi: 100, guard: 40, foeHp: 118, foeHpMax: 215, foeChi: 35, foeGuard: 88 } },
  h('div', { className: 'round' }, 'ROUND 2 · 1–0')));
const horde = renderToStaticMarkup(h(FighterBars, { side: 'you', hp: null, energy: 64, energyLabel: 'CHI', width: '100%' }));
const story = renderToStaticMarkup(h('div', null,
  h(FightBar, { value: 142, max: 220, tone: 'you', px: FIGHT_BAR_PX.health, labelWidth: '4.7em', figureWidth: '3.6em', label: 'HEART', figure: '142/220', title: 'Heart' }),
  h(FightBar, { value: 60, max: 100, tone: 'info', px: FIGHT_BAR_PX.energy, labelWidth: '4.7em', figureWidth: '3.6em', label: 'STAMINA', figure: 60, title: 'Stamina' }),
  h(FightBar, { value: 100, max: 100, tone: 'power', px: FIGHT_BAR_PX.energy, labelWidth: '4.7em', figureWidth: '3.6em', label: 'SPELL', figure: '100%', glow: true, title: 'Spell full: a super is ready' })));
const boss = renderToStaticMarkup(h(BossBar, { name: '[PLACEHOLDER] Stone Warden', hp: 410, hpMax: 900, phases: '0.66,0.33', phase: 2 }));

const pages: Record<string, string> = {
  duel: `<div class="frame"><div class="top">${duel}</div><div class="tag">Karate VS / Mixed Combat / Duel / Showdown · combat.bars2 = 1</div></div>`,
  story: `<div class="frame"><div class="story">${story}</div><div class="boss">${boss}</div><div class="tag">Story + boss bar · combat.bars2 = 1</div></div>`,
  horde: `<div class="frame"><div class="horde">${horde}</div><div class="tag">Karate (the horde) · chi only · combat.bars2 = 1</div></div>`,
};
const exe = chromiumExe();
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
try {
  for (const [name, body] of Object.entries(pages)) {
    for (const [prof, vp] of [['portrait', { width: 390, height: 844 }], ['landscape', { width: 844, height: 390 }]] as const) {
      const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
      const p = await ctx.newPage();
      await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${body}</body></html>`);
      await p.screenshot({ path: `${OUT}/bars-${name}-${prof}.jpg`, type: 'jpeg', quality: 85 });
      await ctx.close();
      console.log(`shot ${OUT}/bars-${name}-${prof}.jpg`);
    }
  }
} finally { await b.close(); }
