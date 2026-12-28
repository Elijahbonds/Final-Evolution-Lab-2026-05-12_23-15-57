// LIBRARY slice 1 (2026-12-26): the lit muscles on the moving demo, pictured and measured on the REAL exercise stage
// (components/library/exercise-stage.tsx through ./entry.tsx, a development bundle served with public/). No Next, no database.
//
//   npx tsx scripts/probes/library-s1/lit.mts <job> <outDir> [args]
//   info                       what is on the stage (meshes, materials), what the lit pass touches, and the phone budget
//                              numbers BEFORE (lit off) and AFTER (lit on): draws, active meshes, textures, materials, frame work
//   strips <kit> <skin> <size> before | after for the eight families (three phases of the loop each, the stage's own framing);
//                              kit male|female, skin a hex without '#', size phone (358x268, the sheet's box at 390) | desk (510x287)
//   colors                     one frame of the squat in each candidate hue on the lightest, a middle and the darkest skin
//   clothes                    the same frames lit through the clothes, on the skin only, and with the clothes ghosted (rig only)
//   ui                         the real LibraryDemo at 390x844 and 1440x900, knob 0 and knob 1
// The knob and the clothes rule are swapped in the BUNDLE (an esbuild load hook reads them from the query); the repo's
// constants are not touched. One browser, one page at a time.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { sheet } from '../visual-pass/lib.mts';

const ROOT = resolve(import.meta.dirname, '../../..');
const [job = 'info', outArg = '/tmp/library-s1', ...args] = process.argv.slice(2);
const OUT = resolve(outArg);
const SITE = join(OUT, 'site');
mkdirSync(SITE, { recursive: true });

export const LIGHTEST = 'FBE7D3', DARKEST = '241509', MIDDLE = 'C68642';
/** the eight families the brief names, by the loop each plays */
export const FAMILIES: [string, string][] = [
  ['squat', 'ex_squat'], ['hinge', 'ex_hinge'], ['press', 'ex_bench_press'], ['curl', 'ex_curl'],
  ['lunge', 'ex_reverse_lunge'], ['plank', 'ex_plank'], ['pull', 'ex_pullup'], ['jump', 'ex_jump'],
];

async function bundle(): Promise<void> {
  if (existsSync(join(SITE, 'rig.js')) && process.env.REBUILD !== '1') return;
  await build({
    entryPoints: [join(ROOT, 'scripts/probes/library-s1/entry.tsx')], bundle: true, outdir: SITE, entryNames: 'rig', format: 'esm', splitting: true, platform: 'browser',
    jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' }, tsconfig: join(ROOT, 'tsconfig.json'), logLevel: 'error', absWorkingDir: ROOT,
    banner: { js: 'var process = globalThis.process || { env: { NODE_ENV: "development" } };' },
    loader: { '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.woff2': 'empty', '.glb': 'empty', '.wasm': 'empty' },
    plugins: [{
      name: 's1-knob', setup(b) {
        b.onLoad({ filter: /lib\/library\/musclesLit\.ts$/ }, (a) => {
          let src = readFileSync(a.path, 'utf8');
          for (const [from, to] of [
            [/export const LIBRARY_MUSCLES_LIT = [01];/.exec(src)?.[0] ?? 'export const LIBRARY_MUSCLES_LIT = 0;', "export const LIBRARY_MUSCLES_LIT = new URLSearchParams(location.search).get('lit') === '1' ? 1 : 0;"],
            ["export const LIT_CLOTHES: 'through' | 'skin' | 'fade' = 'fade';", "export const LIT_CLOTHES: 'through' | 'skin' | 'fade' = (new URLSearchParams(location.search).get('clothes') as 'through' | 'skin' | null) ?? 'fade';"],
          ]) { if (!src.includes(from)) throw new Error(`lit.mts: "${from}" moved`); src = src.replace(from, to); }
          return { contents: src, loader: 'ts' };
        });
      },
    }],
  });
  const css = join(SITE, 'rig.css');
  if (!existsSync(css)) execFileSync(join(ROOT, 'node_modules/.bin/tailwindcss'), ['-c', join(ROOT, 'tailwind.config.ts'), '-i', join(ROOT, 'app/globals.css'), '-o', css], { cwd: ROOT, stdio: 'ignore' });
  writeFileSync(join(SITE, 'index.html'), '<!doctype html><html class="dark"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/rig.css"></head><body style="margin:0;background:#050505;color:#fff"><div id="root"></div><script type="module" src="/rig.js"></script></body></html>');
}

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.env': 'application/octet-stream', '.woff2': 'font/woff2' };
function serve(): Promise<{ url: string; close(): void }> {
  const server = createServer((req, res) => {
    const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
    const f = [join(SITE, p === '/' ? 'index.html' : p), join(ROOT, 'public', p)].find((x) => existsSync(x) && statSync(x).isFile());
    if (!f) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'cache-control': 'max-age=3600' });
    res.end(readFileSync(f));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => { const a = server.address() as { port: number }; ok({ url: `http://127.0.0.1:${a.port}`, close: () => server.close() }); }));
}

