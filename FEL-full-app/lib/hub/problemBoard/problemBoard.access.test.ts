import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { problemBoardEnabled } from './switch';

describe('problems & improvements board switch', () => {
  it("is on only for the exact value '1'", () => {
    expect(problemBoardEnabled({ HUB_PROBLEM_BOARD_ENABLED: '1' })).toBe(true);
  });

  it('is off by default and for every other value (fail closed)', () => {
    expect(problemBoardEnabled({})).toBe(false);
    for (const v of ['', '0', 'true', 'TRUE', 'on', 'yes', ' 1', '1 ', '01', 'enabled']) {
      expect(problemBoardEnabled({ HUB_PROBLEM_BOARD_ENABLED: v })).toBe(false);
    }
  });

  it('is off when reading the environment throws', () => {
    const env = new Proxy({}, { get() { throw new Error('no env'); } }) as Record<string, string | undefined>;
    expect(problemBoardEnabled(env)).toBe(false);
  });
});

const requireAdmin = vi.hoisted(() => vi.fn());
vi.mock('@/lib/admin/requireAdmin', () => ({ requireAdmin }));

beforeEach(() => { requireAdmin.mockReset(); });
afterEach(() => { vi.unstubAllEnvs(); });

describe('who may see the board (owner only)', () => {
  it('switch off: nobody, not even an admin, and not on a local dev server', async () => {
    const { requireProblemBoardOwner } = await import('./access');
    requireAdmin.mockResolvedValue({ role: 'admin' });
    vi.stubEnv('NODE_ENV', 'production');
    expect(await requireProblemBoardOwner({})).toBe(false);
    vi.stubEnv('NODE_ENV', 'development');
    expect(await requireProblemBoardOwner({ HUB_PROBLEM_BOARD_ENABLED: 'true' })).toBe(false);
  });

  it('switch on, real build: only an admin', async () => {
    const { requireProblemBoardOwner } = await import('./access');
    vi.stubEnv('NODE_ENV', 'production');
    requireAdmin.mockResolvedValue(null);
    expect(await requireProblemBoardOwner({ HUB_PROBLEM_BOARD_ENABLED: '1' })).toBe(false);
    requireAdmin.mockResolvedValue({ role: 'coach' } && null);
    expect(await requireProblemBoardOwner({ HUB_PROBLEM_BOARD_ENABLED: '1' })).toBe(false);
    requireAdmin.mockResolvedValue({ role: 'admin' });
    expect(await requireProblemBoardOwner({ HUB_PROBLEM_BOARD_ENABLED: '1' })).toBe(true);
  });

  for (const mode of ['development', 'production', 'test']) {
    it(`switch on, ${mode}: only an admin is let through, including on 127.0.0.1`, async () => {
      const { requireProblemBoardOwner } = await import('./access');
      vi.stubEnv('NODE_ENV', mode);
      const env = { HUB_PROBLEM_BOARD_ENABLED: '1', HOSTNAME: '127.0.0.1', HOST: '127.0.0.1' };
      requireAdmin.mockResolvedValue(null);
      expect(await requireProblemBoardOwner(env)).toBe(false);
      for (const role of ['coach', 'owner', 'user']) {
        requireAdmin.mockResolvedValue({ role });
        expect(await requireProblemBoardOwner(env)).toBe(false);
      }
      requireAdmin.mockResolvedValue({ role: 'admin' });
      expect(await requireProblemBoardOwner(env)).toBe(true);
      requireAdmin.mockRejectedValue(new Error('session down'));
      expect(await requireProblemBoardOwner(env)).toBe(false);
    });
  }

  it('a failing session check is refused', async () => {
    const { requireProblemBoardOwner } = await import('./access');
    vi.stubEnv('NODE_ENV', 'production');
    requireAdmin.mockRejectedValue(new Error('session down'));
    expect(await requireProblemBoardOwner({ HUB_PROBLEM_BOARD_ENABLED: '1' })).toBe(false);
  });
});

