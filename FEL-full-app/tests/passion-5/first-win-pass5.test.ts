// PASSION-5: the switch, the pure rules, the copy, the source bans, and the proof that every existing surface is untouched.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isCoachFirstWinEnabled } from '@/lib/flags';
import {
  FIRST_WIN, FIRST_WIN_AGE_HREF, FIRST_WIN_COPY, MIRROR_FIRST_WIN_HREF, MIRROR_FIRST_WIN_LINK, firstWinAccess,
} from '@/lib/onboarding/mirrorFirstWin';
import { FIRST_WINS } from '@/lib/onboarding/firstWin';
import { alertDigest, complianceAlerts, type MissedFacts } from '@/lib/coach/alerts';
import type { DriftRow } from '@/lib/coach/compliance';

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const NEW_FILES = ['lib/onboarding/mirrorFirstWin.ts', 'components/onboarding/mirror-first-win.tsx', 'app/welcome/first-win/page.tsx'];
const Y = new Date().getFullYear();
const ORIGINAL = process.env.COACH_FIRST_WIN_ENABLED;
afterEach(() => { if (ORIGINAL === undefined) delete process.env.COACH_FIRST_WIN_ENABLED; else process.env.COACH_FIRST_WIN_ENABLED = ORIGINAL; });

describe('PASSION-5 the switch', () => {
  it('is off unless set to a truthy word, trimmed and case-insensitive', () => {
    delete process.env.COACH_FIRST_WIN_ENABLED;
    expect(isCoachFirstWinEnabled()).toBe(false);
    for (const v of ['', '0', 'false', 'off', 'no', 'maybe', ' ']) { process.env.COACH_FIRST_WIN_ENABLED = v; expect(isCoachFirstWinEnabled(), v).toBe(false); }
    for (const v of ['1', 'true', 'ON', ' Yes ']) { process.env.COACH_FIRST_WIN_ENABLED = v; expect(isCoachFirstWinEnabled(), v).toBe(true); }
  });
  it('is documented in .env.example with an empty value (off)', () => {
    expect(read('.env.example')).toMatch(/^COACH_FIRST_WIN_ENABLED=""$/m);
  });
  it('the page address is link data and the age hand-off returns to it', () => {
    expect(MIRROR_FIRST_WIN_LINK).toEqual({ href: '/welcome/first-win' });
    expect(MIRROR_FIRST_WIN_HREF).toBe('/welcome/first-win');
    expect(FIRST_WIN_AGE_HREF).toBe('/age?next=%2Fwelcome%2Ffirst-win');
  });
});

describe('PASSION-5 who gets the step (fails closed)', () => {
  const now = new Date(Y, 5, 1);
  it('adult only past 18 by year; 14-18 teen; 13 and under blocked; anything unclean needs the age step', () => {
    expect(firstWinAccess(Y - 19, now)).toBe('adult');
    expect(firstWinAccess(Y - 18, now)).toBe('teen');
    expect(firstWinAccess(Y - 14, now)).toBe('teen');
    expect(firstWinAccess(Y - 13, now)).toBe('blocked');
    expect(firstWinAccess(Y, now)).toBe('blocked');
    for (const bad of [null, undefined, NaN, Y + 1, 1700, 2000.5, '2000' as unknown as number]) expect(firstWinAccess(bad, now), String(bad)).toBe('age_required');
  });
});

describe('PASSION-5 the step is the existing train win', () => {
  it('reads its door and steps from lib/onboarding/firstWin.ts', () => {
    expect(FIRST_WIN).toBe(FIRST_WINS.train);
    expect(FIRST_WIN.kind).toBe('breath');
    expect(FIRST_WIN.next.href).toBe('/train/today-drill'); // free for every age: today's drill, no store, no booking
  });
});