const GL_ARGS = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];
const NAME_SHIM = 'window.__name = window.__name || function (f) { return f; }';
const SIZE = { phone: { w: 358, h: 268 }, desk: { w: 510, h: 287 } } as const;

async function stageReady(page: Page): Promise<void> {
  await page.waitForFunction(() => document.querySelector('[data-testid="exercise-stage"]')?.getAttribute('data-state') === 'ready', undefined, { timeout: 600_000 });
  await page.waitForTimeout(800);
}
interface Fam { id: string; name: string; muscles: { primary: string[]; secondary: string[] }; hold: number | null; main: string[]; also: string[] }
const famOf = (page: Page, clip: string) => page.evaluate((c) => (window as unknown as { __rig: { forClip(c: string): Fam | null } }).__rig.forClip(c), clip);
const set = (page: Page, n: Record<string, unknown>) => page.evaluate((x) => (window as unknown as { __rigSet(n: unknown): void }).__rigSet(x), n);
/** freeze every started group but the idle at a fraction of the loop, and wait for drawn frames */
const freeze = (page: Page, clip: string, frac: number) => page.evaluate(async ([c, f]) => {
  const st = (window as unknown as { __FEL_LIBRARY_STAGE__: { scene: { animationGroups: { name: string; isStarted: boolean; from: number; to: number; goToFrame(n: number): void; pause(): void }[] } } }).__FEL_LIBRARY_STAGE__;
  const live = st.scene.animationGroups.filter((x) => x.isStarted && x.name !== 'idle_stand');
  const named = st.scene.animationGroups.find((x) => x.name === c);
  if (named && !live.includes(named)) live.unshift(named);
  for (const x of live) { x.goToFrame(x.from + (x.to - x.from) * (f as number)); x.pause(); }
  await new Promise((r) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(r)), 260));
}, [clip, frac] as const);

async function open(browser: Browser, url: string, o: { kit?: string; skin?: string; size?: keyof typeof SIZE; clothes?: string; dpr?: number }): Promise<Page> {
  const s = SIZE[o.size ?? 'phone'];
  const page = await browser.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: o.dpr ?? 1 });
  await page.addInitScript(NAME_SHIM);
  page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|401/.test(m.text())) console.log('console.error', m.text().slice(0, 300)); });
  const qs = [`kit=${o.kit ?? 'male'}`, o.skin ? `skin=${o.skin}` : '', o.clothes ? `clothes=${o.clothes}` : ''].filter(Boolean).join('&');
  await page.goto(`${url}/?${qs}#stage`);
  await stageReady(page);
  return page;
}

/** the budget numbers of the frame being drawn (mobileBudget.json's units: real draws, active meshes, GPU texture MB at 4 B/px x 1.33 mips) */
const MEASURE = `(async () => {
  const st = window.__FEL_LIBRARY_STAGE__; const sc = st.scene; const eng = st.engine;
  const js = []; let t0 = 0; let d0 = 0; let draws = 0; let n = 0;
  const a = sc.onBeforeRenderObservable.add(() => { t0 = performance.now(); d0 = eng._drawCalls.current; });
  const b = sc.onAfterRenderObservable.add(() => { js.push(performance.now() - t0); draws = Math.max(draws, eng._drawCalls.current - d0); n++; });
  await new Promise((r) => { const t = () => (n >= 90 ? r() : requestAnimationFrame(t)); requestAnimationFrame(t); });
  sc.onBeforeRenderObservable.remove(a); sc.onAfterRenderObservable.remove(b);
  const s = js.slice(10).sort((x, y) => x - y);
  let tex = 0; const seen = new Set(); for (const t of sc.textures) { const it = t._texture; if (!it || seen.has(it) || !it.isReady) continue; seen.add(it); tex += it.width * it.height * 4 * (it.generateMipMaps ? 1.33 : 1) * (it.isCube ? 6 : 1); }
  let vb = 0; for (const m of sc.meshes) if (m.isVerticesDataPresent && m.isVerticesDataPresent('felLit')) vb += m.getTotalVertices() * 8;
  return { draws, activeMeshes: sc.getActiveMeshes().length, materials: sc.materials.length, textures: sc.textures.length, textureMb: +(tex / 1048576).toFixed(1), litBufferKb: +(vb / 1024).toFixed(1),
    workP50: +s[Math.floor(s.length / 2)].toFixed(2), workP95: +s[Math.floor(s.length * 0.95)].toFixed(2), effects: Object.keys(eng._compiledEffects || {}).length, lit: st.lit() ? st.lit().lit() : [] };
})()`;

