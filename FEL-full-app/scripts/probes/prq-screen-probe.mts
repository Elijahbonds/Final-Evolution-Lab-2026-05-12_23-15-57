// prq-screen-probe: the body rating screens in a real browser (docs/PRQ-REAL-PLAN.md section 8), on /dev/prq with its made-up people.
//   1. PICTURES   four people at 390, 768 and 1280 wide, two of their test pages, the Profile pieces, and two sheets (phone, computer)
//   2. FIT        no sideways scroll, no text under 12 px, no tap target under 44 px (a link inside a sentence is let off, WCAG 2.5.8)
//   3. AXE        the accessibility rules, on every page above
//   4. KEYBOARD   a test typed, saved and undone with the keyboard alone, with a ring on every stop
//   5. STAYS HERE a comparison group and a body weight typed for real into this browser's storage: not in any request, header, console line or
//                 other storage key, and gone after Clear (the owner's privacy sentence of 2026-12-27)
//   6. THE DOOR   /profile/body with nobody signed in: the login while prq.realOn ships 1, a 404 at 0
// Needs a `next dev` of this tree (no .env, no database). Starts no server.   BASE=http://127.0.0.1:3998 SHOTS=<dir> npx tsx scripts/probes/prq-screen-probe.mts
import { chromium, type BrowserContext, type Page } from 'playwright-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromiumExe } from './_chromium.mts';
import * as shipped from '../../lib/prq-real/shipped';

const { PRQ_REAL_ON } = (shipped as unknown as { default?: typeof shipped }).default ?? shipped;

const BASE = process.env.BASE ?? 'http://127.0.0.1:3998', SHOTS = process.env.SHOTS ?? '/tmp/prq-shots';
mkdirSync(SHOTS, { recursive: true });
const PEOPLE = ['man', 'woman', 'teen', 'empty'], SIZES = [['phone', 390, 844], ['tablet', 768, 1024], ['computer', 1280, 900]] as const;
const bad: string[] = [];
const say = (ok: boolean, what: string) => { console.log(`${ok ? 'ok  ' : 'BAD '} ${what}`); if (!ok) bad.push(what); };

const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true });
// tsx names inner functions through a helper the page does not have
const ready = async (c: BrowserContext) => { await c.addInitScript('window.__name = (f) => f'); return c; };
const open = async (p: Page, url: string, people = true) => {
  await p.goto(`${BASE}${url}`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await p.waitForSelector('main h2, main [data-fel-primary], main [data-prq-bar]', { timeout: 120_000 });
  await p.addStyleTag({ content: `nextjs-portal${people ? '' : ',nav[aria-label="Made-up people"]'}{display:none!important}` });
  await p.waitForTimeout(600);
};

const fit = () => {
  const out: string[] = [], seen = (e: Element) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && !e.closest('.sr-only'); };
  if (document.documentElement.scrollWidth > innerWidth) out.push(`scrolls sideways by ${document.documentElement.scrollWidth - innerWidth} px`);
  for (const e of document.querySelectorAll('main *')) {
    if (!seen(e)) continue;
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12) out.push(`under 12 px: ${e.textContent!.trim().slice(0, 40)}`);
    if (e.matches('a,button,summary,select,input:not([type=radio])')) {
      const r = e.getBoundingClientRect(), inline = e.matches('a') && getComputedStyle(e).display === 'inline';
      if (!inline && r.height < 43.5) out.push(`target ${Math.round(r.height)} px: ${e.textContent!.trim().slice(0, 40) || e.id}`);
    }
  }
  return out;
};
const axe = readFileSync(join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8');
const check = async (p: Page, name: string) => {
  const f = await p.evaluate(fit);
  say(!f.length, `fit ${name}${f.length ? `: ${[...new Set(f)].join('; ')}` : ''}`);
  await p.evaluate(axe);
  const v = await p.evaluate(async () => (await (window as unknown as { axe: { run(c: unknown): Promise<{ violations: { id: string; nodes: { target: string[]; failureSummary?: string }[] }[] }> } }).axe.run({ include: ['main'] })).violations.map((x) => `${x.id} x${x.nodes.length} ${x.nodes[0].target} ${x.nodes[0].failureSummary?.replace(/\s+/g, ' ').slice(0, 160)}`));
  say(!v.length, `axe ${name}${v.length ? `: ${v.join('; ')}` : ''}`);
};

// ── 1 to 3 ──────────────────────────────────────────────────────────────────────────────────────────────────────────
for (const [size, width, height] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: size === 'computer' ? 1 : 2, hasTouch: size !== 'computer', isMobile: size !== 'computer', reducedMotion: 'reduce' });
  await ready(ctx);
  const p = await ctx.newPage(), broke: string[] = [];
  p.on('pageerror', (e) => broke.push(e.message));
  for (const who of PEOPLE) {
    await open(p, `/dev/prq?who=${who}`, false);
    await p.screenshot({ path: join(SHOTS, `${size}-${who}-top.png`) });
    await check(p, `${size} ${who}`);
    await p.screenshot({ path: join(SHOTS, `${size}-${who}.png`), fullPage: true });
  }
  for (const t of ['side-step', 'single-leg-stand', 'standing-long-jump', 'grip', 'brisk-walk-1500', 'shuttle-run']) {
    await open(p, `/dev/prq?who=empty&test=${t}`, false);
    await check(p, `${size} test ${t}`);
    await p.screenshot({ path: join(SHOTS, `${size}-test-${t}.png`), fullPage: true });
  }
  await open(p, '/dev/prq?who=man&view=profile', false);
  await p.screenshot({ path: join(SHOTS, `${size}-profile.png`) });
  await open(p, '/dev/prq?who=woman&offline=1');
  say((await p.textContent('main'))!.includes('We could not reach your account'), `${size} offline is said`);
  say(!broke.length, `${size} no page error${broke.length ? `: ${broke[0]}` : ''}`);
  await ctx.close();
}

