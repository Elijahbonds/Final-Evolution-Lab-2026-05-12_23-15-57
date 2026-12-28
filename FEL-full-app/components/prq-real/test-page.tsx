'use client';
// ONE TEST: what you need, how to do it, the clock if it has one, the boxes, and what you have done before. A typed result is kept on this phone and
// can be taken back at once.
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { PrimaryCta } from '@/components/ui/fel/primary-cta';
import { NUM, TYPE } from '@/lib/design/type';
import { testHref, type BodyNav } from '@/lib/prq-real/nav';
import { ENTRIES, readTyped, type EntryId } from '@/lib/prq-real/entry';
import { compare } from '@/lib/prq-real/norms';
import type { PhoneMovement, PhoneResult } from '@/lib/prq-real/phone';
import { RATING_NAME } from '@/lib/prq-real/score';
import { checkWords, dayWords, nextWords, resultWords } from '@/lib/prq-real/screen';
import { isTestId, TESTS } from '@/lib/prq-real/tests';
import { readUnits } from '@/lib/units/units';
import { LINK, Loading, Panel, QUIET } from './bits';
import { FieldBox, hasUnits, typedOf, UNIT_NAMES, type Texts, type Units } from './fields';
import { TestTimer } from './test-timer';
import { useBody, type BodySource, type BodyWho } from './use-body';

