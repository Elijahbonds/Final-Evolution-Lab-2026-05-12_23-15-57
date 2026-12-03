// PASSION-6: submitB2bDemo with its database, limiter and viewer stubbed: the order of the checks, what each answer is, and what is saved.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { B2B_DEMO_COPY, submitB2bDemo, type SubmitB2bDeps, type ViewerBand } from '@/lib/marketing/b2bDemo';

const valid = { orgName: 'Iron Works Gym', orgType: 'gym', contactName: 'Sam Lee', email: 'sam@example.com', youngest: 'adults', runMirror: false, adultContact: true, consent: true };
let calls: string[];
let deps: SubmitB2bDeps;
let band: ViewerBand;
let limitOk: Record<string, boolean>;
const save = vi.fn();

beforeEach(() => {
  calls = []; band = 'anon'; limitOk = {}; save.mockReset(); save.mockImplementation(async () => { calls.push('save'); return { ok: true, id: 'x' }; });
  deps = {
    save,
    viewer: async () => { calls.push('viewer'); return band; },
    limit: (key) => { calls.push(`limit:${key}`); return { ok: limitOk[key] !== false, remaining: 1, retryAfterSec: 30 }; },
  };
});

describe('PASSION-6 submitB2bDemo', () => {
  it('an adult request: 201, one save in the existing inquiry shape, and the limiter keys hold no IP', async () => {
    const r = await submitB2bDemo({ ...valid, orgType: 'school', youngest: '13-17', runMirror: true }, deps);
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ ok: true, youth: true, mirror: true });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0]).toMatchObject({ source: 'b2b-demo', brand: 'Iron Works Gym', email: 'sam@example.com', profileSlug: null });
    expect(calls).toEqual(['limit:b2b-demo:all', 'viewer', 'limit:b2b-demo:email:sam@example.com', 'save']);
  });
  it('an all-adult gym is not marked youth and does not ask for the mirror link', async () => {
    const r = await submitB2bDemo(valid, deps);
    expect(r.body).toEqual({ ok: true, youth: false, mirror: false });
  });
  it('the shared limit answers 429 before anything else is read', async () => {
    limitOk['b2b-demo:all'] = false;
    const r = await submitB2bDemo(valid, deps);
    expect(r.status).toBe(429);
    expect(r.headers).toEqual({ 'Retry-After': '30' });
    expect(calls).toEqual(['limit:b2b-demo:all']);
  });
  it('a filled honeypot is a quiet 201 that reads no viewer and saves nothing', async () => {
    const r = await submitB2bDemo({ ...valid, website: 'http://spam.example' }, deps);
    expect(r).toEqual({ status: 201, body: { ok: true } });
    expect(calls).toEqual(['limit:b2b-demo:all']);
    expect(save).not.toHaveBeenCalled();
  });
  it.each(['minor', 'no_user', 'flagged'] as const)('a %s viewer is refused 403 adults_only and nothing is validated or saved', async (b) => {
    band = b;
    const r = await submitB2bDemo(valid, deps);
    expect(r.status).toBe(403);
    expect(r.body).toEqual({ error: 'adults_only', message: B2B_DEMO_COPY.adultsOnly });
    expect(save).not.toHaveBeenCalled();
    expect(calls).toEqual(['limit:b2b-demo:all', 'viewer']);
  });
  it('a signed-in viewer with no birth year is refused 403 age_required', async () => {
    band = 'age_required';
    expect((await submitB2bDemo(valid, deps)).body).toEqual({ error: 'age_required' });
    expect(save).not.toHaveBeenCalled();
  });
  it('a verified adult viewer is accepted too', async () => {
    band = 'adult';
    expect((await submitB2bDemo(valid, deps)).status).toBe(201);
  });
  it('under 13 in the program: 400 on the youngest field, never saved', async () => {
    const r = await submitB2bDemo({ ...valid, youngest: 'under-13' }, deps);
    expect(r.status).toBe(400);
    expect((r.body.issues as Array<{ field: string; message: string }>)).toEqual([{ field: 'youngest', message: B2B_DEMO_COPY.under13 }]);
    expect(save).not.toHaveBeenCalled();
  });
  it('the adult box must be true on the server', async () => {
    for (const adultContact of [false, undefined, 'true', 1]) {
      const r = await submitB2bDemo({ ...valid, adultContact }, deps);
      expect(r.status).toBe(400);
    }
    expect(save).not.toHaveBeenCalled();
  });
  it('garbage bodies are a 400, never a throw', async () => {
    for (const raw of [null, undefined, 'x', 7, [], [valid], {}]) expect((await submitB2bDemo(raw, deps)).status).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });
  it('the per-email limit answers 429 and saves nothing', async () => {
    limitOk['b2b-demo:email:sam@example.com'] = false;
    expect((await submitB2bDemo(valid, deps)).status).toBe(429);
    expect(save).not.toHaveBeenCalled();
  });
  it('an unavailable table is an honest 503, a failure or a throw is a 500 with no detail', async () => {
    save.mockResolvedValueOnce({ ok: false, reason: 'unavailable' });
    expect(await submitB2bDemo(valid, deps)).toEqual({ status: 503, body: { error: 'demo_unavailable', message: B2B_DEMO_COPY.unavailable } });
    save.mockResolvedValueOnce({ ok: false, reason: 'failed' });
    expect((await submitB2bDemo(valid, deps)).status).toBe(500);
    save.mockRejectedValueOnce(new Error('connection string postgres://secret'));
    const r = await submitB2bDemo(valid, deps);
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain('secret');
  });
});