// ── 4 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const p = await (await ready(await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }))).newPage();
  await open(p, '/dev/prq?who=empty&test=standing-long-jump');
  const stops: string[] = [], bare: string[] = [];
  const tab = async () => {
    await p.keyboard.press('Tab');
    const s = await p.evaluate(() => {
      const e = document.activeElement as HTMLElement, host = e.matches('.sr-only') ? e.closest('label')! : e, c = getComputedStyle(host);
      return { id: e.id, name: (e.getAttribute('aria-label') ?? (e.id ? document.querySelector(`label[for="${e.id}"]`)?.textContent : null) ?? host.textContent ?? '').trim().slice(0, 40), inMain: !!e.closest('main'), ring: (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 2) || c.boxShadow.includes('0px 0px 0px 2px') };
    });
    if (s.inMain) { stops.push(s.name); if (!s.ring) bare.push(s.name); }
    return s;
  };
  for (let i = 0; i < 40 && (await tab()).id !== 'f-t1'; i++);
  await p.keyboard.type('7'); await tab(); await p.keyboard.type('1'); await p.keyboard.press('Enter');
  say((await p.textContent('main'))!.includes('216 cm (7 ft 1 in)') && await p.evaluate(() => document.activeElement?.getAttribute('role') === 'status'), 'keyboard: typed 7 ft 1 in, Enter saved it, and focus is on the result');
  await tab(); await p.keyboard.press('Enter');
  say((await p.textContent('main'))!.includes('Taken back. Nothing was kept.'), 'keyboard: the next stop is Undo and it takes it back');
  await p.fill('#f-t1', '40'); await p.keyboard.press('Enter');
  say(await p.evaluate(() => document.activeElement?.id === 'f-t1' && document.activeElement.getAttribute('aria-invalid') === 'true' && !!document.querySelector('#prq-error[role=alert]')?.textContent), 'keyboard: an impossible number is refused, said aloud, and focus is on the box');
  await open(p, '/dev/prq?who=man');
  for (let i = 0; i < 60; i++) await tab();
  say(!bare.length, `keyboard: a ring on all ${stops.length} stops${bare.length ? `, not on: ${bare.join('; ')}` : ''}`);
  console.log(`     first stops: ${stops.slice(0, 24).join(' | ')}`);
}

