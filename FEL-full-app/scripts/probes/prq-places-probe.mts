// prq-places-probe: every place that printed the old PRQ, today beside new, in a real browser (docs/PRQ-REAL-PLAN.md section 9).
// The real components (app/dev/prq/places.tsx, /privacy for the top bar, /dev/end-screen), every /api answer made up here: no database, no account.
//   STATE=today   lib/prq-real/shipped.ts at 0: pictures only
//   STATE=new     at 1: the same pictures, and the checks: an adult's rating or the way in, nothing for a teen, no old number anywhere, fit and axe
//   SIZE=phone or SIZE=computer for one of the two; ONLY=end for one place
//   then the sheet, when both sets are in SHOTS.   BASE=http://127.0.0.1:3998 SHOTS=<dir> STATE=new npx tsx scripts/probes/prq-places-probe.mts
import { chromium, type BrowserContext, type Page, type Route } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromiumExe } from './_chromium.mts';
import * as people from '../../app/dev/prq/people';
import * as prqLib from '../../lib/prq';
import * as display from '../../lib/prq-display';

const unwrap = <T,>(ns: T): T => ((ns as unknown as { default?: T }).default ?? ns);   // the app's modules load as CommonJS under tsx
const { DEV_PEOPLE } = unwrap(people), { prqGrade } = unwrap(prqLib), { prqDisplay } = unwrap(display);

const BASE = process.env.BASE ?? 'http://127.0.0.1:3998', SHOTS = process.env.SHOTS ?? '/tmp/prq-places', NEW = process.env.STATE !== 'today', STATE = NEW ? 'new' : 'today';
mkdirSync(SHOTS, { recursive: true });
const bad: string[] = [];
const say = (ok: boolean, what: string) => { console.log(`${ok ? 'ok  ' : 'BAD '} ${what}`); if (!ok) bad.push(what); };

const SEED = { strength: 61, speed: 48, endurance: 55, agility: 44, power: 58, flexibility: 47, recovery: 52, mental: 51 };   // a new account's random start
const profileOf = (who: string) => {
  const p = DEV_PEOPLE.find((x) => x.id === who)!, prq = 52, d = prqDisplay({ score: 63, measured: 3, total: 8 });
  return {
    profile: { id: 'p', userId: 'u', ...SEED, xp: 1200, streakDays: 4, avatarKey: null }, wallet: { coins: 1200, shards: 30, lc: 150 },
    prq, grade: prqGrade(prq), role: 'player', isCoach: false, hasCoach: false, prqDisplay: d, prqMeasured: 3, prqTotal: 8,
    ...(NEW ? { body: p.who === 'adult' ? { owner: p.id, who: 'adult', dobYear: new Date().getFullYear() - p.age } : null } : {}),
  };
};
const answers = (who: string) => async (r: Route) => {
  const path = new URL(r.request().url()).pathname, json = (v: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(v) });
  if (path === '/api/auth/session') return json({ user: { id: 'u', name: 'Made-up athlete', role: 'player' }, expires: '2099-01-01T00:00:00.000Z' });
  if (path === '/api/profile') return json(profileOf(who));
  if (path === '/api/prq/real') return json(DEV_PEOPLE.find((x) => x.id === who)!.account);
  if (path === '/api/ladder/enter') return json({ season: { mode: 'Dunk', weekStart: '2026-12-28' }, entries: [{ name: 'Made-up athlete', bestScore: 940, isMe: true }, { name: 'Another athlete', bestScore: 610 }] });
  if (path === '/api/ladder/results') return json({ seasons: [] });
  return json({}, path.startsWith('/api/auth') ? 200 : 404);
};