async function infoJob(): Promise<void> {
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: GL_ARGS });
  const out: Record<string, unknown> = {};
  for (const kit of ['male', 'female']) {
    const page = await open(browser, url, { kit });
    const cdp = await page.context().newCDPSession(page);
    const fam = (await famOf(page, 'ex_squat'))!;
    await set(page, { clip: 'ex_squat', muscles: fam.muscles, lit: false }); await page.waitForTimeout(2500);
    const meshes = await page.evaluate(() => { const st = (window as unknown as { __FEL_LIBRARY_STAGE__: { hero: { root: { getChildMeshes(d: boolean): { name: string; isEnabled(): boolean; getTotalVertices(): number; skeleton: unknown; material: { name: string; getClassName(): string } | null }[] } } } }).__FEL_LIBRARY_STAGE__; return st.hero.root.getChildMeshes(false).filter((m) => m.getTotalVertices() > 0).map((m) => `${m.name}${m.isEnabled() ? '' : '(off)'} v${m.getTotalVertices()} ${m.skeleton ? 'skinned' : 'rigid'} ${m.material?.getClassName()}:${m.material?.name}`); });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const before = await page.evaluate(MEASURE);
    const t0 = Date.now();
    await set(page, { lit: true });
    await page.waitForFunction(() => document.querySelector('[data-testid="exercise-stage"]')?.getAttribute('data-lit') === 'on', undefined, { timeout: 120_000 });
    const onMs = Date.now() - t0;
    await page.waitForTimeout(1500);
    const after = await page.evaluate(MEASURE);
    await set(page, { lit: false }); await page.waitForTimeout(1200);
    const off = await page.evaluate(MEASURE);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    out[kit] = { meshes, before, after, afterOff: off, litOnMs4xCpu: onMs };
    await page.close();
  }
  await browser.close(); close();
  writeFileSync(join(OUT, 'info.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
}

async function stripsJob(): Promise<void> {
  const [kit = 'male', skin = MIDDLE, size = 'phone'] = args;
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: GL_ARGS });
  const page = await open(browser, url, { kit, skin, size: size as keyof typeof SIZE, clothes: process.env.CLOTHES, dpr: Number(process.env.DPR ?? 1) });
  const tag = `${kit}-${skin}-${size}${process.env.CLOTHES ? `-${process.env.CLOTHES}` : ''}`;
  const dir = join(OUT, `shots-${tag}`); mkdirSync(dir, { recursive: true });
  const tiles: [string, string][] = [];
  const fams = (process.env.FAMS ? FAMILIES.filter(([n]) => process.env.FAMS!.split(',').includes(n)) : FAMILIES);
  const FRACS = [0.05, 0.4, 0.7];
  const rows: unknown[] = [];
  for (const [name, clip] of fams) {
    const fam = await famOf(page, clip);
    if (!fam) { console.log(name, clip, 'NO ENTRY PLAYS IT'); continue; }
    await set(page, { clip, hold: null, muscles: fam.muscles, lit: false });
    await page.waitForTimeout(2200);   // the camera eases to the loop's framing
    const shot = async (lit: boolean) => {
      await set(page, { lit });
      await page.waitForTimeout(lit ? 2400 : 400);
      for (const [k, f] of FRACS.entries()) { await freeze(page, clip, f); const file = join(dir, `${name}-${lit ? 'after' : 'before'}-${k}.png`); await page.screenshot({ path: file }); tiles.push([`${name} · ${lit ? 'lit' : 'before'} · ${Math.round(f * 100)}%`, file]); }
    };
    await shot(false); await shot(true);
    const litNow = await page.evaluate(() => (window as unknown as { __FEL_LIBRARY_STAGE__: { lit(): { lit(): unknown[] } | null } }).__FEL_LIBRARY_STAGE__.lit()?.lit() ?? []);
    const camNow = await page.evaluate(() => { const c = (window as unknown as { __FEL_LIBRARY_STAGE__: { cam: { alpha: number; beta: number; radius: number; target: { y: number } } } }).__FEL_LIBRARY_STAGE__.cam; return [c.alpha, c.beta, c.radius, c.target.y].map((v) => +v.toFixed(2)); });
    console.log('cam while lit', name, JSON.stringify(camNow), JSON.stringify(fam.muscles));
    rows.push({ name, clip, entry: fam.name, main: fam.main, also: fam.also, lit: litNow });
    console.log(name, clip, fam.name, 'main', fam.main.join(','), 'also', fam.also.join(','), 'lit meshes', JSON.stringify(litNow));
    await set(page, { lit: false });
  }
  writeFileSync(join(OUT, `strips-${tag}.json`), JSON.stringify(rows, null, 1));
  const s = SIZE[size as keyof typeof SIZE];
  sheet(join(OUT, `strips-${tag}.png`), tiles, 6, `${s.w}x${s.h}`, `${kit} kit · skin #${skin} · ${size} · before | lit`);
  await browser.close(); close();
}

