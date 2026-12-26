// QUALITY-P3 (2026-12-26): the in-game screens' design inventory, read from the source — how many DIFFERENT ways the 21 game hosts and
// the pieces they share draw the same thing. Read-only. `npx tsx scripts/probes/quality-p3/inventory.mts [outFile.json]`
//   topBars     each host's HUD bezel row (the first top-anchored row in its <HudFrame>): the distinct class strings
//   buttons     every <button>/<Link>/<a> className in the in-game layer: the distinct looks (colour + shape + size classes)
//   faces       font-mono / fel-heading (Chakra Petch) / font-display / font-sans uses
//   handColour  white/NN, black/NN, hex and arbitrary colour classes written by hand, and fel-* token classes
//   pause / countdown / end   which component draws each, per host
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const G = path.join(APP, 'components/games');
const hosts = fs.readdirSync(G).filter((f) => /-babylon\.tsx$/.test(f)).sort();
const pieces = ['boot-splash.tsx', 'paused-layer.tsx', 'pause-sheet.tsx', 'pause-button.tsx', 'controls-panel.tsx', 'game-shell.tsx', 'game-loading.tsx', 'mic-caption.tsx',
  'side-by-side.tsx', 'hoops-bottom-stack.tsx', 'hoops-evo.tsx', 'hoops-matchup-card.tsx', 'hoops-shot-clock.tsx', 'hoops-shot-meter.tsx', 'hud-zones.tsx', 'card-slot.tsx',
  'timing-prompt.tsx', 'combat-hud-band.tsx', 'combat-bars.tsx', 'boost-hud.tsx', 'judge-cards.tsx', 'dunk-beat-strip.tsx', 'dunk-field-board.tsx', 'dunk-poster.tsx', 'dunk-preload-card.tsx',
  'dunk-specials-chip.tsx', 'fight-presentation.tsx', 'photo-finish.tsx', 'race-course-map.tsx', 'three-point-options.tsx', 'place-loading-card.tsx', 'graphics-toggle.tsx',
  'body-play.tsx', 'touch-layout-settings.tsx', 'end-card-refusal.tsx', 'onevone-win-by-2.tsx', 'shoot-turns.tsx', 'board-hud.tsx', 'prq-float.tsx',
  ...fs.readdirSync(path.join(G, 'end-screen')).filter((f) => /\.tsx$/.test(f) && !/test/.test(f)).map((f) => `end-screen/${f}`),
  ...fs.readdirSync(path.join(G, 'tv-hud')).filter((f) => /\.tsx$/.test(f) && !/test/.test(f)).map((f) => `tv-hud/${f}`),
  ...(fs.existsSync(path.join(G, 'perf-grade')) ? fs.readdirSync(path.join(G, 'perf-grade')).filter((f) => /\.tsx$/.test(f) && !/test/.test(f)).map((f) => `perf-grade/${f}`) : []),
].filter((f) => fs.existsSync(path.join(G, f)));
const extra = [path.join(APP, 'lib/babylon/ui/TouchOverlay.tsx')].filter((f) => fs.existsSync(f));
const read = (f: string) => fs.readFileSync(path.isAbsolute(f) ? f : path.join(G, f), 'utf8');
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

// topBars
const topBars: Record<string, string> = {};
for (const h of hosts) {
  const s = read(h); const open = s.indexOf('<HudFrame'); if (open < 0) { topBars[h] = '(no HudFrame)'; continue; }
  const body = s.slice(open);
  const kit = /<HudTopBar\b/.exec(body);
  const raw = /className=(?:\{[^}]*?)?["'`]((?:absolute|relative)[^"'`]*\b(?:top-0|top-3|top-4)\b[^"'`]*)["'`]/.exec(body);
  topBars[h] = kit && (!raw || kit.index < raw.index) ? 'HudTopBar (kit)' : raw ? raw[1].trim() : '(none found)';
}
const topDistinct = new Map<string, string[]>();
for (const [h, c] of Object.entries(topBars)) topDistinct.set(c, [...(topDistinct.get(c) ?? []), h.replace('-babylon.tsx', '')]);

