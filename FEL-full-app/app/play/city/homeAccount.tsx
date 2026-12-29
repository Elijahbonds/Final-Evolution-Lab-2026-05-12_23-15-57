'use client';

// /play/city — lane/homes-cities (homes.account, ships 0 = none of this is drawn and lib/homes/account.ts is never loaded): your home's copy on
// your account. Two places show it: the "Homes" tab of the build tool, and the card at your door on a device that has no home of yours yet.
// The rules are lib/homes/account.ts: the first copy waits for a tap, and when the two differ the player picks.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { HomeAccount, HomeCopy } from '@/lib/homes/account';
import { homesAccountOn } from '@/lib/homes/knobs';
import { homeUi } from '@/lib/homes/ui';

interface CopyUi { copy: HomeCopy | null; busy: boolean; said: string | null }
let state: CopyUi = { copy: null, busy: false, said: null }, account: HomeAccount | null = null;
const heard = new Set<() => void>();
const set = (s: Partial<CopyUi>): void => { state = { ...state, ...s }; heard.forEach((f) => f()); };
const useCopy = (): CopyUi => useSyncExternalStore((f) => { heard.add(f); return () => { heard.delete(f); }; }, () => state, () => state);
/** One act at a time; whatever fails, the home on this device is as it was. */
async function act(run: (a: HomeAccount) => Promise<Partial<CopyUi>>): Promise<void> {
  if (!account || state.busy) return;
  set({ busy: true, said: null });
  try { set(await run(account)); } catch { set({ said: 'That did not work. Your home here is as it was.' }); } finally { set({ busy: false }); }
}

/** Ask once when you arrive, and send a change when you leave the build tool. */
export function useHomeAccount(signedIn: boolean, building: boolean): void {
  const was = useRef(false);
  useEffect(() => {
    if (!signedIn || !homesAccountOn()) return;
    let live = true;
    void import('@/lib/homes/account').then((m) => { if (!live) return; account = new m.HomeAccount(); return act(async (a) => ({ copy: await a.look() })); }).catch(() => { /* the home on this device needs none of it */ });
    return () => { live = false; account = null; set({ copy: null, busy: false, said: null }); };
  }, [signedIn]);
  useEffect(() => { if (was.current && !building) void act(async (a) => ({ copy: await a.follow() })); was.current = building; }, [building]);
}

const BTN = 'min-h-[44px] rounded-xl border border-fel-them/60 px-4 text-base font-bold text-white disabled:opacity-50';

export function HomeAccountCopy({ door = false }: { door?: boolean }) {
  const { copy, busy, said } = useCopy(), [sure, setSure] = useState<'over' | 'remove' | null>(null);
  if (!copy || (door && (copy.here || copy.state === 'none'))) return null;
  if (copy.state === 'none' && (!copy.can || !copy.here)) return null;
  const NO = 'That did not work. Your home here is as it was.';
  const keep = () => { setSure(null); void act(async (a) => { const ok = await a.keep(copy.rev); return { copy: await a.look(), said: ok ? 'Kept on your account.' : NO }; }); };
  const bring = () => { setSure(null); void act(async (a) => { const doc = await a.bring(); if (!doc) return { copy: await a.look(), said: NO }; homeUi.ask({ do: 'bring', doc }); return { copy: { ...copy, state: 'same', here: true }, said: copy.here ? 'It is here. The home you had is in the spare slot.' : 'Your home is here.' }; }); };
  const remove = () => { if (sure !== 'remove') { setSure('remove'); return; } setSure(null); void act(async (a) => { const ok = await a.remove(); return { copy: await a.look(), said: ok ? 'The copy is gone. Your home here stays.' : NO }; }); };
  const line = copy.state === 'none' ? 'Your home is kept on this device only.' : copy.state === 'same' ? 'A copy of this home is on your account.' : copy.state === 'ahead' ? 'The copy on your account is a little older than this home.' : copy.here ? 'Another home of yours is on your account.' : 'Your home is on your account.';
  return (
    <div data-testid="home-account" className="flex flex-col gap-2 rounded-xl border border-fel-wire-15 bg-fel-wash-5 p-3 text-white">
      <p role="status" className="text-sm font-bold">{said ?? line}</p>
      {copy.state === 'none' && <button type="button" data-testid="home-account-keep" disabled={busy} onClick={keep} className={BTN}>Keep a copy on my account</button>}
      {copy.state === 'ahead' && copy.can && <button type="button" data-testid="home-account-keep" disabled={busy} onClick={keep} className={BTN}>Update the copy</button>}
      {copy.state === 'other' && <button type="button" data-testid="home-account-bring" disabled={busy} onClick={bring} className={BTN}>{copy.here ? 'Bring it here, this one goes to the spare slot' : 'Bring it here'}</button>}
      {copy.state === 'other' && copy.here && copy.can && <button type="button" data-testid="home-account-over" disabled={busy} onClick={() => { if (sure === 'over') keep(); else setSure('over'); }} className={BTN}>{sure === 'over' ? 'Tap again: this home replaces the one on your account' : 'Keep this one on my account instead'}</button>}
      {!door && copy.state !== 'none' && <button type="button" data-testid="home-account-remove" disabled={busy} onClick={remove} className="min-h-[44px] rounded-xl px-4 text-sm font-bold text-fel-white-80 disabled:opacity-50">{sure === 'remove' ? 'Tap again to delete the copy' : 'Delete the copy on my account'}</button>}
    </div>
  );
}
