// PASSION-6: the switch, the pure rules (who may ask, who is refused, what a lead row says), the copy, the source bans, and the proof
// that every existing surface except the one named in the ticket (/work-with-us) never reads the switch.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isB2bMirrorDemoEnabled } from '@/lib/flags';
import {
  B2B_DEMO_COPY, B2B_DEMO_LINK, B2B_DEMO_MIRROR_HREF, B2B_DEMO_SOURCE, ORG_TYPES, YOUNGEST, bandForDobYear, leadRecord, leadSchema, youthRules,
} from '@/lib/marketing/b2bDemo';

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const NEW_SRC = ['lib/marketing/b2bDemo.ts', 'lib/marketing/b2bDemoViewer.ts', 'app/api/marketing/b2b-demo/route.ts', 'app/work-with-us/demo/page.tsx', 'components/marketing/b2b-demo-form.tsx'];
const Y = new Date().getFullYear();
const ORIGINAL = process.env.B2B_MIRROR_DEMO_ENABLED;
afterEach(() => { if (ORIGINAL === undefined) delete process.env.B2B_MIRROR_DEMO_ENABLED; else process.env.B2B_MIRROR_DEMO_ENABLED = ORIGINAL; });

const valid = { orgName: 'Iron Works Gym', orgType: 'gym', contactName: 'Sam Lee', email: 'Sam@Example.com', youngest: 'adults', demoTiming: 'next month', message: 'Hello', runMirror: true, adultContact: true, consent: true };

describe('PASSION-6 the switch', () => {
  it('is off unless set to a truthy word, trimmed and case-insensitive', () => {
    delete process.env.B2B_MIRROR_DEMO_ENABLED;
    expect(isB2bMirrorDemoEnabled()).toBe(false);
    for (const v of ['', '0', 'false', 'off', 'no', 'maybe', ' ']) { process.env.B2B_MIRROR_DEMO_ENABLED = v; expect(isB2bMirrorDemoEnabled(), v).toBe(false); }
    for (const v of ['1', 'true', 'ON', ' Yes ']) { process.env.B2B_MIRROR_DEMO_ENABLED = v; expect(isB2bMirrorDemoEnabled(), v).toBe(true); }
  });
  it('is documented in .env.example with an empty value (off)', () => {
    expect(read('.env.example')).toMatch(/^B2B_MIRROR_DEMO_ENABLED=""$/m);
  });
  it('the page address is link data; the free check is the existing one', () => {
    expect(B2B_DEMO_LINK).toEqual({ href: '/work-with-us/demo' });
    expect(B2B_DEMO_MIRROR_HREF).toBe('/play/mirror/assess');
    expect(B2B_DEMO_SOURCE).toBe('b2b-demo');
  });
});

describe('PASSION-6 the viewer band fails closed', () => {
  const now = new Date(Y, 5, 1);
  it('adult past 18 by year; 13 and under and 13–17 are minors; anything unclean needs the age step', () => {
    expect(bandForDobYear(Y - 19, now)).toBe('adult');
    for (const gap of [0, 5, 13, 14, 17, 18]) expect(bandForDobYear(Y - gap, now), String(gap)).toBe('minor');
    for (const bad of [null, undefined, NaN, Y + 1, 1700, 2000.5, '2000' as unknown as number]) expect(bandForDobYear(bad, now), String(bad)).toBe('age_required');
  });
});

