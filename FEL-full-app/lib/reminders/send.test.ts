import { createECDH } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { remindersOn, vapidKeysFromEnv } from './config';
import { REMINDER_TYPES } from './eligibility';
import { REMINDER_TITLE, REMINDER_WORDS, sendReminder, type SendDeps } from './send';
import { PUSH_SQL, memorySubscriptionStore, resetPushProbe, sqlSubscriptionStore } from './store';
import { publicPushHost, subscribe, unsubscribe } from './subscribe';
import { b64url, type PushRequest, type VapidKeys } from './webPush';
import { memoryBirthStore } from '@/lib/age/accountBirth';
import { loadSwRules } from '@/tests/helpers/swHarness';

const pair = () => { const k = createECDH('prime256v1'); k.generateKeys(); return k; };
const KEYS: VapidKeys = (() => { const k = pair(); return { publicKey: b64url(k.getPublicKey()), privateKey: b64url(k.getPrivateKey()), subject: 'mailto:someone@example.com' }; })();
const device = (n: number, timeZone = 'America/Los_Angeles') => ({
  endpoint: `https://push.example.net/send/${n}`, p256dh: b64url(pair().getPublicKey()), auth: b64url(Buffer.alloc(16, n)), timeZone, consentCopy: 'test',
});
// Noon in Los Angeles, 15 June 2026.
const NOON = new Date('2026-06-15T19:00:00Z');

function rig(over: Partial<SendDeps> = {}, birth: unknown = 1990) {
  const store = memorySubscriptionStore();
  const posted: PushRequest[] = [];
  let status = 201;
  const deps: SendDeps = {
    store, readBirth: async () => birth as never, keys: KEYS, enabled: true, now: NOON,
    post: async (r) => { posted.push(r); return { status }; },
    ...over,
  };
  return { store, posted, deps, setStatus: (s: number) => { status = s; } };
}