describe('the API route', () => {
  it('answers 404 while the switch is off', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('HUB_PROBLEM_BOARD_ENABLED', '');
    const { GET } = await import('@/app/api/owner/problem-board/route');
    const res = await GET();
    expect(res.status).toBe(404);
  });

  it('answers 404 to a non-owner when the switch is on', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('HUB_PROBLEM_BOARD_ENABLED', '1');
    requireAdmin.mockResolvedValue(null);
    const { GET } = await import('@/app/api/owner/problem-board/route');
    expect((await GET()).status).toBe(404);
  });

  it('returns the board, wallboard colours and export hook to the owner when on', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('HUB_PROBLEM_BOARD_ENABLED', '1');
    requireAdmin.mockResolvedValue({ role: 'admin' });
    const { GET } = await import('@/app/api/owner/problem-board/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.cards.some((c: { kind: string }) => c.kind === 'problem')).toBe(true);
    expect(body.cards.some((c: { kind: string }) => c.kind === 'improvement')).toBe(true);
    expect(body.cards.some((c: { challenges: { status: string }[] }) => c.challenges.some((x) => x.status === 'open'))).toBe(true);
    expect(body.wallboard.colors.problem).not.toBe(body.wallboard.colors.improvement);
    expect(Array.isArray(body.exportHook)).toBe(true);
  });
});

describe('the page', () => {
  it('is a 404 while the switch is off, even locally', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('HUB_PROBLEM_BOARD_ENABLED', '0');
    const mod = await import('@/app/owner/problem-board/page');
    await expect(mod.default()).rejects.toThrow();
  });
});

describe('board caching and local development refusals', () => {
  it('API responses are not stored, whether allowed or refused', async () => {
    const { GET } = await import('@/app/api/owner/problem-board/route');
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('HUB_PROBLEM_BOARD_ENABLED', '0');
    const off = await GET();
    expect(off.status).toBe(404);
    expect(off.headers.get('Cache-Control')).toBe('private, no-store');

    vi.stubEnv('HUB_PROBLEM_BOARD_ENABLED', '1');
    requireAdmin.mockResolvedValue(null);
    const denied = await GET();
    expect(denied.status).toBe(404);
    expect(denied.headers.get('Cache-Control')).toBe('private, no-store');

    requireAdmin.mockResolvedValue({ role: 'admin' });
    const allowed = await GET();
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get('Cache-Control')).toBe('private, no-store');
    const body = await allowed.json();
    expect(body.cards.every((c: { sample?: boolean }) => c.sample === true)).toBe(true);
    expect(body.exportHook).toEqual([]);
    for (const c of body.cards) {
      for (const p of c.proposals) expect(p.contentHash).toMatch(/^[a-f0-9]{64}$/);
    }
  });

  it('the page and its title require an admin in local development too', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('HUB_PROBLEM_BOARD_ENABLED', '1');
    const mod = await import('@/app/owner/problem-board/page');
    expect(mod.dynamic).toBe('force-dynamic');
    expect(mod.revalidate).toBe(0);
    expect(mod.fetchCache).toBe('force-no-store');

    requireAdmin.mockResolvedValue(null);
    await expect(mod.default()).rejects.toThrow();
    expect((await mod.generateMetadata()).title).toBe('Not found');

    requireAdmin.mockResolvedValue({ role: 'admin' });
    await expect(mod.default()).resolves.toBeTruthy();
    expect((await mod.generateMetadata()).title).toBe('Problems & Improvements board');
  });
});

describe('the board view', () => {
  it('uses the UI kit title, readable text and a visible sample label', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { ProblemBoardView } = await import('@/app/owner/problem-board/ProblemBoardView');
    const { emptyBoard } = await import('./engine');
    const { seedSampleBoard } = await import('./samples');
    const html = renderToStaticMarkup(createElement(ProblemBoardView, { cards: seedSampleBoard(emptyBoard()).cards }));
    expect(html).toContain('data-fel-title="page"');
    expect(html).not.toMatch(/text-\[(?:10|11)px\]/);
    expect(html).not.toContain('text-zinc-500');
    expect(html).toContain('Sample data:');
  });
});