// ── 5 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const ctx = await ready(await browser.newContext({ viewport: { width: 390, height: 844 } })), p = await ctx.newPage(), out: string[] = [];
  ctx.on('request', (r) => out.push(`${r.method()} ${r.url()} ${JSON.stringify(r.headers())} ${r.postData() ?? ''}`));
  p.on('console', (m) => out.push(`console ${m.text()}`));
  await open(p, '/dev/prq?who=empty&phone=real');
  out.length = 0;
  await p.locator('label:has(input[value=women])').click();
  await p.fill('#fel-weight', '183.7'); await p.click('text=Save weight');   // lb: 83.3 kg
  await p.waitForFunction(() => Object.keys(localStorage).some((k) => k.startsWith('fel.body.me')));
  const kept = await p.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('fel.body.me')));
  say(kept.length === 1 && kept[0][1] === '{"group":"women","bodyKg":83.3}', `kept in one key on this device: ${JSON.stringify(kept)}`);
  // every way out this app has: a page change, the event bus, a crash the page reports, and the bus's own flush when the tab is left
  await p.evaluate(() => { setTimeout(() => { throw new Error('probe crash'); }, 0); });
  await p.locator('[data-testid=prq-next]').click(); await p.waitForTimeout(1500);
  await open(p, '/dev/prq?who=empty&phone=real');
  await p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide')); });
  await p.waitForTimeout(6000);
  const carries = /83\.3|183\.7|women/;
  // the page's own source files carry the words "women" and nothing a person typed: look at what is sent, not at what is asked for
  const leaks = out.filter((l) => carries.test(l));
  say(out.length > 5 && !leaks.length, `${out.length} requests and console lines after typing, none carries either value${leaks.length ? `: ${leaks[0].slice(0, 300)}` : ''}`);
  const other = await p.evaluate(() => JSON.stringify([Object.entries(localStorage).filter(([k]) => !k.startsWith('fel.body.me')), Object.entries(sessionStorage), document.cookie, location.href]));
  say(!carries.test(other), 'no other storage key, cookie or address carries either value');
  await p.click('text=Clear this answer'); await p.click('text=Clear body weight');
  say(await p.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith('fel.body.me'))), 'Clear takes the key away');
  await ctx.close();
}

// ── 6 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const p = await browser.newPage();
  const r = await p.goto(`${BASE}/profile/body`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  const to = new URL(p.url()).pathname;
  say(PRQ_REAL_ON >= 0.5 ? to === '/login' : r?.status() === 404, `/profile/body, nobody signed in, prq.realOn ${PRQ_REAL_ON}: ${r?.status()} ${to}`);
}

// ── the two sheets ──────────────────────────────────────────────────────────────────────────────────────────────────
{
  const names: Record<string, string> = { man: 'Man, 34', woman: 'Woman, 27', teen: 'Teen, 15', empty: 'Empty account, 41' };
  const img = (f: string, w: number) => `<img width="${w}" src="data:image/png;base64,${readFileSync(join(SHOTS, `${f}.png`)).toString('base64')}">`;
  for (const [size, w, cols] of [['phone', 390, 4], ['computer', 960, 2]] as const) {
    const p = await browser.newPage({ viewport: { width: cols * (w + 32) + 32, height: 900 } });
    await p.setContent(`<body style="margin:0;padding:32px;background:#1b1f26;font:600 26px sans-serif;color:#fff;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:32px;align-items:start">${PEOPLE.map((x) => `<figure style="margin:0"><figcaption style="margin-bottom:12px">${names[x]} (made up)</figcaption>${img(`${size}-${x}`, w)}</figure>`).join('')}</body>`);
    await p.waitForTimeout(500);
    writeFileSync(join(SHOTS, `sheet-${size}.jpg`), await p.screenshot({ fullPage: true, type: 'jpeg', quality: 82 }));
    await p.close();
  }
}
await browser.close();
console.log(bad.length ? `\n${bad.length} BAD` : '\nall ok');
process.exit(bad.length ? 1 : 0);