// place · the address · what to wait for · how tall a picture · a step before it
type Place = { id: string; name: string; url: string; wait: string; tall: number; step?: (p: Page) => Promise<void> };
const at = (place: string) => `/dev/prq?place=${place}`;
const start = (name: RegExp) => async (p: Page) => { const b = p.getByRole('button', { name }).first(); if (await b.isVisible().catch(() => false)) { await b.click(); await p.waitForTimeout(1500); } };
const menu = async (p: Page) => { const b = p.locator('[data-fel-compact-menu], button[aria-label*="menu" i]').first(); if (await b.isVisible().catch(() => false)) { await b.click(); await p.waitForTimeout(500); await p.locator('[data-testid="menu-prq"]').scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => undefined); } };
const PLACES: Place[] = [
  { id: 'rail', name: 'The top bar', url: '/privacy', wait: 'header a[href="/play"]', tall: 150 },
  { id: 'header', name: 'A game’s menu (a computer shows no badge here, today or new)', url: at('scene'), wait: 'header', tall: 844, step: menu },
  { id: 'ladder', name: 'The ladder', url: at('ladder'), wait: 'main h1', tall: 330 },
  { id: 'fuel', name: 'Fuel', url: at('fuel'), wait: '[data-testid="derived-band"]', tall: 2600 },
  { id: 'quiz', name: 'Brain Brawl', url: at('quiz'), wait: 'canvas, header', tall: 844 },
  { id: 'scene', name: 'Who Scene It', url: at('scene'), wait: 'canvas, header', tall: 844, step: start(/roll the scene/i) },
  { id: 'edit', name: 'Edit profile', url: at('edit'), wait: 'main h2', tall: 900 },
  { id: 'canvas', name: 'An older drawn game (tennis; 25 more like it)', url: at('canvas'), wait: 'canvas', tall: 640, step: start(/start|play|serve|step/i) },
  { id: 'card', name: 'The creator card', url: at('card'), wait: 'main h3', tall: 640 },
  { id: 'end', name: 'The end of a game', url: '/dev/end-screen?case=win', wait: '[role=dialog], h1, h2', tall: 844, step: async (p) => { await p.getByRole('button', { name: /play again/i }).waitFor({ timeout: 45_000 }); await p.waitForTimeout(5000); } },
];

