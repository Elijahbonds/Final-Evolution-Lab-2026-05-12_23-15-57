import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const session = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('next-auth', () => ({ getServerSession: session.get }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND'); } }));

// Synthetic addresses used only by these tests.
const owner = ['pinned-owner', 'example.invalid'].join('@');
const other = ['another-admin', 'example.invalid'].join('@');
let dir = '';

beforeEach(() => {
  session.get.mockReset();
  dir = mkdtempSync(join(tmpdir(), 'mini-control-owner-'));
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('HUB_MINI_CONTROL_ENABLED', '1');
  vi.stubEnv('HUB_MINI_CONTROL_SAMPLE', '');
  vi.stubEnv('HUB_MINI_CONTROL_SNAPSHOT_DIR', dir);
  vi.stubEnv('MINI_CONTROL_SCREEN_SERVE', '1');
  vi.stubEnv('MINI_CONTROL_OWNER_EMAIL', owner);
});
afterEach(() => { vi.unstubAllEnvs(); });

function signedIn(role: string, email: unknown) {
  session.get.mockResolvedValue({ user: { role, email } });
}

function poll(override?: string): Request {
  const query = override ? '?' + new URLSearchParams({
    email: override,
    MINI_CONTROL_OWNER_EMAIL: override,
  }).toString() : '';
  return new Request('http://localhost/api/owner/mini-control' + query, {
    headers: {
      'sec-fetch-site': 'same-origin',
      'x-mini-control-poll': '1',
      ...(override ? {
        'x-user-email': override,
        'x-owner-email': override,
        'x-mini-control-owner-email': override,
        MINI_CONTROL_OWNER_EMAIL: override,
      } : {}),
    },
  });
}

async function load() {
  return {
    page: await import('@/app/owner/agent-yard/mini-control/page'),
    api: await import('@/app/api/owner/mini-control/route'),
    screen: await import('@/app/api/owner/mini-control/screen/route'),
    source: await import('./source'),
  };
}

async function expectRefused(override?: string) {
  const m = await load();
  await expect(m.page.default()).rejects.toThrow('NEXT_NOT_FOUND');
  expect((await m.page.generateMetadata()).title).toBe('Not found');
  for (const route of [m.api, m.screen]) {
    const res = await route.GET(poll(override));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not found' });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  }
  await m.source.markViewerPresent();
  expect(existsSync(join(dir, 'viewer-heartbeat'))).toBe(false);
}

describe('Mini Control owner pin', () => {
  it('lets the matching admin open the page, both APIs and the heartbeat, ignoring case and surrounding spaces', async () => {
    vi.stubEnv('MINI_CONTROL_OWNER_EMAIL', '  ' + owner.toUpperCase() + ' \n');
    signedIn('admin', '\t ' + owner + '  ');
    const m = await load();
    await expect(m.page.default()).resolves.toBeTruthy();
    expect((await m.page.generateMetadata()).title).toBe('Mini Control');
    expect(existsSync(join(dir, 'viewer-heartbeat'))).toBe(false);

    const { sampleSnapshot } = await import('./samples');
    const { writeFileSync } = await import('node:fs');
    writeFileSync(join(dir, 'snapshot.json'), JSON.stringify({ ...sampleSnapshot('normal'), sample: false }));
    writeFileSync(join(dir, 'screen.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]));

    const api = await m.api.GET(poll());
    expect(api.status).toBe(200);
    const body = await api.text();
    expect(body.toLowerCase()).not.toContain(owner);
    expect(statSync(join(dir, 'viewer-heartbeat')).mode & 0o777).toBe(0o600);
    const screen = await m.screen.GET(poll());
    expect(screen.status).toBe(200);
    expect(screen.headers.get('Content-Type')).toBe('image/jpeg');
  });

  it('refuses an admin whose session email does not match', async () => {
    signedIn('admin', other);
    await expectRefused();
  });

  it('refuses everyone when the owner environment variable is unset or blank', async () => {
    for (const value of [undefined, '', '   ', '\t\n']) {
      if (value === undefined) {
        // stubEnv(name, undefined) restores the original value; set it, then remove the key itself.
        vi.stubEnv('MINI_CONTROL_OWNER_EMAIL', '');
        delete process.env.MINI_CONTROL_OWNER_EMAIL;
      } else {
        vi.stubEnv('MINI_CONTROL_OWNER_EMAIL', value);
      }
      for (const user of [{ role: 'admin', email: owner }, { role: 'admin', email: '' }, { role: 'coach', email: owner }, null]) {
        session.get.mockResolvedValue(user ? { user } : null);
        await expectRefused();
      }
      // A public variable is not a fallback.
      vi.stubEnv(['NEXT', 'PUBLIC', 'MINI_CONTROL_OWNER_EMAIL'].join('_'), owner);
      signedIn('admin', owner);
      await expectRefused(owner);
    }
  });

  it('refuses a non-admin even when the email matches', async () => {
    for (const role of ['coach', 'owner', 'player', 'user']) {
      signedIn(role, owner);
      await expectRefused();
    }
    session.get.mockResolvedValue(null);
    await expectRefused();
  });

  it('ignores owner overrides supplied in client headers, query parameters and bodies', async () => {
    signedIn('admin', other);
    await expectRefused(owner);
    const m = await load();
    // GET bodies are rejected by the Request constructor; present a request-like object to include a body.
    const withBody = Object.defineProperty(poll(owner), 'body', { value: JSON.stringify({ email: owner, MINI_CONTROL_OWNER_EMAIL: owner }) });
    for (const route of [m.api, m.screen]) expect((await route.GET(withBody)).status).toBe(404);
    const { requireMiniControlOwner } = await import('./access');
    expect(await requireMiniControlOwner({ HUB_MINI_CONTROL_ENABLED: '1', MINI_CONTROL_OWNER_EMAIL: other })).toBe(false);
    expect(existsSync(join(dir, 'viewer-heartbeat'))).toBe(false);
  });

  it('refuses a missing or non-string session email and a failed session lookup', async () => {
    for (const email of [undefined, null, '', 42, [owner]]) {
      signedIn('admin', email);
      await expectRefused();
    }
    session.get.mockRejectedValue(new Error('session store down'));
    await expectRefused();
  });

  it('checks the owner again at the heartbeat write and leaves an existing heartbeat unchanged', async () => {
    const m = await load();
    signedIn('admin', owner);
    await m.source.markViewerPresent(process.env, Date.now() - 5000);
    const file = join(dir, 'viewer-heartbeat');
    const before = statSync(file).mtimeMs;
    signedIn('admin', other);
    await m.source.markViewerPresent();
    expect(statSync(file).mtimeMs).toBe(before);
    session.get.mockResolvedValueOnce({ user: { role: 'admin', email: owner } });
    signedIn('admin', other);
    await m.api.GET(poll());
    expect(statSync(file).mtimeMs).toBe(before);
    expect(readFileSync(file, 'utf8')).toBe('');
  });

  it('keeps the page and both APIs off when the main switch is off, even for the pinned owner', async () => {
    signedIn('admin', owner);
    vi.stubEnv('HUB_MINI_CONTROL_ENABLED', '0');
    await expectRefused();
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('HUB_MINI_CONTROL_SAMPLE', 'normal');
    vi.stubEnv('HUB_MINI_CONTROL_ENABLED', '1');
    signedIn('admin', other);
    const m = await load();
    await expect(m.page.default()).rejects.toThrow('NEXT_NOT_FOUND');
    for (const route of [m.api, m.screen]) expect((await route.GET(poll())).status).toBe(404);
  });
});