// Words and shapes the copy must never carry. The barred programme names are built backwards so they never appear in the repo.
const BARRED_BRANDS = ['SMF', 'AMFS', 'MSAN', 'SOXE'].map((x) => [...x].reverse().join(''));
const COPY_BANS = [
  /\b(earn|income|cash|payout|payouts|paid|pay|price|cost|buy|sale|sell|discount|offer|upgrade|subscribe|premium|1:1|one-on-one|book|booking|checkout|store|shop)\b/i,
  /churn|retention|don't (leave|quit|cancel)|lose (your|them)|losing (your|them)/i,
  /diagnos|clinical|treat|cure|injur|rehab|therap|medical exam|posture score/i,
  /\$|£|€/,
];
describe('PASSION-5 copy', () => {
  const copy = [...Object.values(FIRST_WIN_COPY), ...FIRST_WIN.steps.map((s) => s.text), FIRST_WIN.doneLine, FIRST_WIN.next.label];
  it.each(copy.map((c) => [c.slice(0, 40), c] as const))('has no sales, income, churn, or clinical wording: %s', (_l, text) => {
    for (const re of COPY_BANS) expect(text, String(re)).not.toMatch(re);
    for (const b of BARRED_BRANDS) expect(text.toUpperCase()).not.toContain(b);
  });
  it('the new component and page carry none of it either', () => {
    for (const f of NEW_FILES.slice(1)) {
      const src = read(f).replace(/\/\/.*$/gm, '');
      for (const b of BARRED_BRANDS) expect(src.toUpperCase(), f).not.toContain(b);
      expect(src, f).not.toMatch(/href="\/(store|book|coach|shop|checkout)/);
    }
  });
});

describe('PASSION-5 source bans on the new files', () => {
  it.each(NEW_FILES)('%s: no randomness, IP, tracker, cookie, storage, direct request or database write', (f) => {
    const src = read(f).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const bans: Array<[string, RegExp]> = [
      ['Math.random', /Math\.random/], ['ip / forwarded headers', /x-forwarded|x-real-ip|ipHash|remoteAddress|req\.ip\b|headers\(\)/i],
      ['trackers', /gtag|fbq|pixel|segment|mixpanel|amplitude|hotjar|facebook|doubleclick|googletagmanager/i],
      ['cookies', /document\.cookie|cookies\(/], ['storage', /localStorage|sessionStorage|indexedDB/],
      ['a request of its own', /\bfetch\(|sendBeacon|XMLHttpRequest|WebSocket|new Image\(/],
      ['a database write', /\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\(|\$executeRaw|\$queryRaw/],
      ['an external url', /https?:\/\//], ['camera', /getUserMedia|<video|<input|<form/],
      ['raw html', /dangerouslySetInnerHTML/],
    ];
    for (const [label, re] of bans) expect(src, label).not.toMatch(re);
  });
  it('the page selects explicit columns only', () => {
    const src = read('app/welcome/first-win/page.tsx');
    expect(src).not.toMatch(/prisma\.[a-zA-Z]+\.(find|count|aggregate|group)/); // the one read is readDobYear (its own one-column select)
    expect(read('lib/privacy/scanSaveGate.ts')).toMatch(/select:\s*\{\s*dobYear:\s*true\s*\}/);
  });
});

describe('PASSION-5 flag OFF means the existing surfaces are unchanged, by construction', () => {
  it.each([
    'app/welcome/page.tsx', 'components/onboarding/first-win.tsx', 'lib/onboarding/firstWin.ts', 'lib/coach/alerts.ts',
    'components/coach/alerts-strip.tsx', 'components/coach/attention-panel.tsx', 'app/api/coach/attention/route.ts', 'lib/retention/retentionJob.ts',
  ])('%s does not read the switch (no redirect after the intake, no new alert surface)', (f) => {
    expect(read(f)).not.toMatch(/COACH_FIRST_WIN|isCoachFirstWinEnabled|mirrorFirstWin|welcome\/first-win/);
  });
});

describe('PASSION-5 the coach\'s existing "slipping away" alerts: wording pinned, nothing added', () => {
  const drift = (state: DriftRow['state'], extra: Partial<DriftRow> = {}): DriftRow =>
    ({ clientId: `c-${state}`, name: `Athlete ${state}`, state, daysSince: 12, recent: 1, previous: 4, games: 0, line: '', ...extra }) as unknown as DriftRow;
  const facts = new Map<string, MissedFacts>([['c-steady', { expectedPerWeek: 3, doneLast7: 1, programAgeDays: 30 }]]);
  const alerts = complianceAlerts([drift('stalled'), drift('steady'), drift('slowing'), drift('stalled', { clientId: 'c-never', name: 'Never', daysSince: null })], facts);

  it('the three kinds all fire from the existing rules, one line each', () => {
    expect(new Set(alerts.map((a) => a.kind))).toEqual(new Set(['stalled', 'missed', 'slowing']));
    expect(Object.keys(alerts[0]).sort()).toEqual(['clientId', 'kind', 'line', 'name']);
  });
  it('the lines and the digest carry no hard sell, no money, and no pain, readiness, intake or Mirror data', () => {
    const text = [...alerts.map((a) => `${a.name} ${a.line}`), alertDigest(alerts, 'https://example.test/board')?.text ?? '', alertDigest(alerts, null)?.subject ?? ''].join('\n');
    for (const re of [/churn|retention|don't (leave|quit)|lose (them|your)|revenue|income|earn|\$|upsell|upgrade|price/i, /pain|hurt|readiness|intake|mirror|posture|diagnos|injur|scan/i]) expect(text).not.toMatch(re);
  });
  it('says nothing with no alerts', () => { expect(alertDigest([], null)).toBeNull(); });
});
