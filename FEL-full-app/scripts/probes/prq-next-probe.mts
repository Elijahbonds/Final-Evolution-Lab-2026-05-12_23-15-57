// prq-next-probe: the coach's board and "What to do next" in a real browser (docs/PRQ-REAL-PLAN.md section 10), with made-up athletes and no database:
// every /api answer is made here. Run with lib/prq-real/shipped.ts PRQ_COACH_SIGNALS at 1 (STATE=today: at 0, the board only), then it draws the sheet.
//   BASE=http://127.0.0.1:3998 SHOTS=<dir> STATE=new npx tsx scripts/probes/prq-next-probe.mts
import { chromium, type Route } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromiumExe } from './_chromium.mts';
import * as people from '../../app/dev/prq/people';
import * as signals from '../../lib/prq-real/coachSignals';

const unwrap = <T,>(ns: T): T => ((ns as unknown as { default?: T }).default ?? ns);   // the app's modules load as CommonJS under tsx
const { DEV_PEOPLE, DEV_ROSTER } = unwrap(people), { signalRows } = unwrap(signals);
const BASE = process.env.BASE ?? 'http://127.0.0.1:3998', SHOTS = process.env.SHOTS ?? '/tmp/prq-next', NEW = process.env.STATE !== 'today', STATE = NEW ? 'new' : 'today';
mkdirSync(SHOTS, { recursive: true });
const bad: string[] = [];
const say = (ok: boolean, what: string) => { console.log(`${ok ? 'ok  ' : 'BAD '} ${what}`); if (!ok) bad.push(what); };

const steady = (clientId: string, name: string) => ({ clientId, name, state: 'steady', daysSince: 2, note: '', games: 0 });
const BOARD = {
  triage: { flags: [{ clientId: 'f', displayName: 'Athlete Six', kind: 'gone-quiet', urgency: 72, observed: 'Nothing logged for 12 days.', action: 'Check in before the gap sets.', positive: false }], totalFlagged: 1, clear: 5, summary: '1 of 6 need a look. 5 training normally.' },
  drift: DEV_ROSTER.map((a) => steady(a.clientId, a.name)), headline: null, painFlags: [], readiness: [],
  alerts: [{ clientId: 'c', name: 'Athlete Three', kind: 'missed', line: '1 of 3 planned sessions in the last 7 days.' }],
};
let who = 'fresh';
const answers = async (r: Route) => {
  const path = new URL(r.request().url()).pathname, json = (v: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(v) });
  if (path === '/api/auth/session') return json({ user: { id: 'u', name: 'Made-up athlete', role: 'player' }, expires: '2099-01-01T00:00:00.000Z' });
  if (path === '/api/coach/attention') return json(BOARD);
  if (path === '/api/coach/test-signals') { asked = true; return json(signalRows(DEV_ROSTER, new Date())); }
  if (path === '/api/prq/real') return json(DEV_PEOPLE.find((x) => x.id === who)!.account);
  return json({}, path.startsWith('/api/auth') ? 200 : 404);
};
let asked = false;

