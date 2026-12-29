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

  it('switch on, local dev server: the owner is let through', async () => {
    const { requireProblemBoardOwner } = await import('./access');
    vi.stubEnv('NODE_ENV', 'development');
    requireAdmin.mockResolvedValue(null);
    expect(await requireProblemBoardOwner({ HUB_PROBLEM_BOARD_ENABLED: '1' })).toBe(true);
  });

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
