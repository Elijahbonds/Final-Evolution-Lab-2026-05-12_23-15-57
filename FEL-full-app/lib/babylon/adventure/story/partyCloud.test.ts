// STORY CLOUD SAVE (owner 2026-12-03): the story's save policy with the switch. `who.cloud` (set by the story page only while
// ADVENTURE_CLOUD_SAVE_ENABLED is on) lets a VERIFIED ADULT's save be copied up; a teen, an unknown age and a guest stay
// device-only whatever the switch says, and without `who.cloud` (the switch off) nobody's save leaves the device.
import { describe, expect, it, vi } from 'vitest';
import { emptyAdventureSave } from '../contracts';
import { ADVENTURE_SAVE_KEY, adventureSavePolicy, type SaveStorage } from '../save';
import { policyFor, savePartnerPick, storeStorySave } from './party';

const memStore = (): SaveStorage & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } };
};

describe('the save policy with the server switch', () => {
  it('serverEnabled lets only a verified adult through; left out, it is the default (off)', () => {
    expect(adventureSavePolicy({ signedIn: true, verifiedAdult: true, serverEnabled: true })).toEqual({ device: true, server: true, reason: 'adult' });
    expect(adventureSavePolicy({ signedIn: true, verifiedAdult: true, serverEnabled: false })).toMatchObject({ server: false, reason: 'server-not-enabled' });
    expect(adventureSavePolicy({ signedIn: true, verifiedAdult: true })).toMatchObject({ server: false, reason: 'server-not-enabled' });
    expect(adventureSavePolicy({ signedIn: true, verifiedAdult: false, serverEnabled: true })).toMatchObject({ server: false, reason: 'teen-or-unknown' });
    expect(adventureSavePolicy({ signedIn: true, verifiedAdult: null, serverEnabled: true })).toMatchObject({ server: false, reason: 'teen-or-unknown' });
    expect(adventureSavePolicy({ signedIn: false, verifiedAdult: true, serverEnabled: true })).toMatchObject({ server: false, reason: 'guest' });
  });

  it('policyFor: `who.cloud` turns it on for an adult only (the closet says lookLocal false)', () => {
    const cloud = { push: async () => undefined };
    expect(policyFor({ signedIn: true, closet: { lookLocal: false }, cloud })).toMatchObject({ server: true, reason: 'adult' });
    expect(policyFor({ signedIn: true, closet: { lookLocal: true }, cloud })).toMatchObject({ server: false, reason: 'teen-or-unknown' });
    expect(policyFor({ signedIn: true, closet: null, cloud })).toMatchObject({ server: false, reason: 'teen-or-unknown' });
    expect(policyFor({ signedIn: true, closet: { lookLocal: false }, cloud: null })).toMatchObject({ server: false, reason: 'server-not-enabled' });
  });
});

describe('the story\'s stores call the uploader only when the policy allows it, and always keep the device copy', () => {
  it('an adult with the switch on: stored on the device AND handed to the uploader', () => {
    const push = vi.fn(async () => undefined);
    const store = memStore();
    const r = storeStorySave(emptyAdventureSave(1), { now: 5, who: { signedIn: true, closet: { lookLocal: false }, cloud: { push } }, storage: store });
    expect(r).toMatchObject({ status: 'stored', remote: 'sent' });
    expect(store.m.has(ADVENTURE_SAVE_KEY)).toBe(true);
    expect(push).toHaveBeenCalledTimes(1);
    const pick = savePartnerPick(emptyAdventureSave(1), { kind: 'creature', speciesId: 'cinderpup' }, { now: 6, who: { signedIn: true, closet: { lookLocal: false }, cloud: { push } }, storage: store });
    expect(pick?.result.remote).toBe('sent');
    expect(push).toHaveBeenCalledTimes(2);
  });

  it('a teen with the uploader present: device only, the uploader is never called', () => {
    const push = vi.fn(async () => undefined);
    const store = memStore();
    const r = storeStorySave(emptyAdventureSave(1), { now: 5, who: { signedIn: true, closet: { lookLocal: true }, cloud: { push } }, storage: store });
    expect(r).toMatchObject({ status: 'stored', remote: 'device-only' });
    expect(push).not.toHaveBeenCalled();
  });

  it('an uploader that fails never touches the device copy', async () => {
    const store = memStore();
    const r = storeStorySave(emptyAdventureSave(1), { now: 5, who: { signedIn: true, closet: { lookLocal: false }, cloud: { push: async () => { throw new Error('offline'); } } }, storage: store });
    await Promise.resolve();
    expect(r.status).toBe('stored');
    expect(JSON.parse(store.m.get(ADVENTURE_SAVE_KEY)!).updatedAt).toBe(5);
  });
});