const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true });
const context = async (w: number, h: number, who: string): Promise<BrowserContext> => {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5, reducedMotion: 'reduce', ...(w < 500 ? { isMobile: true, hasTouch: true } : {}) });
  await c.addInitScript('window.__name = (f) => f; window.__drawn = new Set(); { const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__drawn.add(String(t)); return f.call(this, t, ...a); }; }');
  await c.route('**/api/**', answers(who));
  return c;
};
const go = async (p: Page, pl: Place, who: string) => {
  await p.goto(`${BASE}${pl.url}${pl.url.includes('place=') ? `&who=${who}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 240_000 });
  await p.waitForSelector(pl.wait, { timeout: 45_000, state: 'attached' });
  await p.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
  await p.waitForTimeout(2500);
  await pl.step?.(p);
};
const words = (p: Page) => p.evaluate(() => `${document.body.innerText} ${[...(window as unknown as { __drawn: Set<string> }).__drawn].join(' | ')}`);
const axe = readFileSync(join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8');
const mine = '[data-body-mark],[data-game-body],[data-rail-body],#measure';

for (const [size, w, h] of ([['phone', 390, 844], ['computer', 1280, 900]] as const).filter(([s]) => !process.env.SIZE || process.env.SIZE === s)) {
  // the phone's storage is this browser's own: a first visit to a development page puts the made-up person's typed tests there
  const c = await context(w, h, 'man'), p = await c.newPage(), broke: string[] = [];
  p.on('pageerror', (e) => broke.push(` ${e.message.split('\n')[0]}`));
  p.on('console', (m) => { if (/did not match|server HTML/.test(m.text())) broke.push(` ${m.text().replace(/\s+/g, ' ').slice(0, 200)}`); });
  await go(p, PLACES[2], 'man');
  for (const pl of PLACES.filter((x) => !process.env.ONLY || x.id === process.env.ONLY)) {
    broke.length = 0;
    try { await go(p, pl, 'man'); } catch (e) { say(false, `${size} ${pl.id} did not open: ${String(e).split('\n')[0]}`); continue; }
    await p.screenshot({ path: join(SHOTS, `${STATE}-${size}-${pl.id}.jpg`), type: 'jpeg', quality: 80, fullPage: true, clip: { x: 0, y: 0, width: w, height: pl.tall } });
    if (!NEW) { if (broke.length) console.log(`     today, ${size} ${pl.id}:${broke.join(';')}`); continue; }
    const said = await words(p);
    if (pl.id !== 'rail') say(!/\bPRQ\b/.test(said), `${size} ${pl.id}: no old number${/.{0,40}\bPRQ\b.{0,40}/.exec(said)?.[0] ?? ''}`);
    if (['rail', 'ladder', 'fuel', 'scene', size === 'computer' ? 'quiz' : 'header'].includes(pl.id)) say(   // a computer's game fills the window, with no header; Brain Brawl's badge has always been left out on a phone
      pl.id === 'rail' ? await p.locator('[data-rail-body][aria-label]').isVisible() : /body rating \d\d/i.test(said.replace(/\s+/g, ' ')), `${size} ${pl.id}: the body rating`);
    say(!broke.length, `${size} ${pl.id}: no page error${broke.join(';')}`);
    say(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${size} ${pl.id}: no sideways scroll`);
    if (await p.locator(mine).count()) {
      const small = await p.evaluate((q) => [...document.querySelectorAll(q)].flatMap((e) => [e, ...e.querySelectorAll('*')]).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && !e.closest('.sr-only,svg') && ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12 || (e.matches('a,button') && r.height < 43.5)); }).map((e) => e.outerHTML.slice(0, 90)), mine);
      say(!small.length, `${size} ${pl.id}: 12 px and 44 px${small[0] ?? ''}`);
      await p.evaluate(axe);
      const v = await p.evaluate(async (q) => (await (window as unknown as { axe: { run(x: unknown): Promise<{ violations: { id: string }[] }> } }).axe.run({ include: q.split(',').filter((s) => document.querySelector(s)) })).violations.map((x) => x.id), mine);
      say(!v.length, `${size} ${pl.id}: axe ${v.join(' ')}`);
    }
  }
  await c.close();
  if (!NEW || process.env.ONLY) continue;
  for (const [who, name] of [['empty', 'without enough tests'], ['teen', 'a teen']] as const) {
    const c2 = await context(w, h, who), q = await c2.newPage();
    await go(q, PLACES[2], who);
    for (const pl of PLACES.filter((x) => ['rail', 'header', 'ladder', 'fuel', 'quiz', 'scene'].includes(x.id))) {
      await go(q, pl, who);
      const said = pl.id === 'rail' ? await q.locator('header').first().innerText() : await words(q), ask = who === 'empty' && ['rail', 'ladder'].includes(pl.id);
      say(!/\bPRQ\b/.test(said) && !/body rating \d/i.test(said) && /get your rating/i.test(said) === ask, `${size} ${pl.id}, ${name}: ${ask ? 'the way in' : 'nothing'}`);
      if (['rail', 'ladder'].includes(pl.id)) await q.screenshot({ path: join(SHOTS, `${who}-${size}-${pl.id}.jpg`), type: 'jpeg', quality: 80, fullPage: true, clip: { x: 0, y: 0, width: w, height: pl.tall } });
    }
    await c2.close();
  }
}

if (NEW && existsSync(join(SHOTS, 'today-phone-rail.jpg'))) {
  const img = (f: string, w: number) => (existsSync(join(SHOTS, f)) ? `<img width="${w}" style="display:block" src="data:image/jpeg;base64,${readFileSync(join(SHOTS, f)).toString('base64')}">` : '<i>no picture</i>');
  const row = (name: string, cells: string[]) => `<h2>${name}</h2>${cells.map((x) => `<div>${x}</div>`).join('')}`;
  const pair = (id: string) => [img(`today-phone-${id}.jpg`, 390), img(`new-phone-${id}.jpg`, 390), img(`today-computer-${id}.jpg`, 820), img(`new-computer-${id}.jpg`, 820)];
  const story = (t: string) => `<p>${t}</p>`;
  const html = `<style>body{margin:0;padding:32px;background:#1b1f26;color:#fff;font:600 20px sans-serif;display:grid;grid-template-columns:390px 390px 820px 820px;gap:14px 28px;align-items:start}h2{grid-column:1/-1;margin:26px 0 0;font-size:28px;border-top:1px solid #555;padding-top:14px}p{font-weight:400;margin:0}b{color:#7dd3fc}</style>
<b>Phone, today</b><b>Phone, new</b><b>Computer, today</b><b>Computer, new</b>
${PLACES.map((x) => row(x.name, pair(x.id))).join('')}
${row('The story line for the summit run', [story('“Summit run cleared above the PRQ line.”'), story('“Summit run cleared, top to bottom.”'), '', ''])}
${['rail', 'ladder'].map((x) => row(`New, ${PLACES.find((y) => y.id === x)!.name.toLowerCase()}: an adult without enough tests, then a teen`, [img(`empty-phone-${x}.jpg`, 390), img(`teen-phone-${x}.jpg`, 390), img(`empty-computer-${x}.jpg`, 820), img(`teen-computer-${x}.jpg`, 820)])).join('')}
<h2 style="font-size:18px;font-weight:400">Made-up athletes. Today’s top bar and headers print 63 from three typed numbers; the drawn games and Fuel work from 52, the random start.</h2>`;
  const p = await browser.newPage({ viewport: { width: 2570, height: 900 } });
  await p.setContent(html); await p.waitForTimeout(600);
  writeFileSync(join(SHOTS, 'sheet-places.jpg'), await p.screenshot({ fullPage: true, type: 'jpeg', quality: 78 }));
}
await browser.close();
console.log(bad.length ? `\n${bad.length} BAD` : '\nall ok');
process.exit(bad.length ? 1 : 0);