// buttons
const LOOK = /^(?:[a-z-]+:)*(?:bg-|text-(?!\[?\d|xs|sm|base|lg|xl|\dxl|left|right|center)|border(?:-|$)|rounded|h-|w-|min-h-|min-w-|px-|py-|p-|font-|tracking-|shadow)/;
const btnLooks = new Map<string, string[]>(); let btnTotal = 0; const kitBtn: Record<string, number> = {};
for (const f of [...hosts, ...pieces, ...extra]) {
  const s = read(f); const name = path.basename(f);
  kitBtn[name] = count(s, /<HudButton\b/g);
  for (const m of s.matchAll(/<(button|Link|a)\b([^>]*?(?:=>[^>]*?)*)>/g)) {
    btnTotal++;
    const cm = /className=(?:\{`([^`]*)`\}|"([^"]*)"|\{([^}]*)\})/.exec(m[2]); const cls = (cm?.[1] ?? cm?.[2] ?? cm?.[3] ?? '').replace(/\$\{[^}]*\}/g, ' ');
    const sig = cls.split(/\s+/).filter((c) => LOOK.test(c)).sort().join(' ') || '(no class / from a constant)';
    btnLooks.set(sig, [...(btnLooks.get(sig) ?? []), name]);
  }
}

// faces + colours
const all = [...hosts, ...pieces, ...extra].map(read).join('\n');
const faces = { 'font-mono': count(all, /\bfont-mono\b/g), 'fel-heading (Chakra Petch)': count(all, /\bfel-heading\b/g), 'font-display (Barlow Condensed)': count(all, /\bfont-display\b/g), 'font-sans (IBM Plex)': count(all, /\bfont-sans\b/g), "inline fontFamily": count(all, /fontFamily:/g) };
const handColour = { 'white/NN + black/NN by hand': count(all, /\b(?:text|bg|border|ring|from|to|via|divide|outline|fill|stroke|shadow)-(?:white|black)\/\[?[\d.]+\]?/g), 'hex literals': count(all, /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g), 'fel-* token classes': count(all, /\b(?:text|bg|border|ring|from|to|via|outline|fill|stroke|shadow|divide)-fel-[a-z0-9-]+/g) };
const rawSizes = { 'text-[Npx] by hand': count(all, /\btext-\[\d+(?:\.\d+)?px\]/g), 'text-[N.NNem] by hand': count(all, /\btext-\[\d+(?:\.\d+)?em\]/g), 'tailwind steps (text-xs…text-8xl)': count(all, /\btext-(?:xs|sm|base|lg|xl|[2-9]xl)\b/g) };

// pause / countdown / end, per host
const states: Record<string, { pause: string; countdown: string; start: string; touch: string }> = {};
const sheetModes = /new Set\(\[([\s\S]*?)\]\)/.exec(fs.readFileSync(path.join(APP, 'lib/ui/pauseSheet.ts'), 'utf8'))?.[1] ?? '';
for (const h of hosts) {
  const s = read(h); const boot = /<BootSplash\b/.test(s); const mode = /<BootSplash\b[^>]*?modeId=(?:"([\w-]+)"|\{([\w.]+)\})/.exec(s);
  states[h.replace('-babylon.tsx', '')] = {
    pause: boot ? (mode?.[1] && sheetModes.includes(`'${mode[1]}'`) ? 'BootSplash → PausedLayer (PauseSheet behind ui.pauseSheet 0)' : 'BootSplash → PausedLayer') : /<PausedLayer\b/.test(s) ? 'PausedLayer (own mount)' : 'own',
    countdown: boot ? 'BootSplash' : 'own', start: boot ? 'BootSplash' : 'own', touch: /<TouchOverlay\b/.test(s) ? 'TouchOverlay' : 'none / own',
  };
}
const out = {
  hosts: hosts.length, pieces: pieces.length,
  topBars: { distinct: topDistinct.size, onKit: Object.values(topBars).filter((c) => c.startsWith('HudTopBar')).length, list: Object.fromEntries(topDistinct) },
  buttons: { total: btnTotal, distinctLooks: btnLooks.size, onKit: Object.values(kitBtn).reduce((a, b) => a + b, 0), top: [...btnLooks.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 12).map(([k, v]) => `${v.length}× ${k}`) },
  faces, handColour, rawSizes, states,
};
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, states: undefined, buttons: { ...out.buttons, top: undefined } }, null, 1));
const st = Object.values(states); const tally = (k: 'pause' | 'countdown' | 'start' | 'touch') => { const m: Record<string, number> = {}; for (const s of st) m[s[k]] = (m[s[k]] ?? 0) + 1; return m; };
console.log('pause', tally('pause'), '\ncountdown', tally('countdown'), '\nstart', tally('start'), '\ntouch', tally('touch'));
