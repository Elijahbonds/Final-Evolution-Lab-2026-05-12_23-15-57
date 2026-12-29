'use client';
// One person's body rating on their own screen: the account's results and this phone's, put together and scored here.
// What was typed and what was said about sex and body weight is read from and written to this phone only (lib/prq-real/phone.ts).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { accountBody } from '@/lib/prq-real/client';
import { sayBodyChanged, type BodyWho } from '@/lib/prq-real/mark';
import type { Draft } from '@/lib/prq-real/entry';
import type { Unnamed } from '@/lib/prq-real/fromStored';
import { addDraft, forgetBody, phoneStorage, readBody, readMe, sexOf, UNSAID, without, writeBody, writeMe, type Me, type PhoneBody, type PhoneMovement, type PhoneResult, type Store } from '@/lib/prq-real/phone';
import { bodyPrq } from '@/lib/prq-real/score';
import { nextStep, unnamedKey } from '@/lib/prq-real/screen';
import type { PrqRealData } from '@/lib/prq-real/server';
import { inTestUnit, TESTS, type TestId } from '@/lib/prq-real/tests';

export type { BodyWho };
/** The development page hands in its own account and its own memory instead of this browser's. */
export interface BodySource { account: PrqRealData | null; store: Store | null }

export function useBody(w: BodyWho, source?: BodySource) {
  const store = useMemo(() => (source ? source.store : phoneStorage()), [source]);
  const [body, setBody] = useState<PhoneBody>(() => readBody(store, w.owner));
  const [me, setMeState] = useState<Me>(() => (w.who === 'adult' ? readMe(store, w.owner) : UNSAID));
  const [data, setData] = useState<PrqRealData | null>(source?.account ?? null);
  // the account keeps nothing of a teen's here, so there is nothing to ask it for
  const [reach, setReach] = useState<'loading' | 'ok' | 'gone'>(w.who === 'teen' ? 'ok' : !source ? 'loading' : source.account ? 'ok' : 'gone');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (w.who === 'teen' || source) return;
    let on = true;
    void accountBody(w.owner).then((d) => { if (on) { setData(d); setReach(d ? 'ok' : 'gone'); } });
    return () => { on = false; };
  }, [w.owner, w.who, source]);

  const keep = useCallback((b: PhoneBody): boolean => {
    if (!writeBody(store, w.owner, b)) return false;
    setBody(b); setNow(new Date());
    if (!source) sayBodyChanged();
    return true;
  }, [store, w.owner, source]);

  const save = useCallback((draft: Draft, day: string | null): string | null => {
    const r = addDraft(body, draft, day, new Date());
    return keep(r.body) ? r.id : null;
  }, [body, keep]);
  const remove = useCallback((id: string) => keep(without(body, id)), [body, keep]);
  const restore = useCallback((r: PhoneResult | PhoneMovement) => keep('test' in r ? { ...body, results: [...body.results, r] } : { ...body, movement: [...body.movement, r] }), [body, keep]);
  /** An old typed number: the test it was, or left alone. Either way it is not asked about again. */
  const settleOld = useCallback((u: Unnamed, test: TestId | null) => {
    const v = test && inTestUnit(test, u.value, u.unit);
    const b = v === null || test === null ? body : addDraft(body, { kind: 'result', test, value: v, unit: TESTS[test].unit }, null, new Date(u.at)).body;
    return keep({ ...b, settled: [...b.settled, unnamedKey(u)] });
  }, [body, keep]);
  const setMe = useCallback((m: Me): boolean => {
    if (!writeMe(store, w.owner, m)) return false;
    setMeState(m);
    if (!source) sayBodyChanged();
    return true;
  }, [store, w.owner, source]);
  const forget = useCallback(() => {
    forgetBody(store, w.owner); writeMe(store, w.owner, UNSAID);
    setBody(readBody(store, w.owner)); setMeState(UNSAID);
    if (!source) sayBodyChanged();
  }, [store, w.owner, source]);

  const sex = sexOf(me.group), age = w.dobYear === null ? null : now.getFullYear() - w.dobYear;
  const prq = useMemo(() => bodyPrq(
    { dobYear: w.dobYear, sex, teen: w.who === 'teen' }, [...(data?.results ?? []), ...body.results], [...(data?.movement ?? []), ...body.movement], now,
  ), [w.dobYear, w.who, sex, data, body, now]);
  const next = useMemo(() => nextStep({ prq, age, sex, camera: data?.camera ?? false, now }), [prq, age, sex, data, now]);
  return { who: w.who, age, sex, me, setMe, data, reach, body, prq, next, now, save, remove, restore, settleOld, forget };
}
export type Body = ReturnType<typeof useBody>;