const dayOf = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function TestPage({ id, who, nav, source }: { id: EntryId; who: BodyWho; nav: BodyNav; source?: BodySource }) {
  const e = ENTRIES[id], b = useBody(who, source);
  const [texts, setTexts] = useState<Texts>({});
  const [units, setUnits] = useState<Units>(() => (readUnits() === 'metric' ? 'metric' : 'us'));
  const [day, setDay] = useState(() => dayOf(new Date()));
  const [error, setError] = useState<{ why: string; field: string | null } | null>(null);
  const [ask, setAsk] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [undone, setUndone] = useState(false);
  const [bin, setBin] = useState<PhoneResult | PhoneMovement | null>(null);   // the last one deleted, until it is put back or the page goes
  const done = useRef<HTMLDivElement>(null);
  const onRuns = useCallback((runs: number) => { setTexts((t) => ({ ...t, t1: String(runs) })); }, []);
  useEffect(() => { if (saved) done.current?.focus(); }, [saved]);
  if (b.reach === 'loading') return <Loading rows={2} />;

  const mine: (PhoneResult | PhoneMovement)[] = [...b.body.results.filter((r) => r.test === id), ...b.body.movement.filter((m) => m.check === id)].sort((x, y) => Date.parse(y.at) - Date.parse(x.at));
  const words = (r: PhoneResult | PhoneMovement) => ('test' in r ? resultWords(r.test, r.value) : checkWords({ check: r.check, points: 0, result: r }));
  const lastRow = b.prq.ratings.find((r) => r.id === e.rating)?.tests.find((t) => t.test === id);
  const compares = who.who === 'adult' && b.age !== null && isTestId(id) && !!compare(id, 1, { age: b.age, sex: b.sex });
  const today = dayOf(new Date()), yearAgo = dayOf(new Date(Date.now() - 365 * 86_400_000));

  const set = (key: string, v: string) => { setTexts((t) => ({ ...t, [key]: v })); setAsk(null); setError(null); setUndone(false); };
  const refuse = (why: string, field: string | null) => { setAsk(null); setError({ why, field }); if (field) document.getElementById(`f-${field}`)?.focus(); };
  const submit = () => {
    const r = readTyped(e, typedOf(e, texts, units), lastRow?.latest.v ?? null);
    if (!r.ok) { refuse(r.why, r.field); return; }
    if (!(day >= yearAgo && day <= today)) { refuse('Pick a day in the last year.', 'day'); return; }
    if (r.ask && ask !== r.ask) { setError(null); setAsk(r.ask); return; }
    const key = b.save(r.draft, day === today ? null : day);
    if (!key) { refuse('This phone would not keep it. Private browsing or a full phone can do that.', null); return; }
    setSaved(key); setAsk(null); setError(null); setTexts({});
  };

  const now = saved && mine.find((r) => r.id === saved);
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
      <div className="flex flex-col gap-4">
        <Panel>
          <h2 className={`${TYPE.heading} text-white`}>You need</h2>
          <ul className="mt-2 list-disc pl-5 marker:text-fel-cyan">{e.need.map((s) => <li key={s} className={`${TYPE.body} text-fel-soft`}>{s}</li>)}</ul>
          <h2 className={`${TYPE.heading} mt-5 text-white`}>How to do it</h2>
          <ol className="mt-3 flex flex-col gap-3">
            {e.steps.map((s, i) => (
              <li key={s} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3">
                <span aria-hidden className={`${NUM} mt-0.5 grid h-7 w-7 place-items-center rounded-full bg-fel-wash-10 text-[16px] text-white`}>{i + 1}</span>
                <span className={`${TYPE.body} text-fel-text`}>{s}</span>
              </li>
            ))}
          </ol>
          <p className={`${TYPE.body} mt-4 border-l-2 border-fel-cyan pl-3 text-fel-soft`}>{e.counts}</p>
          <p className={`${TYPE.small} mt-4 text-fel-dim`}>Stop if anything hurts.</p>
        </Panel>
        {e.camera && who.who === 'adult' && (
          <Panel>
            <Link href={e.camera.href} className={LINK}>{e.camera.label}</Link>
            <p className={`${TYPE.body} text-fel-soft`}>{id === 'cmjHips' && b.data?.camera ? 'It saves itself, and shows on your body rating.' : 'Then type the number here.'}</p>
          </Panel>
        )}
      </div>

      <div className="flex flex-col gap-4">
        {e.timer && !saved && <TestTimer timer={e.timer} onRuns={onRuns} />}
        {now ? (
          <Panel>
            <div ref={done} tabIndex={-1} role="status" className="outline-none">
              <p className={`${TYPE.label} text-fel-dim`}>{e.name}</p>
              <p className={`${NUM} mt-1 text-[30px] leading-none text-white`}>{words(now)}</p>
              <p className={`${TYPE.body} mt-2 text-fel-soft`}>Saved on this phone, {dayWords(now.at, b.now)}.</p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="button" className={QUIET} onClick={() => { b.remove(now.id); setSaved(null); setUndone(true); }}>Undo</button>
              <button type="button" className={QUIET} onClick={() => setSaved(null)}>Type another</button>
            </div>
            <div className="mt-5 flex flex-col items-start gap-2 border-t border-fel-wire-8 pt-5">
              <PrimaryCta href={nav.home} testId="prq-see">See your {who.who === 'adult' ? 'rating' : 'results'}</PrimaryCta>
              {b.next && !b.next.wait && b.next.entry !== id && <Link href={testHref(nav, ENTRIES[b.next.entry].slug)} className={LINK}>{nextWords(b.next, b.now)}</Link>}
            </div>
          </Panel>
        ) : (
          <Panel>
            <form onSubmit={(ev) => { ev.preventDefault(); submit(); }} noValidate>
              <h2 className={`${TYPE.heading} text-white`}>Your result</h2>
              {hasUnits(e) && (
                <div role="radiogroup" aria-label="Unit" className="mt-3 flex flex-wrap gap-2">
                  {(['us', 'metric'] as const).map((u) => (
                    <label key={u} className="fel-press inline-flex min-h-11 cursor-pointer items-center rounded-full border border-fel-wire-15 px-4 text-fel-soft [&:has(:checked)]:border-fel-cyan [&:has(:checked)]:bg-fel-wash-10 [&:has(:checked)]:text-white [&:has(:focus-visible)]:outline [&:has(:focus-visible)]:outline-2 [&:has(:focus-visible)]:outline-offset-2 [&:has(:focus-visible)]:outline-fel-focus">
                      <input type="radio" name="fel-unit" checked={units === u} onChange={() => { setUnits(u); setTexts({}); setAsk(null); setError(null); }} className="sr-only" />
                      <span className={TYPE.small}>{UNIT_NAMES(e)[u]}</span>
                    </label>
                  ))}
                </div>
              )}
              <div className="mt-4 flex flex-col gap-4">
                {e.fields.map((f) => <FieldBox key={f.id} f={f} e={e} texts={texts} units={units} set={set} bad={error?.field === f.id} errorId="prq-error" />)}
                <div>
                  <label htmlFor="f-day" className={`${TYPE.body} mb-1.5 block font-bold text-white`}>Day</label>
                  <input id="f-day" type="date" value={day} min={yearAgo} max={today} onChange={(ev) => { setDay(ev.target.value); setError(null); }} aria-invalid={error?.field === 'day' || undefined} className="fel-input !w-48 !text-[16px] [color-scheme:dark]" />
                </div>
              </div>
              <div role="alert" id="prq-error" className={`${TYPE.body} mt-4 text-white empty:mt-0`}>
                {error ? <><span aria-hidden className="mr-2 font-bold text-fel-crimson">!</span>{error.why}</> : ask ? <><span aria-hidden className="mr-2 font-bold text-fel-gold">?</span>{ask}</> : null}
              </div>
              {/* Enter saves from any box */}
              <button type="submit" tabIndex={-1} aria-hidden className="sr-only">Save</button>
              <div className="mt-5 [&>button]:w-full md:[&>button]:w-auto"><PrimaryCta onClick={submit} testId="prq-save">{ask ? 'Yes, save it' : 'Save'}</PrimaryCta></div>
              <p className={`${TYPE.body} mt-3 text-fel-soft`}>
                Kept on this phone, not in your account.{who.who === 'adult' && ` ${id in TESTS ? (compares ? `This one can rate your ${RATING_NAME[e.rating]}.` : 'There is no fair comparison for this one yet, so it shows your result without a rating.') : 'Three checks make a Movement rating.'}`}
              </p>
              {undone && <p role="status" className={`${TYPE.body} mt-2 text-white`}>Taken back. Nothing was kept.</p>}
            </form>
          </Panel>
        )}
        {(mine.length > 0 || bin) && (
          <Panel>
            <h2 className={`${TYPE.heading} text-white`}>What you typed</h2>
            <ul className="mt-2 divide-y divide-fel-wire-6">
              {mine.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                  <span><span className={`${TYPE.body} block font-bold text-white`}>{words(r)}</span><span className={`${TYPE.small} text-fel-dim`}>{dayWords(r.at, b.now)}</span></span>
                  <button type="button" className={QUIET} aria-label={`Delete ${words(r)}, ${dayWords(r.at, b.now)}`} onClick={() => { b.remove(r.id); if (r.id === saved) setSaved(null); setBin(r); }}>Delete</button>
                </li>
              ))}
            </ul>
            {bin && (
              <p role="status" className={`${TYPE.body} mt-2 flex flex-wrap items-center gap-3 text-fel-soft`}>
                Deleted {words(bin)}.
                <button type="button" className={QUIET} onClick={() => { if (b.restore(bin)) setBin(null); }}>Put it back</button>
              </p>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}
