'use client';
// THE BODY RATING (docs/PRQ-REAL-PLAN.md section 8): one big number, six bars, the real result behind each, and the next test as the one
// main button. Hoops stands beside it on its own card. Nobody else's numbers are on it, and no list ranks anyone.
import { useState } from 'react';
import Link from 'next/link';
import { PrimaryCta } from '@/components/ui/fel/primary-cta';
import { Chip } from '@/components/ui/fel/chip';
import { NUM, TYPE, lineSize } from '@/lib/design/type';
import { testHref, type BodyNav } from '@/lib/prq-real/nav';
import { ENTRIES, entriesFor } from '@/lib/prq-real/entry';
import { timesBody } from '@/lib/prq-real/fromStored';
import { MOVEMENT_CHECKS } from '@/lib/prq-real/movement';
import { MIN_RATINGS, RATING_NAME, standingWords, type RatingRow, type TestRow } from '@/lib/prq-real/score';
import { ageGapWords, againstWords, changeWords, checkWords, dayWords, howWords, kgWords, moreWords, nameOf, NEXT_ORDER, nextWords, resultWords, retestEntry, toName } from '@/lib/prq-real/screen';
import { Bar, Fold, LINK, Loading, Panel, QUIET, RowHead } from './bits';
import { AboutYou } from './about-you';
import { HoopsCard } from './hoops-card';
import { NameOldNumber } from './name-old-number';
import { useBody, type Body, type BodySource, type BodyWho } from './use-body';

/** What a number was, when it was taken, how, and what moved: one line each, always the same order. */
function Facts({ t, now, big = false }: { t: TestRow; now: Date; big?: boolean }) {
  const change = changeWords(t);
  return (
    <>
      <p className={big ? `${NUM} text-[30px] leading-none text-white` : `${TYPE.small} text-fel-white-85`}>{resultWords(t.test, t.counted.v)}</p>
      <p className={`${TYPE.small} mt-1.5 text-fel-dim`}>
        {t.counted.avg !== null && Math.abs(t.counted.avg - t.counted.v) > 1e-6 ? `Best try. Average ${resultWords(t.test, t.counted.avg)}. ` : ''}
        {dayWords(t.latest.at, now)}, {howWords(t)}{t.latest.mark ? ', checked' : ''}
      </p>
      {change && (
        <p className={`${TYPE.small} mt-1 ${change.better ? 'text-fel-emerald' : 'text-fel-soft'}`}>
          <span aria-hidden>{change.better === null ? '' : change.better ? '▲ ' : '▼ '}</span>{change.text}
        </p>
      )}
    </>
  );
}

