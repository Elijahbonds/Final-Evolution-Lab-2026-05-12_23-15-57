import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const session = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('next-auth', () => ({ getServerSession: session.get }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND'); }, useRouter: () => ({ refresh: () => undefined }) }));

// Synthetic addresses used only by these tests.
const owner = ['pinned-owner', 'example.invalid'].join('@');
const other = ['another-admin', 'example.invalid'].join('@');
let dir = '';

beforeEach(() => {
  session.get.mockReset();
  dir = mkdtempSync(join(tmpdir(), 'change-queue-access-'));
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('HUB_CHANGE_QUEUE_ENABLED', '1');
  vi.stubEnv('HUB_CHANGE_QUEUE_DIR', dir);
  vi.stubEnv('MINI_CONTROL_OWNER_EMAIL', owner);
  vi.stubEnv('HUB_MINI_CONTROL_ENABLED', '0');
});
afterEach(() => { vi.unstubAllEnvs(); });

function signedIn(role: string | null, email: unknown) {
  session.get.mockResolvedValue(role === null ? null : { user: { role, email } });
}

const sameOrigin = { 'sec-fetch-site': 'same-origin' };

function form(text: string, shot?: { body: Buffer; name: string; type: string }): FormData {
  const f = new FormData();
  f.set('text', text);
  if (shot) f.set('screenshot', new File([new Uint8Array(shot.body)], shot.name, { type: shot.type }));
  return f;
}

async function load() {
  return {
    page: await import('@/app/owner/change-queue/page'),
    api: await import('@/app/api/owner/change-queue/route'),
    act: await import('@/app/api/owner/change-queue/[id]/[action]/route'),
    shot: await import('@/app/api/owner/change-queue/[id]/screenshot/route'),
    access: await import('./access'),
    sw: await import('./switch'),
  };
}

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgZGIGAAAOAAeCcsnOAAAAAElFTkSuQmCC', 'base64');

describe('Hub Change Queue switch', () => {
  it("is on only for exactly '1'", async () => {
    const { sw } = await load();
    expect(sw.HUB_CHANGE_QUEUE_DEFAULT).toBe('0');
    for (const v of [undefined, '', '0', 'true', 'on', ' 1', 'yes']) expect(sw.changeQueueEnabled({ HUB_CHANGE_QUEUE_ENABLED: v })).toBe(false);
    expect(sw.changeQueueEnabled({ HUB_CHANGE_QUEUE_ENABLED: '1' })).toBe(true);
  });
});

describe('Hub Change Queue owner gate', () => {
  it('lets the pinned owner in when switched on, even while Mini Control itself is off', async () => {
    signedIn('admin', owner.toUpperCase());
    const { access } = await load();
    expect(await access.requireChangeQueueOwner()).toBe(true);
  });

  it('refuses another admin, a non-admin, no session, and an unset pin', async () => {
    const { access } = await load();
    signedIn('admin', other);
    expect(await access.requireChangeQueueOwner()).toBe(false);
    signedIn('coach', owner);
    expect(await access.requireChangeQueueOwner()).toBe(false);
    signedIn(null, null);
    expect(await access.requireChangeQueueOwner()).toBe(false);
    signedIn('admin', owner);
    vi.stubEnv('MINI_CONTROL_OWNER_EMAIL', '');
    expect(await access.requireChangeQueueOwner()).toBe(false);
  });

  it('reuses the Mini Control pin helper instead of copying it', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(join(process.cwd(), 'lib/hub/changeQueue/access.ts'), 'utf8');
    expect(src).toContain("requirePinnedMiniControlOwner } from '@/lib/hub/miniControl/access'");
    expect(src).not.toContain('process.env.MINI_CONTROL_OWNER_EMAIL');
    expect(src).not.toContain('requireAdmin');
  });

  it('answers 404 with no-store to everyone when the switch is off, even the pinned owner', async () => {
    signedIn('admin', owner);
    vi.stubEnv('HUB_CHANGE_QUEUE_ENABLED', '0');
    const m = await load();
    await expect(m.page.default()).rejects.toThrow('NEXT_NOT_FOUND');
    expect((await m.page.generateMetadata()).title).toBe('Not found');
    const g = await m.api.GET(new Request('http://localhost/api/owner/change-queue', { headers: sameOrigin }));
    expect(g.status).toBe(404);
    expect(g.headers.get('Cache-Control')).toBe('no-store');
    const p = await m.api.POST(new Request('http://localhost/api/owner/change-queue', { method: 'POST', headers: sameOrigin, body: form('make the menu bigger') }));
    expect(p.status).toBe(404);
    const a = await m.act.POST(new Request('http://localhost/x', { method: 'POST', headers: sameOrigin }), { params: Promise.resolve({ id: 'cq-0000000000001-00000000', action: 'split' }) });
    expect(a.status).toBe(404);
    const s = await m.shot.GET(new Request('http://localhost/x', { headers: sameOrigin }), { params: Promise.resolve({ id: 'cq-0000000000001-00000000' }) });
    expect(s.status).toBe(404);
    expect(readdirSync(dir)).toEqual([]);
  });

  it('answers 404 to a signed-in admin who is not the pinned owner, and writes nothing', async () => {
    signedIn('admin', other);
    const m = await load();
    await expect(m.page.default()).rejects.toThrow('NEXT_NOT_FOUND');
    const p = await m.api.POST(new Request('http://localhost/api/owner/change-queue', { method: 'POST', headers: sameOrigin, body: form('make the menu bigger') }));
    expect(p.status).toBe(404);
    expect(readdirSync(dir)).toEqual([]);
  });

  it('refuses a cross-site call from the owner', async () => {
    signedIn('admin', owner);
    const m = await load();
    const p = await m.api.POST(new Request('http://localhost/api/owner/change-queue', { method: 'POST', headers: { 'sec-fetch-site': 'cross-site' }, body: form('x') }));
    expect(p.status).toBe(404);
    expect(readdirSync(dir)).toEqual([]);
  });

  it('lets the owner add a request and read it back, with no-store and the page cache settings', async () => {
    signedIn('admin', owner);
    const m = await load();
    expect(m.api.dynamic).toBe('force-dynamic');
    expect(m.api.revalidate).toBe(0);
    expect(m.api.fetchCache).toBe('force-no-store');
    expect(m.page.dynamic).toBe('force-dynamic');
    expect(m.page.fetchCache).toBe('force-no-store');
    const p = await m.api.POST(new Request('http://localhost/api/owner/change-queue', { method: 'POST', headers: sameOrigin, body: form('make the menu bigger', { body: PNG, name: '../../evil.png', type: 'image/png' }) }));
    expect(p.status).toBe(201);
    expect(p.headers.get('Cache-Control')).toBe('no-store');
    const body = (await p.json()) as { request: { id: string; screenshot: { file: string } | null } };
    expect(body.request.screenshot?.file).toBe(body.request.id + '.png');
    // The released lock stays as one reusable file.
    const names = readdirSync(dir).filter((n) => n !== '.split.lock.released').sort();
    expect(names).toEqual([body.request.id + '.json', body.request.id + '.png']);
    const g = await m.api.GET(new Request('http://localhost/api/owner/change-queue', { headers: sameOrigin }));
    expect(g.status).toBe(200);
    expect(((await g.json()) as { requests: unknown[] }).requests).toHaveLength(1);
    const s = await m.shot.GET(new Request('http://localhost/x', { headers: sameOrigin }), { params: Promise.resolve({ id: body.request.id }) });
    expect(s.status).toBe(200);
    expect(s.headers.get('Content-Type')).toBe('image/png');
    expect(s.headers.get('Cache-Control')).toBe('no-store');
    expect(existsSync(join(dir, '..', 'evil.png'))).toBe(false);
  });

  it('refuses a screenshot that is not an image', async () => {
    signedIn('admin', owner);
    const m = await load();
    const p = await m.api.POST(new Request('http://localhost/api/owner/change-queue', { method: 'POST', headers: sameOrigin, body: form('x', { body: Buffer.from('<svg onload=alert(1)>'), name: 'a.png', type: 'image/png' }) }));
    expect(p.status).toBe(415);
    expect(readdirSync(dir)).toEqual([]);
  });
});