describe('PASSION-6 the form rules', () => {
  it('a complete adult request for every organization type parses, with the email lowercased', () => {
    for (const o of ORG_TYPES) {
      const r = leadSchema.safeParse({ ...valid, orgType: o.value });
      expect(r.success, o.value).toBe(true);
      if (r.success) expect(r.data.email).toBe('sam@example.com');
    }
  });
  it('under 13 is rejected, with the reason on the youngest field', () => {
    const r = leadSchema.safeParse({ ...valid, youngest: 'under-13' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['youngest', B2B_DEMO_COPY.under13]]);
  });
  it.each([
    ['no adult box', { adultContact: false }], ['adult box missing', { adultContact: undefined }], ['adult box as a string', { adultContact: 'true' }],
    ['no consent', { consent: false }], ['unknown org type', { orgType: 'casino' }], ['no org type', { orgType: '' }], ['no youngest band', { youngest: '' }],
    ['a made-up band', { youngest: '5-9' }], ['bad email', { email: 'nope' }], ['no org name', { orgName: '  ' }], ['a newline in the name', { contactName: 'a\nb' }],
    ['an org name over 120', { orgName: 'x'.repeat(121) }], ['a message over 2000', { message: 'x'.repeat(2001) }],
  ])('%s is refused', (_l, patch) => {
    expect(leadSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });
  it('there is no field that could switch on a store, booking or 1:1, and a forged one leaves no trace', () => {
    expect(Object.keys(leadSchema.shape).sort()).toEqual(['adultContact', 'consent', 'contactName', 'demoTiming', 'email', 'message', 'orgName', 'orgType', 'runMirror', 'website', 'youngest']);
    const r = leadSchema.parse({ ...valid, orgType: 'school', youngest: '13-17', enableStore: true, enableBooking: true, liveOneToOne: true, store: 1 } as never);
    expect(JSON.stringify(leadRecord(r))).not.toMatch(/enable|liveOneToOne|"store"/i);
  });
});

describe('PASSION-6 youth rules and the lead row', () => {
  it('apply to a school, a youth organization and any 13–17 program, never to an all-adult one', () => {
    expect(youthRules('school', 'adults')).toBe(true);
    expect(youthRules('youth_org', 'adults')).toBe(true);
    for (const o of ORG_TYPES) expect(youthRules(o.value, '13-17'), o.value).toBe(true);
    for (const o of ['gym', 'coach', 'team', 'brand', 'physical_therapist']) expect(youthRules(o, 'adults'), o).toBe(false);
  });
  it('the row goes in the existing inquiry table shape: source b2b-demo, no new column, and says the youth rules', () => {
    const adult = leadRecord(leadSchema.parse(valid));
    expect(Object.keys(adult).sort()).toEqual(['brand', 'budgetRange', 'contactName', 'dates', 'deliverables', 'email', 'message', 'profileSlug', 'source']);
    expect(adult).toMatchObject({ brand: 'Iron Works Gym', contactName: 'Sam Lee', email: 'sam@example.com', source: 'b2b-demo', budgetRange: 'not-sure', profileSlug: null, dates: 'next month', message: 'Hello' });
    expect(adult.deliverables).toContain('Org type: Gym or training facility.');
    expect(adult.deliverables).toContain('free movement check: yes');
    expect(adult.deliverables).not.toMatch(/Youth rules/);
    for (const [orgType, youngest] of [['school', '13-17'], ['youth_org', 'adults'], ['team', '13-17']] as const) {
      const row = leadRecord(leadSchema.parse({ ...valid, orgType, youngest, runMirror: false }));
      expect(row.deliverables, orgType).toContain('Youth rules: store, booking and live 1:1 stay off for people under 18.');
      expect(row.deliverables).toContain('free movement check: no');
    }
    expect(adult.deliverables.length).toBeLessThan(1000);
  });
});

// Words the copy must never carry. The barred programme names are built backwards so they never appear in the repo.
const BARRED_BRANDS = ['SMF', 'AMFS', 'MSAN', 'SOXE'].map((x) => [...x].reverse().join(''));
const BANS = [
  /\b(earn|earnings|income|cash|payout|payouts|passive|webinar|price|pricing|discount|subscribe|premium|revenue|roi|commission)\b/i,
  /churn|retention rate|get rich|make money/i,
  /diagnos|clinical|treat|cure|injur|rehab|patient|medical advice/i,
  /\$|£|€/,
];
describe('PASSION-6 copy', () => {
  const copy = [...Object.values(B2B_DEMO_COPY), ...ORG_TYPES.map((o) => o.label), ...YOUNGEST.map((y) => y.label)];
  it.each(copy.map((c) => [c.slice(0, 44), c] as const))('has no income, sales, clinical or diagnosis wording: %s', (_l, text) => {
    for (const re of BANS) expect(text, String(re)).not.toMatch(re);
    for (const b of BARRED_BRANDS) expect(text.toUpperCase()).not.toContain(b);
  });
  it('mentions the store, booking or 1:1 only to say they are off for people under 18', () => {
    const allowed = new Set<string>([B2B_DEMO_COPY.youthNote, B2B_DEMO_COPY.doneYouth]);
    for (const c of copy) if (/\b(book|booking|1:1)\b|\bstore,|\bthe store\b|\bcoach store\b/i.test(c)) expect(allowed.has(c), c).toBe(true);
    for (const c of allowed) expect(c).toMatch(/off|stay off/);
  });
  it('says the free check is a postural assessment for movement education, not a medical exam, for adults', () => {
    expect(B2B_DEMO_COPY.entryBody).toContain('postural assessment');
    expect(B2B_DEMO_COPY.entryBody).toContain('not a medical exam');
    expect(B2B_DEMO_COPY.mirrorNote).toContain('postural assessment');
    expect(B2B_DEMO_COPY.mirrorNote).toContain('18');
    expect(B2B_DEMO_COPY.entryBody).toContain('13 and up');
  });
});

describe('PASSION-6 source bans on the new files', () => {
  it.each(NEW_SRC)('%s: no randomness, IP, tracker, storage, email, payment, database write or external url', (f) => {
    const src = read(f).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const bans: Array<[string, RegExp]> = [
      ['Math.random', /Math\.random/],
      ['ip, forwarded headers or ip hashing', /x-forwarded|x-real-ip|ipHash|hashIp|remoteAddress|clientKeyFromHeaders|req\.ip\b|headers\(\)/i],
      ['trackers', /gtag|fbq|pixel|segment|mixpanel|amplitude|hotjar|facebook|doubleclick|googletagmanager|analytics/i],
      ['storage', /localStorage|sessionStorage|indexedDB|document\.cookie/],
      ['beacons and sockets', /sendBeacon|XMLHttpRequest|WebSocket|new Image\(/],
      ['email', /lib\/marketing\/email|nodemailer|sendWelcomeEmail|notifyAdmin|sendgrid|resend|sendMail/i],
      ['payments', /stripe|checkout|payout|invoice/i],
      ['a database write or raw sql of its own', /\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\(|\$executeRaw|\$queryRaw/],
      ['a broad prisma read', /\.(findMany|findFirst|findUnique|count|aggregate|groupBy)\(/],
      ['an external url', /https?:\/\//], ['raw html', /dangerouslySetInnerHTML/],
    ];
    for (const [label, re] of bans) expect(src, label).not.toMatch(re);
  });
  it('only the form component makes a request, and only to the one intake route', () => {
    for (const f of NEW_SRC) {
      const src = read(f).replace(/\/\/.*$/gm, '');
      if (f.endsWith('b2b-demo-form.tsx')) expect([...src.matchAll(/\bfetch\(([^,)]*)/g)].map((m) => m[1].trim())).toEqual(['B2B_DEMO_API']);
      else expect(src, f).not.toMatch(/\bfetch\(/);
    }
  });
  it('the page has no generateMetadata and is not indexable', () => {
    const src = read('app/work-with-us/demo/page.tsx');
    expect(src).not.toMatch(/generateMetadata/);
    expect(src).toMatch(/robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/);
  });
});

describe('PASSION-6 only /work-with-us reads the switch (and the flag file defines it)', () => {
  it.each([
    'app/api/creator/inquiry/route.ts', 'lib/creator/inquiry.ts', 'lib/creator/inquiryStore.ts', 'components/creator-platform/inquiry-form.tsx',
    'app/api/marketing/subscribe/route.ts', 'lib/marketing/joinLab.ts', 'lib/retention/retentionJob.ts', 'components/creator-platform/creator-frame.tsx',
  ])('%s does not read the switch', (f) => {
    expect(read(f)).not.toMatch(/B2B_MIRROR_DEMO|isB2bMirrorDemoEnabled|b2bDemo|work-with-us\/demo/);
  });
  it('/work-with-us reads it once, only to add the entry card, after the existing form block', () => {
    const page = read('app/work-with-us/page.tsx');
    expect(page.match(/isB2bMirrorDemoEnabled\(\)/g)).toHaveLength(1);
    expect(page.indexOf('isB2bMirrorDemoEnabled()')).toBeGreaterThan(page.indexOf('<InquiryForm'));
    expect(page).toContain('{isB2bMirrorDemoEnabled() ? (');
  });
});