describe('sending a reminder', () => {
  it('goes to an adult\'s device: one encrypted post, counted against the day', async () => {
    const r = rig();
    await r.store.save('u1', device(1));
    const report = await sendReminder(r.deps, 'u1', 'training_day');
    expect(report).toEqual({ sent: 1, failed: 0, removed: 0, skipped: {} });
    expect(r.posted).toHaveLength(1);
    expect(r.posted[0].url).toBe('https://push.example.net/send/1');
    expect(r.posted[0].body.toString('latin1')).not.toContain('session');
    expect(r.store.rows.get('https://push.example.net/send/1')).toMatchObject({ sentLocalDay: '2026-06-15', sentToday: 1 });
  });

  it('NEVER to an under-18 or an unknown age: nothing is posted and no device is even listed', async () => {
    for (const birth of [2012, 2009, 2008, '2008-06-16', null, 'nonsense', 0, {}]) {
      const r = rig({}, birth);
      await r.store.save('u1', device(1));
      const list = vi.spyOn(r.store, 'list');
      for (const type of REMINDER_TYPES) {
        const report = await sendReminder(r.deps, 'u1', type);
        expect(report.sent, `${birth} ${type}`).toBe(0);
        expect(report.skipped.not_adult, `${birth} ${type}`).toBe(1);
      }
      expect(r.posted).toHaveLength(0);
      expect(list).not.toHaveBeenCalled();
    }
  });
  it('a failed age read is an unknown age', async () => {
    const r = rig({ readBirth: async () => { throw new Error('db down'); } });
    await r.store.save('u1', device(1));
    expect((await sendReminder(r.deps, 'u1', 'training_day')).skipped.not_adult).toBe(1);
    expect(r.posted).toHaveLength(0);
  });

  it('off, or with no keys, sends nothing', async () => {
    for (const over of [{ enabled: false }, { keys: null }]) {
      const r = rig(over);
      await r.store.save('u1', device(1));
      expect(await sendReminder(r.deps, 'u1', 'training_day')).toMatchObject({ sent: 0, skipped: { off: 1 } });
      expect(r.posted).toHaveLength(0);
    }
  });

  it('quiet hours are each device\'s own', async () => {
    const r = rig({ now: new Date('2026-06-16T05:30:00Z') });       // 10:30 pm Los Angeles, 2:30 pm Tokyo
    await r.store.save('u1', device(1, 'America/Los_Angeles'));
    await r.store.save('u1', device(2, 'Asia/Tokyo'));
    const report = await sendReminder(r.deps, 'u1', 'coach_message');
    expect(report).toMatchObject({ sent: 1, skipped: { quiet_hours: 1 } });
    expect(r.posted.map((p) => p.url)).toEqual(['https://push.example.net/send/2']);
  });

  it('stops at the daily limit, and starts again the next local day', async () => {
    const r = rig();
    await r.store.save('u1', device(1));
    const results = [];
    for (let i = 0; i < 5; i++) results.push((await sendReminder(r.deps, 'u1', 'training_day')).sent);
    expect(results).toEqual([1, 1, 0, 0, 0]);
    expect(r.posted).toHaveLength(2);
    const next = await sendReminder({ ...r.deps, now: new Date('2026-06-16T19:00:00Z') }, 'u1', 'training_day');
    expect(next.sent).toBe(1);
    expect(r.store.rows.get('https://push.example.net/send/1')).toMatchObject({ sentLocalDay: '2026-06-16', sentToday: 1 });
  });

  it('ten sends at once still stop at the limit', async () => {
    const r = rig();
    await r.store.save('u1', device(1));
    const reports = await Promise.all(Array.from({ length: 10 }, () => sendReminder(r.deps, 'u1', 'training_day')));
    expect(reports.reduce((n, x) => n + x.sent, 0)).toBe(2);
    expect(r.posted).toHaveLength(2);
  });

  it('a type the person switched off is not sent', async () => {
    const r = rig();
    await r.store.save('u1', device(1));
    r.store.rows.get('https://push.example.net/send/1')!.typesOff = ['checkin_due'];
    expect((await sendReminder(r.deps, 'u1', 'checkin_due')).skipped.type_off).toBe(1);
    expect((await sendReminder(r.deps, 'u1', 'training_day')).sent).toBe(1);
  });

  it('a device the push service says is gone is forgotten', async () => {
    for (const gone of [404, 410]) {
      const r = rig();
      await r.store.save('u1', device(1));
      r.setStatus(gone);
      expect(await sendReminder(r.deps, 'u1', 'training_day')).toMatchObject({ sent: 0, removed: 1 });
      expect(r.store.rows.size).toBe(0);
    }
  });
  it('another error, or a failed post, is counted and the device is kept', async () => {
    const r = rig();
    await r.store.save('u1', device(1));
    r.setStatus(500);
    expect(await sendReminder(r.deps, 'u1', 'training_day')).toMatchObject({ sent: 0, failed: 1, removed: 0 });
    const r2 = rig({ post: async () => { throw new Error('network'); } });
    await r2.store.save('u1', device(1));
    expect(await sendReminder(r2.deps, 'u1', 'training_day')).toMatchObject({ sent: 0, failed: 1 });
    expect(r2.store.rows.size).toBe(1);
  });

  it('nobody else\'s device is ever sent to', async () => {
    const r = rig();
    await r.store.save('u2', device(9));
    expect(await sendReminder(r.deps, 'u1', 'training_day')).toMatchObject({ sent: 0, skipped: { no_devices: 1 } });
    expect(r.posted).toHaveLength(0);
  });
  it('before the table exists nothing is sent', async () => {
    const r = rig({ store: memorySubscriptionStore({ ready: false }) });
    expect(await sendReminder(r.deps, 'u1', 'training_day')).toMatchObject({ sent: 0, skipped: { not_ready: 1 } });
  });
});

describe('the words', () => {
  it('every type has one fixed line, and a caller cannot pass text', () => {
    expect(Object.keys(REMINDER_WORDS).sort()).toEqual([...REMINDER_TYPES].sort());
    expect(sendReminder.length).toBe(3);                         // deps, userId, type: no text argument
  });
  it('no line names health, pain, a body number, a person or a streak', () => {
    for (const w of Object.values(REMINDER_WORDS)) {
      expect(w.body).not.toMatch(/pain|injur|weight|health|streak|lose|last chance|hurry|\d/i);
      expect(w.body.length).toBeLessThanOrEqual(60);
      expect(w.url).toMatch(/^\/[a-z/]*$/);
    }
    expect(REMINDER_TITLE).toBe('Final Evolution Lab');
  });
});