async function colorsJob(): Promise<void> {
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: GL_ARGS });
  const HUES: [string, string][] = (process.env.HUES ?? 'cyan=#00E5FF,ember=#FF7A2F,gold=#FFD700,crimson=#FF3366,emerald=#00FF9D').split(',').map((h) => h.split('=') as [string, string]);
  const tiles: [string, string][] = [];
  for (const skin of [LIGHTEST, MIDDLE, DARKEST]) {
    const page = await open(browser, url, { kit: 'male', skin, dpr: 2 });
    for (const [clip, frac] of [['ex_curl', 0.45], ['ex_squat', 0.45]] as const) {
      const fam = (await famOf(page, clip))!;
      await set(page, { clip, muscles: fam.muscles, lit: true }); await page.waitForTimeout(2600);
      await freeze(page, clip, frac);
      for (const [name, hex] of HUES) {
        await page.evaluate((h) => { const st = (window as unknown as { __FEL_LIBRARY_STAGE__: { scene: { materials: { pluginManager?: { getPlugin(n: string): { color: { r: number; g: number; b: number } } | null } }[] } } }).__FEL_LIBRARY_STAGE__; const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); for (const m of st.scene.materials) { const p = m.pluginManager?.getPlugin('FELMusclesLit'); if (p) { p.color.r = c[0]; p.color.g = c[1]; p.color.b = c[2]; } } }, hex);
        await page.waitForTimeout(350);
        const file = join(OUT, `color-${skin}-${clip}-${name}.png`); await page.screenshot({ path: file }); tiles.push([`#${skin} · ${clip} · ${name}`, file]);
      }
    }
    await page.close();
  }
  sheet(join(OUT, 'colors.png'), tiles, HUES.length, '537x402', 'the curl and the squat, one hue a column, lightest / middle / darkest skin');
  await browser.close(); close();
}

async function clothesJob(): Promise<void> {
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: GL_ARGS });
  const tiles: [string, string][] = [];
  const CLIPS: [string, string, number][] = [['squat', 'ex_squat', 0.45], ['press', 'ex_bench_press', 0.4], ['pull', 'ex_pullup', 0.5], ['hinge', 'ex_hinge', 0.45]];
  for (const mode of ['through', 'skin', 'ghost']) {
    const page = await open(browser, url, { kit: 'male', skin: MIDDLE, clothes: mode === 'skin' ? 'skin' : 'through' });
    for (const [name, clip, frac] of CLIPS) {
      const fam = (await famOf(page, clip))!;
      await set(page, { clip, muscles: fam.muscles, lit: true }); await page.waitForTimeout(2600);
      await freeze(page, clip, frac);
      if (mode === 'ghost') {
        // RIG ONLY: the garments drawn at a third, the skin under them put back (bodyMask keeps the full list). Not product code.
        await page.evaluate(() => { const st = (window as unknown as { __FEL_LIBRARY_STAGE__: { hero: { root: { getChildMeshes(d: boolean): { name: string; visibility: number; skeleton: unknown; metadata: { felBodyIndices0?: ArrayLike<number> } | null; setIndices(i: number[]): void; getTotalVertices(): number }[] } } } }).__FEL_LIBRARY_STAGE__; for (const m of st.hero.root.getChildMeshes(false)) { if (/^Body/.test(m.name)) { const full = m.metadata?.felBodyIndices0; if (full) m.setIndices(Array.from(full)); } else if (m.skeleton && !/hair|eye|brow|lash|teeth|tongue/i.test(m.name) && m.getTotalVertices() > 0) m.visibility = 0.3; } });
        await page.waitForTimeout(400);
      }
      const file = join(OUT, `clothes-${mode}-${name}.png`); await page.screenshot({ path: file }); tiles.push([`${name} · ${mode}`, file]);
    }
    await page.close();
  }
  sheet(join(OUT, 'clothes.png'), tiles, CLIPS.length, '358x268', 'lit through the clothes / on the skin only / clothes ghosted (rig only)');
  await browser.close(); close();
}