function RatingCard({ row, b, nav }: { row: RatingRow; b: Body; nav: BodyNav }) {
  const [used, ...others] = row.tests, move = row.id === 'movement', adult = b.who === 'adult';
  const [name, from] = row.title.split(', from ');
  const again = ENTRIES[retestEntry(row)], tried = new Set<string>([...row.tests.map((t) => t.test), ...(row.checks ?? []).map((c) => c.check)]);
  const standing = standingWords(row), more = entriesFor(row.id).filter((e) => !tried.has(e.id) || (move && e.id !== again.id));
  const lifts = row.id === 'strength' ? b.data?.lifts ?? [] : [];
  return (
    <Panel id={row.id} className="flex flex-col">
      <RowHead name={name} sub={from ? `From ${from}` : row.state === 'untested' ? 'Not tested yet' : used ? nameOf(used.test) : null} rating={row.rating} />
      <div className="mt-3 flex-1">
        {used && <Facts t={used} now={b.now} big />}
        {move && !!row.checks?.length && (
          <ul className="flex flex-col gap-1.5">
            {row.checks.map((c) => (
              <li key={c.check} className={`${TYPE.small} text-fel-soft`}><span className="font-bold text-white">{MOVEMENT_CHECKS[c.check].label}.</span> {checkWords(c)}</li>
            ))}
          </ul>
        )}
        {row.state === 'untested' && <p className={`${TYPE.small} text-fel-soft`}>{again.name}. {again.line}</p>}
        {adult && move && row.state === 'noComparison' && <p className={`${TYPE.small} mt-2 text-fel-dim`}>{row.checks!.length} of 3 checks for a rating</p>}
        {adult && standing && <p className={`${lineSize(standing)} mt-3 text-fel-white-85`}>{standing}</p>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4">
        <Link href={testHref(nav, again.slug)} className={LINK}>
          {row.state === 'untested' ? 'How to test' : 'Test again'}<span className="sr-only">: {again.name}</span>
        </Link>
        {row.old && <Chip tone="warning">Retest, over 8 weeks old</Chip>}
      </div>
      {(others.length > 0 || lifts.length > 0 || more.length > 0) && (
        <div className="mt-1 border-t border-fel-wire-8">
          <Fold title={others.length + lifts.length ? 'More results and tests' : 'Other tests'} forWhat={name}>
          <ul className="flex flex-col divide-y divide-fel-wire-6">
            {others.map((t) => (
              <li key={t.test} className="py-3">
                <Link href={testHref(nav, ENTRIES[t.test].slug)} className={LINK}>{nameOf(t.test)}</Link>
                <Facts t={t} now={b.now} />
                {adult && <p className={`${TYPE.small} mt-1 text-fel-dim`}>{t.rating === null ? 'No comparison yet' : `Would rate ${t.rating}`}</p>}
              </li>
            ))}
            {lifts.map((l) => {
              const x = timesBody(l, b.me.bodyKg);
              return (
                <li key={l.lift} className="py-3">
                  <p className={`${TYPE.small} font-bold text-white`}>{l.name}</p>
                  <p className={`${TYPE.small} text-fel-white-85`}>{kgWords(l.kg)} x {l.reps}{x !== null ? `, ${x} x body weight` : ''}</p>
                  <p className={`${TYPE.small} mt-1 text-fel-dim`}>{dayWords(l.at, b.now)}, {l.how === 'camera' ? 'camera, estimated' : 'you logged it'}. No comparison yet</p>
                </li>
              );
            })}
            {more.map((e) => (
              <li key={e.id} className="py-1.5">
                <Link href={testHref(nav, e.slug)} className={LINK}>{e.name}</Link>
                <p className={`${TYPE.small} text-fel-dim`}>{e.line}</p>
              </li>
            ))}
          </ul>
          </Fold>
        </div>
      )}
    </Panel>
  );
}

/** The six at a glance: name, bar, number. Each goes to its own card, where the real result is. */
function Glance({ b }: { b: Body }) {
  return (
    <ul aria-label="Your six ratings at a glance" className="mt-5 border-t border-fel-wire-8 pt-2">
      {NEXT_ORDER.map((id) => {
        const r = b.prq.ratings.find((x) => x.id === id)!;
        return (
          <li key={id}>
            <a href={`#${id}`} className="fel-press grid min-h-11 grid-cols-[5.75rem_minmax(0,1fr)_2.25rem] items-center gap-3">
              <span className={`${TYPE.small} font-bold text-white`}>{RATING_NAME[id]}</span>
              <Bar value={r.rating} middle={id !== 'movement'} />
              <span className={`${NUM} text-right text-[22px] leading-none ${r.rating === null ? 'text-fel-quiet' : 'text-white'}`}>{r.rating ?? <><span aria-hidden>–</span><span className="sr-only">no rating yet</span></>}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function Hero({ b, nav }: { b: Body; nav: BodyNav }) {
  const { prq, next } = b, adult = b.who === 'adult', gap = ageGapWords(b.age);
  const tried = prq.ratings.filter((r) => r.state !== 'untested').length;
  return (
    <section aria-label="Your body rating" className="fel-surface relative overflow-hidden p-5 md:p-7">
      {adult ? (
        <>
          {prq.overall !== null ? (
            <>
              <div className="flex items-end gap-5">
                <p className={`${NUM} text-[128px] leading-[0.76] text-white md:text-[168px]`} data-prq-overall><span className="sr-only">Body rating </span>{prq.overall}</p>
                <p className={`${TYPE.heading} pb-1 text-white`}>{moreWords(prq.rated)}</p>
              </div>
              <div className="mt-6"><Bar value={prq.overall} tall /></div>
              <p aria-hidden className={`${TYPE.label} relative mt-2 flex justify-between text-fel-quiet`}>
                <span>60</span><span className="absolute left-[38.5%] -translate-x-1/2">75 middle</span><span>99</span>
              </p>
            </>
          ) : (
            <>
              <p className={`${TYPE.title} text-white`}>{moreWords(prq.rated)}</p>
              <p aria-hidden className="mt-4 flex gap-2">
                {Array.from({ length: MIN_RATINGS }, (_, i) => <span key={i} className={`h-3 flex-1 rounded-full ${i < prq.rated ? 'bg-fel-cyan' : 'bg-fel-wash-10'}`} />)}
              </p>
            </>
          )}
          <p className={`${TYPE.body} mt-4 text-fel-soft`}>
            {againstWords(b.sex)}. {b.sex === null && b.me.group === null && <a href="#about-you" className="font-bold text-fel-cyan underline underline-offset-4">Choose who</a>}
          </p>
          {gap && <p className={`${TYPE.body} mt-2 text-fel-soft`}>{gap}</p>}
        </>
      ) : (
        <>
          <p className={`${TYPE.title} text-white`}>{tried ? `${tried} of 6 tested` : 'Start with one test'}</p>
          <p className={`${TYPE.body} mt-2 text-fel-soft`}>These are your own results, to beat your own last one. They stay on this device.</p>
        </>
      )}
      {next && (
        // in the card, not docked: docked it lay over the first ratings on a phone (the Profile tab found the same)
        <div className="mt-5 [&>a]:w-full md:[&>a]:w-auto">
          <p className={`${TYPE.small} mb-3 text-fel-dim`}>{next.wait ? nextWords(next, b.now) : next.why === 'due' ? `Last taken ${dayWords(prq.ratings.find((r) => r.id === next.rating)!.lastAt!, b.now)}` : ENTRIES[next.entry].line}</p>
          <PrimaryCta href={testHref(nav, ENTRIES[next.entry].slug)} testId="prq-next">
            {next.why === 'due' ? 'Retest' : 'Next'}: {ENTRIES[next.entry].name}
          </PrimaryCta>
        </div>
      )}
      {adult && prq.rated > 0 && <Glance b={b} />}
    </section>
  );
}

export default function BodyRating({ who, nav, source }: { who: BodyWho; nav: BodyNav; source?: BodySource }) {
  const b = useBody(who, source);
  if (b.reach === 'loading') return <Loading />;
  const olds = toName(b.data?.unnamed ?? [], b.body), adult = b.who === 'adult';
  // the rows in the order the next test walks them, so the first gap is the first thing asked for
  const rows = NEXT_ORDER.map((id) => b.prq.ratings.find((r) => r.id === id)!);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-6">
      <div className="flex flex-col gap-4 lg:sticky lg:top-20">
        <Hero b={b} nav={nav} />
        {b.reach === 'gone' && (
          <p role="status" className={`${TYPE.body} fel-surface p-4 text-fel-soft`}>We could not reach your account. This is what is saved on this phone. Open the page again when you are online.</p>
        )}
      </div>
      <div className="flex flex-col gap-4">
        <ul aria-label="Your six ratings" className="grid gap-4 md:grid-cols-2">
          {rows.map((r) => <li key={r.id} className="contents"><RatingCard row={r} b={b} nav={nav} /></li>)}
        </ul>
        {olds.map((u) => <NameOldNumber key={`${u.rating}${u.at}`} u={u} b={b} />)}
        {adult && <HoopsCard hoops={b.data?.hoops ?? null} saving={b.data?.camera ?? false} now={b.now} />}
        {adult && <AboutYou me={b.me} onChange={b.setMe} />}
        <HowThisWorks adult={adult} />
        <Forget b={b} />
      </div>
    </div>
  );
}

function HowThisWorks({ adult }: { adult: boolean }) {
  const lines = adult ? [
    '75 is the middle of the people you are compared with. 60 is the lowest we show and 99 is the top 1 in 100.',
    `The big number is the average of your ratings, once you have ${MIN_RATINGS}. Hoops is beside it, never in it.`,
    'Long jump, side-step, grip, sit-ups, shuttle run and brisk walk are compared with Japan’s national fitness survey, ages 19 to 64. The hands-on-hips jump is compared with volunteers in Finland.',
    'The other tests have no fair table yet, so they show your result and no rating.',
    'Movement has no table. It is a coach’s standard: you meet it, you are close, or not yet.',
    'We rate your best try and show the average beside it. A rating moves only when you beat the test’s own error.',
    'A camera number is an estimate. A number you type is marked as yours.',
    'Playing games never changes this rating.',
  ] : [
    'These are real results. Nobody else sees them and nobody is ranked.',
    'We say you got better only when you beat the test’s own error.',
    'Playing games never changes them.',
  ];
  return (
    <div className="fel-surface px-4 md:px-5"><Fold title="How this works" heading>
      <ul className="flex flex-col gap-3 pb-5">{lines.map((l) => <li key={l} className={`${TYPE.body} text-fel-soft`}>{l}</li>)}</ul>
    </Fold></div>
  );
}

/** Everything the phone holds, gone in two taps: the typed results and what was said about sex and body weight. */
function Forget({ b }: { b: Body }) {
  const [sure, setSure] = useState(false);
  const n = b.body.results.length + b.body.movement.length;
  if (!n && b.me.group === null && b.me.bodyKg === null) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      {!sure ? <button type="button" className={QUIET} onClick={() => setSure(true)}>Delete what is saved on this phone</button> : (
        <>
          <p role="alert" className={`${TYPE.body} text-white`}>Delete {n === 1 ? '1 typed result' : `${n} typed results`} and your answers above? This cannot be undone.</p>
          <button type="button" className={QUIET} onClick={() => { b.forget(); setSure(false); }}>Yes, delete</button>
          <button type="button" className={QUIET} onClick={() => setSure(false)}>Keep them</button>
        </>
      )}
    </div>
  );
}