describe('what the service worker shows', () => {
  const sw = loadSwRules() as unknown as { notificationFor(d: unknown): { title: string; options: { body: string; tag: string; data: { url: string } } } | null };
  it('shows the server\'s line for each type', () => {
    for (const type of REMINDER_TYPES) {
      const n = sw.notificationFor({ title: REMINDER_TITLE, body: REMINDER_WORDS[type].body, url: REMINDER_WORDS[type].url, tag: type });
      expect(n).toMatchObject({ title: REMINDER_TITLE, options: { body: REMINDER_WORDS[type].body, tag: type, data: { url: REMINDER_WORDS[type].url } } });
    }
  });
  it('a message that is not one of ours shows nothing', () => {
    for (const bad of [null, undefined, 'text', 42, {}, { title: 'x' }, { body: 'x' }, { title: '', body: 'x' }, { title: 5, body: 'x' }]) expect(sw.notificationFor(bad)).toBeNull();
  });
  it('a link that is not a path on this site opens the home page', () => {
    for (const url of ['https://evil.example/', '//evil.example', 'javascript:alert(1)', '/a b', '/x"y', 5, undefined]) {
      expect(sw.notificationFor({ title: 't', body: 'b', url })!.options.data.url, String(url)).toBe('/');
    }
    expect(sw.notificationFor({ title: 't', body: 'b', url: '/train?tab=today' })!.options.data.url).toBe('/train?tab=today');
  });
  it('long text is cut', () => {
    const n = sw.notificationFor({ title: 'T'.repeat(500), body: 'B'.repeat(500) })!;
    expect(n.title).toHaveLength(80);
    expect(n.options.body).toHaveLength(160);
  });
  it('the worker has the two handlers and shows only what notificationFor allows', () => {
    const src = readFileSync('public/sw.js', 'utf8');
    expect(src).toContain("self.addEventListener('push'");
    expect(src).toContain("self.addEventListener('notificationclick'");
    expect([...src.matchAll(/showNotification\(/g)]).toHaveLength(1);
    expect(src).toContain('self.registration.showNotification(n.title, n.options)');
  });
});

describe('saying yes, and taking it back', () => {
  const body = (n = 1) => { const d = device(n); return { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth }, timeZone: d.timeZone }; };
  const deps = (birth: Record<string, { year?: number | null; date?: string | null }>, over = {}) => ({
    enabled: true, birth: memoryBirthStore(birth), dateOn: false, store: memorySubscriptionStore(), now: NOON, ...over,
  });

  it('an adult\'s device is stored, with the version of the words agreed to', async () => {
    const d = deps({ u1: { year: 1990 } });
    expect(await subscribe(d, 'u1', body())).toEqual({ status: 200, body: { ok: true } });
    expect([...d.store.rows.values()][0]).toMatchObject({ userId: 'u1', timeZone: 'America/Los_Angeles', consentCopy: 'reminders-draft-2026-12-27' });
  });
  it('under 18, or an unknown age, is refused and nothing is stored', async () => {
    for (const birth of [{ u1: { year: 2012 } }, { u1: { year: 2008 } }, { u1: { year: null } }, {}]) {
      const d = deps(birth);
      expect(await subscribe(d, 'u1', body())).toEqual({ status: 403, body: { error: 'adults_only' } });
      expect(d.store.rows.size).toBe(0);
    }
  });
  it('the age is never taken from the request', async () => {
    const d = deps({ u1: { year: 2012 } });
    const r = await subscribe(d, 'u1', { ...body(), birthYear: 1980, dobYear: 1980, adult: true, age: 40 });
    expect(r.status).toBe(403);
  });
  it('with the date switch on, a full date decides: 18 yesterday is in, 18 tomorrow is not', async () => {
    const yes = deps({ u1: { year: 2008, date: '2008-06-14' } }, { dateOn: true });
    expect((await subscribe(yes, 'u1', body())).status).toBe(200);
    const no = deps({ u1: { year: 2008, date: '2008-06-16' } }, { dateOn: true });
    expect((await subscribe(no, 'u1', body())).status).toBe(403);
    const off = deps({ u1: { year: 2008, date: '2008-06-14' } }, { dateOn: false });
    expect((await subscribe(off, 'u1', body())).status).toBe(403);
  });
  it('switched off it is a 404, for yes and for no', async () => {
    const d = deps({ u1: { year: 1990 } }, { enabled: false });
    expect((await subscribe(d, 'u1', body())).status).toBe(404);
    expect((await unsubscribe(d, 'u1', {})).status).toBe(404);
  });
  it('a malformed device or time zone is refused', async () => {
    const d = deps({ u1: { year: 1990 } });
    const good = body();
    for (const bad of [null, {}, { ...good, endpoint: 'http://push.example.net/a' }, { ...good, keys: {} }, { ...good, keys: { ...good.keys, auth: 'AA' } },
      { ...good, endpoint: 'https://localhost/a' }, { ...good, endpoint: 'https://10.0.0.5/a' }, { ...good, endpoint: 'https://metadata.internal/a' }, { ...good, endpoint: `https://push.example.net/${'x'.repeat(2100)}` }]) {
      expect((await subscribe(d, 'u1', bad)).body, JSON.stringify(bad).slice(0, 60)).toEqual({ error: 'bad_subscription' });
    }
    for (const timeZone of [undefined, '', 'Mars/Olympus', 5]) expect((await subscribe(d, 'u1', { ...good, timeZone })).body).toEqual({ error: 'bad_time_zone' });
    expect(d.store.rows.size).toBe(0);
  });
  it('only public push hosts are accepted', () => {
    for (const ok of ['https://fcm.googleapis.com/fcm/send/x', 'https://web.push.apple.com/abc', 'https://updates.push.services.mozilla.com/wpush/v2/x']) expect(publicPushHost(ok)).toBe(true);
    for (const no of ['https://localhost/x', 'https://127.0.0.1/x', 'https://[::1]/x', 'https://intranet/x', 'https://a.local/x', 'nope']) expect(publicPushHost(no)).toBe(false);
  });
  it('before the table exists, yes answers "not ready" and stores nothing', async () => {
    const d = deps({ u1: { year: 1990 } }, { store: memorySubscriptionStore({ ready: false }) });
    expect(await subscribe(d, 'u1', body())).toEqual({ status: 503, body: { error: 'not_ready' } });
  });
  it('taking it back forgets this device, or all of them, and never someone else\'s', async () => {
    const d = deps({ u1: { year: 1990 }, u2: { year: 1990 } });
    await subscribe(d, 'u1', body(1)); await subscribe(d, 'u1', body(2)); await subscribe(d, 'u2', body(3));
    await unsubscribe(d, 'u1', { endpoint: 'https://push.example.net/send/3' });      // not theirs
    expect(d.store.rows.size).toBe(3);
    await unsubscribe(d, 'u1', { endpoint: 'https://push.example.net/send/1' });
    expect([...d.store.rows.keys()]).toEqual(['https://push.example.net/send/2', 'https://push.example.net/send/3']);
    await unsubscribe(d, 'u1', {});
    expect([...d.store.rows.values()].map((r) => r.userId)).toEqual(['u2']);
  });
  it('a device that moves to another account starts clean', async () => {
    const d = deps({ u1: { year: 1990 }, u2: { year: 1990 } });
    await subscribe(d, 'u1', body(1));
    await d.store.claimSend('https://push.example.net/send/1', '2026-06-15', 2);
    await subscribe(d, 'u2', body(1));
    expect([...d.store.rows.values()][0]).toMatchObject({ userId: 'u2', sentToday: 0, typesOff: [] });
  });
});

