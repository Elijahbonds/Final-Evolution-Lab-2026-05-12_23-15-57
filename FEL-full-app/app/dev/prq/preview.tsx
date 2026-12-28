'use client';
// The real screens, handed a made-up account and a made-up phone that forgets everything on a reload.
import { useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BodyFrame } from '@/components/prq-real/frame';
import BodyRating from '@/components/prq-real/body-rating';
import { BodyBadge, BodyRows } from '@/components/prq-real/body-summary';
import TestPage from '@/components/prq-real/test-page';
import type { BodySource } from '@/components/prq-real/use-body';
import { TYPE } from '@/lib/design/type';
import { ENTRIES, entryBySlug, readTyped } from '@/lib/prq-real/entry';
import { addDraft, NOTHING, writeBody, writeMe, type PhoneBody, type Store } from '@/lib/prq-real/phone';
import type { BodyNav } from '@/lib/prq-real/nav';
import { DEV_PEOPLE, type DevPerson } from './people';

const phones = new Map<string, Store>();   // one phone a person, kept while the page is open, so a typed test shows on the rating
/** `real`: this browser's own storage instead (?phone=real), for the probe that types a weight and looks for it everywhere. */
function phoneOf(p: DevPerson, real: boolean): Store {
  if (real) return window.localStorage;
  const had = phones.get(p.id);
  if (had) return had;
  const map = new Map<string, string>();
  const store: Store = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
  let b: PhoneBody = NOTHING;
  for (const [id, typed, days] of p.typed) {
    const r = readTyped(ENTRIES[id], typed);
    if (r.ok) b = addDraft(b, r.draft, null, new Date(Date.now() - days * 86_400_000)).body;
  }
  writeBody(store, p.id, b); writeMe(store, p.id, p.me);
  phones.set(p.id, store);
  return store;
}

export default function Preview() {
  const q = useSearchParams(), p = DEV_PEOPLE.find((x) => x.id === q?.get('who')) ?? DEV_PEOPLE[0], entry = entryBySlug(q?.get('test') ?? ''), small = q?.get('view') === 'profile';
  const source = useMemo<BodySource>(() => ({ store: phoneOf(p, q?.get('phone') === 'real'), account: q?.get('offline') ? null : p.account }), [p, q]);
  const who = { owner: p.id, who: p.who, dobYear: p.who === 'adult' ? new Date().getFullYear() - p.age : null };
  const nav: BodyNav = { home: `/dev/prq?who=${p.id}`, test: `/dev/prq?who=${p.id}&test=:slug` };
  return (
    <>
      <nav aria-label="Made-up people" className="flex flex-wrap justify-center gap-x-5 border-b border-fel-wire-10 bg-fel-surface px-4">
        {DEV_PEOPLE.map((x) => <Link key={x.id} href={`/dev/prq?who=${x.id}`} aria-current={x.id === p.id ? 'page' : undefined} className={`${TYPE.small} inline-flex min-h-11 items-center ${x.id === p.id ? 'font-bold text-white underline' : 'text-fel-dim'}`}>{x.name}</Link>)}
        <Link href={`/dev/prq?who=${p.id}&view=profile`} className={`${TYPE.small} inline-flex min-h-11 items-center text-fel-dim`}>On the Profile tab</Link>
      </nav>
      {entry ? (
        <BodyFrame key={`${p.id}${entry.id}`} back={{ href: nav.home, label: 'Body rating' }} title={entry.name} lede={entry.line}><TestPage id={entry.id} who={who} nav={nav} source={source} /></BodyFrame>
      ) : small ? (
        <BodyFrame key={`${p.id}s`} back={{ href: nav.home, label: 'Body rating' }} title="On the Profile tab" lede="The two pieces it adds there.">
          <div className="fel-surface mb-6 w-[150px] p-4 lg:w-auto"><BodyBadge who={who} nav={nav} source={source} /></div>
          <BodyRows who={who} nav={nav} source={source} />
        </BodyFrame>
      ) : (
        <BodyFrame key={p.id} back={{ href: '/profile', label: 'Profile' }} title="Body rating" lede={p.who === 'adult' ? 'What your body did, against people your age.' : 'What your body did.'}><BodyRating who={who} nav={nav} source={source} /></BodyFrame>
      )}
    </>
  );
}