async function uiJob(): Promise<void> {
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: GL_ARGS });
  const tiles: Record<string, [string, string][]> = { phone: [], desk: [] };
  const report: Record<string, unknown> = {};
  for (const [size, vp] of [['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['desk', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }]] as const) {
    for (const lit of ['0', '1']) for (const [name, clip] of [['squat', 'ex_squat'], ['pull', 'ex_pullup']] as const) {
      const page = await browser.newPage(vp); await page.addInitScript(NAME_SHIM);
      const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
      await page.goto(`${url}/?kit=male&skin=${MIDDLE}#stage`);   // (only to ask the page which entry plays the loop)
      await page.waitForFunction(() => !!(window as unknown as { __rig?: unknown }).__rig);
      const fam = (await famOf(page, clip))!;
      await page.goto(`${url}/?kit=male&skin=${MIDDLE}&lit=${lit}#ui:${encodeURIComponent(fam.id)}`); await page.reload();
      await stageReady(page); await page.waitForTimeout(2500);
      const r = await page.evaluate(() => ({ overflowX: document.documentElement.scrollWidth - window.innerWidth,
        toggle: (() => { const b = document.querySelector('[data-testid="lit-toggle"]') as HTMLElement | null; if (!b) return null; const q = b.getBoundingClientRect(); return { text: b.textContent, pressed: b.getAttribute('aria-pressed'), w: Math.round(q.width), h: Math.round(q.height) }; })(),
        legend: Array.from(document.querySelectorAll('[data-testid="lit-legend"] li')).map((l) => l.textContent),
        small: Array.from(document.querySelectorAll('[data-testid="lit-legend"] span, [data-testid="lit-toggle"]')).map((e) => parseFloat(getComputedStyle(e).fontSize)).filter((p) => p && p < 12).length,
        lit: document.querySelector('[data-testid="exercise-stage"]')?.getAttribute('data-lit') ?? null }));
      const file = join(OUT, `ui-${size}-${name}-lit${lit}.png`); await page.screenshot({ path: file });
      tiles[size].push([`${name} · knob ${lit}`, file]);
      if (lit === '1') {
        await page.click('[data-testid="lit-toggle"]'); await page.waitForTimeout(900);
        const off = join(OUT, `ui-${size}-${name}-lit1-off.png`); await page.screenshot({ path: off }); tiles[size].push([`${name} · knob 1, switched off`, off]);
        (r as Record<string, unknown>).afterOff = await page.evaluate(() => ({ pressed: document.querySelector('[data-testid="lit-toggle"]')?.getAttribute('aria-pressed'), legend: document.querySelectorAll('[data-testid="lit-legend"] li').length, lit: document.querySelector('[data-testid="exercise-stage"]')?.getAttribute('data-lit') }));
      }
      report[`${size}:${name}:knob${lit}`] = { ...r, errors };
      await page.close();
    }
  }
  sheet(join(OUT, 'ui-phone.png'), tiles.phone, 6, '390x844', 'the demo switcher at 390x844 (shot at 2x)');
  sheet(join(OUT, 'ui-desk.png'), tiles.desk, 3, '1200x750', 'the demo switcher at 1440x900');
  writeFileSync(join(OUT, 'ui.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report, null, 1));
  await browser.close(); close();
}

await bundle();
if (job === 'info') await infoJob();
else if (job === 'strips') await stripsJob();
else if (job === 'colors') await colorsJob();
else if (job === 'clothes') await clothesJob();
else if (job === 'ui') await uiJob();
else { console.error(`unknown job ${job}`); process.exit(2); }