describe('the real store, before and after the table exists', () => {
  beforeEach(() => resetPushProbe());
  const db = (hasTable: boolean) => {
    const calls: { sql: string; values: unknown[] }[] = [];
    return {
      calls,
      async $queryRawUnsafe<T>(sql: string, ...values: unknown[]): Promise<T> {
        calls.push({ sql, values });
        if (sql.includes('information_schema')) return (hasTable ? [{ ok: 1 }] : []) as T;
        return [{ endpoint: 'https://push.example.net/a', p256dh: 'k', auth: 'a', timeZone: 'UTC', typesOff: ['checkin_due', 'made_up'], sentLocalDay: null, sentToday: 0 }] as T;
      },
      async $executeRawUnsafe(sql: string, ...values: unknown[]): Promise<number> { calls.push({ sql, values }); return 1; },
    };
  };
  it('with no table: not ready, empty reads, skipped writes, and only the probe ran', async () => {
    const d = db(false);
    const s = sqlSubscriptionStore(d);
    expect(await s.ready()).toBe(false);
    expect(await s.list('u1')).toEqual([]);
    expect(await s.save('u1', { ...device(1) })).toBe(false);
    expect(await s.claimSend('e', '2026-06-15', 2)).toBe(false);
    expect(await s.remove('e')).toBe(false);
    expect(d.calls.every((c) => c.sql.includes('information_schema'))).toBe(true);
  });
  it('with the table: every statement is parameterised, and no value is ever spliced into the SQL', async () => {
    const d = db(true);
    const s = sqlSubscriptionStore(d, () => 'ps_fixed');
    const dev = device(1);
    expect(await s.ready()).toBe(true);
    expect(await s.save("u1'; DROP TABLE \"User\"; --", dev)).toBe(true);
    expect((await s.list('u1'))[0].typesOff).toEqual(['checkin_due']);
    expect(await s.claimSend(dev.endpoint, '2026-06-15', 2)).toBe(true);
    expect(await s.remove(dev.endpoint, 'u1')).toBe(true);
    expect(await s.removeAll('u1')).toBe(1);
    const real = d.calls.filter((c) => !c.sql.includes('information_schema'));
    expect(real.map((c) => c.sql)).toEqual([PUSH_SQL.save, PUSH_SQL.list, PUSH_SQL.claim, PUSH_SQL.removeOwn, PUSH_SQL.removeAll]);
    for (const c of real) expect(c.sql).not.toMatch(/DROP|push\.example|u1/);
    expect(real[0].values[1]).toBe("u1'; DROP TABLE \"User\"; --");
  });
  it('a failing statement answers empty or false and never throws', async () => {
    const d = db(true);
    d.$executeRawUnsafe = async () => { throw new Error('boom'); };
    const s = sqlSubscriptionStore(d);
    expect(await s.save('u1', device(1))).toBe(false);
    expect(await s.claimSend('e', 'd', 2)).toBe(false);
  });
});

