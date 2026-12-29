// PASSION-7 optional follow-up (Cyber F1): the trailing-slash spelling of the fee card path also gets Cache-Control: no-store,
// and no other path does. Next matches a headers() source literally, so the two spellings are two rules.
import { describe, expect, it } from 'vitest';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const nextConfig = require('../../next.config.js') as { headers: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]> };

describe('PASSION-7 no-store, trailing slash', () => {
  it('/coach/business/fees/ has its own no-store rule, with exactly that one header', async () => {
    const rule = (await nextConfig.headers()).find((r) => r.source === '/coach/business/fees/');
    expect(rule?.headers).toEqual([{ key: 'Cache-Control', value: 'no-store' }]);
  });
  it('no other source carries a Cache-Control header, and rule 0 (the global one) is unchanged', async () => {
    const all = await nextConfig.headers();
    const withCache = all.filter((r) => r.headers.some((h) => h.key === 'Cache-Control')).map((r) => r.source);
    expect(withCache).toEqual(['/coach/business/fees', '/coach/business/fees/', '/owner/problem-board', '/owner/problem-board/']);
    for (const s of ['/owner/problem-board', '/owner/problem-board/']) expect(all.find((r) => r.source === s)?.headers).toEqual([{ key: 'Cache-Control', value: 'private, no-store' }]);
    expect(all[0].source).toBe('/(.*)');
    expect(all[0].headers.map((h) => h.key)).toEqual(['X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Content-Security-Policy', 'Permissions-Policy']);
  });
});
