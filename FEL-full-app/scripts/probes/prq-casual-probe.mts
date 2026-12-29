// prq-casual-probe: the body rating in casual games on a phone (docs/PRQ-REAL-PLAN.md section 7; owner 2026-12-29). The real game pages on
// `next dev`, a made-up session signed with the dev secret, no database: every /api answer is made here, and the body tests are typed ones,
// kept in this browser the way the page keeps them. What a run plays is read from its own console line ([1V1-RATED], [3V3-RATED]).
//   STAGE=on (PRQ_CASUAL_ON at 1) | off (as shipped: today, and the owner's one-visit try)
//   BASE=http://127.0.0.1:3998 SHOTS=<dir> STAGE=on npx tsx scripts/probes/prq-casual-probe.mts     SHEET=1 draws the sheet only
import { chromium, type Route } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encode } from 'next-auth/jwt';
import { chromiumExe } from './_chromium.mts';
import * as poster from '../../lib/profile-v2/athletePoster';
import * as phone from '../../lib/prq-real/phone';

const unwrap = <T,>(ns: T): T => ((ns as unknown as { default?: T }).default ?? ns);
const { ownerKey } = unwrap(poster), { bodyKey, meKey } = unwrap(phone);
const BASE = process.env.BASE ?? 'http://127.0.0.1:3998', SHOTS = process.env.SHOTS ?? '/tmp/prq-casual', STAGE = process.env.STAGE ?? 'on';
mkdirSync(SHOTS, { recursive: true });
const book = join(SHOTS, 'runs.json'), runs: Record<string, { log: string; line: string; ms: number; errors: string[] }> = existsSync(book) ? JSON.parse(readFileSync(book, 'utf8')) : {};
const USER = 'made-up-user', OWNER = ownerKey(USER), YEAR = new Date().getFullYear(), at = new Date(Date.now() - 2 * 86_400_000).toISOString();
const tests = (jump: number, sit: number, step: number) => [['longJump', jump, 'cm'], ['sitUps', sit, 'reps'], ['sideStep', step, 'reps']].map(([test, value, unit]) => ({ id: test, test, value, unit, how: 'self', at }));
const BODY: Record<string, object[]> = { none: [], low: tests(170, 8, 26), middle: tests(215, 23, 43), high: tests(285, 44, 62) };

type Shot = { id: string; name: string; path: string; body: string; try?: boolean };
const ON: Shot[] = [
  ...(['none', 'low', 'middle', 'high'] as const).map((b) => ({ id: `1v1-${b}`, name: `1v1, ${b === 'none' ? 'no tests' : `${b} body`}`, path: '/play/onevone', body: b })),
  { id: '3v3-none', name: '3v3, no tests', path: '/play/threevthree', body: 'none' }, { id: '3v3-high', name: '3v3, high body', path: '/play/threevthree', body: 'high' },
  { id: '3pt-high', name: '3-Point, high body', path: '/play/threepoint', body: 'high' }, { id: 'dunk-high', name: 'Dunk, high body', path: '/play/dunk', body: 'high' },
  { id: '1v1-staked', name: '1v1 for a stake, high body', path: '/play/onevone?arena=made-up', body: 'high' },
];
const OFF: Shot[] = [
  { id: 'off-1v1-high', name: 'As shipped: 1v1, high body', path: '/play/onevone', body: 'high' },
  { id: 'try-1v1-99', name: 'The owner’s try: a 99 body', path: '/play/onevone?playtest=1&mybody=99', body: 'none', try: true },
  { id: 'try-refused', name: 'The same address, another account', path: '/play/onevone?playtest=1&mybody=99', body: 'high' },
];
const say = (ok: boolean, what: string) => { console.log(`${ok ? 'ok  ' : 'BAD '} ${what}`); if (!ok) process.exitCode = 1; };

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
if (!process.env.SHEET) {
  const token = await encode({ token: { sub: USER, role: 'player', roleAt: Date.now(), profileId: 'made-up', name: 'Made-up athlete' }, secret: 'dev' });
  for (const s of (STAGE === 'on' ? ON : OFF).filter((x) => !runs[x.id]).slice(0, Number(process.env.MAX ?? 99))) {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await c.addCookies([{ name: '__session', value: token, url: BASE }, { name: 'next-auth.session-token', value: token, url: BASE }]);
    await c.addInitScript('window.__name = (f) => f;');
    await c.addInitScript(`(() => { const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 || ms === 2500 ? 300000 : ms, ...a); })()`);   // slow software GL: not a phone's clock
    await c.addInitScript(([k, b, m]) => { localStorage.setItem(k, b); localStorage.setItem(m, JSON.stringify({ group: 'men', bodyKg: null })); }, [bodyKey(OWNER), JSON.stringify({ results: BODY[s.body], movement: [], settled: [] }), meKey(OWNER)] as const);
    await c.route('**/api/**', (r: Route) => {
      const u = new URL(r.request().url()), json = (v: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(v) });
      if (u.pathname === '/api/auth/session') return json({ user: { id: USER, name: 'Made-up athlete', role: 'player' }, expires: '2099-01-01T00:00:00.000Z' });
      if (u.pathname === '/api/profile') return json({ profile: { userId: USER }, prq: 50, grade: { score: 50, band: 'READY', label: 'READY', speedMult: 1, airBonus: 0 }, body: { owner: OWNER, who: 'adult', dobYear: YEAR - 29 } });
      if (u.pathname === '/api/prq/real') return json({ who: 'adult', dobYear: YEAR - 29, camera: false, results: [], movement: [], unnamed: [], lifts: [], hoops: null, owner: OWNER });
      if (u.pathname === '/api/prq/try') return json({ may: !!s.try });
      if (u.pathname === '/api/v1/creator/hoops') return json({ hoops: { ratings: { speed: 50, handle: 50, shooting: 50, finishing: 50, defense: 50 }, position: 'wing', heightIn: 76 } });
      return json({}, 404);
    });
    const p = await c.newPage(), errors: string[] = [], t0 = Date.now(); let log = '';
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
    p.on('console', (m) => { if (/-RATED\]/.test(m.text())) log = m.text(); });
    const ready = await p.goto(BASE + s.path, { waitUntil: 'domcontentloaded', timeout: 240_000 }).then(() => p.waitForSelector('[data-splash-phase="ready"]', { timeout: 240_000 })).then(() => true, (e) => { console.log(String(e).split('\n')[0], p.url()); return false; });
    if (!ready) { await p.screenshot({ path: join(SHOTS, `stuck-${s.id}.jpg`), type: 'jpeg', quality: 60 }).catch(() => {}); say(false, `${s.id}: did not reach its start card`); await c.close(); continue; }
    await p.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
    await p.evaluate(() => { for (const e of document.querySelectorAll<HTMLElement>('div,pre')) if (/vram ~/.test(e.textContent ?? '') && !e.querySelector('canvas,button')) e.style.display = 'none'; });   // the development build's own frame readout
    await p.waitForTimeout(1200);
    const line = (await p.locator('[data-body-line]').count()) ? await p.locator('[data-body-line]').innerText() : '';
    await p.screenshot({ path: join(SHOTS, `${s.id}.jpg`), type: 'jpeg', quality: 80 });
    runs[s.id] = { log, line, ms: Date.now() - t0, errors };
    writeFileSync(book, JSON.stringify(runs, null, 1));
    console.log(`${s.id} ${Math.round((Date.now() - t0) / 1000)} s\n   ${log || '(no rating read)'}\n   ${line || '(no line)'}`);
    await c.close();
  }
}