type Shot = { id: string; name: string; place: string; who: string; wait: string; tall: number; has?: RegExp; not?: RegExp };
const NEXT = '[data-next-move]';
const ALL: Shot[] = [
  { id: 'coach', name: 'The coach’s board', place: 'coach', who: 'fresh', wait: '#attention-heading', tall: 960 },
  { id: 'profile', name: 'The Profile: all tested, so a workout', place: 'profile', who: 'fresh', wait: NEXT, tall: 1300, has: /Train your .*lowest of your 5 ratings/is },
  { id: 'due', name: 'A retest that came', place: 'next', who: 'man', wait: NEXT, tall: 520, has: /You last took it on/ },
  { id: 'build', name: 'No program open: the plan builder', place: 'nextBuild', who: 'fresh', wait: NEXT, tall: 520, has: /Build the plan/ },
  { id: 'empty', name: 'An empty account', place: 'next', who: 'empty', wait: NEXT, tall: 520, has: /3 more ratings/ },
  { id: 'teen', name: 'A teen: a test, no rating', place: 'next', who: 'teen', wait: NEXT, tall: 520, not: /program|\bratings?\b.*lowest/i },
];
const SHOTS_ = NEW ? ALL : ALL.slice(0, 1);
const axe = readFileSync(join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8');

const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true });
for (const [size, w, h] of [['phone', 390, 844], ['computer', 1280, 900]] as const) {
  for (const s of SHOTS_) {
    who = s.who; asked = false;
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5, reducedMotion: 'reduce', ...(w < 500 ? { isMobile: true, hasTouch: true } : {}) });
    await c.addInitScript('window.__name = (f) => f;');
    await c.route('**/api/**', answers);
    const p = await c.newPage(), broke: string[] = [];
    p.on('pageerror', (e) => broke.push(e.message));
    try {
      await p.goto(`${BASE}/dev/prq?place=${s.place}&who=${s.who}`, { waitUntil: 'domcontentloaded', timeout: 240_000 });
      await p.reload({ waitUntil: 'domcontentloaded' });   // the first visit fills this browser's storage with the made-up tests
      await p.waitForSelector(s.wait, { timeout: 120_000 });
      await p.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
      await p.waitForTimeout(2500);
    } catch (e) { say(false, `${size} ${s.id} did not open: ${String(e).split('\n')[0]}`); await c.close(); continue; }
    await p.screenshot({ path: join(SHOTS, `${STATE}-${size}-${s.id}.jpg`), type: 'jpeg', quality: 82, fullPage: true, clip: { x: 0, y: 0, width: w, height: s.tall } });
    const said = await p.evaluate(() => document.body.innerText);
    if (s.id === 'coach') {
      say(asked === NEW && (await p.locator('[data-signal]').count()) === (NEW ? 5 : 0), `${size} coach: ${NEW ? 'five lines' : 'the board as it was, and nothing asked'}`);
      say(/1 of 3 planned sessions/.test(said) && !/Athlete Five/.test(said), `${size} coach: the missed week is said, and an athlete who shares nothing is not named`);
    }
    if (s.has) say(s.has.test(said), `${size} ${s.id}: says it`);
    if (s.not) say(!s.not.test(await p.locator(NEXT).innerText()), `${size} ${s.id}: says no more than it may`);
    say(!broke.length, `${size} ${s.id}: no page error ${broke[0] ?? ''}`);
    say(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${size} ${s.id}: no sideways scroll`);
    const mine = s.id === 'coach' ? '[data-test-signals]' : NEXT;
    if (await p.locator(mine).count()) {
      const small = await p.evaluate((q) => [...document.querySelectorAll(`${q}, ${q} *`)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && !e.closest('svg') && ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12 || (e.matches('a,button') && r.height < 43.5)); }).map((e) => e.outerHTML.slice(0, 90)), mine);
      say(!small.length, `${size} ${s.id}: 12 px and 44 px ${small[0] ?? ''}`);
      await p.evaluate(axe);
      const v = await p.evaluate(async (q) => (await (window as unknown as { axe: { run(x: unknown): Promise<{ violations: { id: string }[] }> } }).axe.run({ include: [q] })).violations.map((x) => x.id), mine);
      say(!v.length, `${size} ${s.id}: axe ${v.join(' ')}`);
    }
    await c.close();
  }
}

if (NEW) {
  const img = (f: string, w: number) => (existsSync(join(SHOTS, f)) ? `<img width="${w}" style="display:block" src="data:image/jpeg;base64,${readFileSync(join(SHOTS, f)).toString('base64')}">` : '<i>no picture</i>');
  for (const [size, w] of [['phone', 390], ['computer', 900]] as const) {
    const cell = (name: string, f: string) => `<div><p>${name}</p>${img(f, w)}</div>`;
    const cells = [cell('The coach’s board today', `today-${size}-coach.jpg`), ...ALL.map((s) => cell(s.id === 'coach' ? 'The coach’s board, new' : s.name, `new-${size}-${s.id}.jpg`))];
    const cols = size === 'phone' ? 4 : 2, p = await browser.newPage({ viewport: { width: cols * (w + 28) + 40, height: 900 } });
    await p.setContent(`<style>body{margin:0;padding:24px;background:#1b1f26;color:#fff;font:600 19px sans-serif;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:28px;align-items:start}p{margin:0 0 10px}h1{grid-column:1/-1;font-size:17px;font-weight:400;margin:0}</style>${cells.join('')}<h1>Made-up athletes. Behind a switch that is off.</h1>`);
    await p.waitForTimeout(500);
    writeFileSync(join(SHOTS, `sheet-${size}.jpg`), await p.screenshot({ fullPage: true, type: 'jpeg', quality: 80 }));
  }
}
await browser.close();
console.log(bad.length ? `\n${bad.length} BAD` : '\nall ok');
process.exit(bad.length ? 1 : 0);
