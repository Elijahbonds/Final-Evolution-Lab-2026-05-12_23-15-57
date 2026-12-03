// PASSION-6-HARDEN B1 at the function: submitB2bDemo with a trusted client address, its limiter stubbed.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { B2B_LIMIT_CLIENT, B2B_LIMIT_WINDOW_MS, submitB2bDemo, type SubmitB2bDeps } from '@/lib/marketing/b2bDemo';

const valid = { orgName: 'Iron Works Gym', orgType: 'gym', contactName: 'Sam Lee', email: 'sam@example.com', youngest: 'adults', runMirror: false, adultContact: true, consent: true };
let calls: { key: string; limit: number; windowMs: number }[];
let deps: SubmitB2bDeps;
let blocked: Record<string, boolean>;
const save = vi.fn();
const viewer = vi.fn();

beforeEach(() => {
  calls = []; blocked = {}; save.mockReset(); viewer.mockReset();
  save.mockResolvedValue({ ok: true, id: 'x' }); viewer.mockResolvedValue('anon');
  deps = { save, viewer, limit: (key, limit, windowMs) => { calls.push({ key, limit, windowMs }); return { ok: !blocked[key], remaining: 1, retryAfterSec: 45 }; } };
});

describe('per-client limit', () => {
  it('with a trusted address: the client key is checked first, then the shared and email keys', async () => {
    const r = await submitB2bDemo(valid, { ...deps, clientIp: '203.0.113.9' });
    expect(r.status).toBe(201);
    expect(calls.map((c) => c.key)).toEqual(['b2b-demo:client:203.0.113.9', 'b2b-demo:all', 'b2b-demo:email:sam@example.com']);
    expect(calls[0]).toEqual({ key: 'b2b-demo:client:203.0.113.9', limit: B2B_LIMIT_CLIENT, windowMs: B2B_LIMIT_WINDOW_MS });
    expect(B2B_LIMIT_CLIENT).toBeGreaterThan(3);
  });
  it('a capped client is a 429 with Retry-After before the shared counter, the viewer, the body check or the save', async () => {
    blocked['b2b-demo:client:203.0.113.9'] = true;
    const r = await submitB2bDemo(valid, { ...deps, clientIp: '203.0.113.9' });
    expect(r.status).toBe(429);
    expect(r.headers).toEqual({ 'Retry-After': '45' });
    expect(calls.map((c) => c.key)).toEqual(['b2b-demo:client:203.0.113.9']);
    expect(viewer).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });
  it.each([undefined, null, ''])('clientIp=%j: no client key is read at all (the old order stands)', async (ip) => {
    const r = await submitB2bDemo(valid, { ...deps, clientIp: ip as string | null | undefined });
    expect(r.status).toBe(201);
    expect(calls.map((c) => c.key)).toEqual(['b2b-demo:all', 'b2b-demo:email:sam@example.com']);
  });
  it('the address appears in nothing but the limiter key: not in the saved record, not in the response', async () => {
    const r = await submitB2bDemo(valid, { ...deps, clientIp: '203.0.113.9' });
    expect(JSON.stringify(save.mock.calls[0][0])).not.toContain('203.0.113.9');
    expect(JSON.stringify(r)).not.toContain('203.0.113.9');
  });
});