const got = (id: string) => runs[id]?.log.replace(/^.*RATED\] /, '') ?? '?', all = [...ON, ...OFF].filter((s) => runs[s.id]);
if (runs['1v1-none']) {
  for (const id of ['1v1-low', '1v1-none', '3v3-none', 'off-1v1-high', 'try-refused']) if (runs[id]) say(got(id) === got('1v1-none') && /speed ×1\.000 .*finish contest ×1\.000/.test(got(id)), `${id}: today's numbers`);
  for (const id of ['1v1-high', '3v3-high', 'try-1v1-99']) if (runs[id]) say(/speed ×1\.0[01]\d/.test(got(id)) && !/speed ×1\.000/.test(got(id)) && /finish contest ×0\.9/.test(got(id)) && /Finishing \+/.test(runs[id].line), `${id}: faster, a finish less bothered, and the card says it`);
  if (runs['1v1-staked']) say(/standard \(ratingFree\)/.test(got('1v1-staked')) && !runs['1v1-staked'].line, '1v1-staked: standard, and no line');
  for (const id of ['3pt-high', 'dunk-high']) if (runs[id]) say(!runs[id].log && !runs[id].line, `${id}: no rating is read`);
  for (const s of all) if (runs[s.id].errors.length) say(false, `${s.id}: ${runs[s.id].errors[0]}`);
}
const cell = (s: Shot) => `<div><p>${s.name}</p><img width="300" src="data:image/jpeg;base64,${readFileSync(join(SHOTS, `${s.id}.jpg`)).toString('base64')}"><small>${got(s.id) === '' ? 'no rating is read here' : got(s.id).replace(/ · drawn.*/, '')}</small></div>`;
const p = await browser.newPage({ viewport: { width: 6 * 322 + 30, height: 900 } });
await p.setContent(`<style>body{margin:0;padding:24px;background:#1b1f26;color:#fff;font:600 17px sans-serif;display:grid;grid-template-columns:repeat(6,300px);gap:22px}p{margin:0 0 8px}small{display:block;font:12px sans-serif;margin-top:6px}</style>${all.map(cell).join('')}`);
await p.waitForTimeout(400);
writeFileSync(join(SHOTS, 'sheet.jpg'), await p.screenshot({ fullPage: true, type: 'jpeg', quality: 80 }));
await browser.close();
