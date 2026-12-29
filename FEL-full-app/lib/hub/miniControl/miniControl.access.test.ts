import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { miniControlEnabled } from './switch';

describe('mini control switch', () => {
  it("is on only for the exact value '1'", () => {
    expect(miniControlEnabled({ HUB_MINI_CONTROL_ENABLED: '1' })).toBe(true);
  });

  it("is off by default ('0') and for every other value (fail closed)", () => {
    expect(miniControlEnabled({})).toBe(false);
    for (const v of ['', '0', 'true', 'TRUE', 'on', 'yes', ' 1', '1 ', '01', 'enabled']) {
      expect(miniControlEnabled({ HUB_MINI_CONTROL_ENABLED: v })).toBe(false);
    }
  });

  it('is off when reading the environment throws', () => {
    const env = new Proxy({}, { get() { throw new Error('no env'); } }) as Record<string, string | undefined>;
    expect(miniControlEnabled(env)).toBe(false);
  });
});

function sameOrigin(extra: Record<string, string> = {}): Request {
  return new Request('http://localhost/api/owner/mini-control', { headers: { 'sec-fetch-site': 'same-origin', 'x-mini-control-poll': '1', ...extra } });
}

const requireAdmin = vi.hoisted(() => vi.fn());
vi.mock('@/lib/admin/requireAdmin', () => ({ requireAdmin }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND'); } }));

beforeEach(() => {
  requireAdmin.mockReset();
  vi.stubEnv('MINI_CONTROL_OWNER_EMAIL', ['fixture-owner', 'example.invalid'].join('@'));
});
afterEach(() => { vi.unstubAllEnvs(); });

describe('who may see mini control (owner only)', () => {
  it('switch off: nobody, not even an admin, and not on a local dev server', async () => {
    const { requireMiniControlOwner } = await import('./access');
    requireAdmin.mockResolvedValue({ role: 'admin', email: process.env.MINI_CONTROL_OWNER_EMAIL });
    vi.stubEnv('NODE_ENV', 'production');
    expect(await requireMiniControlOwner({})).toBe(false);
    vi.stubEnv('NODE_ENV', 'development');
    expect(await requireMiniControlOwner({ HUB_MINI_CONTROL_ENABLED: '0' })).toBe(false);
    expect(await requireMiniControlOwner({ HUB_MINI_CONTROL_ENABLED: 'true' })).toBe(false);
  });

  for (const mode of ['development', 'production', 'test']) {
    it(`switch on, ${mode}: only an admin is let through`, async () => {
      const { requireMiniControlOwner } = await import('./access');
      vi.stubEnv('NODE_ENV', mode);
      const env = { HUB_MINI_CONTROL_ENABLED: '1', HOSTNAME: '127.0.0.1' };
      requireAdmin.mockResolvedValue(null);
      expect(await requireMiniControlOwner(env)).toBe(false);
      for (const role of ['coach', 'owner', 'user']) {
        requireAdmin.mockResolvedValue({ role });
        expect(await requireMiniControlOwner(env)).toBe(false);
      }
      requireAdmin.mockRejectedValue(new Error('session store down'));
      expect(await requireMiniControlOwner(env)).toBe(false);
      requireAdmin.mockResolvedValue({ role: 'admin', email: process.env.MINI_CONTROL_OWNER_EMAIL });
      expect(await requireMiniControlOwner(env)).toBe(true);
    });
  }
});

describe('the read-only routes', () => {
  for (const route of ['@/app/api/owner/mini-control/route', '@/app/api/owner/mini-control/screen/route']) {
    it(`${route}: 404 with no-store unless switched on and admin; GET only`, async () => {
      const mod = await import(route);
      expect(mod.dynamic).toBe('force-dynamic');
      expect(mod.revalidate).toBe(0);
      expect(mod.fetchCache).toBe('force-no-store');
      for (const verb of ['POST', 'PUT', 'PATCH', 'DELETE']) expect(mod[verb]).toBeUndefined();

      vi.stubEnv('HUB_MINI_CONTROL_ENABLED', '0');
      requireAdmin.mockResolvedValue({ role: 'admin', email: process.env.MINI_CONTROL_OWNER_EMAIL });
      expect((await mod.GET(sameOrigin())).status).toBe(404);

      vi.stubEnv('HUB_MINI_CONTROL_ENABLED', '1');
      requireAdmin.mockResolvedValue(null);
      const refused = await mod.GET(sameOrigin());
      expect(refused.status).toBe(404);
      expect(refused.headers.get('Cache-Control')).toBe('no-store');

      requireAdmin.mockResolvedValue({ role: 'admin', email: process.env.MINI_CONTROL_OWNER_EMAIL });
      vi.stubEnv('NODE_ENV', 'test');
      vi.stubEnv('HUB_MINI_CONTROL_SAMPLE', 'below-floor');
      vi.stubEnv('HUB_MINI_CONTROL_SNAPSHOT_DIR', '');
      const ok = await mod.GET(sameOrigin());
      expect(ok.status).toBe(200);
      expect(ok.headers.get('Cache-Control')).toBe('no-store');
    });
  }

  it('the snapshot route serves the sample marked as sample, with the below-floor alert state', async () => {
    const { GET } = await import('@/app/api/owner/mini-control/route');
    vi.stubEnv('HUB_MINI_CONTROL_ENABLED', '1');
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('HUB_MINI_CONTROL_SAMPLE', 'below-floor');
    requireAdmin.mockResolvedValue({ role: 'admin', email: process.env.MINI_CONTROL_OWNER_EMAIL });
    const body = await (await GET(sameOrigin())).json();
    expect(body.snapshot.sample).toBe(true);
    expect(body.diskState).toBe('below_heavy_floor');
    expect(body.swapPrecheck.to).toBe('gemma-4-26b-a4b');
  });

  it('the screen route serves the sample image as SVG with nosniff', async () => {
    const { GET } = await import('@/app/api/owner/mini-control/screen/route');
    vi.stubEnv('HUB_MINI_CONTROL_ENABLED', '1');
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('HUB_MINI_CONTROL_SAMPLE', 'normal');
    requireAdmin.mockResolvedValue({ role: 'admin', email: process.env.MINI_CONTROL_OWNER_EMAIL });
    const res = await GET(sameOrigin());
    expect(res.headers.get('Content-Type')).toBe('image/svg+xml');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(await res.text()).toContain('SAMPLE DATA');
  });
});

describe('the page', () => {
  it('is a 404 unless switched on and admin, in local development too', async () => {
    const mod = await import('@/app/owner/agent-yard/mini-control/page');
    expect(mod.dynamic).toBe('force-dynamic');
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('HUB_MINI_CONTROL_ENABLED', '0');
    requireAdmin.mockResolvedValue({ role: 'admin', email: process.env.MINI_CONTROL_OWNER_EMAIL });
    await expect(mod.default()).rejects.toThrow('NEXT_NOT_FOUND');
    expect((await mod.generateMetadata()).title).toBe('Not found');

    vi.stubEnv('HUB_MINI_CONTROL_ENABLED', '1');
    requireAdmin.mockResolvedValue(null);
    await expect(mod.default()).rejects.toThrow('NEXT_NOT_FOUND');

    requireAdmin.mockResolvedValue({ role: 'admin', email: process.env.MINI_CONTROL_OWNER_EMAIL });
    vi.stubEnv('HUB_MINI_CONTROL_SAMPLE', 'normal');
    await expect(mod.default()).resolves.toBeTruthy();
    expect((await mod.generateMetadata()).title).toBe('Mini Control');
  });
});

describe('view-only', () => {
  const root = join(__dirname, '..', '..', '..');
  it('the swap button is disabled and says it needs security review; no action endpoint exists', () => {
    const view = readFileSync(join(root, 'app/owner/agent-yard/mini-control/MiniControlView.tsx'), 'utf8');
    expect(view).toMatch(/<button[^>]*disabled/);
    expect(view).toContain('Needs security review');
    const live = readFileSync(join(root, 'app/owner/agent-yard/mini-control/MiniControlLive.tsx'), 'utf8');
    expect(live + view).not.toMatch(/method:\s*['"](POST|PUT|PATCH|DELETE)/);
  });
});


describe('viewer heartbeat and same-origin API access', () => {
  it('writes the heartbeat only from an enabled owner client poll', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const dir = fs.mkdtempSync(join(os.tmpdir(), 'mini-control-heartbeat-'));
    const beat = join(dir, 'viewer-heartbeat');
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('HUB_MINI_CONTROL_SAMPLE', '');
    vi.stubEnv('HUB_MINI_CONTROL_SNAPSHOT_DIR', dir);
    const api = await import('@/app/api/owner/mini-control/route');
    const page = await import('@/app/owner/agent-yard/mini-control/page');

    vi.stubEnv('HUB_MINI_CONTROL_ENABLED', '0');
    requireAdmin.mockResolvedValue({ role: 'admin', email: process.env.MINI_CONTROL_OWNER_EMAIL });
    expect((await api.GET(sameOrigin())).status).toBe(404);
    await expect(page.default()).rejects.toThrow('NEXT_NOT_FOUND');
    expect(fs.existsSync(beat)).toBe(false);

    vi.stubEnv('HUB_MINI_CONTROL_ENABLED', '1');
    requireAdmin.mockResolvedValue(null);
    expect((await api.GET(sameOrigin())).status).toBe(404);
    await expect(page.default()).rejects.toThrow('NEXT_NOT_FOUND');
    expect(fs.existsSync(beat)).toBe(false);

    requireAdmin.mockResolvedValue({ role: 'admin', email: process.env.MINI_CONTROL_OWNER_EMAIL });
    await page.default();
    expect(fs.existsSync(beat)).toBe(false);

    await api.GET(new Request('http://localhost/api/owner/mini-control', { headers: { 'sec-fetch-site': 'same-origin' } }));
    expect(fs.existsSync(beat)).toBe(false);

    const prefetchHeaders: Record<string, string>[] = [
      { 'next-router-prefetch': '1' },
      { 'next-router-segment-prefetch': '/_tree' },
      { purpose: 'prefetch' },
      { 'sec-purpose': 'prefetch;prerender' },
      { 'sec-fetch-dest': 'document' },
    ];
    for (const h of prefetchHeaders) {
      await api.GET(sameOrigin(h));
      expect(fs.existsSync(beat)).toBe(false);
    }

    await api.GET(sameOrigin());
    expect(fs.existsSync(beat)).toBe(true);
  });

  for (const route of ['@/app/api/owner/mini-control/route', '@/app/api/owner/mini-control/screen/route']) {
    it(route + ': rejects anything other than Sec-Fetch-Site: same-origin with the uniform 404', async () => {
      const fs = await import('node:fs');
      const os = await import('node:os');
      const dir = fs.mkdtempSync(join(os.tmpdir(), 'mini-control-origin-'));
      vi.stubEnv('NODE_ENV', 'test');
      vi.stubEnv('HUB_MINI_CONTROL_SAMPLE', '');
      vi.stubEnv('HUB_MINI_CONTROL_SNAPSHOT_DIR', dir);
      vi.stubEnv('HUB_MINI_CONTROL_ENABLED', '1');
      requireAdmin.mockResolvedValue({ role: 'admin', email: process.env.MINI_CONTROL_OWNER_EMAIL });
      const mod = await import(route);
      for (const site of [null, '', 'none', 'same-site', 'cross-site', 'Same-Origin']) {
        const headers: Record<string, string> = { 'x-mini-control-poll': '1' };
        if (site !== null) headers['sec-fetch-site'] = site;
        const res = await mod.GET(new Request('http://localhost/api/owner/mini-control', { headers }));
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: 'not found' });
        expect(res.headers.get('Cache-Control')).toBe('no-store');
      }
      expect((await mod.GET()).status).toBe(404);
      expect(fs.existsSync(join(dir, 'viewer-heartbeat'))).toBe(false);
    });
  }
});