describe('the switch and the keys', () => {
  const k = KEYS;
  const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;
  const full = { REMINDERS_ENABLED: '1', NEXT_PUBLIC_VAPID_PUBLIC_KEY: k.publicKey, VAPID_PRIVATE_KEY: k.privateKey, VAPID_SUBJECT: k.subject };
  it('off unless the switch is on and all three key settings are sound', () => {
    expect(remindersOn(env({}))).toBe(false);
    expect(remindersOn(env(full))).toBe(true);
    expect(remindersOn(env({ ...full, REMINDERS_ENABLED: '' }))).toBe(false);
    for (const missing of ['NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']) expect(remindersOn(env({ ...full, [missing]: '' })), missing).toBe(false);
    expect(remindersOn(env({ ...full, VAPID_PRIVATE_KEY: 'short' }))).toBe(false);
    expect(remindersOn(env({ ...full, VAPID_SUBJECT: 'nobody' }))).toBe(false);
    expect(vapidKeysFromEnv(env(full))).toEqual(k);
  });
  it('the route is a 404 before anything else while it is off, and never returns the private key', () => {
    const src = readFileSync('app/api/reminders/subscription/route.ts', 'utf8');
    for (const m of ['GET', 'POST', 'DELETE']) {
      const fn = src.slice(src.indexOf(`export async function ${m}(`));
      expect(fn.indexOf('if (!remindersOn()) return gone();'), m).toBeGreaterThan(-1);
      expect(fn.indexOf('if (!remindersOn()) return gone();'), m).toBeLessThan(fn.indexOf('userId()'));
    }
    expect(src).not.toMatch(/privateKey/);
  });
});
